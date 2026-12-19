# A Rose for You • 143 languages — personalized links

An existing WebGL 2 rose film ("A Rose for You • 143 languages") turned into a GitHub-ready
Next.js app for Vercel. A sender personalizes the rose, previews it, and shares an encrypted
short link that expires on the server after 30 minutes, 1 hour or at most 4 hours. The receiver
opens the link, the browser decrypts the name and note, and the full rose experience plays with
the recipient's name written into the artwork.

The original artwork files are unchanged in spirit and preserved under `public/rose/`.
`credits.txt` and `Instrument-LICENSE.txt` (SIL OFL 1.1) are shipped as-is.

---

## The 4-layer flow

| Layer | Route | What it does |
| --- | --- | --- |
| 1. Personalize | `/` step 1 | Recipient's name (required, 1–40 chars), short note (optional, ≤ 240 chars), expiry: 30 minutes / 1 hour / 4 hours (hard max 4 h). |
| 2. Live preview | `/` step 2 | Loads `/rose/index.html?name=<name>` in a 9:16 stage. The rose shows the name in the opening title and on the petals. |
| 3. Share & customize | `/` step 3 | Custom short slug (`/s/<slug>`), browser-side AES-256-GCM encryption, copyable link, downloadable QR PNG (1024 px, contains the full link with key). |
| 4. Receiver view | `/s/<slug>#k=<key>` | Fetches the encrypted record, decrypts in the browser, plays the rose for the recipient. Server returns `410` after expiry; the expired UI also replaces an open page when the deadline passes. |

---

## File tree

```
.
├─ app/
│  ├─ layout.js                     Root layout, metadata, viewport
│  ├─ globals.css                   All UI styles (dark plum / blush / cream)
│  ├─ icon.svg                      Favicon
│  ├─ page.js                       Layer 1–3 builder entry
│  ├─ s/[slug]/page.js              Layer 4 receiver entry (noindex)
│  └─ api/
│     └─ share/
│        ├─ route.js                POST /api/share          create record (TTL)
│        └─ [slug]/route.js         GET  /api/share/:slug    read record / 410 / 404
├─ components/
│  ├─ Builder.jsx                   Steps 1–3, encryption, copy, QR PNG
│  └─ Receiver.jsx                  Decrypt on load, rose stage, expired / error screens
├─ lib/
│  ├─ constants.js                  TTL limits, slug rules, key names (shared)
│  ├─ crypto-client.js              AES-256-GCM encrypt/decrypt in the browser
│  └─ store.js                      Server-only TTL store (Upstash Redis REST + dev memory fallback)
├─ public/
│  └─ rose/                         The original film, preserved and extended
│     ├─ index.html                 Original page (now the iframe stage; reads ?name=)
│     ├─ languages.js               143 [language, phrase] pairs (unchanged)
│     ├─ garden.js                  WebGL 2 rose (uniforms for phrase count / name / featured ids)
│     ├─ film.js                    Atlas builder (name in spare tile 143) + composition
│     ├─ sky.js                     Starfield, clouds, fairy lights (unchanged)
│     ├─ titles.js                  Opening title + "for <name>" line
│     ├─ player.js                  Playback, flexible phrase validation, replay message
│     ├─ roman.woff2, italic.woff2  Instrument Serif (SIL OFL 1.1)
│     ├─ poster.jpg                 Still cover, rendered from the original cover() frame
│     ├─ credits.txt                Original credits and language references (unchanged)
│     ├─ Instrument-LICENSE.txt     SIL OFL 1.1 (unchanged)
│     └─ 143-languages.txt          Original pause guide (unchanged)
├─ next.config.mjs                  Security headers (no-referrer, nosniff, permissions policy)
├─ jsconfig.json                    "@/*" path alias
├─ .env.example                     TTL store variables
├─ .gitignore
├─ package.json / package-lock.json
└─ README.md
```

---

## Run locally

```bash
npm install
npm run dev            # http://localhost:3000
```

With no store variables set, `npm run dev` uses an in-memory TTL map so the whole flow works
locally. That fallback is disabled when `NODE_ENV=production`; Vercel always runs production, so a
deployment without store credentials answers `503 store_not_configured` on the share APIs.

To exercise the real REST path locally, set in `.env.local`:

```
KV_REST_API_URL=https://<your-db>.upstash.io
KV_REST_API_TOKEN=<token>
```

(or the `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` pair).

Tests and checks: `npm run build` must pass. No automated test suite is included.

---

