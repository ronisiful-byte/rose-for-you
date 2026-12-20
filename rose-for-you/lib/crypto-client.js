// Browser-only encryption helpers (Web Crypto API: HTTPS or localhost).
// AES-256-GCM with a random key and IV per link. The key never leaves the
// browser: it is put in the URL fragment (#k=...) and the API only receives
// the ciphertext and the IV.
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const KEY_BYTES = 32;
export const IV_BYTES = 12;

export function cryptoAvailable() {
  return (
    typeof crypto !== "undefined" &&
    !!crypto.subtle &&
    typeof crypto.getRandomValues === "function"
  );
}

export function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function fromBase64Url(text) {
  if (typeof text !== "string" || !/^[A-Za-z0-9_-]+$/.test(text)) {
    throw new Error("bad_base64url");
  }
  const padded = text.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  return Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
}

// The slug is bound to the ciphertext as additional authenticated data, so a
// ciphertext copied to a different slug will not decrypt.
function associatedData(slug) {
  return encoder.encode(`rose:v1|${slug}`);
}

export async function encryptRose({ slug, to, note, exp }) {
  const keyBytes = crypto.getRandomValues(new Uint8Array(KEY_BYTES));
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "AES-GCM" },
    false,
    ["encrypt"],
  );
  const payload = JSON.stringify({ v: 1, to, note, exp });
  const cipher = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      additionalData: associatedData(slug),
      tagLength: 128,
    },
    key,
    encoder.encode(payload),
  );
  return {
    key: toBase64Url(keyBytes),
    iv: toBase64Url(iv),
    ct: toBase64Url(new Uint8Array(cipher)),
  };
}

export async function decryptRose({ slug, key, iv, ct }) {
  const rawKey = fromBase64Url(key);
  if (rawKey.length !== KEY_BYTES) throw new Error("bad_key");
  const rawIv = fromBase64Url(iv);
  if (rawIv.length !== IV_BYTES) throw new Error("bad_iv");
  const rawCt = fromBase64Url(ct);
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    rawKey,
    { name: "AES-GCM" },
    false,
    ["decrypt"],
  );
  let plain;
  try {
    plain = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: rawIv,
        additionalData: associatedData(slug),
        tagLength: 128,
      },
      cryptoKey,
      rawCt,
    );
  } catch {
    // Wrong key, wrong slug or modified ciphertext.
    throw new Error("decrypt_failed");
  }
  const data = JSON.parse(decoder.decode(plain));
  return {
    to: typeof data.to === "string" ? data.to : "",
    note: typeof data.note === "string" ? data.note : "",
    exp: typeof data.exp === "number" ? data.exp : 0,
  };
}

// The whole message lives in the URL fragment: /s/rose#k=<key>&i=<iv>&c=<ciphertext>.
// Browsers never send the fragment to a server, so no backend or database is needed.
export function readShareFromHash(hash) {
  const params = new URLSearchParams(String(hash || "").replace(/^#/, ""));
  return {
    key: params.get("k") || "",
    iv: params.get("i") || "",
    ct: params.get("c") || "",
  };
}
