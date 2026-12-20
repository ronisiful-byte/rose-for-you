# A Rose for You • 143 languages

A WebGL 2 rose that writes "I love you" in 143 languages, turned into a small Next.js app. You type a name and an optional note, preview the rose, and get a link and a QR code to send. The person who opens the link sees the rose with their name written into it.

There is no backend. The name, the note and the expiry time are encrypted in your browser and stored inside the link itself, so the app needs no database and no environment variables.

## How it works

1. **Personalize** (`/`, step 1). Recipient name (required, up to 40 characters), a short note (optional, up to 240 characters), and how long the link should stay valid: 30 minutes, 1 hour or 4 hours.
2. **Live preview** (`/`, step 2). The rose plays in a 9:16 stage, loaded from `/rose/index.html?name=<name>`.
3. **Share** (`/`, step 3). A link with a copy button, and a QR code with a PNG download.
4. **Receiver** (`/s/rose#k=…&i=…&c=…`). The page reads the fragment, decrypts it in the browser and plays the rose for the recipient.

## The link

```
https://<your-domain>/s/rose#k=<key>&i=<iv>&c=<ciphertext>
```

- `k`: a random 256-bit AES-GCM key, base64url.
- `i`: a random 96-bit IV.
- `c`: the encrypted JSON `{"v":1,"to":"<name>","note":"<note>","exp":<expiry in ms>}`.

Everything after the `#` stays in the browser. Browsers do not send it to the server, so the hosting provider never sees the name or the note. The route (`rose`) is bound into the encryption as additional authenticated data.

A link with a 240-character note is about 1,000 to 1,500 characters long. That fits in a QR code, but the code gets dense. Shorter notes give a code that is easier to scan.

### What the expiry does and does not do

The expiry time is stored inside the encrypted payload. When the receiver opens the link after that time, or keeps the page open past it, the page shows "This rose has wilted" instead of the rose.

This check runs in the receiver's browser. Someone who saved the link and edits the page code can skip it, and nothing can take back a rose that was already shown. Expiry is a courtesy for ordinary use, not a security guarantee. If you need links that die on the server, you need a database again (the earlier version of this project used Upstash Redis for that).

Other limits:

- Anyone who has the full link or the QR code can open the rose. Send it privately.
- Some chat apps cut the part after `#`. The receiver then sees "This link is missing its key", and the message cannot be recovered. Send the full link, or use the QR code.
- Encryption needs `crypto.subtle`, which exists only on HTTPS or `localhost`.
- The page that decrypts is served by your own deployment, so whoever controls the deployment could change it to read messages. The encryption protects the link in transit and in chat history, not against the site owner.

## Run locally

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # must pass before you deploy
```

## Deploy to Vercel

1. Push the project to GitHub. If the Next.js app sits in a subfolder, set that folder as the **Root Directory** in the Vercel project settings.
2. Import the repository in Vercel. The framework is detected as Next.js and nothing else needs to be configured.
3. Deploy. The free `*.vercel.app` domain works. Links are built from the domain you open the builder on, so after you add a custom domain, open the builder there and create the link again.

## Performance

The film draws 1080 × 1920 coordinates every frame, but the canvases do not always use that many pixels.

- The render size starts at what the screen can show (at most 2 device pixels per CSS pixel, never below half size). `setQuality` in `film.js` applies it to both the 2D canvas and the WebGL canvas.
- `player.js` measures frame times. If frames average slower than about 40 fps, it lowers the render size step by step. If it is still slow at the minimum, it holds a steady 30 fps.
- The glow is built by blurring two small layers (360 × 640 and 180 × 320) instead of blurring the full-size canvas. This is the biggest single saving.
- Star and dust counts scale with the render size. The star shadows were removed.
- WebGL runs without MSAA and without a preserved drawing buffer.
- The background haze is generated at 270 × 480 and stretched, which shortens the freeze at load.

Quality never goes back up during a session, to avoid flicker between sizes.

## File tree

```
app/
  layout.js            Root layout and metadata
  globals.css          All UI styles
  icon.svg             Favicon
  page.js              Builder entry
  s/[slug]/page.js     Receiver entry (noindex)
components/
  Builder.jsx          Steps 1 to 3: form, preview, encryption, link, QR
  Receiver.jsx         Reads the link, decrypts, plays the rose, expired and error screens
lib/
  constants.js         Name and note limits, expiry options
  crypto-client.js     AES-256-GCM in the browser, reading the link fragment
public/rose/
  index.html           The film page, used as the iframe stage (reads ?name=)
  languages.js         143 [language, phrase] pairs
  garden.js            WebGL 2 rose and its shaders
  film.js              Text atlas, glow, render size
  sky.js               Starfield, clouds, fairy lights
  titles.js            Opening title and the "for <name>" line
  player.js            Playback, pause, replay, adaptive quality
  roman.woff2, italic.woff2   Instrument Serif (SIL OFL 1.1)
  poster.jpg           Cover image shown while the film loads
  credits.txt, Instrument-LICENSE.txt, 143-languages.txt
```

## How the name gets into the rose

The text atlas is 8 × 18 tiles (4096 × 2304 px). The 143 phrases use tiles 0 to 142, in their original order. The recipient's name is painted into the unused tile 143, with the same fit-to-cell logic and the same right-to-left detection, so an Arabic or Hebrew name is shaped correctly.

The shader reads the tile numbers from uniforms. Every 17th cell on the rose, stem, leaves and sepals shows the name instead of a phrase, and the small glints follow the same rule. The name also appears under the opening title as "for <name>".

If `languages.js` has 144 entries there is no spare tile. The name then appears only in the title. With fewer phrases the name takes the tile after the last phrase.

## Changing the phrase list

`public/rose/languages.js` keeps the shape `const languages = [[name, phrase], …]`. `player.js` accepts 1 to 144 entries with distinct, non-empty names and phrases. The highlighted lines are found by language name (`English`, `Papiamentu`, `French`, `Bengali`). A missing name simply turns that highlight off. A longer list needs a larger atlas: change the 8 × 18 sizes in `film.js` and `garden.js`.

## Credits and license

- Original artwork, script and title: **A Rose for You • 143 languages**. `public/rose/credits.txt` has the language references and content notes. `143-languages.txt` is kept unchanged.
- **Instrument Serif** is included under the **SIL Open Font License 1.1**. The license text in `public/rose/Instrument-LICENSE.txt` must stay with the font files. The fonts are not renamed or modified.
- The phrase list was not reviewed by native speakers for every line. See `credits.txt` for notes and sources.