## Deploy to Vercel

1. Push the folder to a GitHub repository.
2. In Vercel: **Add New → Project**, import the repository. Framework is detected as Next.js; no
   build settings need changes.
3. In the Vercel project open **Storage / Marketplace → Upstash for Redis** (or create a database
   at console.upstash.com) and connect it to the project. The integration injects
   `KV_REST_API_URL` and `KV_REST_API_TOKEN` (Upstash direct uses
   `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`). Redeploy after adding it.
4. Deploy. The free `*.vercel.app` domain works as-is. To use your own domain, add it under
   **Project → Settings → Domains**, point DNS to Vercel, then open the builder on that domain and
   create the link again (links are built from the current origin).

### Why a custom `.com` cannot be minted on the fly

The short link is `<origin>/s/<slug>`. It only works on a domain that already resolves to this app.
A browser page cannot register a new `.com` name while the user clicks: domain registration is a
paid transaction with a registrar, and DNS must point at Vercel. The app therefore offers custom
**slugs** on the domain it is served from, and explains the domain step in Layer 3.

---

## API contracts

All API responses are JSON with `Cache-Control: no-store, max-age=0`.

### `POST /api/share` — create an encrypted record

Request body:

```json
{
  "slug": "imadethisforyou",
  "iv": "base64url(12 random bytes)",
  "ct": "base64url(AES-256-GCM ciphertext + tag)",
  "ttlMinutes": 60
}
```

- `slug`: 3–32 chars, `^[a-z0-9](?:[a-z0-9-]{1,30})[a-z0-9]$`, not in the reserved list.
- `iv`: exactly 16 base64url chars (12 bytes, unpadded).
- `ct`: base64url, 16–8192 chars (AES-GCM overhead is content + 16-byte tag).
- `ttlMinutes`: any finite number. The server clamps it to `1 … 240`; **requests above 240 are
  stored as 240 minutes**. The UI only offers 30, 60 and 240.
- The server never receives the encryption key or the plaintext.

Responses:

| Status | Body | When |
| --- | --- | --- |
| `201` | `{ "ok": true, "slug", "path": "/s/<slug>", "createdAt", "expiresAt", "ttlMinutes" }` | Record stored. `expiresAt` is server time (ms). |
| `400` | `{ "ok": false, "error": "invalid_json" \| "invalid_body" \| "invalid_slug" \| "invalid_ttl" \| "invalid_payload", "message" }` | Validation failed. |
| `409` | `{ "ok": false, "error": "slug_taken", "message" }` | Slug is alive already (Redis `SET … NX`). |
| `429` | `{ "ok": false, "error": "rate_limited", "message" }` | More than 20 creates per IP per hour. |
| `503` | `{ "ok": false, "error": "store_not_configured" \| "store_unavailable", "message" }` | No TTL store, or the store call failed. |

### `GET /api/share/:slug` — read an encrypted record

| Status | Body | When |
| --- | --- | --- |
| `200` | `{ "ok": true, "slug", "iv", "ct", "createdAt", "expiresAt" }` | Record is alive. |
| `410` | `{ "ok": false, "error": "expired", "expiresAt": <ms\|null>, "message" }` | Record expired: either still present past `expiresAt`, or deleted by the TTL store and found in the tombstone (`rose:v1:gone:<slug>`). |
| `404` | `{ "ok": false, "error": "not_found", "message" }` | Invalid slug, never existed, or tombstone expired (24 h after expiry). |
| `500` | `{ "ok": false, "error": "corrupt_record", "message" }` | Stored JSON is not usable. |
| `503` | `{ "ok": false, "error": "store_not_configured" \| "store_unavailable", "message" }` | Store problem. |

### `GET /s/:slug` — receiver page (HTML)

Renders the receiver client component. The fragment (`#k=<key>`) is never part of this request;
only the browser reads it. The page has `robots: noindex, nofollow`.

---

## TTL store layout

| Key | Value | TTL |
| --- | --- | --- |
| `rose:v1:share:<slug>` | `{"v":1,"iv":"…","ct":"…","createdAt":<ms>,"expiresAt":<ms>}` | `expiresAt - now` (`SET … PX … NX`). Redis deletes the record at expiry. |
| `rose:v1:gone:<slug>` | `<expiresAt>` (tombstone only) | remaining TTL + 24 h. Lets `GET` answer `410 Gone` after the record is gone. Overwritten if the slug is reused. |
| `rose:v1:rl:<ip>:<hourBucket>` | counter | 1 h (`INCR` then `EXPIRE 3600`). Create rate limit: 20/hour. |

