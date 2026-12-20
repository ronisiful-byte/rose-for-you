// Silent playback for the website. The artwork is a single keyboard-accessible button.
const button = document.querySelector("button");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
// The atlas holds 8 x 18 = 144 tiles. With the default 143 phrases, tile 143
// is free for the recipient's name. A customized list may hold up to 144.
const MAX_PHRASES = 144;
let playing = !motion.matches;
let elapsed = 0, previous = null, request = 0;
// Keep playback smooth on weak phones: if frames average slower than ~40 fps, drop the
// render size step by step; if it is still slow at the minimum, hold a steady 30 fps.
let capped = false, windowMs = 0, windowFrames = 0;
function adapt(dt) {
  if (!dt || dt > 100) return;
  windowMs += dt;
  if (++windowFrames < 30) return;
  const average = windowMs / windowFrames;
  windowMs = windowFrames = 0;
  if (average <= 24 || capped) return;
  if (Q > 0.5) setQuality(Q - 0.15);
  else capped = true;
}
function tick(now) {
  const dt = previous === null ? 0 : now - previous;
  if (capped && dt && dt < 30) {
    request = requestAnimationFrame(tick);
    return;
  }
  if (previous !== null) elapsed = (elapsed + Math.min(dt, 100) / 1000) % L;
  previous = now;
  adapt(dt);
  frame(elapsed);
  request = requestAnimationFrame(tick);
}
function update() {
  cancelAnimationFrame(request);
  previous = null;
  button.setAttribute("aria-label", (playing ? "Pause" : "Play") + " A Rose for You");
  button.title = playing ? "Pause" : "Play";
  if (playing && !document.hidden) request = requestAnimationFrame(tick);
}
// Validation is based on the list itself, not a fixed count of 143. A customized
// languages.js works as long as names and phrases are non-empty and distinct.
function validLanguages(list) {
  if (!Array.isArray(list)) return false;
  const count = list.length;
  if (count < 1 || count > MAX_PHRASES) return false;
  const complete = list.every(
    (row) =>
      Array.isArray(row) &&
      typeof row[0] === "string" &&
      typeof row[1] === "string" &&
      row[0].trim() !== "" &&
      row[1].trim() !== "",
  );
  if (!complete) return false;
  return [0, 1].every((i) => new Set(list.map((row) => row[i])).size === count);
}
// The host page (the Live Preview or the receiver page) can replay the film.
window.addEventListener("message", (event) => {
  if (event.source !== window.parent || !event.data || event.data.type !== "rose:restart") return;
  if (!window.frame || !window.cover) return;
  elapsed = 0;
  previous = null;
  if (!playing) {
    playing = true;
    update();
  }
});
window.addEventListener("load", async () => {
  try {
    if (!validLanguages(languages)) {
      throw Error("Expected distinct, non-empty languages and phrases (1 to " + MAX_PHRASES + ")");
    }
    await init();
    if (playing) frame(0);
    else cover();
    canvas.hidden = false;
    button.disabled = false;
    button.onclick = () => { playing = !playing; update(); };
    motion.addEventListener("change", () => { playing = !motion.matches; update(); });
    document.addEventListener("visibilitychange", update);
    update();
  } catch (error) {
    console.warn("Showing the still cover.", error);
  }
});
