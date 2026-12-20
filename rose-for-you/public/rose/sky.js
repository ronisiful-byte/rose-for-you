// Floating dust, diffraction spikes and luminous clouds.
// Low-frequency haze: 270 x 480 is enough (it is stretched on draw) and 4x faster to build.
const SW = 270,
  SH = 480;
const sky = layer(SW, SH);
function night() {
  const a = sky.createImageData(SW, SH);
  const n = Float32Array.from({ length: 65536 }, random);
  function noise(x, y) {
    const k = (Math.floor(x) & 255) + ((Math.floor(y) & 255) << 8);
    let dx = S(0, 1, x - Math.floor(x)),
      dy = S(0, 1, y - Math.floor(y));
    return mix(
      mix(n[k], n[(k + 1) & 65535], dx),
      mix(n[(k + 256) & 65535], n[(k + 257) & 65535], dx),
      dy,
    );
  }
  for (let y = 0; y < SH; y++)
    for (let x = 0; x < SW; x++) {
      let u = x / SW,
        v = y / SH,
        m = 0,
        p = u * 4 + 7,
        q = v * 5 - u * 3;
      for (let j = 0; j < 8; j++) {
        m += pow(0.59, j) * (noise(p, q) - 0.43);
        [p, q] = [1.87 * p + 0.88 * q + 2, 0.88 * p - 1.87 * q + 3];
      }
      const haze =
        pow(0.5 + 0.5 * sin(4.5 * v + 3.7 * u + 2.1 * m + 1), 4) * 0.62 +
        pow(0.5 + 0.5 * cos(7 * v - 4.2 * u + 2 * m), 6) * 0.4;
      let cloud = (0.33 + abs(m)) * haze,
        r = Math.exp(-((u - 0.5) ** 2 * 3 + (v - 0.5) ** 2 * 11)),
        grain = random() * 2;
      a.data.set(
        [
          6 + grain + cloud * (19 + 23 * v) + r * 21,
          3 + grain + cloud * 11 + r * 5,
          14 + grain + cloud * 40 + r * 16,
          255,
        ],
        (y * SW + x) * 4,
      );
    }
  sky.putImageData(a, 0, 0);
}
night();
const stars = Array.from({ length: 1700 }, (_, i) => [
  random() * 1320 - 660,
  random() * 2200 - 1100,
  random(),
  random() * 6.283,
  i % 6,
]);
function gleam(g, x, y, r, rot = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(r, r * 1.36);
  g.beginPath();
  g.moveTo(0, -1);
  for (let j = 0; j < 4; j++) {
    g.quadraticCurveTo(0.03, -0.036, 1, 0);
    g.rotate(PI / 2);
  }
  g.fill();
  g.restore();
}
function air(t) {
  let d = S(13, 21, t),
    shift = sin(t * 0.28) * 40;
  c.drawImage(sky.canvas, -55 + shift, -82 - t * 2, W + 110, H + 230);
  c.save();
  c.globalCompositeOperation = "lighter";
  const ns = Math.ceil(stars.length * density());
  for (let s = 0; s < ns; s++) {
    let [x0, y0, v, a, i] = stars[s];
    let k = 1 + v * (0.035 * t + 0.82 * d),
      x = 540 + x0 * k + 48 * sin(t * 0.21 + a),
      y = 960 + y0 * k - v * t * 10;
    if (x < 0 || x > W || y < 0 || y > H) continue;
    let flick = pow(0.5 + 0.5 * sin(a * 7 + t * (1 + v)), 4);
    c.fillStyle = [
      "#fff3ea",
      "#ffd9c7",
      "#ff9da2",
      "#aca1ff",
      "#ffe4ab",
      "#a8eeff",
    ][i];
    c.globalAlpha = (0.15 + 0.85 * flick) * (0.18 + 0.75 * v);
    if (v > 0.937) {
      gleam(c, x, y, (3 + flick * 14) * k * 0.83, 0.22 * sin(a + t * 0.51));
    } else {
      c.beginPath();
      c.arc(x, y, 0.62 + v * v * 2, 0, PI * 2);
      c.fill();
    }
  }
  c.restore();
}
// A moving trail of gold dust weaves around the stem.
const dots = Array.from({ length: 6400 }, () => [
  random(),
  random() + random() + random() - 1.5,
  random(),
  random(),
]);
function fairy(t, front) {
  const on = S(-0.4, 0.81, t) * (1 - S(8, 11.5, t));
  if (!on) return;
  c.save();
  c.globalCompositeOperation = "lighter";
  const nd = Math.ceil(dots.length * density());
  for (let d = 0; d < nd; d++) {
    let [v, u, k, b] = dots[d];
    let a = v * 12 - t * 1.5 + 1.2;
    if (sin(a) > 0 !== front) continue;
    let r =
      (265 + 152 * S(2, 9, t)) * (0.62 + 0.45 * sin(v * 3.13)) +
      u * (14 + b ** 4 * 145);
    let x = 540 + r * cos(a),
      y = 1770 - 1390 * v + (100 + 85 * v) * sin(a) + 28 * u;
    let strength =
      on *
      pow(sin(v * PI), 0.74) *
      (0.25 + 0.75 * pow(0.5 + 0.5 * cos(t * 3.6 + k * 110), 4)) *
      (front ? 0.92 : 0.62);
    c.globalAlpha = strength;
    c.fillStyle = k > 0.52 ? "#ffcd7f" : "#ff85ad";
    let size = 1 + b * 2;
    if (k > 0.994) gleam(c, x, y, 4 + 11 * strength, 0.15);
    else c.fillRect(x, y, size, size);
  }
  c.restore();
}
