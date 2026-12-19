import { NextResponse } from "next/server";
import {
  MAX_TTL_MINUTES,
  SLUG_PATTERN,
  RESERVED_SLUGS,
  MAX_CIPHERTEXT_CHARS,
  IV_PATTERN,
  CT_PATTERN,
  TOMBSTONE_GRACE_MS,
  CREATE_LIMIT_PER_HOUR,
  shareKey,
  goneKey,
} from "@/lib/constants";
import { store, hasStore, usingMemoryFallback } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

function fail(status, error, message) {
  return NextResponse.json({ ok: false, error, message }, { status, headers: NO_STORE });
}

// POST /api/share  →  store an encrypted rose record with a TTL.
// Body: { slug, iv, ct, ttlMinutes }
export async function POST(request) {
  if (!hasStore && !usingMemoryFallback) {
    return fail(503, "store_not_configured", "Sharing is not set up on this deployment yet.");
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return fail(400, "invalid_json", "The request body must be JSON.");
  }
  if (!body || typeof body !== "object") {
    return fail(400, "invalid_body", "The request body is not valid.");
  }

  const slug = typeof body.slug === "string" ? body.slug : "";
  if (slug.length < 3 || slug.length > 32 || !SLUG_PATTERN.test(slug) || RESERVED_SLUGS.has(slug)) {
    return fail(
      400,
      "invalid_slug",
      "Use 3 to 32 lowercase letters, numbers or hyphens. Start and end with a letter or number.",
    );
  }

  const requested = Number(body.ttlMinutes);
  if (!Number.isFinite(requested)) {
    return fail(400, "invalid_ttl", "Choose an expiry of 30, 60 or 240 minutes.");
  }
  // Hard server-side cap. Even a tampered request cannot ask for more than 4 hours.
  const ttlMinutes = Math.min(Math.max(Math.floor(requested), 1), MAX_TTL_MINUTES);

  const iv = typeof body.iv === "string" ? body.iv : "";
  const ct = typeof body.ct === "string" ? body.ct : "";
  if (!IV_PATTERN.test(iv)) {
    return fail(400, "invalid_payload", "The encrypted payload has an invalid IV.");
  }
  if (ct.length < 16 || ct.length > MAX_CIPHERTEXT_CHARS || !CT_PATTERN.test(ct)) {
    return fail(400, "invalid_payload", "The encrypted payload is missing or too long.");
  }

  const ip = (request.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim() || "unknown";

  try {
    // Simple rate limit: CREATE_LIMIT_PER_HOUR links per IP and hour.
    const bucket = Math.floor(Date.now() / 3600000);
    const limitKey = `rose:v1:rl:${ip}:${bucket}`;
    const count = Number(await store.incr(limitKey)) || 0;
    if (count === 1) await store.expire(limitKey, 3600);
    if (count > CREATE_LIMIT_PER_HOUR) {
      return fail(429, "rate_limited", "Too many links were created from this connection. Try again later.");
    }

    const now = Date.now();
    const expiresAt = now + ttlMinutes * 60000;
    const ttlMs = expiresAt - now;
    const record = JSON.stringify({ v: 1, iv, ct, createdAt: now, expiresAt });

    // NX keeps slugs unique while the record is alive.
    const created = await store.setNxPx(shareKey(slug), record, ttlMs);
    if (created !== "OK") {
      return fail(409, "slug_taken", "That short link is already in use. Pick another one.");
    }

    // The record above is removed by the store at expiry (PX). A tiny tombstone,
    // kept for 24 h longer, lets GET answer 410 Gone instead of 404 afterwards.
    // It is overwritten if the slug is reused after expiry.
    await store.setPx(goneKey(slug), String(expiresAt), ttlMs + TOMBSTONE_GRACE_MS);

    return NextResponse.json(
      { ok: true, slug, path: `/s/${slug}`, createdAt: now, expiresAt, ttlMinutes },
      { status: 201, headers: NO_STORE },
    );
  } catch (error) {
    console.error("POST /api/share failed:", error);
    return fail(503, "store_unavailable", "The link store is not reachable right now. Try again in a moment.");
  }
}
