"use client";

import { useEffect, useRef, useState } from "react";
import { NAME_MAX, NOTE_MAX, TTL_OPTIONS, slugError } from "@/lib/constants";
import { cryptoAvailable, encryptRose } from "@/lib/crypto-client";

const STEPS = [
  { id: 1, label: "Personalize" },
  { id: 2, label: "Live preview" },
  { id: 3, label: "Share & customize" },
];

function formatExpiry(ms) {
  return new Date(ms).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function ttlLabel(minutes) {
  const option = TTL_OPTIONS.find((item) => item.minutes === minutes);
  return option ? option.label : `${minutes} minutes`;
}

export default function Builder() {
  const [step, setStep] = useState(1);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [ttl, setTtl] = useState(60);
  const [previewName, setPreviewName] = useState("");
  const [formError, setFormError] = useState("");
  const [slug, setSlug] = useState("imadethisforyou");
  const [origin, setOrigin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [share, setShare] = useState(null);
  const [copied, setCopied] = useState(false);
  const qrRef = useRef(null);
  const linkRef = useRef(null);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  // Draw the QR code whenever a new link is ready.
  useEffect(() => {
    if (!share || !qrRef.current) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const QRCode = (await import("qrcode")).default;
        if (cancelled || !qrRef.current) return;
        await QRCode.toCanvas(qrRef.current, share.link, {
          errorCorrectionLevel: "M",
          margin: 2,
          width: 1024,
          color: { dark: "#150a1d", light: "#fff4e5" },
        });
        // qrcode writes inline style width/height = 1024px; the display size
        // comes from the .qr CSS class so the PNG stays sharp but fits.
        if (!cancelled && qrRef.current) {
          qrRef.current.style.width = "172px";
          qrRef.current.style.height = "172px";
        }
      } catch {
        // The QR stays empty; the link can still be copied.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [share]);

  const cleanName = name.replace(/\s+/g, " ").trim();
  const cleanNote = note.trim();

  function goPreview(event) {
    event.preventDefault();
    if (!cleanName) {
      setFormError("Enter the recipient’s name first.");
      return;
    }
    if (cleanName.length > NAME_MAX) {
      setFormError(`Keep the name to ${NAME_MAX} characters or fewer.`);
      return;
    }
    if (cleanNote.length > NOTE_MAX) {
      setFormError(`Keep the note to ${NOTE_MAX} characters or fewer.`);
      return;
    }
    setFormError("");
    setPreviewName(cleanName);
    setShare(null);
    setError("");
    setStep(2);
  }

  async function createShare(event) {
    event.preventDefault();
    setError("");
    const problem = slugError(slug);
    if (problem) {
      setError(problem);
      return;
    }
    if (!cryptoAvailable()) {
      setError(
        "This browser cannot encrypt because the Web Crypto API is not available. Open the site over HTTPS.",
      );
      return;
    }
    setBusy(true);
    try {
      // Encrypt in the browser. The key is kept here and only added to the
      // link fragment; the API receives the IV and ciphertext alone.
      const sealed = await encryptRose({ slug, to: cleanName, note: cleanNote });
      const res = await fetch("/api/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug,
          iv: sealed.iv,
          ct: sealed.ct,
          ttlMinutes: ttl,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setError(data.message || "The link could not be created. Try again.");
        return;
      }
      setShare({
        slug: data.slug,
        link: `${window.location.origin}/s/${data.slug}#k=${sealed.key}`,
        expiresAt: data.expiresAt,
        expiresLabel: formatExpiry(data.expiresAt),
        ttlMinutes: data.ttlMinutes,
      });
    } catch {
      setError("The link could not be created. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    if (!share) return;
    let ok = false;
    try {
      await navigator.clipboard.writeText(share.link);
      ok = true;
    } catch {
      ok = false;
    }
    if (!ok && linkRef.current) {
      linkRef.current.focus();
      linkRef.current.select();
      try {
        ok = document.execCommand("copy");
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopied(true);
      setError("");
      setTimeout(() => setCopied(false), 1800);
    } else {
      setError("Copy is blocked by this browser. Select the link and copy it by hand.");
    }
  }

  function downloadQr() {
    const canvas = qrRef.current;
    if (!canvas || !share) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `rose-${share.slug}-qr.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, "image/png");
  }

  function editSlug(value) {
    setSlug(value.toLowerCase());
    setError("");
    if (share) setShare(null);
  }

  function resetAll() {
    setShare(null);
    setSlug("imadethisforyou");
    setName("");
    setNote("");
    setTtl(60);
    setPreviewName("");
    setError("");
    setFormError("");
    setCopied(false);
    setStep(1);
  }

  return (
    <div className="shell">
      <header className="site-head">
        <p className="eyebrow">
          A Rose for You <span aria-hidden="true">•</span> 143 languages
        </p>
        <h1>
          A rose, made <em>for someone</em>.
        </h1>
        <p className="lede">
          Add a name and a short note. Preview the WebGL rose. Get a private link that expires on its
          own.
        </p>
      </header>

      <ol className="stepper" aria-label="Steps">
        {STEPS.map((item) => (
          <li
            key={item.id}
            className={item.id === step ? "is-current" : item.id < step ? "is-done" : ""}
            aria-current={item.id === step ? "step" : undefined}
          >
            <span className="stepper-num">{item.id}</span>
            {item.label}
          </li>
        ))}
      </ol>

      {step === 1 ? (
        <form className="panel form-panel" onSubmit={goPreview} noValidate>
          <div className="field">
            <label htmlFor="recipient">Recipient’s name</label>
            <input
              id="recipient"
              name="recipient"
              type="text"
              autoComplete="off"
              maxLength={NAME_MAX}
              placeholder="Nadia"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setFormError("");
              }}
              required
            />
            <p className="hint">
              The name joins the opening title and every 17th line of the rose, next to the 143
              phrases.
            </p>
          </div>

          <div className="field">
            <label htmlFor="note">
              Short note <span className="optional">(optional)</span>
            </label>
            <textarea
              id="note"
              name="note"
              rows={3}
              maxLength={NOTE_MAX}
              placeholder="Thinking of you today."
              value={note}
              onChange={(event) => {
                setNote(event.target.value);
                setFormError("");
              }}
            />
            <p className="hint counter">
              {note.length} / {NOTE_MAX}
            </p>
          </div>

          <fieldset className="field">
            <legend>Link expires after</legend>
            <div className="choices">
              {TTL_OPTIONS.map((option) => (
                <label
                  key={option.minutes}
                  className={"choice" + (ttl === option.minutes ? " is-active" : "")}
                >
                  <input
                    type="radio"
                    name="ttl"
                    value={option.minutes}
                    checked={ttl === option.minutes}
                    onChange={() => setTtl(option.minutes)}
                  />
                  <span className="choice-title">{option.label}</span>
                </label>
              ))}
            </div>
            <p className="hint">
              The server enforces a hard maximum of 4 hours. After that the link answers “expired” and
              the stored data is deleted.
            </p>
          </fieldset>

          {formError ? (
            <p className="error" role="alert">
              {formError}
            </p>
          ) : null}

          <div className="actions">
            <button type="submit" className="btn btn-primary">
              Preview the rose →
            </button>
          </div>
        </form>
      ) : null}

      {step === 2 ? (
        <section className="preview-grid" aria-label="Live preview">
          <div className="stage">
            <iframe
              key={previewName}
              className="stage-frame"
              src={`/rose/index.html?name=${encodeURIComponent(previewName)}`}
              title={`Rose preview for ${previewName}`}
            />
          </div>

          <div className="preview-info">
            <div className="panel">
              <p className="eyebrow eyebrow-small">Live preview</p>
              <p className="caption-to">For {previewName}</p>
              {cleanNote ? <p className="caption-note">{cleanNote}</p> : null}
              <p className="hint">
                “{previewName}” is drawn into the spare atlas cell, so the 143 original phrases, their
                right-to-left shaping and all UV mapping stay untouched. The name then appears in the
                opening title and on the petals as one of the glowing lines. Tap the rose to pause or
                play; it runs for 28 seconds and loops.
              </p>
              <p className="hint">
                Link expiry: <strong>{ttlLabel(ttl)}</strong>
              </p>
            </div>
            <div className="actions actions-split">
              <button type="button" className="btn btn-ghost" onClick={() => setStep(1)}>
                ← Edit details
              </button>
              <button type="button" className="btn btn-primary" onClick={() => setStep(3)}>
                Continue to share →
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {step === 3 ? (
        <section aria-label="Share and customize">
          {!share ? (
            <form className="panel form-panel" onSubmit={createShare} noValidate>
              <h2>Share your rose</h2>
              <p className="hint">
                For <strong>{previewName}</strong>
                {cleanNote ? " with a short note" : " without a note"} · expires after{" "}
                <strong>{ttlLabel(ttl)}</strong>
              </p>

              <div className="field">
                <label htmlFor="slug">Custom short link</label>
                <div className="slug-row">
                  <span className="slug-prefix">{origin}/s/</span>
                  <input
                    id="slug"
                    name="slug"
                    type="text"
                    value={slug}
                    onChange={(event) => editSlug(event.target.value)}
                    maxLength={32}
                    spellCheck={false}
                    autoCapitalize="none"
                    autoCorrect="off"
                    placeholder="imadethisforyou"
                  />
                </div>
                <p className="hint">
                  3–32 characters: lowercase letters, numbers and hyphens. If the slug is taken, pick
                  another one.
                </p>
              </div>

              <div className="note-box">
                <h3>Why is the link on this domain?</h3>
                <p>
                  A link can only use a domain that already points to this app: the free{" "}
                  <code>*.vercel.app</code> domain, or a domain you connect to the project in Vercel.
                  A web page cannot register a new <code>.com</code> name at the moment you click. To
                  use your own domain, add it in Vercel under Project → Settings → Domains, point its
                  DNS records to Vercel, then open this page from that domain and create the link
                  again.
                </p>
              </div>

              {error ? (
                <p className="error" role="alert">
                  {error}
                </p>
              ) : null}

              <div className="actions actions-split">
                <button type="button" className="btn btn-ghost" onClick={() => setStep(2)}>
                  ← Back to preview
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? "Encrypting…" : "Create encrypted link"}
                </button>
              </div>
            </form>
          ) : (
            <div className="panel share-result">
              <p className="eyebrow eyebrow-small">Ready to send</p>
              <h2>Your rose link is ready</h2>
              <p className="hint">
                Expires {share.expiresLabel} ({ttlLabel(share.ttlMinutes)}). Anyone with the full link
                can open the rose until then.
              </p>

              <div className="link-row">
                <input
                  ref={linkRef}
                  className="link-input"
                  readOnly
                  value={share.link}
                  aria-label="Shareable link"
                  onFocus={(event) => event.target.select()}
                />
                <button type="button" className="btn btn-primary" onClick={copyLink}>
                  {copied ? "Copied ✓" : "Copy link"}
                </button>
              </div>

              <div className="qr-block">
                <canvas ref={qrRef} className="qr" aria-label={`QR code for the link to ${share.slug}`} />
                <div className="qr-side">
                  <p>
                    The QR code holds the same link, including the decryption key. Scan it, or download
                    it as a PNG to print or attach.
                  </p>
                  <button type="button" className="btn btn-secondary" onClick={downloadQr}>
                    Download QR PNG
                  </button>
                </div>
              </div>

              {error ? (
                <p className="error" role="alert">
                  {error}
                </p>
              ) : null}
            </div>
          )}

          <SecurityNote />

          <div className="actions actions-split">
            {share ? (
              <>
                <button type="button" className="btn btn-ghost" onClick={resetAll}>
                  Start a new rose
                </button>
                <a className="btn btn-secondary" href={share.link} target="_blank" rel="noreferrer">
                  Open receiver view ↗
                </a>
              </>
            ) : null}
          </div>
        </section>
      ) : null}

      <footer className="site-foot">
        Original artwork: A Rose for You • 143 languages ·{" "}
        <a href="/rose/credits.txt" target="_blank" rel="noreferrer">
          Credits
        </a>{" "}
        ·{" "}
        <a href="/rose/Instrument-LICENSE.txt" target="_blank" rel="noreferrer">
          Instrument Serif license (SIL OFL)
        </a>
      </footer>
    </div>
  );
}

function SecurityNote() {
  return (
    <aside className="note-box note-security">
      <h3>How the encryption works — and its limits</h3>
      <ul>
        <li>
          Your name and note are encrypted in this browser with AES-256-GCM before upload. The server
          stores only ciphertext and the IV.
        </li>
        <li>
          The decryption key is placed after the <code>#</code> in the link. Browsers do not send that
          part to the server, so only the link holder has the key.
        </li>
        <li>
          <strong>Limit:</strong> the page that decrypts is served by this website. The site owner, or
          anyone who can change the deployed code, could read the note. This is not a secret-free
          zero-knowledge guarantee.
        </li>
        <li>
          The server still sees the slug, the ciphertext size and the expiry time. Anyone who gets the
          full link or QR code can open the rose until it expires, so share it privately.
        </li>
      </ul>
    </aside>
  );
}
