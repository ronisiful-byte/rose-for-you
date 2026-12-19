// Server-only TTL store. Uses Upstash Redis over its REST API.
// Environment (one pair is enough):
//   KV_REST_API_URL / KV_REST_API_TOKEN            (Vercel Marketplace integration)
//   UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN  (Upstash console)
//
// Local development only: when no credentials exist and NODE_ENV is not
// "production", an in-memory Map with expiry is used so `npm run dev` works.
// Vercel always runs with NODE_ENV=production, so the memory fallback is
// never used on a deployment.

const url = (
  process.env.KV_REST_API_URL ||
  process.env.UPSTASH_REDIS_REST_URL ||
  ""
).replace(/\/+$/, "");
const token =
  process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";

export const hasStore = Boolean(url && token);
export const usingMemoryFallback = !hasStore && process.env.NODE_ENV !== "production";
const memory = (globalThis.__roseMemoryStore ||= new Map());

export class StoreError extends Error {}

// Upstash REST: POST the command as a JSON array to the database URL.
async function redis(command) {
  let res;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(command),
      cache: "no-store",
    });
  } catch {
    throw new StoreError("unreachable");
  }
  if (!res.ok) throw new StoreError(`http_${res.status}`);
  const data = await res.json().catch(() => null);
  if (!data || data.error) {
    throw new StoreError(String((data && data.error) || "bad_response"));
  }
  return data.result;
}

function memGet(key) {
  const entry = memory.get(key);
  if (!entry) return null;
  if (Date.now() >= entry.expiresAt) {
    memory.delete(key);
    return null;
  }
  return entry.value;
}

function memSet(key, value, pxMs) {
  memory.set(key, {
    value,
    expiresAt: Date.now() + Math.max(1, Math.floor(pxMs)),
  });
  return "OK";
}

export const store = {
  async get(key) {
    if (hasStore) return redis(["GET", key]);
    if (!usingMemoryFallback) throw new StoreError("not_configured");
    return memGet(key);
  },

  // SET key value PX ms NX → "OK" when the key was free, null when it existed.
  async setNxPx(key, value, pxMs) {
    if (hasStore) {
      return redis(["SET", key, value, "PX", Math.max(1, Math.floor(pxMs)), "NX"]);
    }
    if (!usingMemoryFallback) throw new StoreError("not_configured");
    if (memGet(key) !== null) return null;
    return memSet(key, value, pxMs);
  },

  async setPx(key, value, pxMs) {
    if (hasStore) {
      return redis(["SET", key, value, "PX", Math.max(1, Math.floor(pxMs))]);
    }
    if (!usingMemoryFallback) throw new StoreError("not_configured");
    return memSet(key, value, pxMs);
  },

  async del(key) {
    if (hasStore) return redis(["DEL", key]);
    if (!usingMemoryFallback) throw new StoreError("not_configured");
    return memory.delete(key) ? 1 : 0;
  },

  async incr(key) {
    if (hasStore) return redis(["INCR", key]);
    if (!usingMemoryFallback) throw new StoreError("not_configured");
    const entry = memory.get(key);
    const next = String(Number((entry && entry.value) || 0) + 1);
    memory.set(key, {
      value: next,
      expiresAt: entry ? entry.expiresAt : Date.now() + 3600 * 1000,
    });
    return Number(next);
  },

  async expire(key, seconds) {
    if (hasStore) {
      return redis(["EXPIRE", key, Math.max(1, Math.floor(seconds))]);
    }
    if (!usingMemoryFallback) throw new StoreError("not_configured");
    const entry = memory.get(key);
    if (entry) entry.expiresAt = Date.now() + Math.max(1, Math.floor(seconds)) * 1000;
    return 1;
  },
};
