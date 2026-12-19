import { NextResponse } from "next/server";
import { SLUG_PATTERN, shareKey, goneKey } from "@/lib/constants";
import { store, hasStore, usingMemoryFallback } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

function reply(status, payload) {
  return NextResponse.json(payload, { status, headers: NO_STORE });
}

function expired(expiresAt) {
  return reply(410, {
    ok: false,
    error: "expired",
    expiresAt: typeof expiresAt === "number" && Number.isFinite(expiresAt) ? expiresAt : null,
    message: "This rose link has expired.",
  });
}

// GET /api/share/:slug  →  ciphertext + IV for a live link, or 410 / 404.
export async function GET(request, { params }) {
  if (!hasStore && !usingMemoryFallback) {
    return reply(503, {
      ok: false,
      error: "store_not_configured",
      message: "Sharing is not set up on this deployment yet.",
    });
  }

  const { slug } = await params;
  if (typeof slug !== "string" || !SLUG_PATTERN.test(slug)) {
    return reply(404, { ok: false, error: "not_found", message: "This rose link does not exist." });
  }

  try {
    const now = Date.now();
    const raw = await store.get(shareKey(slug));

    if (raw) {
      let record = null;
      try {
        record = JSON.parse(raw);
      } catch {
        record = null;
      }
      if (
        !record ||
        typeof record.iv !== "string" ||
        typeof record.ct !== "string" ||
        typeof record.expiresAt !== "number"
      ) {
        return reply(500, {
          ok: false,
          error: "corrupt_record",
          message: "This rose link cannot be read. Ask the sender for a new one.",
        });
      }
      // Extra guard in case the record outlives its deadline by a moment.
      if (now >= record.expiresAt) {
        await store.del(shareKey(slug)).catch(() => {});
        return expired(record.expiresAt);
      }
      return reply(200, {
        ok: true,
        slug,
        iv: record.iv,
        ct: record.ct,
        createdAt: record.createdAt,
        expiresAt: record.expiresAt,
      });
    }

    // Record is gone (expired and deleted by the TTL store, or never existed).
    // The tombstone tells the two cases apart: gone → 410, never existed → 404.
    const gone = await store.get(goneKey(slug));
    if (gone) return expired(Number(gone));
    return reply(404, { ok: false, error: "not_found", message: "This rose link does not exist." });
  } catch (error) {
    console.error("GET /api/share/[slug] failed:", error);
    return reply(503, {
      ok: false,
      error: "store_unavailable",
      message: "The link store is not reachable right now. Try again in a moment.",
    });
  }
}