Commands used: `SET key value PX ms NX`, `SET key value PX ms`, `GET`, `DEL`, `INCR`, `EXPIRE` —
sent as JSON arrays over Upstash's REST API (`POST <REST_URL>` with body `["GET","key"]`).

---

## Security and expiry notes

**Expiry is enforced by the server, not the browser.**
- The record's Redis TTL equals its lifetime (≤ 4 h). After that the ciphertext no longer exists in
  the store. `GET` also checks `Date.now() >= expiresAt` before answering, as a second guard.
- The API clamps every `ttlMinutes` to a hard maximum of 240. The UI offers only 30 / 60 / 240.
- After expiry the API answers `410` (for up to 24 h via the tombstone), then `404`. The receiver
  page shows "This rose has wilted." for `410`, "does not exist" for `404`.
- If the receiver keeps the page open past `expiresAt`, the page removes the rose and shows the
  expired view. This is a courtesy: content already decrypted and delivered to a browser cannot be
  taken back. Expiry limits access; it does not stop screenshots, recording or saving.
- `429` limits link creation to 20 per IP per hour. There is no rate limit on `GET /api/share/:slug`
  (slugs are meant to be shareable; content is ciphertext).

**Encryption in the browser (AES-256-GCM).**
- Payload: `{"v":1,"to":"<name>","note":"<note>"}` serialized as JSON and encrypted with a random
  256-bit key and a random 96-bit IV. The slug is bound as additional authenticated data
  (`rose:v1|<slug>`), so ciphertext copied to another slug fails to decrypt.
- The key is placed only in the URL fragment: `/s/<slug>#k=<base64url key>`. Browsers do not send
  fragments to the server, so the API and the TTL store never see the key. The IV is stored with
  the ciphertext (it is not secret).
- **Limits — no secret-free zero-knowledge guarantee.** The decryption code is served by this same
  website. Whoever controls the deployment (site owner, a compromised Vercel/GitHub account, a
  malicious change to the JS) can make the receiver's browser reveal the key or plaintext. The
  encryption protects the message from the TTL store provider (Upstash), from server logs and from
  someone who sees only the ciphertext; it does not protect against the app itself.
- Anyone with the full link **or the QR code** can open the rose until it expires, because the key
  travels in the fragment that is also inside the QR. Treat the link like the message. The fragment
  can also remain in browser history, screenshots, chat previews and browser extensions.
- Metadata is visible to the server: slug, ciphertext length, creation/expiry time, IP address (rate
  limit key, stored 1 hour under the `rl` key). The name and note are not visible.
- If the part after `#` is stripped (some chat apps do this), the receiver sees "This link is
  missing its key." and the message cannot be recovered.
- The app sets `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff` and a minimal
  `Permissions-Policy`. A full CSP is not set because Next.js uses inline bootstrap scripts; add one
  if your deployment needs it. `X-Frame-Options` is also left out on purpose so preview panels can
  embed the builder; add `X-Frame-Options: SAMEORIGIN` or a CSP `frame-ancestors` rule if your
  deployment does not need that.
- Encryption requires `crypto.subtle`, i.e. HTTPS or `localhost`. The receiver shows a clear
  message if WebCrypto is missing.

---

## How the recipient's name is integrated (without breaking the atlas)

- **Atlas stays 8 × 18 tiles (4096 × 2304 px), 512 × 128 px per cell.** The 143 phrases keep tiles
  `0…142` and exact order, so the featured English / French / Bengali lines and the 59 ↔ 132
  (Papiamentu ↔ English) swap behave as before. The recipient's name is painted into the unused
  **tile 143** with the same fit-to-cell logic (`drawPhrase` in `film.js`), including the same
  RTL direction test `/[\u0590-\u08ff]/`, so an Arabic or Hebrew name shapes and aligns correctly.
- **Shader reads the mapping as uniforms** (`garden.js`): `uMeta = (phraseCount, nameTile)` and
  `uFeatured = (english, swap, french, bengali)`. Every 17th cell (`mod(index,17.) < .5`) on the
  rose, stem, leaves and sepals shows the name tile instead of a phrase. The featured English cell
  on petal 21 is not overwritten. The pin-point glints (`marks` in `garden()`) use the same rule,
  so pre-focus sparkles also land on the name strokes.
