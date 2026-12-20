const W = 1080,
  H = 1920,
  L = 28,
  MAX_TILES = 8 * 18, // atlas capacity: 8 columns x 18 rows
  NAME_MAX = 40,
  canvas = document.querySelector("canvas"),
  c = canvas.getContext("2d", { alpha: false });
// Drawing code keeps 1080 x 1920 coordinates. Q only shrinks the backing store of
// both canvases; player.js lowers it when frames run slow.
let Q = 1;
const density = () => 0.4 + 0.6 * Q;
function setQuality(q) {
  Q = Math.min(1, Math.max(0.5, q));
  canvas.width = Math.round(W * Q);
  canvas.height = Math.round(H * Q);
  if (window.flower) window.flower.resize(Q);
}
let seed = 143;
const random = () =>
  (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
function layer(w = W, h = H) {
  const a = document.createElement("canvas");
  a.width = w;
  a.height = h;
  return a.getContext("2d");
}
const clamp = (x) => Math.min(1, Math.max(0, x)),
  S = (a, b, t) => {
    let x = clamp((t - a) / (b - a));
    return x * x * (3 - 2 * x);
  },
  mix = (a, b, t) => a + (b - a) * t;
const { PI, sin, cos, abs, pow } = Math;
const atlas = layer(8 * 512, 18 * 128);
// Draw one line into one 512 x 128 atlas cell. The cell index is the phrase
// index. Tiles 0..142 keep their original positions; the recipient's name is
// painted in the unused tile 143, so every atlas UV and the RTL text shaping
// of the existing phrases stay exactly as they were.
function drawPhrase(i, s) {
  let x = (i % 8) * 512 + 256,
    y = Math.floor(i / 8) * 128 + 64;
  atlas.font = "58px Georgia, serif";
  atlas.textAlign = "center";
  atlas.direction = /[\u0590-\u08ff]/.test(s) ? "rtl" : "ltr";
  let m = atlas.measureText(s);
  let size = Math.min(
    85,
    (58 * 468) / m.width,
    (58 * 102) / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent),
  );
  atlas.font = size + "px Georgia, serif";
  m = atlas.measureText(s);
  atlas.fillStyle = "white";
  atlas.fillText(
    s,
    x,
    y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2,
  );
}
function lettering(name, nameTile) {
  languages.forEach(([, s], i) => drawPhrase(i, s));
  if (name && nameTile >= 0) drawPhrase(nameTile, name);
}
const halo = layer(540, 960),
  soft = layer(360, 640),
  small = layer(180, 320);
// Blur the small layers, not the full 1080 x 1920 canvas: same glow, a fraction of the cost.
soft.filter = "blur(1.5px)";
small.filter = "blur(5px)";
function glow(img) {
  c.save();
  c.drawImage(img, 0, 0, W, H);
  halo.clearRect(0, 0, 540, 960);
  halo.drawImage(img, 0, 0, 540, 960);
  soft.clearRect(0, 0, 360, 640);
  soft.drawImage(halo.canvas, 0, 0, 360, 640);
  small.clearRect(0, 0, 180, 320);
  small.drawImage(halo.canvas, 0, 0, 180, 320);
  c.globalCompositeOperation = "lighter";
  c.globalAlpha = 0.48;
  c.drawImage(soft.canvas, 0, 0, W, H);
  c.globalAlpha = 0.44;
  c.drawImage(small.canvas, 0, 0, W, H);
  c.restore();
}
async function init() {
  await Promise.all(
    ["100px Instrument", "italic 100px Instrument"].map((f) =>
      document.fonts.load(f),
    ),
  );
  // The recipient's name arrives as ?name=... in the page URL. Control
  // characters are removed and the length is capped so the atlas cell and the
  // title line stay readable.
  const raw = new URLSearchParams(location.search).get("name") || "";
  const recipient = raw
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, NAME_MAX);
  window.ROSE_NAME = recipient;
  const nameTile =
    recipient && languages.length < MAX_TILES ? languages.length : -1;
  lettering(recipient, nameTile);
  // Featured lines keep their meaning for the default list and degrade safely
  // when the list is customized: a missing name becomes -1 and is ignored.
  const featured = {
    english: languages.findIndex(([n]) => n === "English"),
    swap: languages.findIndex(([n]) => n === "Papiamentu"),
    french: languages.findIndex(([n]) => n === "French"),
    bengali: languages.findIndex(([n]) => n === "Bengali"),
  };
  // Start at the size the screen can actually show (at most 2 device pixels per CSS pixel).
  setQuality((innerWidth * Math.min(devicePixelRatio || 1, 2)) / W);
  let flower = (window.flower = garden(atlas.canvas, random, {
    quality: Q,
    phraseCount: languages.length,
    nameTile,
    featured,
  }));
  const paint = (t) => {
    c.setTransform(Q, 0, 0, Q, 0, 0);
    air(t);
    fairy(t, false);
    glow(flower(t));
    fairy(t, true);
    titles(t);
  };
  window.frame = paint;
  window.cover = () => {
    c.setTransform(Q, 0, 0, Q, 0, 0);
    air(3);
    c.save();
    c.translate(540, 1120);
    c.scale(1.03, 1.03);
    c.translate(-540, -960);
    glow(flower(9.12));
    c.restore();
    c.save();
    c.translate(0, 170);
    intro(0.9);
    c.restore();
  };
  window.draw = (t) => {
    frame(t);
    return canvas.toDataURL("image/jpeg", 0.97).split(",")[1];
  };
}
