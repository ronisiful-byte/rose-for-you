"use client";

import { useEffect, useRef, useState } from "react";
import { NAME_MAX, NOTE_MAX, TTL_OPTIONS } from "@/lib/constants";
import { cryptoAvailable, encryptRose } from "@/lib/crypto-client";

const STEPS = [
  { id: 1, label: "Personalize" },
  { id: 2, label: "Live preview" },
  { id: 3, label: "Share" },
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

// Random short link such as "k3f9x2ab7q" (fits the slug rules in lib/constants.js).
function randomSlug() {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export default function Builder() {
  const [step, setStep] = useState(1);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [ttl, setTtl] = useState(60);
  const [previewName, setPreviewName] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [share, setShare] = useState(null);
  const [copied, setCopied] = useState(false);
  const qrRef = useRef(null);
  const linkRef = useRef(null);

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
  }, [share, step]);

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

  // Called from the preview step: encrypt, store, then show the link and QR code.
  async function goShare() {
    if (share) {
      setStep(3);
      return;
    }
    setError("");
    if (!cryptoAvailable()) {
      setError(
        "This browser cannot encrypt because the Web Crypto API is not available. Open the site over HTTPS.",
      );
      return;
    }
    setBusy(true);
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const slug = randomSlug();
        // The key stays here and goes only into the link fragment; the API gets the IV and ciphertext.
        const sealed = await encryptRose({
          slug,
          to: cleanName,
          note: cleanNote,
        });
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
        if (res.status === 409) continue; // slug already taken, try another
        if (!res.ok || !data.ok) {
          setError(data.message || "The link could not be created. Try again.");
          return;
        }
        setShare({
          slug: data.slug,
          link: `${window.location.origin}/s/${data.slug}#k=${sealed.key}`,
          expiresLabel: formatExpiry(data.expiresAt),
        });
        setStep(3);
        return;
      }
      setError("The link could not be created. Try again.");
    } catch {
      setError(
        "The link could not be created. Check your connection and try again.",
      );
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
      setError(
        "Copy is blocked by this browser. Select the link and copy it by hand.",
      );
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

  function resetAll() {
    setShare(null);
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
      {step === 1 ? (
        <header className="site-head">
          <p className="eyebrow">
            A Rose for You <span aria-hidden="true">•</span> 143 languages
          </p>
          <h1>
            A rose, made <em>for someone</em>.
          </h1>
          <p className="lede">
            Add a name and a short note. Preview the WebGL rose. Get a private
            link that expires on its own.
          </p>
        </header>
      ) : null}

      <ol className="stepper" aria-label="Steps">
        {STEPS.map((item) => (
          <li
            key={item.id}
            className={
              item.id === step ? "is-current" : item.id < step ? "is-done" : ""
            }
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
              The name joins the opening title and every 17th line of the rose,
              next to the 143 phrases.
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
                  className={
                    "choice" + (ttl === option.minutes ? " is-active" : "")
                  }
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
              The server enforces a hard maximum of 4 hours. After that the link
              answers “expired” and the stored data is deleted.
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
                The name appears in the opening title and on the petals. Tap the
                rose to pause or play. It runs for 28 seconds and loops.
              </p>
              <p className="hint">
                Link expiry: <strong>{ttlLabel(ttl)}</strong>
              </p>
            </div>
            {error ? (
              <p className="error" role="alert">
                {error}
              </p>
            ) : null}
            <div className="actions actions-split">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setStep(1)}
              >
                ← Edit details
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={goShare}
                disabled={busy}
              >
                {busy ? "Creating link…" : "Continue to share →"}
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {step === 3 && share ? (
        <section className="panel share-result" aria-label="Share">
          <h2>Your rose link</h2>

          <div className="link-row">
            <input
              ref={linkRef}
              className="link-input"
              readOnly
              value={share.link}
              aria-label="Shareable link"
              onFocus={(event) => event.target.select()}
            />
            <button
              type="button"
              className="btn btn-primary"
              onClick={copyLink}
            >
              {copied ? "Copied ✓" : "Copy link"}
            </button>
          </div>

          <div className="qr-block">
            <canvas
              ref={qrRef}
              className="qr"
              aria-label="QR code for the link"
            />
            <button
              type="button"
              className="btn btn-secondary"
              onClick={downloadQr}
            >
              Download QR
            </button>
          </div>

          <p className="hint">Expires {share.expiresLabel}</p>

          {error ? (
            <p className="error" role="alert">
              {error}
            </p>
          ) : null}

          <div className="actions">
            <button type="button" className="btn btn-ghost" onClick={resetAll}>
              Make another rose
            </button>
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