- **Opening title:** `titles.js` keeps the four original lines and adds `for <Name>` in blush
  italic when `?name=` is present. The canvas `direction` is set per text so RTL names render
  correctly. Without a name, the original title is unchanged.
- **If `languages.js` has 144 entries**, there is no spare tile: the name still appears in the
  opening title, and the rose uses all 144 phrases. With fewer phrases, the name uses tile
  `languages.length`.
- Name limits: trimmed, whitespace collapsed, control characters removed, 40 characters maximum
  (`film.js`); the receiver also clamps decrypted values before use.

## Customizing the phrase list

`public/rose/languages.js` keeps the original `const languages = [[name, phrase], …]` shape.
`player.js` no longer compares against 143: it accepts any non-empty list up to the 144-tile atlas
capacity, with non-empty strings and distinct names and distinct phrases. `film.js` passes
`phraseCount` and looks up featured ids by name (`English`, `Papiamentu`, `French`, `Bengali`);
missing entries become `-1` and simply disable that highlight. The atlas has no room for more
than 144 tiles; for a longer list you would need a larger atlas (change the 8 × 18 sizes in
`film.js` and `garden.js`).

---

## Step-by-step changes from the original files

1. **`index.html` → `public/rose/index.html`**: moved under `public/`, same button/canvas/script
   order. Added `robots noindex`, a CSS fallback background, `onerror` on the poster image and
   `format("woff2")` hints. The page now reads `?name=` from its own URL when embedded as an iframe.
2. **`languages.js`**: copied unchanged (143 pairs, same order).
3. **`film.js`**:
   - extracted `drawPhrase(i, s)` from `lettering()`;
   - `lettering(name, nameTile)` paints the original 143 phrases, then the name into the spare
     tile (`languages.length`, normally 143);
   - `init()` reads `?name=`, sanitizes it (`NAME_MAX = 40`), sets `window.ROSE_NAME`, builds the
     `featured` index map by language name, and calls `garden(atlas, random, {phraseCount,
     nameTile, featured})`.
4. **`garden.js`**:
   - fragment shader: `143` → `uMeta.x`, the `59`/`132` swap → `uFeatured`, the `0`/`118`/`132`
     highlight ids → `uFeatured`, plus the name rule `mod(index,17.) < .5` → `uMeta.y`; new
     uniforms `uMeta`, `uFeatured` are set in `pass()`;
   - `garden(atlas, random, options)`: new `options`, the `marks` loop mirrors the swap, the name
     rule and `phraseCount` so glints match the shader tiles.
   - `pVert`/`pFrag`, geometry, camera path, colors and debug output are untouched.
5. **`titles.js`**: `words()` sets `c.direction` for RTL text; `intro()` draws the optional
   `for <ROSE_NAME>` line under the original four lines (same fade and lift).
6. **`sky.js`**: unchanged.
7. **`player.js`**: `validLanguages(list)` replaces the hardcoded 143 check (1…144 items, distinct
   non-empty names and phrases); added a `rose:restart` `postMessage` listener from the parent page
   (Replay button); all playback, reduced-motion and cover fallback logic is unchanged.
8. **New app files**: `lib/constants.js`, `lib/crypto-client.js`, `lib/store.js`,
   `app/api/share/route.js`, `app/api/share/[slug]/route.js`, `app/s/[slug]/page.js`,
   `app/page.js`, `app/layout.js`, `app/globals.css`, `app/icon.svg`, `components/Builder.jsx`,
   `components/Receiver.jsx`, `next.config.mjs`, `jsconfig.json`, `.env.example`.
9. **Assets**: `roman.woff2` and `italic.woff2` are the OFL Instrument Serif webfonts;
   `poster.jpg` was rendered once from the original `window.cover()` frame. `credits.txt`,
   `Instrument-LICENSE.txt` and `143-languages.txt` are verbatim copies.

---

## Credits and license

- Original artwork, script and title: **A Rose for You • 143 languages**. `public/rose/credits.txt`
  (language references and content notes) and `public/rose/143-languages.txt` are kept unchanged.
- **Instrument Serif** is included under the **SIL Open Font License 1.1**. The license text is in
  `public/rose/Instrument-LICENSE.txt` and must stay with the font files. The fonts are not renamed
  or modified.
- Phrase wording and register vary by community; the list was not reviewed by native speakers for
  every line. See `credits.txt` for the notes and sources.
- The original film stays silent and loops with tap / Space / Enter to pause and play, supports
  `prefers-reduced-motion` and shows the still cover if WebGL 2 is unavailable.
