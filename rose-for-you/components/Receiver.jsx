"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { NAME_MAX, NOTE_MAX } from "@/lib/constants";
import { cryptoAvailable, decryptRose, readKeyFromHash } from "@/lib/crypto-client";

function formatWhen(ms) {
  return new Date(ms).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function Receiver({ slug }) {
  const [state, setState] = useState({ phase: "loading" });
  const frameRef = useRef(null);

  const open = useCallback(async () => {
    setState({ phase: "loading" });

    // The key lives in the URL fragment and is never sent to the API.
    const key = readKeyFromHash(window.location.hash);
    if (!key) {
      setState({ phase: "missing-key" });
      return;
    }
    if (!cryptoAvailable()) {
      setState({ phase: "no-crypto" });
      return;
    }

    let res;
    let data = {};
    try {
      res = await fetch(`/api/share/${encodeURIComponent(slug)}`, { cache: "no-store" });
      data = await res.json().catch(() => ({}));
    } catch {
      setState({ phase: "error" });
      return;
    }

    const expiresAt = typeof data.expiresAt === "number" ? data.expiresAt : null;

    // Server-side expiry check comes first: 410 Gone means the TTL store or
    // the API rejected the link, whatever the local clock says.
    if (res.status === 410) {
      setState({ phase: "expired", expiresAt });
      return;
    }
    if (res.status === 404) {
      setState({ phase: "not-found" });
      return;
    }
    if (!res.ok || !data.ok) {
      setState({ phase: "error" });
      return;
    }

    try {
      const rose = await decryptRose({ slug, key, iv: data.iv, ct: data.ct });
      const to = rose.to.replace(/\s+/g, " ").trim().slice(0, NAME_MAX) || "you";
      const note = rose.note.trim().slice(0, NOTE_MAX);
      if (!expiresAt || Date.now() >= expiresAt) {
        setState({ phase: "expired", expiresAt });
        return;
      }
      setState({ phase: "ready", to, note, expiresAt });
    } catch {
      setState({ phase: "bad-key" });
    }
  }, [slug]);

  useEffect(() => {
    open();
  }, [open]);

  // If the fragment changes (for example the receiver pastes a corrected
  // link), load the message again.
  useEffect(() => {
    const onHash = () => open();
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [open]);

  // The API is authoritative about expiry. If the receiver keeps this page
  // open past the expiry moment, the rose is removed and the expired view
  // is shown. (Content already delivered cannot be taken back from memory.)
  useEffect(() => {
    if (state.phase !== "ready") return undefined;
    const remaining = state.expiresAt - Date.now();
    if (remaining <= 0) {
      setState({ phase: "expired", expiresAt: state.expiresAt });
      return undefined;
    }
    const timer = setTimeout(() => {
      setState({ phase: "expired", expiresAt: state.expiresAt });
    }, Math.min(remaining, 2147483647));
    return () => clearTimeout(timer);
  }, [state.phase, state.expiresAt]);

  function replay() {
    frameRef.current?.contentWindow?.postMessage(
      { type: "rose:restart" },
      window.location.origin,
    );
  }

  if (state.phase !== "ready") {
    return <Message state={state} onRetry={open} />;
  }

  return (
    <main className="receiver-wrap">
      <div className="stage stage-receiver">
        <iframe
          ref={frameRef}
          key={state.to}
          className="stage-frame"
          src={`/rose/index.html?name=${encodeURIComponent(state.to)}`}
          title={`A rose for ${state.to}`}
        />
      </div>

      <div className="receiver-caption">
        <p className="caption-to">For {state.to}</p>
        {state.note ? <p className="caption-note">{state.note}</p> : null}
        <div className="receiver-meta">
          <button type="button" className="btn btn-ghost btn-small" onClick={replay}>
            ↻ Replay
          </button>
          <span className="hint">Link expires {formatWhen(state.expiresAt)}</span>
        </div>
      </div>

      <footer className="site-foot site-foot-receiver">
        <a href="/rose/credits.txt" target="_blank" rel="noreferrer">
          Credits
        </a>
        <span aria-hidden="true"> · </span>
        <a href="/rose/Instrument-LICENSE.txt" target="_blank" rel="noreferrer">
          Font license (SIL OFL)
        </a>
      </footer>
    </main>
  );
}

const MESSAGES = {
  loading: {
    title: "Opening your rose…",
    text: "Checking the link and decrypting the message in your browser.",
  },
  "missing-key": {
    title: "This link is missing its key.",
    text: "The part after # in the link carries the decryption key. Browsers never send it to the server, so the rose cannot be opened without it. Ask the sender to send the full link again.",
  },
  "no-crypto": {
    title: "This browser cannot decrypt the message.",
    text: "Open the link in a current browser over HTTPS.",
  },
  "bad-key": {
    title: "This link cannot be opened.",
    text: "The key in this link does not match the encrypted message. Check that the whole link, including the part after #, was copied.",
  },
  expired: {
    title: "This rose has wilted.",
    text: "This link has expired and the message is gone. Ask the sender to make a new one.",
  },
  "not-found": {
    title: "This rose link does not exist.",
    text: "Check the address, or ask the sender for a new link.",
  },
  error: {
    title: "The rose could not be loaded.",
    text: "Check your connection and try again.",
  },
};

function Message({ state, onRetry }) {
  const { phase, expiresAt } = state;
  const copy = MESSAGES[phase] || {
    title: "Something went wrong.",
    text: "Try again in a moment.",
  };
  const text =
    phase === "expired" && expiresAt
      ? `This link expired on ${formatWhen(expiresAt)} and the message is gone. Ask the sender to make a new one.`
      : copy.text;

  return (
    <main
      className={"screen" + (phase === "expired" ? " screen-expired" : "")}
      aria-live="polite"
    >
      <div className="screen-card">
        <p className="eyebrow">
          A Rose for You <span aria-hidden="true">•</span> 143 languages
        </p>
        <h1 className="screen-title">{copy.title}</h1>
        <p className="lede">{text}</p>
        {phase === "loading" ? (
          <p className="screen-mark" aria-hidden="true">
            ✿
          </p>
        ) : null}
        {phase === "error" ? (
          <div className="actions actions-center">
            <button type="button" className="btn btn-primary" onClick={onRetry}>
              Try again
            </button>
          </div>
        ) : null}
        <p className="screen-foot">
          <a href="/">Send your own rose</a>
        </p>
      </div>
    </main>
  );
}
