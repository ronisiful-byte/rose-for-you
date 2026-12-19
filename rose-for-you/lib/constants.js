// Shared by the browser and the API routes. No secrets here.

// Hard server-side maximum lifetime of a rose link: 4 hours.
export const MAX_TTL_MINUTES = 240;

export const TTL_OPTIONS = [
  { minutes: 30, label: "30 minutes" },
  { minutes: 60, label: "1 hour" },
  { minutes: 240, label: "4 hours" },
];

export const NAME_MAX = 40;
export const NOTE_MAX = 240;

// 3 to 32 characters, lowercase letters, numbers and hyphens.
// Must start and end with a letter or a number.
export const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,30})[a-z0-9]$/;
export const RESERVED_SLUGS = new Set([
  "api",
  "s",
  "www",
  "admin",
  "new",
  "edit",
  "create",
  "about",
  "rose",
  "null",
  "undefined",
]);

// IV: 12 random bytes as base64url without padding (16 characters).
export const IV_PATTERN = /^[A-Za-z0-9_-]{16}$/;
// Ciphertext (includes the 16-byte GCM tag) as base64url without padding.
export const CT_PATTERN = /^[A-Za-z0-9_-]+$/;
export const MAX_CIPHERTEXT_CHARS = 8192;

export const TOMBSTONE_GRACE_MS = 24 * 60 * 60 * 1000; // keep 410 Gone for 24 h after expiry
export const CREATE_LIMIT_PER_HOUR = 20;

export function slugError(slug) {
  if (typeof slug !== "string" || slug.length < 3 || slug.length > 32) {
    return "Use 3 to 32 characters: lowercase letters, numbers and hyphens.";
  }
  if (!SLUG_PATTERN.test(slug)) {
    return "Use lowercase letters, numbers and hyphens only. Start and end with a letter or number.";
  }
  if (RESERVED_SLUGS.has(slug)) {
    return "That word is reserved. Pick another short link.";
  }
  return "";
}

export const shareKey = (slug) => `rose:v1:share:${slug}`;
export const goneKey = (slug) => `rose:v1:gone:${slug}`;
