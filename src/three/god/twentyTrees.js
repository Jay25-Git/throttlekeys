// Twenty Trees - a procedural tree kit for three.js, vendored.
//
// Not written here: this is the library's own bundle, taken unchanged from
// the page it ships as, with the demo at the bottom removed and its three
// entry points exported. It grows a real tree per species and seed - trunk,
// branches, leaf sprays, bark and all - and animates the whole crown in the
// vertex shader, which is why it only appears at God level.
//
// It is imported dynamically, so none of it is downloaded, parsed or run
// unless somebody actually picks that setting. See ./index.js.
//
// Credited on the credits page.


var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// src/util.js
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = a + 1831565813 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function vnoise(x, y, px = 256, py = 256) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const m = (a, n) => (a % n + n) % n, x0 = m(xi, px), x1 = m(xi + 1, px), y0 = m(yi, py), y1 = m(yi + 1, py);
  return lerp(lerp(h2(x0, y0), h2(x1, y0), u), lerp(h2(x0, y1), h2(x1, y1), u), v);
}
function fbm(x, y, px, py, o = 4) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < o; i++) {
    s += a * vnoise(x + i * 17, y + i * 31, px, py);
    n += a;
    a *= 0.5;
    x *= 2;
    y *= 2;
    px *= 2;
    py *= 2;
  }
  return s / n;
}
function cell(x, y, px, py, out) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let a = 9, b = 9;
  const m = (q, n) => (q % n + n) % n;
  for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
    const cx = m(xi + i, px), cy = m(yi + j, py);
    const dx = xi + i + h2(cx, cy) - x, dy = yi + j + h2(cx + 91, cy + 57) - y, d = dx * dx + dy * dy;
    if (d < a) {
      b = a;
      a = d;
    } else if (d < b) b = d;
  }
  out[0] = Math.sqrt(a);
  out[1] = Math.sqrt(b);
  return out;
}
var clamp, lerp, smooth, P, h2, hex;
var init_util = __esm({
  "src/util.js"() {
    clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
    lerp = (a, b, t) => a + (b - a) * t;
    smooth = (a, b, x) => {
      const t = clamp((x - a) / (b - a));
      return t * t * (3 - 2 * t);
    };
    P = new Uint8Array(65536);
    {
      const r = rng(99);
      for (let i = 0; i < 65536; i++) P[i] = r() * 256;
    }
    h2 = (x, y) => P[(x & 255) + (y & 255) * 256] / 255;
    hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  }
});

// src/species.js
var dome, cone, egg, SPECIES;
var init_species = __esm({
  "src/species.js"() {
    init_util();
    dome = (g) => 0.55 + 0.6 * Math.sin(Math.PI * Math.pow(g * 0.92 + 0.04, 0.8));
    cone = (g) => Math.max(0.05, 1 - g * 0.96);
    egg = (g) => 0.45 + 0.65 * Math.sin(Math.PI * Math.min(1, g * 0.8 + 0.18));
    SPECIES = [
      {
        id: "oak",
        x: -27,
        z: -22,
        seed: 4,
        bark: ["furrow", "#8d8274", "#3a322a"],
        leaf: "oak",
        pal: { base: "#54762c", dark: "#33531c", vein: "#a3b465", alt: "#8a8a34", turn: 0.35, stem: "#7d7a45" },
        flex: 0.7,
        flut: 0.7,
        flare: 0.8,
        barkU: 1.5,
        levels: [{ len: 11.5, r: 0.82, gn: 6, taper: 0.35, segs: 16 }, { n: 16, from: 0.3, to: 1, ang: [80, 24], len: 0.72, shape: dome, gn: 17, trop: 0.05, rr: 0.66, segs: 13, taper: 0.16 }, { n: 10, from: 0.18, ang: [62, 38], len: 0.46, gn: 20, trop: 0.05, rr: 0.6, segs: 7, ref: 8, shape: (g) => 1 - 0.35 * g }, { n: 6, from: 0.15, ang: [58, 40], len: 0.5, gn: 18, trop: 0.1, rr: 0.6, segs: 4, ref: 4 }],
        put: { per: 3.8, from: 0.1, roll: 45 },
        spray: { type: "alt", n: 9, T: 0.5, L: 0.27, ang: 62, droop: 0.15, curl: 0.5, fold: 0.22, wave: 0.05 }
      },
      {
        id: "jmaple",
        x: -2,
        z: 18,
        seed: 12,
        bark: ["smooth", "#8c7f70", "#4c4238"],
        leaf: "jmaple",
        pal: { base: "#b3261c", dark: "#7a1216", vein: "#e2754a", alt: "#d9531f", turn: 0.8, stem: "#8c2a20" },
        flex: 1,
        flut: 1.1,
        flare: 0.4,
        ao: 0.42,
        barkU: 0.9,
        levels: [{ len: 2.3, r: 0.2, gn: 16, taper: 0.6, segs: 9 }, { n: 9, from: 0.3, to: 1, ang: [66, 26], len: 1.35, shape: (g) => 0.8 + 0.3 * g, gn: 17, trop: -0.015, rr: 0.7, segs: 12 }, { n: 10, from: 0.2, ang: [58, 38], len: 0.46, gn: 18, level: 0.35, rr: 0.6, segs: 6, ref: 3, flat: 1 }, { n: 6, from: 0.15, ang: [52, 36], len: 0.5, gn: 14, level: 0.5, rr: 0.6, segs: 4, ref: 1.4, flat: 1 }],
        put: { per: 5.2, from: 0.15, roll: 22, ang: 48 },
        spray: { type: "opp", n: 8, T: 0.32, L: 0.19, ang: 60, droop: 0.3, curl: 0.65, fold: 0.12, wave: 0.05 }
      },
      {
        id: "birch",
        x: -41,
        z: -19,
        seed: 7,
        bark: ["birch", "#ece8de", "#2c2824"],
        leaf: "birch",
        pal: { base: "#7d9a33", dark: "#55751f", vein: "#c3cf7c", alt: "#cdb23a", turn: 0.75, stem: "#8d7a48" },
        flex: 1.5,
        flut: 1.3,
        flare: 0.3,
        barkU: 1,
        barkV: 1.5,
        levels: [{ len: 17, r: 0.27, gn: 4, taper: 0.1, segs: 22 }, { n: 34, from: 0.2, to: 0.985, ang: [54, 30], len: 0.3, shape: (g) => 0.35 + 0.85 * Math.sin(Math.PI * Math.min(1, Math.pow(g, 0.7) * 0.85 + 0.15)), gn: 9, trop: -0.02, rr: 0.5, segs: 11 }, { n: 9, from: 0.25, ang: [55, 40], len: 0.46, gn: 9, trop: -0.34, rr: 0.55, segs: 8, ref: 4 }, { n: 4, from: 0.25, ang: [42, 30], len: 0.6, gn: 7, trop: -0.7, rr: 0.6, segs: 5, ref: 2 }],
        put: { per: 3.6, from: 0.1, roll: 80, ang: 30 },
        spray: { type: "alt", n: 8, T: 0.42, L: 0.15, ang: 55, droop: 0.1, curl: 0.35, fold: 0.2 }
      },
      {
        id: "willow",
        x: -30,
        z: 0,
        seed: 9,
        bark: ["furrow", "#8f836c", "#42392c"],
        leaf: "willow",
        pal: { base: "#8aa346", dark: "#62802c", vein: "#c9d48c", alt: "#b7b64c", turn: 0.35, stem: "#9a944e" },
        flex: 2,
        flut: 1.1,
        flare: 0.7,
        floor: 1,
        ao: 0.4,
        barkU: 1.3,
        levels: [{ len: 5.4, r: 0.62, gn: 10, taper: 0.6, segs: 10 }, { n: 13, from: 0.45, to: 1, ang: [58, 16], len: 1.28, shape: (g) => 0.85 + 0.25 * g, gn: 13, trop: 0.02, tropT: 1, rr: 0.62, segs: 12 }, { n: 14, from: 0.2, ang: [52, 40], len: 0.42, gn: 10, trop: -0.22, rr: 0.5, segs: 7, ref: 6 }, { n: 6, from: 0.15, ang: [40, 30], len: 5, abs: 1, lenVar: 0.35, gn: 4, trop: -1.6, rr: 0.5, rmax: 0.014, segs: 11, ref: 2.6 }],
        put: { per: 2.1, from: 0.04, roll: 60, ang: 12, vary: 0.2, out: 1 },
        spray: { type: "alt", n: 13, T: 0.62, L: 0.24, ang: 34, droop: 0.05, curl: 0.4, fold: 0.3, az: 1.2, tr: 4e-3 }
      },
      {
        id: "pine",
        x: -17,
        z: -31,
        seed: 21,
        bark: ["plate", "#ab7c5c", "#4f382b"],
        leaf: "pine",
        pal: { base: "#50703f", dark: "#2f4c2e", vein: "#7d9a63", stem: "#7a5a3a" },
        flex: 0.6,
        flut: 0.5,
        flare: 0.3,
        barkU: 1.5,
        barkV: 2,
        ao: 0.35,
        levels: [{ len: 20, r: 0.42, gn: 3.5, taper: 0.28, segs: 22 }, { n: 19, from: 0.52, to: 1, ang: [88, 34], len: 0.27, shape: (g) => 0.6 + 0.6 * Math.sin(Math.PI * Math.min(1, g * 0.85 + 0.12)), gn: 16, trop: 0.05, rr: 0.5, segs: 10 }, { n: 10, from: 0.28, ang: [58, 40], len: 0.46, gn: 16, trop: 0.1, rr: 0.6, segs: 6, ref: 5 }, { n: 5, from: 0.3, ang: [50, 36], len: 0.5, gn: 14, trop: 0.3, rr: 0.6, segs: 4, ref: 2 }],
        put: { per: 5, from: 0.25, roll: 180, ang: 34 },
        spray: { type: "card", T: 0.34, L: 0.48, tr: 9e-3, res: [1, 2], cards: [{ a: 8, az: 0, r: 0 }, { a: 10, az: 120, r: 62 }, { a: 12, az: 240, r: 124 }, { a: 34, az: 60, r: 30, s: 0.75, t: 0.2, hi: 1 }, { a: 34, az: 200, r: 95, s: 0.75, t: 0.2, hi: 1 }], needle: { d: 950, a: 42, l: 0.17, w: 19e-4, from: 0.2 } }
      },
      {
        id: "spruce",
        x: 47,
        z: -18,
        seed: 3,
        bark: ["plate", "#85705c", "#3d3027"],
        leaf: "spruce",
        pal: { base: "#3f6238", dark: "#234024", vein: "#5f8450", stem: "#8a6238" },
        flex: 0.6,
        flut: 0.35,
        flare: 0.35,
        ao: 0.3,
        levels: [{ len: 23, r: 0.42, gn: 1, taper: 0.04, segs: 22 }, { n: 118, from: 0.06, to: 0.99, ang: [104, 58], whorl: 6, len: 0.215, shape: (g) => Math.pow(cone(g), 0.86), gn: 5, trop: 0.045, tropT: 1, rr: 0.3, rmax: 0.1, segs: 8 }, { n: 15, from: 0.12, ang: [62, 48], len: 0.36, flat: 1, gn: 7, trop: -0.1, rr: 0.5, segs: 4, ref: 4.6, shape: (g) => 1.1 - 0.75 * g }],
        put: { per: 4, from: 0.08, roll: 24, ang: 44, level: 1.5 },
        spray: { type: "card", T: 0.5, L: 0.62, tr: 6e-3, sag: 0.12, res: [1, 3], cards: [{ a: 0, az: 0, r: 0 }, { a: 42, az: 0, t: 0.2, r: 0, s: 0.62, flat: 1 }, { a: 42, az: 180, t: 0.2, r: 0, s: 0.62, flat: 1 }, { a: 4, az: 90, r: 75, s: 0.8, hi: 1 }], side: 5, needle: { d: 900, a: 58, l: 0.052, w: 21e-4, lift: 0.3 } }
      },
      {
        id: "ginkgo",
        x: 21,
        z: -3,
        seed: 15,
        bark: ["furrow", "#9a8f80", "#4a4138"],
        leaf: "ginkgo",
        pal: { base: "#e0b01e", dark: "#b58412", vein: "#f2d863", alt: "#b9bf3a", turn: 0.5, stem: "#c9a838" },
        flex: 0.8,
        flut: 1.1,
        flare: 0.35,
        ao: 0.5,
        levels: [{ len: 15.5, r: 0.36, gn: 4, taper: 0.12, segs: 18 }, { n: 27, from: 0.16, to: 0.99, ang: [62, 28], len: 0.36, shape: (g) => 0.5 + 0.65 * Math.sin(Math.PI * Math.min(1, Math.pow(g, 0.75) * 0.88 + 0.12)), gn: 10, trop: 0.05, rr: 0.5, segs: 10 }, { n: 10, from: 0.14, ang: [60, 42], len: 0.34, gn: 12, trop: 0.04, rr: 0.55, segs: 6, ref: 5 }, { n: 3, from: 0.2, ang: [50, 40], len: 0.45, gn: 12, trop: 0.04, rr: 0.6, segs: 3, ref: 2 }],
        put: { per: 5.4, from: 0.06, roll: 80, ang: 58 },
        spray: { type: "whorl", n: 7, T: 0.14, L: 0.2, a0: 28, a1: 110, curl: 0.35, fold: 0.1, wave: 0.07 }
      },
      {
        id: "cherry",
        x: -21,
        z: 17,
        seed: 8,
        bark: ["ring", "#7c5f55", "#3a2a27"],
        leaf: "cherry",
        pal: { base: "#f3c9d2", dark: "#d99aab", vein: "#ffffff", petal: ["#d8607f", "#f9bccb", "#fddfe6"], stem: "#8d5a4a", second: { base: "#8d8a3e", dark: "#6b5f2a", vein: "#c6bb74", alt: "#a3653a", turn: 0.6 } },
        flex: 0.9,
        flut: 0.9,
        flare: 0.4,
        ao: 0.6,
        trans: 0.8,
        levels: [{ len: 2.7, r: 0.34, gn: 12, taper: 0.7, segs: 8 }, { n: 9, from: 0.5, to: 1, ang: [60, 24], len: 1.75, shape: (g) => 0.9 + 0.2 * g, gn: 13, trop: 0.015, rr: 0.66, segs: 12 }, { n: 10, from: 0.18, ang: [54, 36], len: 0.46, gn: 14, trop: 0.02, rr: 0.6, segs: 7, ref: 4.6 }, { n: 5, from: 0.15, ang: [50, 36], len: 0.48, gn: 12, trop: 0.02, rr: 0.6, segs: 4, ref: 2 }],
        put: { per: 6.4, from: 0.04, roll: 180, ang: 62, tipS: 1.1 },
        spray: { type: "cluster", n: 9, T: 0.07, L: 0.135, ped: 0.1, spread: 125, leaves: 1, leafL: 0.12, res: [2, 2] }
      },
      {
        id: "palm",
        x: 33,
        z: -1,
        seed: 2,
        bark: ["ring", "#a4937c", "#5a4b3a"],
        leaf: "strap",
        pal: { base: "#6b9038", dark: "#3f6722", vein: "#b5c469", alt: "#a89a3e", turn: 0.3, stem: "#a3a04a" },
        trans: 0.6,
        flex: 1.6,
        flut: 0.8,
        flare: 0.75,
        flareK: 1.1,
        ao: 0.6,
        barkAO: 0.75,
        barkU: 1.2,
        barkV: 1.1,
        lobes: 3,
        tilt: 0.34,
        levels: [{ len: 13.5, r: 0.25, gn: 1.2, taper: 0.72, segs: 30, trop: 0.06 }],
        put: { level: 0, crown: 30, roll: 8, vary: 0.12 },
        spray: { type: "frond", T: 4.6, L: 0.95, n: 46, arc: 1.35, lc: 1.15, res: [2, 4] }
      },
      {
        id: "beech",
        x: 33,
        z: -25,
        seed: 17,
        bark: ["smooth", "#a3a196", "#6b6a60"],
        leaf: "beech",
        pal: { base: "#5f8a2f", dark: "#3d661f", vein: "#b2c76b", alt: "#a08f35", turn: 0.25, stem: "#83703f" },
        flex: 0.7,
        flut: 0.8,
        flare: 0.7,
        ao: 0.36,
        barkU: 1.6,
        levels: [{ len: 15, r: 0.62, gn: 4, taper: 0.2, segs: 18 }, { n: 22, from: 0.16, to: 1, ang: [74, 24], len: 0.52, shape: egg, gn: 12, trop: 0.05, rr: 0.58, segs: 12 }, { n: 11, from: 0.16, ang: [56, 38], len: 0.42, gn: 13, level: 0.12, rr: 0.6, segs: 7, ref: 7, shape: (g) => 1 - 0.3 * g }, { n: 6, from: 0.15, ang: [52, 38], len: 0.5, gn: 12, level: 0.3, rr: 0.6, segs: 4, ref: 3 }],
        put: { per: 3, from: 0.1, roll: 24, ang: 48 },
        spray: { type: "alt", n: 9, T: 0.5, L: 0.24, ang: 58, droop: 0.12, curl: 0.3, fold: 0.16, wave: 0.05 }
      },
      {
        id: "aspen",
        x: -9,
        z: -28,
        seed: 5,
        bark: ["birch", "#cfd0ba", "#3b392f"],
        leaf: "aspen",
        pal: { base: "#dba61c", dark: "#b27c10", vein: "#f1d472", alt: "#a8b23a", turn: 0.55, stem: "#c9b060" },
        flex: 1.1,
        flut: 2.6,
        flare: 0.25,
        ao: 0.5,
        levels: [{ len: 16.5, r: 0.25, gn: 3.5, taper: 0.12, segs: 20 }, { n: 30, from: 0.34, to: 0.99, ang: [66, 32], len: 0.22, shape: egg, gn: 11, trop: 0.03, rr: 0.5, segs: 9 }, { n: 9, from: 0.2, ang: [56, 38], len: 0.45, gn: 13, trop: 0.03, rr: 0.6, segs: 6, ref: 3.2 }, { n: 4, from: 0.2, ang: [50, 36], len: 0.5, gn: 12, trop: 0.02, rr: 0.6, segs: 3, ref: 1.5 }],
        put: { per: 5.4, from: 0.1, roll: 80, ang: 52 },
        spray: { type: "alt", n: 8, T: 0.36, L: 0.155, ang: 66, droop: 0.25, curl: 0.2, fold: 0.1, az: 1 }
      },
      {
        id: "poplar",
        x: 23,
        z: -31,
        seed: 6,
        bark: ["furrow", "#938a78", "#463e33"],
        leaf: "poplar",
        pal: { base: "#648d31", dark: "#416a20", vein: "#b4c873", alt: "#b3a53a", turn: 0.35, stem: "#97a052" },
        flex: 1.3,
        flut: 1.8,
        flare: 0.5,
        ao: 0.36,
        levels: [{ len: 25, r: 0.46, gn: 2, taper: 0.08, segs: 26 }, { n: 74, from: 0.05, to: 0.99, ang: [26, 16], len: 0.19, shape: (g) => 0.8 + 0.45 * Math.sin(Math.PI * Math.pow(g, 0.8)) - 0.55 * smooth(0.75, 1, g), gn: 6, trop: 0.16, rr: 0.42, segs: 10 }, { n: 8, from: 0.14, ang: [32, 24], len: 0.36, gn: 8, trop: 0.22, rr: 0.55, segs: 5, ref: 4.6 }],
        put: { per: 4.6, from: 0.1, roll: 80, ang: 40 },
        spray: { type: "alt", n: 9, T: 0.42, L: 0.2, ang: 56, droop: 0.15, curl: 0.25, fold: 0.12, az: 0.9 }
      },
      {
        id: "baobab",
        x: 8,
        z: -5,
        seed: 14,
        bark: ["smooth", "#a98f7c", "#6a5548"],
        leaf: "baobab",
        pal: { base: "#5d8a35", dark: "#3c6523", vein: "#b0c775", alt: "#8f9a3c", turn: 0.25, stem: "#86924a" },
        flex: 0.45,
        flut: 0.8,
        flare: 0.28,
        flute: 0.055,
        lobes: 7,
        sides: 44,
        ao: 0.5,
        barkAO: 0.75,
        barkU: 2.2,
        barkV: 2.6,
        trunk: (t) => 1 + 0.12 * Math.sin(Math.PI * t * 1.1) - 0.38 * smooth(0.74, 1, t),
        levels: [{ len: 8.4, r: 1.75, gn: 1.5, taper: 0.72, segs: 22 }, { n: 13, from: 0.86, to: 1, ang: [76, 24], len: 0.6, gn: 17, trop: 0.05, rr: 0.42, rl: 0.1, segs: 12, taper: 0.16 }, { n: 8, from: 0.3, ang: [58, 40], len: 0.44, gn: 22, trop: 0.06, rr: 0.55, segs: 8, ref: 6 }, { n: 5, from: 0.35, ang: [54, 40], len: 0.5, gn: 22, trop: 0.08, rr: 0.6, segs: 5, ref: 2.6 }],
        put: { per: 2.4, from: 0.45, roll: 50, ang: 46 },
        spray: { type: "whorl", n: 7, T: 0.16, L: 0.34, a0: 35, a1: 105, curl: 0.5, fold: 0.1 }
      },
      {
        id: "acacia",
        x: 24,
        z: 16,
        seed: 23,
        bark: ["furrow", "#8a7560", "#3d3026"],
        leaf: "acacia",
        pal: { base: "#6f8a3a", dark: "#4a6626", vein: "#a5b565", alt: "#9a9444", turn: 0.4, stem: "#8a7a48" },
        flex: 0.7,
        flut: 0.8,
        flare: 0.35,
        ceil: 7.4,
        ao: 0.5,
        gen: 4,
        levels: [{ len: 2.6, r: 0.34, gn: 9, taper: 0.8, segs: 8, fork: 3, forkVar: 0.4, forkAng: 38, forkLen: 1.15, forkR: 0.7 }, { gn: 12, taper: 0.72, segs: 8, fork: 2, forkVar: 0.5, forkAng: 30, forkLen: 0.78, forkR: 0.74, level: 0.12 }, { gn: 13, taper: 0.7, segs: 7, fork: 2, forkVar: 0.6, forkAng: 30, forkLen: 0.74, forkR: 0.72, level: 0.4 }, { gn: 14, taper: 0.6, segs: 6, fork: 3, forkVar: 0.4, forkAng: 36, forkLen: 0.72, forkR: 0.68, level: 0.7 }, { gn: 15, taper: 0.3, segs: 7, level: 0.8 }],
        put: { level: 3, gen: 1, n: 24, from: 0.1, roll: 26, ang: 58, flat: 1 },
        spray: { type: "alt", n: 7, T: 0.5, L: 0.36, ang: 64, droop: 0.08, curl: 0.35, fold: 0.08, res: [2, 3] }
      },
      {
        id: "cypress",
        x: 16.5,
        z: -23,
        seed: 1,
        bark: ["fibre", "#8d7a68", "#4a3c30"],
        leaf: "cypress",
        pal: { base: "#3d5f35", dark: "#1f3c22", vein: "#5d7f4b", stem: "#5c6a3c" },
        flex: 0.5,
        flut: 0.25,
        flare: 0.3,
        ao: 0.28,
        levels: [{ len: 19, r: 0.34, gn: 1, taper: 0.05, segs: 20 }, { n: 150, from: 0.03, to: 0.985, ang: [26, 16], len: 0.135, shape: (g) => 0.72 + 0.55 * Math.sin(Math.PI * Math.pow(g, 0.72)) - 0.62 * smooth(0.7, 1, g), gn: 4, trop: 0.2, rr: 0.3, rmax: 0.05, segs: 5 }],
        put: { per: 6.2, from: 0.12, roll: 180, ang: 30, vary: 0.2 },
        spray: { type: "card", T: 0.3, L: 0.62, tr: 5e-3, res: [1, 2], cards: [{ a: 6, az: 0, r: 0 }, { a: 18, az: 90, r: 88 }, { a: 24, az: 210, r: 40, s: 0.8, hi: 1 }] }
      },
      {
        id: "smaple",
        x: 3,
        z: -25,
        seed: 13,
        bark: ["furrow", "#94897b", "#443b33"],
        leaf: "smaple",
        pal: { base: "#d9571a", dark: "#a3300f", vein: "#f3a64a", alt: "#e39a1f", turn: 0.95, stem: "#b5482a" },
        flex: 0.75,
        flut: 1,
        flare: 0.5,
        ao: 0.45,
        barkU: 1.4,
        levels: [{ len: 12.5, r: 0.46, gn: 5, taper: 0.22, segs: 16 }, { n: 21, from: 0.2, to: 1, ang: [64, 20], len: 0.52, shape: egg, gn: 11, trop: 0.07, rr: 0.6, segs: 12 }, { n: 10, from: 0.16, ang: [54, 36], len: 0.43, gn: 13, trop: 0.05, rr: 0.6, segs: 7, ref: 5.6 }, { n: 6, from: 0.15, ang: [50, 36], len: 0.5, gn: 12, trop: 0.05, rr: 0.6, segs: 4, ref: 2.4 }],
        put: { per: 3.5, from: 0.1, roll: 40, ang: 50 },
        spray: { type: "opp", n: 8, T: 0.44, L: 0.26, ang: 60, dec: 0.5, droop: 0.3, curl: 0.5, fold: 0.14, wave: 0.07 }
      },
      {
        id: "olive",
        x: -11.5,
        z: 20,
        seed: 19,
        bark: ["furrow", "#9b9080", "#4e453a"],
        leaf: "olive",
        pal: { base: "#6f7f55", dark: "#4b5c3c", vein: "#aab48c", alt: "#8a9270", turn: 0.4, stem: "#938e70", back: "#b9c0a8" },
        flex: 0.8,
        flut: 1,
        flare: 0.95,
        flute: 0.16,
        lobes: 4,
        barkU: 1.1,
        levels: [{ len: 2.4, r: 0.5, gn: 22, taper: 0.72, segs: 12 }, { n: 9, from: 0.5, to: 1, ang: [62, 24], len: 1.4, gn: 20, trop: 0.06, rr: 0.56, segs: 12 }, { n: 10, from: 0.2, ang: [56, 38], len: 0.46, gn: 19, trop: 0.05, rr: 0.6, segs: 7, ref: 3.4 }, { n: 6, from: 0.15, ang: [50, 36], len: 0.55, gn: 15, rr: 0.6, segs: 4, ref: 1.6 }],
        put: { per: 5.2, from: 0.1, roll: 80, ang: 42 },
        spray: { type: "opp", n: 14, T: 0.42, L: 0.155, ang: 50, dec: 1, droop: 0, curl: 0.2, fold: 0.3, tr: 4e-3 }
      },
      {
        id: "magnolia",
        x: -17.5,
        z: -5,
        seed: 11,
        bark: ["smooth", "#857b6c", "#4d463b"],
        leaf: "magnolia",
        pal: { base: "#3c6527", dark: "#213f17", vein: "#8ba455", alt: "#4f7a30", turn: 0.3, stem: "#7d7040", back: "#8d6a3e", petal: ["#dcd9a8", "#f5f1de", "#fffdf4"] },
        gloss: 0.34,
        flex: 0.6,
        flut: 0.5,
        flare: 0.4,
        ao: 0.34,
        levels: [{ len: 10.5, r: 0.36, gn: 4, taper: 0.15, segs: 14 }, { n: 24, from: 0.1, to: 1, ang: [78, 24], len: 0.46, shape: (g) => 1.08 - 0.6 * g + 0.1 * Math.sin(g * 6), gn: 11, trop: 0.07, rr: 0.55, segs: 10 }, { n: 10, from: 0.18, ang: [56, 40], len: 0.42, gn: 14, trop: 0.08, rr: 0.6, segs: 6, ref: 4 }, { n: 4, from: 0.2, ang: [50, 40], len: 0.5, gn: 13, trop: 0.12, rr: 0.6, segs: 4, ref: 1.8 }],
        put: { per: 3.1, from: 0.2, roll: 60, ang: 44 },
        spray: { type: "whorl", n: 9, T: 0.22, L: 0.33, a0: 38, a1: 108, curl: 0.3, fold: 0.3, wave: 0.03 },
        bloom: { type: "bloom", frac: 0.06, lift: 0.2, petals: 9, L: 0.27, a0: 22, a1: 78 }
      },
      {
        id: "jacaranda",
        x: -5,
        z: -8,
        seed: 31,
        bark: ["plate", "#8d8072", "#4a4038"],
        leaf: "jacaranda",
        pal: { base: "#a57ce0", dark: "#7a55bd", vein: "#d9c4f8", petal: ["#7d4cb8", "#b585e2", "#d6b4f4"], stem: "#6d5a46", second: { base: "#6f9440", dark: "#4b7028", vein: "#a5bf6c", stem: "#8a9050" } },
        flex: 0.9,
        flut: 0.9,
        flare: 0.4,
        ao: 0.55,
        trans: 0.9,
        levels: [{ len: 4, r: 0.36, gn: 8, taper: 0.66, segs: 9 }, { n: 9, from: 0.5, to: 1, ang: [58, 22], len: 1.6, shape: (g) => 0.9 + 0.2 * g, gn: 14, trop: 0.02, rr: 0.64, segs: 12 }, { n: 10, from: 0.2, ang: [54, 38], len: 0.44, gn: 15, trop: 0.03, rr: 0.6, segs: 7, ref: 6 }, { n: 4, from: 0.2, ang: [50, 38], len: 0.48, gn: 13, trop: 0.05, rr: 0.6, segs: 4, ref: 2.5 }],
        put: { per: 4, from: 0.12, roll: 180, ang: 46 },
        spray: { type: "panicle", n: 15, T: 0.36, L: 0.115, ped: 0.11, leaves: 1, leafL: 0.4 }
      },
      {
        id: "dragon",
        x: 10,
        z: 18,
        seed: 18,
        bark: ["ring", "#b0a596", "#6a5d50"],
        leaf: "strap",
        pal: { base: "#6a8a50", dark: "#42663a", vein: "#b3c793", stem: "#9a8a5a" },
        trans: 0.55,
        flex: 0.35,
        flut: 0.35,
        flare: 0.35,
        ao: 0.45,
        barkAO: 0.65,
        barkV: 2,
        gen: 6,
        lean: 0.01,
        levels: [{ len: 2.7, r: 0.46, gn: 2, taper: 0.82, segs: 12, fork: 4, forkVar: 0.5, forkAng: 42, forkLen: 0.5, forkR: 0.62 }, { gn: 6, taper: 0.86, segs: 6, fork: 2, forkVar: 0.6, forkAng: 27, forkLen: 0.86, forkR: 0.8, trop: 0.16 }, { gn: 6, taper: 0.86, segs: 6, fork: 2, forkVar: 0.5, forkAng: 26, forkLen: 0.84, forkR: 0.8, trop: 0.18 }, { gn: 6, taper: 0.86, segs: 6, fork: 2, forkVar: 0.35, forkAng: 25, forkLen: 0.84, forkR: 0.8, trop: 0.2 }, { gn: 6, taper: 0.88, segs: 5, fork: 2, forkVar: 0.2, forkAng: 24, forkLen: 0.84, forkR: 0.8, trop: 0.25 }],
        put: { level: 1, gen: 0, roll: 180, vary: 0.12 },
        spray: { type: "whorl", n: 42, T: 0.1, L: 0.74, a0: 6, a1: 112, curl: 0.22, fold: 0.5, wave: 0, res: [2, 3], tr: 0.03 }
      }
    ];
  }
});

// src/leaves.js
import * as THREE from "three";
function areoles() {
  if (AREO) return AREO;
  AREO = new Float32Array(AN * AN);
  const o = [0, 0];
  for (let y = 0; y < AN; y++) for (let x = 0; x < AN; x++) {
    const wx = x / AN * 28 + vnoise(x / AN * 56, y / AN * 56, 56, 56) * 0.5, wy = y / AN * 28 + vnoise(x / AN * 56 + 9, y / AN * 56 + 5, 56, 56) * 0.5;
    cell(wx, wy, 28, 28, o);
    const a = 1 - smooth(0, 0.16, o[1] - o[0]);
    cell(x / AN * 76, y / AN * 76, 76, 76, o);
    const b = 1 - smooth(0, 0.2, o[1] - o[0]);
    AREO[y * AN + x] = Math.max(a, b * 0.45);
  }
  return AREO;
}
function needles(n, len, ang, w, o = {}) {
  const b = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), y = lerp(0.03, o.top ?? 0.84, t);
    for (const s of [-1, 1]) {
      const j = Math.sin(i * 12.9 + s * 4) * 0.5;
      b.push(B(0, y + j * 0.012, s * (ang * (1 - t * 0.45) + j * 9), len * (1 - 0.35 * t * t) * (1 + j * 0.18), ovate(w, 0.75, 0.5), { sec: 0, ls: j }));
    }
  }
  b.push(B(0, (o.top ?? 0.84) - 0.01, 0, 0.15, ovate(w, 0.75, 0.5), { sec: 0 }));
  return { W: o.W ?? 0.5, blades: b, stem: [[0, 0, 0, (o.top ?? 0.84) + 0.03]], stemW: o.stemW ?? 0.018 };
}
function scales() {
  const b = [], st = [];
  const r = rng(5);
  const run = (x, y, a, len, d) => {
    const n = Math.round(len / 0.028);
    const ex = x + Math.sin(a) * len, ey = y + Math.cos(a) * len;
    st.push([x, y, ex, ey]);
    for (let i = 0; i < n; i++) {
      const t = i / n, px = lerp(x, ex, t), py = lerp(y, ey, t);
      for (const s of [-1, 1]) b.push(B(px, py, a * 57.3 + s * 30, 0.05, ovate(0.2, 0.7, 0.6), { sec: 0, ls: r() - 0.5 }));
      if (d < 2 && i > 1 && i % (d ? 3 : 2) === 0) {
        const s = i / (d ? 3 : 2) % 2 ? 1 : -1;
        run(px, py, a + s * (0.62 + r() * 0.15), len * (d ? 0.36 : 0.46) * (1 - t * 0.75), d + 1);
      }
    }
    b.push(B(ex, ey, a * 57.3, 0.06, ovate(0.18, 0.7, 0.6), { sec: 0 }));
  };
  run(0, 0, 0, 0.93, 0);
  return { W: 0.62, blades: b, stem: st.slice(0, 1), stemW: 0.012 };
}
function bipinnate(np, nl, o = {}) {
  const b = [], st = [[0, 0, 0, 0.9]];
  for (let i = 0; i < np; i++) {
    const t = i / (np - 1), y = lerp(0.12, 0.83, t), L = 0.34 * Math.sin(Math.PI * lerp(0.2, 0.88, t)) ** 0.7;
    for (const s of [-1, 1]) {
      const a = s * lerp(74, 38, t) * Math.PI / 180, ex = Math.sin(a) * L, ey = y + Math.cos(a) * L;
      st.push([0, y, ex, ey]);
      for (let k = 0; k < nl; k++) {
        const q = (k + 0.6) / nl, px = ex * q, py = y + (ey - y) * q;
        for (const e of [-1, 1]) b.push(B(px, py, a * 57.3 + e * 62, (o.ll ?? 0.05) * (1 - 0.3 * q), ovate(0.2, 0.8, 0.6), { sec: 0, ls: (k * 5 + i * 3) % 7 / 7 - 0.5 }));
      }
    }
  }
  return { W: 0.78, blades: b, stem: st, stemW: 8e-3 };
}
function blossom(n, len, w, notch, r0 = 0.5) {
  const b = [];
  for (let i = 0; i < n; i++) b.push(B(0, r0, i * 360 / n + 8, len, (t) => w * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, t * 0.97 + 0.02), 0.95)), 0.62), { sec: 0, petal: 1, notch, ls: i % 3 / 3 - 0.3 }));
  return { W: 1, blades: b, stem: [], flower: 1 };
}
function paintCell(def, pal, S) {
  const mk = () => {
    const c = document.createElement("canvas");
    c.width = c.height = S;
    return c.getContext("2d", { willReadFrequently: true });
  };
  const C = mk(), H = mk(), M = mk();
  H.fillStyle = "#808080";
  H.fillRect(0, 0, S, S);
  M.fillStyle = "#000";
  M.fillRect(0, 0, S, S);
  const W = def.W, T = (c) => c.setTransform(S / W * 0.97, 0, 0, S * 0.975, S / 2, S * 8e-3);
  [C, H, M].forEach(T);
  const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`, mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
  const base = hex(pal.base), dark = hex(pal.dark), vein = hex(pal.vein), alt = hex(pal.alt || pal.base), stem = hex(pal.stem || pal.vein);
  for (const c of [C, H, M]) c.lineCap = "round";
  const line = (pts, w, a, hg) => {
    const p = new Path2D();
    p.moveTo(pts[0], pts[1]);
    pts.length > 4 ? p.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]) : p.lineTo(pts[2], pts[3]);
    C.strokeStyle = rgb(vein, a * 0.35);
    C.lineWidth = w * 2.4;
    C.stroke(p);
    C.strokeStyle = rgb(vein, a);
    C.lineWidth = w;
    C.stroke(p);
    for (const [k, q] of [[4, 0.12], [2.2, 0.25], [1, 0.6]]) {
      H.strokeStyle = hg > 0 ? `rgba(255,255,255,${q * hg})` : `rgba(0,0,0,${-q * hg})`;
      H.lineWidth = w * k;
      H.stroke(p);
    }
    M.strokeStyle = `rgba(255,255,255,${a * 0.85})`;
    M.lineWidth = w * 1.4;
    M.stroke(p);
  };
  for (const s of def.stem || []) {
    const w = def.stemW;
    [C, H].forEach((c, i) => {
      c.strokeStyle = i ? "#d0d0d0" : rgb(stem);
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(s[0], s[1]);
      c.lineTo(s[2], s[3]);
      c.stroke();
    });
    M.strokeStyle = "#fff";
    M.lineWidth = w;
    M.beginPath();
    M.moveTo(s[0], s[1]);
    M.lineTo(s[2], s[3]);
    M.stroke();
  }
  const all = [C, H, M], R = rng(11);
  const petal = pal.petal && pal.petal.map(hex);
  for (const b of def.blades) {
    all.forEach((c) => {
      c.save();
      c.translate(b.x, b.y);
      c.rotate(-b.a);
      c.scale(b.len, b.len);
    });
    const p = new Path2D(), n2 = b.sec || b.par || b.petal ? 180 : 16;
    p.moveTo(0, 0);
    for (let i = 0; i <= n2; i++) p.lineTo(b.half(i / n2), i / n2);
    if (b.notch) {
      p.lineTo(0.13, 1);
      p.lineTo(0, 0.9);
      p.lineTo(-0.13, 1);
    }
    for (let i = n2; i >= 0; i--) p.lineTo(-b.half(i / n2), i / n2);
    p.closePath();
    const ls = b.ls || 0;
    if (b.petal) {
      const g2 = C.createRadialGradient(0, -0.05, 0, 0, 0, 1);
      g2.addColorStop(0, rgb(petal[0]));
      g2.addColorStop(0.35, rgb(petal[1]));
      g2.addColorStop(1, rgb(petal[2]));
      C.fillStyle = g2;
      C.fill(p);
      C.fillStyle = ls > 0 ? `rgba(255,255,255,${ls * 0.25})` : `rgba(60,20,60,${-ls * 0.2})`;
      C.fill(p);
      C.save();
      C.clip(p);
      H.save();
      H.clip(p);
      for (let i = -5; i <= 5; i++) {
        const x = i / 5 * 0.34;
        C.strokeStyle = rgb(petal[0], 0.22);
        C.lineWidth = 8e-3;
        C.beginPath();
        C.moveTo(x * 0.1, 0);
        C.quadraticCurveTo(x * 0.9, 0.5, x, 0.98);
        C.stroke();
        H.strokeStyle = "rgba(0,0,0,.25)";
        H.lineWidth = 0.02;
        H.beginPath();
        H.moveTo(x * 0.1, 0);
        H.quadraticCurveTo(x * 0.9, 0.5, x, 0.98);
        H.stroke();
      }
      C.restore();
      H.restore();
      C.strokeStyle = "rgba(80,30,80,.12)";
      C.lineWidth = 0.012;
      C.stroke(p);
    } else {
      const g2 = C.createLinearGradient(-0.3, 0, 0.3, 0);
      const c0 = mix(base, ls > 0 ? vein : dark, Math.abs(ls) * 0.45);
      g2.addColorStop(0, rgb(mix(c0, dark, 0.35)));
      g2.addColorStop(0.5, rgb(c0));
      g2.addColorStop(1, rgb(mix(c0, dark, 0.35)));
      C.fillStyle = g2;
      C.fill(p);
      all.forEach((c) => {
        c.save();
        c.clip(p);
      });
      const px = 1 / (S * b.len);
      if (b.sec) {
        for (let i = 0; i < b.sec; i++) for (const s of [-1, 1]) {
          const t = 0.05 + (i + (s > 0 ? 0.35 : 0)) / b.sec * 0.86, hw = b.half(Math.min(0.97, t + b.sa * 0.7)), t2 = Math.min(0.985, t + b.sa * (1 - 0.35 * t));
          const ex = s * hw * 1.02, w = Math.max(px * 0.8, 0.011 * (1 - 0.6 * t));
          line([0, t, s * hw * 0.62, t + (t2 - t) * 0.42, ex, t2], w, 0.62, -0.9);
          for (let k = 1; k < 4; k++) {
            const q = k / 4 + R() * 0.06, xx = ex * q, yy = lerp(t, t2, q * q * 0.6 + q * 0.4);
            line([xx, yy, xx * 1.12, yy + b.sa * 0.2, xx + s * hw * 0.22, yy + b.sa * 0.42], w * 0.45, 0.3, -0.4);
          }
          for (let k = 1; k < 11; k++) {
            const q = (k + R() * 0.7 - 0.35) / 11, xx = ex * q, yy = lerp(t, t2, q * q * 0.6 + q * 0.4);
            line([xx, yy, xx + s * 0.01 * (R() - 0.5), yy + 0.5 / b.sec, xx * (0.94 + R() * 0.1), yy + 1 / b.sec], Math.max(px * 0.5, w * 0.2), 0.13, -0.1);
          }
        }
        line([0, 0, 0, 0.99], 0.02, 0.9, -1);
      } else if (b.par) {
        for (let i = -4; i <= 4; i++) line([i * 9e-3, 0, i * 8e-3, 0.95], 22e-4, 0.35, -0.5);
        line([0, 0, 0, 0.99], 7e-3, 0.6, -1);
      } else if (b.len * S > 26) line([0, 0, 0, 0.95], 0.035, 0.35, -0.5);
      all.forEach((c) => c.restore());
      if (!b.par && b.sec) {
        C.strokeStyle = rgb(mix(dark, vein, 0.25), 0.5);
        C.lineWidth = 8e-3;
        C.stroke(p);
      }
    }
    all.forEach((c) => c.restore());
  }
  if (def.flower) {
    C.save();
    for (let i = 0; i < 22; i++) {
      const a = i * 2.4, r2 = 0.07 + 0.1 * (i * 7 % 11 / 11), x = Math.sin(a) * r2, y = 0.5 + Math.cos(a) * r2;
      C.strokeStyle = rgb(petal[0], 0.9);
      C.lineWidth = 6e-3;
      C.beginPath();
      C.moveTo(0, 0.5);
      C.lineTo(x, y);
      C.stroke();
      C.fillStyle = "#e9b64a";
      C.beginPath();
      C.arc(x, y, 0.012, 0, 7);
      C.fill();
    }
    C.fillStyle = "#a8b25a";
    C.beginPath();
    C.arc(0, 0.5, 0.02, 0, 7);
    C.fill();
    C.restore();
  }
  if (def.fan) {
    const p = new Path2D();
    const N = 160, cy = 0.34;
    p.moveTo(0, cy);
    const R1 = (a) => {
      const u = a / 1.18;
      return 0.63 * (1 - 0.16 * u * u) * (1 - 0.42 * Math.exp(-Math.pow(a / 0.035, 2))) * (1 + 0.018 * Math.sin(a * 23) + 0.012 * Math.sin(a * 51));
    };
    for (let i = 0; i <= N; i++) {
      const a = lerp(-1.18, 1.18, i / N), r2 = R1(a);
      p.lineTo(Math.sin(a) * r2, cy + Math.cos(a) * r2 * 1.02);
    }
    p.closePath();
    const g2 = C.createRadialGradient(0, cy, 0, 0, cy, 0.65);
    g2.addColorStop(0, rgb(mix(base, vein, 0.5)));
    g2.addColorStop(0.6, rgb(base));
    g2.addColorStop(1, rgb(mix(base, dark, 0.45)));
    C.fillStyle = g2;
    C.fill(p);
    all.forEach((c) => {
      c.save();
      c.clip(p);
    });
    const fork = (a0, a1, r0, d) => {
      const a = (a0 + a1) / 2, r1 = Math.min(0.66, r0 + 0.1 + R() * 0.07);
      const q = (aa, r2) => [Math.sin(aa) * r2, cy + Math.cos(aa) * r2];
      if (r0 > 0.65) return;
      for (const [e0, e1] of [[a0, a], [a, a1]]) {
        const m = (e0 + e1) / 2;
        line([...q(a, r0), ...q(m, r1)], 38e-4 - 4e-4 * d, 0.5, -0.7);
        d < 5 ? fork(e0, e1, r1, d + 1) : line([...q(m, r1), ...q(m, 0.7)], 2e-3, 0.45, -0.6);
      }
    };
    for (let i = 0; i < 9; i++) fork(lerp(-1.18, 1.18, i / 9), lerp(-1.18, 1.18, (i + 1) / 9), 0.015, 0);
    all.forEach((c) => c.restore());
  }
  const cd = C.getImageData(0, 0, S, S).data, hd = H.getImageData(0, 0, S, S).data, md = M.getImageData(0, 0, S, S).data, ar = areoles();
  const hf = new Float32Array(S * S), col = new Uint8Array(S * S * 4), det = new Uint8Array(S * S * 4);
  const big = def.blades.some((b) => b.sec) || def.fan, turn = pal.turn || 0;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, j = i * 4;
    let h = hd[j] / 255;
    const u = x / S * W, v = y / S;
    let a = 0;
    if (big) a = ar[(v * AN * 1.5 | 0) % AN * AN + (u * AN * 1.5 | 0) % AN];
    h += -a * 0.07 + (big ? fbm(u * 26, v * 26, 256, 256, 2) * 0.16 : 0);
    hf[i] = h;
    const A = cd[j + 3];
    if (!A) continue;
    const n2 = fbm(u * 7 + 3, v * 7, 256, 256, 3), n22 = vnoise(u * 60, v * 60);
    let m = 1 + (n2 - 0.5) * 0.42 + (n22 - 0.5) * 0.1;
    const k = turn * smooth(0.28, 0.74, n2 + (0.5 - md[j] / 255) * 0.12);
    for (let c = 0; c < 3; c++) {
      let q = cd[j + c];
      q = lerp(q, alt[c] * (0.7 + 0.3 * q / Math.max(40, base[c])), clamp(k));
      q = lerp(q, vein[c], a * 0.16);
      col[j + c] = clamp(q * m, 0, 255);
    }
    if (big && !def.flower) {
      const sp = vnoise(u * 34 + 70, v * 34 + 20);
      if (sp > 0.93) {
        const f = smooth(0.93, 0.985, sp) * 0.55;
        col[j] = lerp(col[j], 92, f);
        col[j + 1] = lerp(col[j + 1], 62, f);
        col[j + 2] = lerp(col[j + 2], 30, f);
      }
    }
    col[j + 3] = A;
  }
  const ns = S / 512 * 9;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, j = i * 4, x0 = Math.max(0, x - 1), x1 = Math.min(S - 1, x + 1), y0 = Math.max(0, y - 1), y1 = Math.min(S - 1, y + 1);
    const dx = (hf[y * S + x1] - hf[y * S + x0]) * ns / Math.max(W, 0.3), dy = (hf[y1 * S + x] - hf[y0 * S + x]) * ns;
    const l = 1 / Math.hypot(dx, dy, 1);
    det[j] = 127.5 - dx * l * 127.5;
    det[j + 1] = 127.5 - dy * l * 127.5;
    det[j + 2] = 255 * clamp(1 - md[j] / 255 * 0.72 - (big ? ar[(v_(y, S) * AN * 1.5 | 0) % AN * AN + (x / S * W * AN * 1.5 | 0) % AN] * 0.2 : 0));
    det[j + 3] = 255 * clamp(0.35 + hf[i] * 0.3);
  }
  let r = 0, g = 0, bb = 0, n = 0;
  for (let i = 0; i < col.length; i += 4) if (col[i + 3] > 200) {
    r += col[i];
    g += col[i + 1];
    bb += col[i + 2];
    n++;
  }
  r /= n || 1;
  g /= n || 1;
  bb /= n || 1;
  for (let i = 0; i < col.length; i += 4) {
    const a = col[i + 3];
    if (a < 250) {
      const f = a / 255;
      col[i] = lerp(r, col[i], f);
      col[i + 1] = lerp(g, col[i + 1], f);
      col[i + 2] = lerp(bb, col[i + 2], f);
    }
  }
  return { col, det, avg: [r, g, bb] };
}
function leafTextures(kind, pal, S, aniso = 8) {
  const d = LEAF[kind](), cells = d.cells || [d], n = cells.length, W = S * n, col = new Uint8Array(W * S * 4), det = new Uint8Array(W * S * 4);
  let avg;
  cells.forEach((c, k) => {
    const r = paintCell(c, { ...pal, ...k && pal.second || {} }, S);
    avg = avg || r.avg;
    for (let y = 0; y < S; y++) {
      col.set(r.col.subarray(y * S * 4, (y + 1) * S * 4), (y * W + k * S) * 4);
      det.set(r.det.subarray(y * S * 4, (y + 1) * S * 4), (y * W + k * S) * 4);
    }
  });
  const t = (a, srgb) => {
    const x = new THREE.DataTexture(a, W, S, THREE.RGBAFormat);
    if (srgb) x.colorSpace = THREE.SRGBColorSpace;
    x.generateMipmaps = true;
    x.minFilter = THREE.LinearMipmapLinearFilter;
    x.magFilter = THREE.LinearFilter;
    x.anisotropy = aniso;
    x.needsUpdate = true;
    return x;
  };
  return { map: t(col, 1), det: t(det, 0), W: cells.map((c) => c.W), n, avg };
}
function barkTextures(kind, c1, c2, S = 512, aniso = 8) {
  const h = new Float32Array(S * S), col = new Uint8Array(S * S * 4), nor = new Uint8Array(S * S * 4), A = hex(c1), Z = hex(c2), o = [0, 0];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, i = y * S + x;
    let q, m, ex = null;
    const w = fbm(u * 6, v * 6, 6, 6, 3) - 0.5, f = fbm(u * 32, v * 32, 32, 32, 3);
    if (kind === "furrow") {
      const r = 1 - Math.abs(fbm(u * 9 + w * 1.6, v * 2 + w * 0.8, 9, 2, 2) - 0.5) * 5.2, r2 = 1 - Math.abs(fbm(u * 14 + w, v * 5, 14, 5, 2) - 0.5) * 4;
      q = 1 - Math.max(0, r) * 0.85 - Math.max(0, r2) * 0.3;
      q = clamp(q) * 0.8 + f * 0.25;
      m = q;
    } else if (kind === "plate") {
      cell(u * 7 + w * 0.9, v * 3 + w * 0.7, 7, 3, o);
      const e = smooth(0.02, 0.3, o[1] - o[0]);
      cell(u * 18 + w, v * 26, 18, 26, o);
      q = e * 0.7 + 0.18 * smooth(0, 0.35, o[1] - o[0]) + f * 0.2;
      m = e * 0.75 + f * 0.35;
    } else if (kind === "birch") {
      const l = smooth(0.66, 0.74, vnoise(u * 9, v * 88, 9, 88)) * smooth(0.35, 0.6, vnoise(u * 5 + 3, v * 20, 5, 20));
      const d = smooth(0.64, 0.76, fbm(u * 5 + w * 2, v * 4 + w * 3, 5, 4, 3));
      q = 0.6 + f * 0.12 - l * 0.25 - d * 0.5;
      m = 1 - Math.max(l * 0.85, d) - (f - 0.5) * 0.18;
    } else if (kind === "ring") {
      const s = (v * 9 + w * 0.35 + 9) % 1;
      q = 0.3 + s * 0.5 + f * 0.2 - 0.25 * smooth(0.9, 1, s);
      m = 0.35 + s * 0.5 + (f - 0.5) * 0.4;
    } else if (kind === "fibre") {
      const r = fbm(u * 26 + w * 3, v * 3, 26, 3, 3);
      q = r * 0.9 + f * 0.15;
      m = clamp((r - 0.25) * 1.9);
    } else {
      const r = fbm(u * 5, v * 22 + w * 2, 5, 22, 3);
      q = 0.4 + r * 0.25 + f * 0.22;
      m = 0.3 + fbm(u * 4, v * 4, 4, 4, 4) * 0.7 + (r - 0.5) * 0.5;
    }
    h[i] = q;
    m = clamp(m);
    const g = 0.86 + f * 0.28;
    for (let c = 0; c < 3; c++) col[i * 4 + c] = clamp(lerp(Z[c], A[c], m) * g, 0, 255);
    col[i * 4 + 3] = 255;
  }
  const k = { furrow: 9, plate: 8, birch: 4, ring: 5, fibre: 7, smooth: 3 }[kind] || 4;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, dx = (h[y * S + (x + 1) % S] - h[y * S + (x + S - 1) % S]) * k, dy = (h[(y + 1) % S * S + x] - h[(y + S - 1) % S * S + x]) * k, l = 1 / Math.hypot(dx, dy, 1);
    nor[i * 4] = 127.5 - dx * l * 127.5;
    nor[i * 4 + 1] = 127.5 - dy * l * 127.5;
    nor[i * 4 + 2] = 127.5 + l * 127.5;
    nor[i * 4 + 3] = 255;
  }
  const t = (a, s) => {
    const x = new THREE.DataTexture(a, S, S, THREE.RGBAFormat);
    if (s) x.colorSpace = THREE.SRGBColorSpace;
    x.wrapS = x.wrapT = THREE.RepeatWrapping;
    x.generateMipmaps = true;
    x.minFilter = THREE.LinearMipmapLinearFilter;
    x.magFilter = THREE.LinearFilter;
    x.anisotropy = aniso;
    x.needsUpdate = true;
    return x;
  };
  return { map: t(col, 1), nor: t(nor, 0) };
}
var AREO, AN, prof, ovate, serr, B, maplePalm, mapleSugar, oak, LEAF, v_;
var init_leaves = __esm({
  "src/leaves.js"() {
    init_util();
    AN = 512;
    prof = (pts) => (t) => {
      for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) {
        const a = pts[i - 1], b = pts[i];
        return lerp(a[1], b[1], (t - a[0]) / (b[0] - a[0]));
      }
      return 0;
    };
    ovate = (w, p = 0.8, q = 0.9) => (t) => w * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, p))), q);
    serr = (f, n, a) => (t) => {
      const x = t * n % 1;
      return f(t) * (1 - a * x) + (f(t) > 4e-3 ? a * 0.012 * (1 - x) : 0);
    };
    B = (x, y, ang, len, half, o = {}) => ({ x, y, a: ang * Math.PI / 180, len, half, sec: 7, sa: 0.16, ...o });
    maplePalm = serr(prof([[0, 0.03], [0.18, 0.085], [0.42, 0.15], [0.62, 0.115], [0.82, 0.05], [1, 0]]), 17, 0.32);
    mapleSugar = prof([[0, 0.12], [0.2, 0.15], [0.42, 0.2], [0.5, 0.31], [0.56, 0.16], [0.7, 0.12], [0.76, 0.17], [0.82, 0.07], [1, 0]]);
    oak = (t) => {
      const e = prof([[0, 0.02], [0.1, 0.07], [0.3, 0.2], [0.6, 0.31], [0.78, 0.275], [0.88, 0.21], [0.95, 0.13], [0.985, 0.06], [1, 0]])(t);
      const l = Math.pow(Math.abs(Math.sin(Math.PI * (t * 5 + 0.12 + 0.25 * t * t))), 0.55);
      return e * lerp(0.56 + 0.44 * l, 1, smooth(0.86, 0.97, t));
    };
    LEAF = {
      oak: () => ({ W: 0.64, blades: [B(0, 0.06, 0, 0.94, oak, { sec: 6, sa: 0.2 })], stem: [[0, 0, 0, 0.08]], stemW: 0.02 }),
      jmaple: () => ({ W: 1.12, blades: [[0, 0.72], [37, 0.67], [-37, 0.67], [74, 0.54], [-74, 0.54], [116, 0.32], [-116, 0.32]].map(([a, l]) => B(0, 0.27, a, l, maplePalm, { sec: 9, sa: 0.1 })), stem: [[0, 0, 0, 0.28]], stemW: 0.016 }),
      smaple: () => ({ W: 1.22, blades: [[0, 0.76, 1], [50, 0.66, 1], [-50, 0.66, 1], [104, 0.4, 0.9], [-104, 0.4, 0.9]].map(([a, l]) => B(0, 0.23, a, l, mapleSugar, { sec: 6, sa: 0.16 })), stem: [[0, 0, 0, 0.24]], stemW: 0.016 }),
      birch: () => ({ W: 0.8, blades: [B(0, 0.14, 0, 0.86, serr(prof([[0, 0.06], [0.1, 0.3], [0.26, 0.42], [0.5, 0.3], [0.8, 0.1], [1, 0]]), 15, 0.2), { sec: 7, sa: 0.2 })], stem: [[0, 0, 0, 0.15]], stemW: 0.018 }),
      willow: () => ({ W: 0.19, blades: [B(0, 0.04, 0, 0.96, serr(ovate(0.078, 0.62, 0.95), 40, 0.1), { sec: 16, sa: 0.06 })], stem: [[0, 0, 0, 0.06]], stemW: 0.012 }),
      ginkgo: () => ({ W: 1.25, fan: 1, blades: [], stem: [[0, 0, 0, 0.36]], stemW: 0.02 }),
      cherry: () => ({ cells: [blossom(5, 0.47, 0.36, 1), { W: 0.56, blades: [B(0, 0.08, 0, 0.92, serr(ovate(0.24, 0.85, 0.9), 30, 0.14), { sec: 9, sa: 0.14 })], stem: [[0, 0, 0, 0.1]], stemW: 0.018 }] }),
      strap: () => ({ W: 0.1, blades: [B(0, 0, 0, 1, prof([[0, 0.034], [0.1, 0.044], [0.5, 0.042], [0.85, 0.02], [1, 0]]), { sec: 0, par: 1 })], stem: [] }),
      beech: () => ({ W: 0.72, blades: [B(0, 0.07, 0, 0.93, (t) => ovate(0.335, 0.82, 0.85)(t) * (1 + 0.03 * Math.sin(t * 70)), { sec: 9, sa: 0.14 })], stem: [[0, 0, 0, 0.09]], stemW: 0.018 }),
      aspen: () => ({ W: 0.86, blades: [B(0, 0.22, 0, 0.78, serr(prof([[0, 0.1], [0.08, 0.34], [0.28, 0.5], [0.5, 0.46], [0.78, 0.22], [0.93, 0.05], [1, 0]]), 18, 0.1), { sec: 5, sa: 0.22 })], stem: [[0, 0, 0, 0.23]], stemW: 0.014 }),
      poplar: () => ({ W: 1, blades: [B(0, 0.2, 0, 0.8, serr(prof([[0, 0.12], [0.12, 0.46], [0.26, 0.58], [0.5, 0.36], [0.8, 0.1], [1, 0]]), 20, 0.1), { sec: 6, sa: 0.18 })], stem: [[0, 0, 0, 0.21]], stemW: 0.016 }),
      baobab: () => ({ W: 1.12, blades: [[0, 0.66], [42, 0.62], [-42, 0.62], [86, 0.5], [-86, 0.5]].map(([a, l]) => B(0, 0.32, a, l, ovate(0.17, 1.15, 0.8), { sec: 8, sa: 0.12 })), stem: [[0, 0, 0, 0.33]], stemW: 0.02 }),
      acacia: () => bipinnate(8, 10),
      cypress: scales,
      spruce: () => needles(34, 0.2, 52, 0.06, { W: 0.4, stemW: 0.022 }),
      pine: () => needles(32, 0.42, 36, 0.028, { W: 0.62, stemW: 0.03, top: 0.7 }),
      olive: () => ({ W: 0.24, blades: [B(0, 0.05, 0, 0.95, ovate(0.095, 0.85, 0.75), { sec: 7, sa: 0.1 })], stem: [[0, 0, 0, 0.06]], stemW: 0.02 }),
      magnolia: () => ({ cells: [{ W: 0.46, blades: [B(0, 0.07, 0, 0.93, ovate(0.2, 0.9, 0.78), { sec: 10, sa: 0.12 })], stem: [[0, 0, 0, 0.08]], stemW: 0.024 }, { W: 0.62, blades: [B(0, 0, 0, 1, (t) => 0.28 * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, t * 0.94 + 0.05), 1.25)), 0.6), { sec: 0, petal: 1 })], stem: [] }] }),
      jacaranda: () => ({ cells: [{ W: 0.52, blades: [B(0, 0, 0, 0.62, prof([[0, 0.04], [0.3, 0.1], [0.7, 0.2], [1, 0.3]]), { sec: 0, petal: 1 }), B(0, 0.5, -32, 0.42, ovate(0.3, 0.9, 0.55), { petal: 1, sec: 0 }), B(0, 0.5, 32, 0.42, ovate(0.3, 0.9, 0.55), { petal: 1, sec: 0, ls: 0.3 }), B(0, 0.5, 0, 0.48, ovate(0.3, 0.9, 0.55), { petal: 1, sec: 0, ls: -0.2 })], stem: [] }, bipinnate(9, 9)] })
    };
    v_ = (y, S) => y / S;
  }
});

// src/grow.js
import * as THREE2 from "three";
function growTree(sp, seed) {
  const R = rng(seed), pos = [], nor = [], uv = [], wind = [], ao = [], idx = [], levelEnd = [], byLevel = [[], [], [], [], [], []], inst2 = [];
  const j = (a) => (R() * 2 - 1) * a;
  const put = sp.put;
  const leafAt = (p, d, w, o = {}) => inst2.push({ p: p.clone(), d: d.clone().normalize(), w, roll: j((put.roll ?? 40) * D), s: (1 + j(put.vary ?? 0.25)) * (o.s || 1) });
  function branch(level, p0, d0, len, r0, w0, gen = 0) {
    const L = sp.levels[level];
    let segs = Math.max(2, Math.round(L.segs || 8));
    const step = len / segs;
    let p = p0.clone(), d = d0.clone().normalize(), ph = [...w0];
    if (level === 1 && !w0[1]) ph = [R() * 6.28, 0, 0, 0];
    else if (level === 2 && !w0[3]) ph = [w0[0], w0[1], R() * 6.28, 0];
    const path = [], gn = (L.gn ?? 10) * D, wv = R() * 9;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, s = t * len, w = ph.slice();
      if (level === 1) w[1] = ph[1] + s * s / (s + 1.2);
      else if (level >= 2) w[3] = ph[3] + (level === 2 ? s * s / (s + 0.8) : s);
      let r = r0 * lerp(1, L.taper ?? 0.15, t);
      if (level === 0 && sp.trunk) r *= sp.trunk(t, s);
      path.push({ p: p.clone(), d: d.clone(), r, w, t, s });
      d.applyAxisAngle(perp(d), j(gn) + Math.sin(wv + t * 7) * gn * 0.35);
      d.applyAxisAngle(UP, j(gn) * 0.8);
      let y = (L.trop || 0) * step * (L.tropT ? t * 2 : 1);
      if (L.level) y -= d.y * Math.min(1, L.level * step);
      d.y += y;
      if (sp.ceil && p.y > sp.ceil * 0.8 && d.y > 0) d.y *= 0.45;
      d.normalize();
      p.addScaledVector(d, step);
      if (sp.floor && level >= 2 && i > 0 && p.y < sp.floor + R() * 0.7) {
        segs = i;
        len = i * step;
        break;
      }
      const g2 = sp.floor || 0.7;
      if (level && p.y < g2) p.y = g2 + (p.y - g2) * 0.2;
    }
    if (r0 > 4e-3) byLevel[Math.min(level, 5)].push(path);
    const at = (t) => {
      const f = clamp(t) * segs, i = Math.min(segs - 1, Math.floor(f)), k = f - i, a = path[i], b2 = path[i + 1];
      return { p: a.p.clone().lerp(b2.p, k), d: a.d.clone().lerp(b2.d, k).normalize(), r: lerp(a.r, b2.r, k), w: a.w.map((v, q) => lerp(v, b2.w[q], k)) };
    };
    const N2 = sp.levels[level + 1];
    if (L.fork) {
      if (gen > 0) {
        const n2 = L.fork + (R() < (L.forkVar || 0) ? 1 : 0), e2 = at(1), a0 = R() * 6.28;
        for (let i = 0; i < n2; i++) branch(Math.min(level + 1, sp.levels.length - 1), e2.p, conic(e2.d, perp(e2.d).applyAxisAngle(e2.d, a0 + i / n2 * 6.283 + j(0.35)), (L.forkAng + j(8)) * D), len * (L.forkLen || 0.8) * (1 + j(0.18)), e2.r * (L.forkR || 0.74), e2.w, gen - 1);
      }
    } else if (N2) {
      const n2 = Math.max(1, Math.round(N2.n * (level && N2.ref ? clamp(len / N2.ref, 0.35, 1.3) : 1))), f0 = N2.from ?? 0.25, f1 = N2.to ?? 0.98;
      let az = R() * 6.28;
      for (let i = 0; i < n2; i++) {
        const u = (i + 0.5 + j(0.3)) / n2;
        let t = N2.whorl ? lerp(f0, f1, Math.floor(i / N2.whorl) / Math.ceil(n2 / N2.whorl)) + j(7e-3) : lerp(f0, f1, u);
        t = clamp(t, 0, 0.995);
        const e2 = at(t), g2 = clamp((t - f0) / (f1 - f0));
        az += N2.whorl ? 6.283 / N2.whorl + j(0.25) + (i % N2.whorl ? 0 : 0.5) : GA + j(0.4);
        const ang = (lerp(N2.ang[0], N2.ang[1], g2) + j(N2.angVar ?? 8)) * D;
        let sd = perp(e2.d).applyAxisAngle(e2.d, az);
        if (N2.flat) sd = new V().crossVectors(e2.d, UP).normalize().multiplyScalar(i % 2 ? 1 : -1).add(new V(0, j(0.35), 0)).normalize();
        const l = (N2.abs ? N2.len : len * N2.len) * (N2.shape ? N2.shape(g2) : 1) * (1 + j(N2.lenVar ?? 0.18));
        if (l < 0.06) continue;
        branch(level + 1, e2.p, conic(e2.d, sd, ang), l, Math.min(e2.r * (N2.rr ?? 0.6), N2.rmax ?? 9, Math.max(6e-3, l * (N2.rl ?? 0.035))), e2.w);
      }
    }
    if (level >= (put.level ?? sp.levels.length - 1) && (!L.fork || gen <= (put.gen ?? 0))) {
      const n2 = put.per ? Math.max(1, Math.round(len * put.per)) : put.n || 0;
      for (let i = 0; i < n2; i++) {
        const e3 = at(lerp(put.from ?? 0.2, 1, (i + R() * 0.7) / n2));
        let sd = perp(e3.d).applyAxisAngle(e3.d, i * GA + j(0.5));
        if (put.flat) sd = new V().crossVectors(e3.d, UP).normalize().multiplyScalar(i % 2 ? 1 : -1);
        leafAt(e3.p, conic(e3.d, sd, ((put.ang ?? 50) + j(14)) * D), e3.w);
      }
      const e2 = at(1);
      if (put.crown) for (let i = 0; i < put.crown; i++) {
        const u = i / put.crown, a = lerp(6, 118, Math.pow(u, 0.8)) * D;
        leafAt(e2.p.clone().add(new V(0, -u * 0.35, 0)), conic(UP, new V(Math.cos(i * GA), 0, Math.sin(i * GA)), a), e2.w, { s: lerp(0.8, 1, smooth(0, 0.3, u)) });
      }
      else leafAt(e2.p, e2.d, e2.w, { s: put.tipS || 1 });
    }
  }
  const L0 = sp.levels[0];
  branch(0, new V(0, -0.3, 0), new V(j(sp.lean ?? 0.03) + (sp.tilt || 0), 1, j(sp.lean ?? 0.03)), L0.len, L0.r, [0, 0, 0, 0], sp.gen ?? 0);
  const box = new THREE2.Box3();
  inst2.forEach((i) => box.expandByPoint(i.p));
  const c = box.getCenter(new V()), e = box.getSize(new V()).multiplyScalar(0.5).addScalar(0.4);
  if (put.crown) {
    e.set(4, 3, 4);
    box.expandByScalar(2.2);
  }
  const H = box.max.y + 0.3, rad = Math.max(e.x, e.z), b = new V(), n = new V();
  byLevel.forEach((list, level) => {
    for (const path of list) {
      const r0 = path[0].r, sides = level === 0 ? sp.sides || 28 : clamp(Math.round(4 + r0 * 34), 4, 14), ru = Math.max(1, Math.round(r0 * 6.283 / (sp.barkU || 1))), vo = R(), base = pos.length / 3;
      const fr = perp(path[0].d);
      path.forEach((q) => {
        fr.addScaledVector(q.d, -fr.dot(q.d)).normalize();
        b.crossVectors(q.d, fr);
        const dd = Math.hypot((q.p.x - c.x) / e.x, (q.p.y - c.y) / e.y, (q.p.z - c.z) / e.z);
        const A = Math.min(lerp(sp.barkAO ?? 0.42, 1, smooth(0.35, 1.25, dd)), lerp(0.45, 1, smooth(-0.1, 0.9, q.p.y)));
        for (let k = 0; k <= sides; k++) {
          const th = k / sides * Math.PI * 2;
          n.copy(fr).multiplyScalar(Math.cos(th)).addScaledVector(b, Math.sin(th));
          let r = q.r;
          if (level === 0) {
            const f = Math.exp(-Math.max(0, q.s - 0.25) * (sp.flareK || 1.5) / Math.max(0.35, r0 * 1.4)), lb = sp.lobes || 5;
            r *= 1 + f * (sp.flare ?? 0.55) * (0.75 + 0.45 * Math.sin(th * lb + seed) + 0.2 * Math.sin(th * (lb * 2 - 1)));
            r *= 1 + (sp.flute || 0.03) * Math.sin(th * lb + q.s * 0.5 + Math.sin(q.s) * 0.6);
          }
          pos.push(q.p.x + n.x * r, q.p.y + n.y * r, q.p.z + n.z * r);
          nor.push(n.x, n.y, n.z);
          uv.push(k / sides * ru, q.s / (sp.barkV || 1.6) + vo);
          wind.push(...q.w);
          ao.push(A);
        }
      });
      for (let i = 0; i < path.length - 1; i++) for (let k = 0; k < sides; k++) {
        const x2 = base + i * (sides + 1) + k, y = x2 + sides + 1;
        idx.push(x2, x2 + 1, y, x2 + 1, y + 1, y);
      }
    }
    levelEnd.push(idx.length);
  });
  const g = new THREE2.BufferGeometry(), F = (a, s) => new THREE2.Float32BufferAttribute(a, s);
  g.setAttribute("position", F(pos, 3));
  g.setAttribute("normal", F(nor, 3));
  g.setAttribute("uv", F(uv, 2));
  g.setAttribute("aWind", F(wind, 4));
  g.setAttribute("aAO", F(ao, 1));
  g.setIndex(idx);
  for (let i = inst2.length - 1; i > 0; i--) {
    const k = Math.floor(R() * (i + 1));
    [inst2[i], inst2[k]] = [inst2[k], inst2[i]];
  }
  const N = inst2.length, mat = new Float32Array(N * 16), iw = new Float32Array(N * 4), ic = new Float32Array(N * 4), ir = new Float32Array(N * 2), m = new THREE2.Matrix4(), x = new V(), z = new V();
  inst2.forEach((q, i) => {
    const y = q.d;
    if (put.out) z.set(q.p.x - c.x, 0.15, q.p.z - c.z);
    else z.copy(UP);
    z.addScaledVector(y, -z.dot(y));
    if (z.lengthSq() < 1e-3) z.copy(perp(y));
    z.normalize().applyAxisAngle(y, q.roll);
    x.crossVectors(y, z);
    m.makeBasis(x, y, z).scale(new V(q.s, q.s, q.s)).setPosition(q.p);
    m.toArray(mat, i * 16);
    iw.set(q.w, i * 4);
    const dx = (q.p.x - c.x) / e.x, dy = (q.p.y - c.y) / e.y, dz = (q.p.z - c.z) / e.z, dd = Math.hypot(dx, dy, dz);
    n.set(dx / e.x, (dy + 0.15) / e.y, dz / e.z).normalize();
    ic.set([n.x, n.y, n.z, lerp(sp.ao ?? 0.34, 1, smooth(0.3, 0.98, dd)) * lerp(0.8, 1, clamp(dy * 0.5 + 0.5))], i * 4);
    ir.set([R(), R() * 6.283], i * 2);
  });
  return { geo: g, levelEnd, mat, iw, ic, ir, N, H, c, e, rad, tris: idx.length / 3 };
}
function buildSpray(s, W, nCells, q) {
  const P2 = [], U2 = [], PV = [], TN = [], I = [], R = rng(s.seed || 3), j = (a) => (R() * 2 - 1) * a;
  const NR = q === 2 ? [10, 28] : q === 1 ? s.res || [2, 2] : s.res0 || [1, 1];
  const leaf = (p, d, up, len, o = {}) => {
    const [nx, ny] = o.n || NR, c = o.cell || 0, w = W[c] * len * (o.wide || 1), y = d.clone().normalize(), z = up.clone().addScaledVector(y, -up.dot(y));
    if (z.lengthSq() < 1e-4) z.copy(perp(y));
    z.normalize();
    const x = new V().crossVectors(y, z), b = P2.length / 3, cu = o.curl ?? s.curl ?? 0.5, fo = o.fold ?? s.fold ?? 0.25, rn = R(), ph = R() * 6.28, wa = o.wave ?? s.wave ?? 0.04, cup = o.cup || 0;
    for (let v = 0; v <= ny; v++) for (let u = 0; u <= nx; u++) {
      const a = u / nx - 0.5, t = v / ny, th = cu * t, bent = Math.abs(cu) > 0.01, ly = bent ? Math.sin(th) / cu * len : t * len, lx = a * w;
      const lz = (bent ? -(1 - Math.cos(th)) / cu * len : 0) + Math.abs(lx) * fo + cup * lx * lx / len + Math.sin(t * 11 + ph + (a > 0 ? 1.3 : 0)) * wa * Math.abs(a) * 2 * len * Math.min(1, t * 3);
      P2.push(p.x + x.x * lx + y.x * ly + z.x * lz, p.y + x.y * lx + y.y * ly + z.y * lz, p.z + x.z * lx + y.z * ly + z.z * lz);
      U2.push((c + 4e-3 + u / nx * 0.992) / nCells, t);
      PV.push(p.x, p.y, p.z, ph);
      TN.push(rn, 0);
    }
    for (let v = 0; v < ny; v++) for (let u = 0; u < nx; u++) {
      const k = b + v * (nx + 1) + u;
      I.push(k, k + 1, k + nx + 1, k + 1, k + nx + 2, k + nx + 1);
    }
  };
  const stem = (pts, r0, r1, kind = 1, pv, sd) => {
    const n = sd || (q === 2 ? 10 : 3), b = P2.length / 3, fr = perp(pts[1].clone().sub(pts[0]).normalize()), rn = R(), ph = R() * 6.28, bb = new V();
    pts.forEach((p, i) => {
      const d = pts[i + 1] ? pts[i + 1].clone().sub(p) : p.clone().sub(pts[i - 1]);
      d.normalize();
      fr.addScaledVector(d, -fr.dot(d)).normalize();
      bb.crossVectors(d, fr);
      const r = lerp(r0, r1, i / (pts.length - 1)), o = pv || p;
      for (let k = 0; k < n; k++) {
        const a = k / n * Math.PI * 2, ca = Math.cos(a) * r, sa = Math.sin(a) * r;
        P2.push(p.x + fr.x * ca + bb.x * sa, p.y + fr.y * ca + bb.y * sa, p.z + fr.z * ca + bb.z * sa);
        U2.push(0.5, i / (pts.length - 1));
        PV.push(o.x, o.y, o.z, ph);
        TN.push(rn, kind);
      }
    });
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < n; k++) {
      const a = b + i * n + k, c = b + i * n + (k + 1) % n;
      I.push(a, c, a + n, c, c + n, a + n);
    }
  };
  const Z = new V(0, 0, 1), T = s.T || 0.4, curve = (t) => t < 0 ? new V(2.6 * t * (s.bow ?? 0.04) * T, t * T, 0) : new V(Math.sin(t * 2.6) * (s.bow ?? 0.04) * T, t * T, -(s.sag ?? 0.06) * T * t * t);
  const twig = () => {
    const p = [], n = q === 2 ? 26 : 2, t0 = q === 2 ? -1.5 / T : 0, r = (s.tr ?? 6e-3) * (q === 2 ? 0.62 : 1);
    for (let i = 0; i <= n; i++) p.push(curve(lerp(t0, 1, i / n)));
    stem(p, q === 2 ? r * 1.5 : r, r * 0.45);
  };
  const side = (a, az) => new V(Math.cos(az) * Math.sin(a), Math.cos(a), Math.sin(az) * Math.sin(a));
  const upFor = (d) => UP.clone().addScaledVector(d, -d.y);
  if (s.type === "alt" || s.type === "opp") {
    if (q) twig();
    const n = s.n, opp = s.type === "opp";
    for (let i = 0; i < n; i++) {
      const t = opp ? lerp(0.22, 0.97, Math.floor(i / 2) / Math.max(1, Math.ceil(n / 2) - 1)) : lerp(0.12, 1, i / (n - 1)), sg = i % 2 ? 1 : -1, last = i === n - 1 && !opp;
      const a = last ? 0.1 : (s.ang ?? 55) * D * (1 - t * 0.3) + j(0.16), az = (sg > 0 ? 0 : Math.PI) + (opp && Math.floor(i / 2) % 2 ? Math.PI / 2 * (s.dec ?? 0) : 0) + j(s.az ?? 0.5);
      const d = side(a, az);
      d.z -= (s.droop ?? 0.2) * (0.6 + R() * 0.8);
      leaf(curve(t), d, Z.clone().add(new V(j(0.35), j(0.2), j(0.2))), s.L * (1 - 0.3 * Math.abs(t - 0.5)) * (1 + j(0.16)));
    }
  } else if (s.type === "whorl") {
    if (q) twig();
    for (let i = 0; i < s.n; i++) {
      const ring = i / s.n, d = side(lerp(s.a0 ?? 30, s.a1 ?? 100, ring) * D, i * GA);
      leaf(curve(lerp(1, 0.72, ring)), d, upFor(d), s.L * (1 + j(0.15)));
    }
  } else if (s.type === "bloom") {
    for (let i = 0; i < s.petals; i++) {
      const r = i / s.petals, d = side(lerp(s.a0, s.a1, r) * D, i * GA);
      leaf(new V(0, (s.lift || 0) - r * 0.02, 0), d, upFor(d), s.L * (0.82 + 0.18 * r), { cell: 1, curl: -0.75, cup: 1.1, fold: 0, wave: 0.015, n: q === 2 ? [10, 14] : q ? [2, 4] : [1, 2] });
    }
    if (q) stem([new V(0, s.lift || 0, 0), new V(0, (s.lift || 0) + 0.07, 0)], 0.022, 8e-3, 3);
  } else if (s.type === "card") {
    if (q === 2 && s.needle) {
      const pts = [];
      for (let i = 0; i <= 20; i++) pts.push(curve(i / 20));
      const twigs = [{ p: pts, r: (s.tr || 7e-3) * 0.7 }];
      stem([curve(-1.5 / T), curve(-0.5), curve(0)], (s.tr || 7e-3) * 0.9, (s.tr || 7e-3) * 0.7);
      for (let i = 0; i < (s.side || 0); i++) {
        const t = 0.12 + 0.7 * i / s.side, l = T * 0.46 * (1 - t * 0.6), o = curve(t), dd = side(0.95, (i % 2 ? 0 : Math.PI) + j(0.3));
        twigs.push({ r: 4e-3, p: Array.from({ length: 9 }, (_, k) => o.clone().addScaledVector(dd, l * k / 8).add(new V(0, l * 0.16 * (k / 8) ** 2, 0))) });
      }
      const nd = s.needle;
      for (const tw of twigs) {
        stem(tw.p, tw.r, tw.r * 0.5);
        let L = 0;
        for (let i = 1; i < tw.p.length; i++) L += tw.p[i].distanceTo(tw.p[i - 1]);
        const n = Math.round(L * nd.d);
        for (let i = 0; i < n; i++) {
          if (i / n < (nd.from || 0)) continue;
          const f = (i + 0.5) / n * (tw.p.length - 1), k = Math.min(tw.p.length - 2, Math.floor(f)), o = tw.p[k].clone().lerp(tw.p[k + 1], f - k), dd = tw.p[k + 1].clone().sub(tw.p[k]).normalize();
          const v = conic(dd, perp(dd).applyAxisAngle(dd, i * GA), (nd.a * (1 - 0.55 * (i / n) ** 3) + j(9)) * D), l = nd.l * (1 + j(0.16));
          v.z += nd.lift || 0;
          v.normalize();
          const bow = perp(v).multiplyScalar(l * 0.05 * j(1));
          stem([o, o.clone().addScaledVector(v, l * 0.35).add(bow), o.clone().addScaledVector(v, l * 0.8).add(bow), o.clone().addScaledVector(v, l)], nd.w, nd.w * 0.35, 2, o, 5);
        }
      }
    } else {
      for (const c of s.cards) {
        if (!q && c.hi) continue;
        const d = side(c.a * D, c.az * D), up = c.flat ? Z : new V(Math.sin(c.r * D), 0, Math.cos(c.r * D));
        leaf(curve(c.t || 0), d, up, s.L * (c.s || 1), q === 2 ? { n: [8, 20] } : {});
      }
    }
  } else if (s.type === "cluster") {
    if (q) twig();
    for (let i = 0; i < s.n; i++) {
      const d = side(lerp(12, s.spread ?? 105, Math.sqrt((i + 0.5) / s.n)) * D, i * GA), o = curve(1), pl = s.ped * (1 + j(0.3)), e = o.clone().addScaledVector(d, pl);
      if (q) stem([o, o.clone().addScaledVector(d, pl * 0.5).add(new V(0, pl * 0.06, 0)), e], 22e-4, 22e-4, 1, o);
      const face = d.clone().add(new V(j(0.4), j(0.4) + 0.1, j(0.4))).normalize(), y = perp(face).applyAxisAngle(face, R() * 6), L = s.L * (1 + j(0.12));
      leaf(e.addScaledVector(y, -L / 2), y, face, L, { curl: 0.02, fold: 0.28, wave: 0.02, n: q === 2 ? [14, 14] : q ? [2, 2] : [1, 1] });
    }
    for (let i = 0; i < (s.leaves || 0); i++) leaf(curve(0.5 + 0.15 * i), side(0.9 + j(0.3), i * 2.1), Z, s.leafL, { cell: 1, curl: 0.3 });
  } else if (s.type === "panicle") {
    if (q) twig();
    for (let i = 0; i < s.n; i++) {
      const t = lerp(0.15, 1, i / s.n), d = side((95 - 50 * t) * D, i * GA), o = curve(t), e = o.clone().addScaledVector(d, s.ped * (1.15 - t * 0.75));
      if (q) stem([o, e], 25e-4, 2e-3, 1, o);
      d.y -= 0.25;
      leaf(e, d, perp(d), s.L * (1.1 - 0.3 * t), { curl: 0.35, fold: 0.4, n: q === 2 ? [10, 14] : q ? [2, 2] : [1, 1] });
    }
    for (let i = 0; i < (s.leaves || 0); i++) {
      const d = side(1.25, i * Math.PI + 0.3);
      d.z -= 0.3;
      leaf(curve(0.05), d, Z, s.leafL, { cell: 1, curl: 0.6 });
    }
  } else if (s.type === "frond") {
    const n = q === 2 ? 64 : q ? s.n : Math.round(s.n * 0.5), C = s.arc, pt = (t) => new V(0, Math.sin(C * t) / C * T, -(1 - Math.cos(C * t)) / C * T), pts = [], m = q ? 12 : 5;
    for (let i = 0; i <= m; i++) pts.push(pt(i / m));
    stem(pts, 0.05, 8e-3, 1, new V());
    for (let i = 0; i < n; i++) for (const sg of [-1, 1]) {
      const t = lerp(0.16, 0.995, i / (n - 1)), o = pt(t), tn = pt(t + 0.01).sub(pt(t - 0.01)).normalize(), nz = new V(0, -tn.z, tn.y);
      const d = conic(tn, new V(sg, 0, 0), lerp(72, 24, Math.pow(t, 1.4)) * D).addScaledVector(nz, 0.18 + j(0.06)), l = s.L * Math.pow(Math.sin(Math.PI * lerp(0.2, 0.92, t)), 0.7) * (1 + j(0.08));
      leaf(o, d, nz, l, { curl: s.lc * (1 + j(0.3)), fold: 0.5, wide: q ? 1 : 2, n: q === 2 ? [4, 16] : q ? [2, 4] : [1, 2] });
    }
  }
  const g = new THREE2.BufferGeometry(), F = (a, k) => new THREE2.Float32BufferAttribute(a, k);
  g.setAttribute("position", F(P2, 3));
  g.setAttribute("uv", F(U2, 2));
  g.setAttribute("aPivot", F(PV, 4));
  g.setAttribute("aTint", F(TN, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
var V, D, GA, UP, perp, conic;
var init_grow = __esm({
  "src/grow.js"() {
    init_util();
    V = THREE2.Vector3;
    D = Math.PI / 180;
    GA = 137.508 * D;
    UP = new V(0, 1, 0);
    perp = (d) => {
      const a = Math.abs(d.y) < 0.95 ? UP : new V(1, 0, 0);
      return new V().crossVectors(a, d).normalize();
    };
    conic = (d, sd, a) => d.clone().multiplyScalar(Math.cos(a)).addScaledVector(sd, Math.sin(a));
  }
});

// src/materials.js
import * as THREE3 from "three";
function treeUniforms(sp, H) {
  return { uFlex: { value: sp.flex }, uH: { value: H }, uFlut: { value: sp.flut }, uLodS: { value: 1 }, uTree: { value: new THREE3.Vector3(sp.x, sp.seed * 1.7, sp.z) }, uFade: { value: 0 } };
}
function leafMaterial(tex, sp, u, o = {}) {
  const c = (h) => new THREE3.Color(h);
  const far = !!o.far, m = far ? new THREE3.MeshLambertMaterial({ map: tex.map, side: THREE3.DoubleSide, alphaToCoverage: true }) : new THREE3.MeshStandardMaterial({ map: tex.map, normalMap: tex.det, roughness: sp.gloss ?? 0.52, metalness: 0, side: THREE3.DoubleSide, alphaToCoverage: true });
  if (!far) m.normalScale.set(o.ns ?? 0.8, o.ns ?? 0.8);
  const un = { ...u, uStem: { value: c(sp.pal.stem || sp.bark[1]) }, uNeedle: { value: c(sp.pal.base) }, uBack: { value: c(sp.pal.back || sp.pal.vein) }, uBackK: { value: sp.pal.back ? 0.75 : 0.22 }, uTrans: { value: sp.trans ?? 1 }, uBend: { value: o.bend ?? 0.62 }, uVary: { value: o.vary ?? 1 } };
  return patch(m, un, far ? "leaff" : "leaf", (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\n" + LEAFV).replace("#include <beginnormal_vertex>", "vec3 objectNormal=normal;vec3 fp=position;flutter(fp,objectNormal);vC=vec4(normalize(normalMatrix*iCrown.xyz),iCrown.w);vT=vec3(aTint,iRnd.x);").replace("#include <begin_vertex>", "vec3 transformed=fp;").replace("#include <project_vertex>", PROJ("settle(transformed)")).replace("#include <worldpos_vertex>", WPOS);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\n" + (far ? AMBG : "") + IGN + "varying vec4 vC;varying vec3 vT;uniform vec3 uStem,uNeedle,uBack;uniform float uBackK,uTrans,uBend,uVary;float gThick=1.;").replace("#include <map_fragment>", ALPHA + `
${far ? " vec4 det=vec4(.5,.5,.36,.6);" : " vec4 det=texture2D(normalMap,vMapUv);"}
 if(vT.y>.5){tx.rgb=vT.y<1.5?uStem:vT.y<2.5?uNeedle*(.75+.6*vT.x):vec3(.62,.55,.2);det=vec4(.5,.5,vT.y>1.5?.35:0.,.6);}
 else{float f=mix(.5,vT.x,uVary),r=mix(.5,vT.z,uVary);tx.rgb*=mix(vec3(.8,.87,.74),vec3(1.2,1.12,1.1),f)*(.84+.32*r);
  if(!gl_FrontFacing)tx.rgb=mix(tx.rgb,uBack*(.55+.45*tx.rgb),uBackK);}
 gThick=det.b;diffuseColor*=tx;`).replace("#include <alphatest_fragment>", `float fw=max(fwidth(diffuseColor.a),.001);diffuseColor.a=clamp((diffuseColor.a-.46)/fw+.5,0.,1.);
 if(vT.y>.5)diffuseColor.a=1.;if(diffuseColor.a<.04||ign(gl_FragCoord.xy)>=uFade)discard;`).replace("#include <roughnessmap_fragment>", "float roughnessFactor=clamp(roughness+(det.a-.5)*.5+(gl_FrontFacing?0.:.2),.2,1.);").replace("#include <normal_fragment_maps>", far ? "normal=normalize(mix(normal,normalize(vC.xyz),uBend));" : `if(vT.y<.5){vec3 mapN=vec3(det.xy*2.-1.,0.);mapN.z=sqrt(max(.05,1.-dot(mapN.xy,mapN.xy)));mapN.xy*=normalScale;normal=normalize(tbn*mapN);}
 vec3 leafN=normal;normal=normalize(mix(normal,normalize(vC.xyz),uBend));`).replace(far ? "#include <lights_lambert_pars_fragment>" : "#include <lights_physical_pars_fragment>", (far ? "#include <lights_lambert_pars_fragment>" : "#include <lights_physical_pars_fragment>") + `
 void RE_Direct_Leaf(const in IncidentLight directLight,const in vec3 gp,const in vec3 N,const in vec3 V,const in vec3 cN,const in ${far ? "LambertMaterial" : "PhysicalMaterial"} material,inout ReflectedLight r){
  ${far ? "RE_Direct_Lambert" : "RE_Direct_Physical"}(directLight,gp,N,V,cN,material,r);
  vec3 L=directLight.direction;float back=saturate(-dot(N,L)*.8+.2),fs=pow(saturate(dot(V,-L)),5.);
  vec3 c=material.diffuseColor,t=c*(c/max(max(c.r,max(c.g,c.b)),.02)+.35)*1.5;
  r.directDiffuse+=directLight.color*t*gThick*uTrans*(back*.62+fs*.9)*RECIPROCAL_PI;}
 #undef RE_Direct
 #define RE_Direct RE_Direct_Leaf`).replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
 ${far ? AMBF : ""}float ao=vC.w;reflectedLight.indirectDiffuse*=ao;reflectedLight.indirectSpecular*=ao*ao*.8;reflectedLight.directDiffuse*=mix(${far ? 0.3 : 0.5},1.,ao);reflectedLight.directSpecular*=ao;`);
  });
}
function leafDepth(tex, u) {
  const m = new THREE3.MeshDepthMaterial({ depthPacking: THREE3.BasicDepthPacking, map: tex.map, side: THREE3.DoubleSide });
  return patch(m, u, "leafd", (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\n" + LEAFV).replace("#include <begin_vertex>", "vec3 transformed=position,nn=normal;flutter(transformed,nn);vT=vec3(aTint,0.);").replace("#include <project_vertex>", PROJ("settle(transformed)"));
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\n" + IGN + "varying vec3 vT;").replace("#include <map_fragment>", ALPHA + "if(tx.a<.5||ign(gl_FragCoord.xy)>=uFade)discard;");
  });
}
function barkMaterial(tex, u) {
  const m = new THREE3.MeshLambertMaterial({ map: tex.map, normalMap: tex.nor });
  m.normalScale.set(1.1, 1.1);
  return patch(m, u, "bark", (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\n" + BARKV).replace("#include <begin_vertex>", "vec3 transformed=position;vA=aAO;vP=position;").replace("#include <project_vertex>", PROJ("transformed+sway(transformed,aWind,gust(transformed.xz+uTree.xz))")).replace("#include <worldpos_vertex>", WPOS);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\n" + AMBG + IGN + "varying float vA;varying vec3 vP;").replace("#include <map_fragment>", `vec4 tx=texture2D(map,vMapUv);float lum=dot(tx.rgb,vec3(.3,.6,.1));
 float ms=sin(vP.x*3.1+vP.y*2.3)*sin(vP.z*3.7-vP.y*1.1)*.5+.5;float moss=exp(-max(vP.y,0.)*.9)*smoothstep(.25,.9,ms+(.35-lum)*.9);
 tx.rgb=mix(tx.rgb,vec3(.085,.12,.03)*(.6+lum*2.2),moss*.75);diffuseColor*=tx;if(ign(gl_FragCoord.xy)>=uFade)discard;`).replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n" + AMBF + "reflectedLight.indirectDiffuse*=vA;reflectedLight.indirectSpecular*=vA*vA;reflectedLight.directDiffuse*=mix(.6,1.,vA);");
  });
}
function barkDepth(u) {
  const m = new THREE3.MeshDepthMaterial({ depthPacking: THREE3.BasicDepthPacking });
  return patch(m, u, "barkd", (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\n" + TREE + "attribute vec4 aWind;").replace("#include <project_vertex>", PROJ("transformed+sway(transformed,aWind,gust(transformed.xz+uTree.xz))"));
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\n" + IGN).replace("#include <map_fragment>", "if(ign(gl_FragCoord.xy)>=uFade)discard;");
  });
}
var AMB, AMBG, AMBF, U, WIND, TREE, LEAFV, PROJ, WPOS, IGN, patch, ALPHA, BARKV;
var init_materials = __esm({
  "src/materials.js"() {
    AMB = { uSkyA: { value: new THREE3.Color() }, uGndA: { value: new THREE3.Color() } };
    AMBG = "uniform vec3 uSkyA,uGndA;\n";
    AMBF = "{float uy=dot(normal,normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz))*.5+.5;reflectedLight.indirectDiffuse+=mix(uGndA,uSkyA,uy)*material.diffuseColor;}\n";
    U = { uPh: { value: 0 }, uWind: { value: 0.5 }, uDir: { value: new THREE3.Vector2(0.94, 0.34).normalize() } };
    WIND = /* glsl */
    `
uniform float uPh,uWind;uniform vec2 uDir;
// gust fronts that travel across the whole meadow along the wind
float gust(vec2 p){float a=dot(p,uDir),c=dot(p,vec2(-uDir.y,uDir.x));
 float s=sin(a*.10-uPh*.9+sin(c*.06+uPh*.13)*1.6)*.5+.5,t=sin(a*.23-uPh*1.7+c*.11)*.5+.5,m=sin(uPh*.21+a*.02)*.5+.5;
 return mix(.22,1.,s*s)*(.65+.35*t)*(.55+.45*m);}
`;
    TREE = WIND + /* glsl */
    `
uniform float uFlex,uH,uFlut,uLodS;uniform vec3 uTree;
vec3 sway(vec3 p,vec4 w,float g){
 float h=clamp(p.y/uH,0.,1.2),k=uWind*uFlex,h2=h*h;
 vec3 d=vec3(uDir.x,0.,uDir.y),s=vec3(-uDir.y,0.,uDir.x);
 float T=h2*uH*.030*k*(g*1.15+.3*sin(uPh*1.3+uTree.y));
 vec3 o=d*T+s*h2*uH*.008*k*sin(uPh*1.05+uTree.y*2.);o.y-=T*T/uH*.6;
 float b1=sin(uPh*2.3+w.x)*.6+sin(uPh*3.9+w.x*1.7)*.3;
 o+=w.y*k*.05*(d*(g*.9+b1*.5)+vec3(0.,b1*.7,0.)+s*.4*sin(uPh*2.+w.x*3.));
 float b2=sin(uPh*4.1+w.z)*.55+sin(uPh*6.7+w.z*1.9)*.3;
 o+=w.w*k*.075*(d*(g*1.1+b2*.5)+vec3(0.,b2*.6,0.)+s*.45*sin(uPh*3.4+w.z*2.));
 return o;}
`;
    LEAFV = TREE + /* glsl */
    `
attribute vec4 aPivot,iWind,iCrown;attribute vec2 aTint,iRnd;
varying vec4 vC;varying vec3 vT;
vec3 rotA(vec3 v,vec3 k,float a){float c=cos(a),s=sin(a);return v*c+cross(k,v)*s+k*dot(k,v)*(1.-c);}
float gG;
void flutter(inout vec3 p,inout vec3 n){
 float g=gG=gust(instanceMatrix[3].xz+uTree.xz),f=aPivot.w+iRnd.y;
 float a=(sin(uPh*7.3+f)*.24+sin(uPh*12.1+f*2.3)*.13)*uFlut*uWind*(.3+g)+g*uWind*.16;
 vec3 k=normalize(vec3(sin(f),.35,cos(f)));vec3 q=rotA(p-aPivot.xyz,k,a);n=rotA(n,k,a);
 p=aPivot.xyz*mix(1.,uLodS,.45)+q*uLodS;}
vec3 settle(vec3 t){vec3 tl=(instanceMatrix*vec4(t,1.)).xyz;vec4 w=iWind;float r=length(tl-instanceMatrix[3].xyz);w.w+=r*.8;return tl+sway(tl,w,gG);}
`;
    PROJ = (e) => `vec3 tl=${e};vec4 mvPosition=modelViewMatrix*vec4(tl,1.);gl_Position=projectionMatrix*mvPosition;`;
    WPOS = "vec4 worldPosition=modelMatrix*vec4(tl,1.);";
    IGN = "float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}\nuniform float uFade;\n";
    patch = (m, u, key, fn) => {
      m.userData.u = u;
      m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, U, AMB, u);
        fn(s);
      };
      m.customProgramCacheKey = () => key;
      return m;
    };
    ALPHA = /* glsl */
    `
 vec4 tx=texture2D(map,vMapUv);vec2 tsz=vec2(textureSize(map,0)),ddx=dFdx(vMapUv*tsz),ddy=dFdy(vMapUv*tsz);
 float lod=max(0.,.5*log2(max(dot(ddx,ddx),dot(ddy,ddy))));tx.a*=1.+lod*.24;
 if(vT.y>.5)tx.a=1.;
`;
    BARKV = TREE + "attribute vec4 aWind;attribute float aAO;varying float vA;varying vec3 vP;\n";
  }
});

// src/bake.js
import * as THREE4 from "three";
function bakeSpray(r, geo, tex, sp) {
  const S = 256, g = geo;
  g.computeBoundingBox();
  const b = g.boundingBox, rx = Math.max(Math.abs(b.min.x), b.max.x) * 1.02, z0 = b.min.z, z1 = b.max.z, y0 = b.min.y, y1 = b.max.y;
  const rt = new THREE4.WebGLRenderTarget(S * 2, S, { samples: 4, generateMipmaps: true, minFilter: THREE4.LinearMipmapLinearFilter, colorSpace: THREE4.SRGBColorSpace, anisotropy: 4 });
  const m = new THREE4.ShaderMaterial({
    side: THREE4.DoubleSide,
    uniforms: { map: { value: tex.map }, st: { value: new THREE4.Color(sp.pal.stem || sp.bark[1]) }, nd: { value: new THREE4.Vector3() } },
    vertexShader: "attribute vec2 aTint;varying vec2 vU,vT;varying vec3 vN;void main(){vU=uv;vT=aTint;vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `uniform sampler2D map;uniform vec3 st;varying vec2 vU,vT;varying vec3 vN;void main(){vec4 t=texture2D(map,vU);if(vT.y>.5)t=vec4(st,1.);if(t.a<.45)discard;t.rgb*=mix(vec3(.82,.88,.76),vec3(1.18,1.1,1.08),vT.x)*(.72+.34*abs(vN.z));gl_FragColor=vec4(t.rgb,1.);}`
  });
  const s = new THREE4.Scene(), mesh = new THREE4.Mesh(g, m);
  mesh.frustumCulled = false;
  s.add(mesh);
  const cam = new THREE4.OrthographicCamera(), A = tex.avg.map((v) => Math.pow(v / 255, 2.2));
  const bg = new THREE4.Mesh(new THREE4.PlaneGeometry(2, 2), new THREE4.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { c: { value: new THREE4.Vector3(...A) } }, vertexShader: "void main(){gl_Position=vec4(position.xy,0.,1.);}", fragmentShader: "uniform vec3 c;void main(){gl_FragColor=vec4(c,0.);}" }));
  bg.frustumCulled = false;
  bg.renderOrder = -1;
  s.add(bg);
  const old = r.getRenderTarget(), oc = r.getClearColor(new THREE4.Color()), oa = r.getClearAlpha(), ac = r.autoClear;
  r.autoClear = false;
  r.setRenderTarget(rt);
  r.setClearColor(new THREE4.Color(A[0], A[1], A[2]), 0);
  rt.scissorTest = false;
  rt.viewport.set(0, 0, S * 2, S);
  r.clear();
  const D2 = 20, view = (x, w, right, left, pos) => {
    cam.left = left;
    cam.right = right;
    cam.top = y1;
    cam.bottom = y0;
    cam.near = 0.01;
    cam.far = D2 * 2;
    cam.updateProjectionMatrix();
    cam.position.copy(pos);
    cam.up.set(0, 1, 0);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    rt.viewport.set(x, 0, w, S);
    r.setRenderTarget(rt);
    r.render(s, cam);
  };
  view(0, S, rx, -rx, new THREE4.Vector3(0, 0, D2));
  view(S, S, -z0, -z1, new THREE4.Vector3(D2, 0, 0));
  rt.viewport.set(0, 0, S * 2, S);
  r.setRenderTarget(old);
  r.setClearColor(oc, oa);
  r.autoClear = ac;
  m.dispose();
  bg.material.dispose();
  bg.geometry.dispose();
  const P2 = [-rx, y0, 0, rx, y0, 0, -rx, y1, 0, rx, y1, 0, 0, y0, z1, 0, y0, z0, 0, y1, z1, 0, y1, z0], U2 = [0, 0, 0.498, 0, 0, 1, 0.498, 1, 0.502, 0, 1, 0, 0.502, 1, 1, 1], I = [0, 1, 2, 1, 3, 2, 4, 5, 6, 5, 7, 6], o = new THREE4.BufferGeometry(), F = (a, n) => new THREE4.Float32BufferAttribute(a, n);
  o.setAttribute("position", F(P2, 3));
  o.setAttribute("uv", F(U2, 2));
  o.setIndex(I);
  o.computeVertexNormals();
  const pv = [], tn = [];
  for (let i = 0; i < 8; i++) {
    pv.push(0, 0, 0, 0);
    tn.push(0.5, 0);
  }
  o.setAttribute("aPivot", F(pv, 4));
  o.setAttribute("aTint", F(tn, 2));
  return { map: rt.texture, det: flat, geo: o, rt };
}
var flat;
var init_bake = __esm({
  "src/bake.js"() {
    flat = new THREE4.DataTexture(new Uint8Array([128, 128, 185, 150]), 1, 1);
    flat.needsUpdate = true;
  }
});

// src/kit.js
import * as THREE5 from "three";
function share(g) {
  const o = new THREE5.BufferGeometry();
  for (const k in g.attributes) o.setAttribute(k, g.attributes[k]);
  o.setIndex(g.index);
  return o;
}
function depth(m) {
  m.depthPacking = Number.parseInt(THREE5.REVISION) >= 182 ? THREE5.BasicDepthPacking : THREE5.RGBADepthPacking;
  return m;
}
var NAMES, TREE_LIST, inst, TwentyTrees;
var init_kit = __esm({
  "src/kit.js"() {
    init_species();
    init_leaves();
    init_grow();
    init_materials();
    init_bake();
    NAMES = { oak: "English oak", jmaple: "Japanese maple", birch: "Silver birch", willow: "Weeping willow", pine: "Scots pine", spruce: "Norway spruce", ginkgo: "Ginkgo", cherry: "Yoshino cherry", palm: "Coconut palm", beech: "European beech", aspen: "Quaking aspen", poplar: "Lombardy poplar", baobab: "Baobab", acacia: "Umbrella thorn", cypress: "Italian cypress", smaple: "Sugar maple", olive: "Olive", magnolia: "Southern magnolia", jacaranda: "Jacaranda", dragon: "Dragon tree" };
    TREE_LIST = SPECIES.map((s) => ({ id: s.id, name: NAMES[s.id] }));
    inst = (a, n) => new THREE5.InstancedBufferAttribute(a, n);
    TwentyTrees = class {
      /** options: wind 0 (still) to 1 (gale), windDirection [x,z], textureSize 256 to 1024 */
      constructor(renderer, { wind = 0.5, windDirection = [0.94, 0.34], textureSize = 512 } = {}) {
        if (!renderer || !renderer.isWebGLRenderer) throw new Error("TwentyTrees needs a THREE.WebGLRenderer as its first argument.");
        this.renderer = renderer;
        this.wind = wind;
        this.windDirection = new THREE5.Vector2(...windDirection).normalize();
        this.textureSize = textureSize;
        this.trees = /* @__PURE__ */ new Set();
        this._kinds = /* @__PURE__ */ new Map();
        this._phase = 0;
        this._wind = wind * 1.7;
      }
      _kind(id) {
        let k = this._kinds.get(id);
        if (k) return k;
        const sp = SPECIES.find((s) => s.id === id);
        if (!sp) throw new Error(`Unknown tree "${id}". Use one of: ${SPECIES.map((s) => s.id).join(", ")}`);
        const an = Math.min(8, this.renderer.capabilities.getMaxAnisotropy()), tex = leafTextures(sp.leaf, sp.pal, this.textureSize, an), bark = barkTextures(...sp.bark, this.textureSize, an);
        const hi = buildSpray(sp.spray, tex.W, tex.n, 1), bake = bakeSpray(this.renderer, hi, tex, sp), bloom = sp.bloom ? buildSpray(sp.bloom, tex.W, tex.n, 1) : null;
        k = { sp, tex, bark, hi, bake, bloom };
        this._kinds.set(id, k);
        return k;
      }
      /** Grow one tree. options: seed (another number grows another shape), castShadow, receiveShadow */
      create(id, { seed, castShadow = true, receiveShadow = true } = {}) {
        const k = this._kind(id), { sp, tex } = k, G = growTree(sp, seed ?? sp.seed), group = new THREE5.Group();
        group.name = NAMES[id];
        const u = treeUniforms(sp, G.H);
        u.uFade.value = 2;
        u.uPh = { value: 0 };
        u.uWind = { value: 0 };
        u.uDir = { value: new THREE5.Vector2(1, 0) };
        u.uTree.value.set(0, (seed ?? sp.seed) * 1.7, 0);
        const A = [inst(G.iw, 4), inst(G.ic, 4), inst(G.ir, 2)], put = (g, a) => {
          g.setAttribute("iWind", a[0]);
          g.setAttribute("iCrown", a[1]);
          g.setAttribute("iRnd", a[2]);
          return g;
        };
        const ball = new THREE5.Sphere(new THREE5.Vector3(G.c.x, G.H * 0.5, G.c.z), Math.hypot(G.H * 0.5, G.rad) * 1.2 + 1);
        const mesh = (g, m, d, n, im2) => {
          const x = new THREE5.InstancedMesh(g, m, n);
          x.instanceMatrix = im2;
          x.customDepthMaterial = depth(d);
          x.castShadow = castShadow;
          x.receiveShadow = receiveShadow;
          x.boundingSphere = ball.clone();
          group.add(x);
          return x;
        };
        const im = inst(G.mat, 16), leafM = leafMaterial(tex, sp, u), leafD = leafDepth(tex, u), fu = { ...u, uLodS: { value: 1 } };
        const leaves = mesh(put(share(k.hi), A), leafM, leafD, G.N, im);
        leaves.castShadow = false;
        const crown = mesh(put(share(k.bake.geo), A), leafMaterial(k.bake, { ...sp, pal: { ...sp.pal, back: null, vein: "#8fae52" } }, fu, { bend: 0.74, vary: 0.75, far: 1 }), leafDepth(k.bake, fu), G.N, im);
        let bloom = null;
        if (k.bloom) {
          const keep = [];
          for (let i = 0; i < G.N; i++) if (G.ic[i * 4 + 3] > 0.8 && keep.length < G.N * sp.bloom.frac) keep.push(i);
          const take = (a, n) => {
            const o = new Float32Array(keep.length * n);
            keep.forEach((i, q) => o.set(a.subarray(i * n, i * n + n), q * n));
            return inst(o, n);
          };
          if (keep.length) bloom = mesh(put(share(k.bloom), [take(G.iw, 4), take(G.ic, 4), take(G.ir, 2)]), leafM, leafD, keep.length, take(G.mat, 16));
        }
        const wood = new THREE5.Mesh(G.geo, barkMaterial(k.bark, u));
        wood.customDepthMaterial = depth(barkDepth(u));
        wood.castShadow = castShadow;
        wood.receiveShadow = receiveShadow;
        G.geo.boundingSphere = ball.clone();
        group.add(wood);
        const t = { group, G, sp, u, fu, leaves, crown, bloom, wood, max: Math.min(1, 32e4 / (G.N * k.hi.index.count / 3)) };
        leaves.count = Math.max(24, Math.round(G.N * t.max));
        group.userData.tree = { id, name: NAMES[id], height: G.H, radius: G.rad };
        group.userData.handle = t;
        Object.defineProperty(group.userData, "handle", { enumerable: false });
        this.trees.add(t);
        this._place(t);
        return group;
      }
      _place(t) {
        const q = this._q || (this._q = { p: new THREE5.Vector3(), r: new THREE5.Quaternion(), s: new THREE5.Vector3(), d: new THREE5.Vector3() });
        t.group.updateWorldMatrix(true, false);
        t.group.matrixWorld.decompose(q.p, q.r, q.s);
        q.r.invert();
        q.d.set(this.windDirection.x, 0, this.windDirection.y).applyQuaternion(q.r);
        t.u.uDir.value.set(q.d.x, q.d.z).normalize();
        q.d.copy(q.p).applyQuaternion(q.r).divide(q.s);
        t.u.uTree.value.x = q.d.x;
        t.u.uTree.value.z = q.d.z;
        t.u.uPh.value = this._phase;
        t.u.uWind.value = this._wind;
        return q;
      }
      /** Call once a frame. With a camera, far trees switch to lighter foliage. */
      update(dt, camera) {
        dt = Math.min(0.1, Math.max(0, dt || 0));
        this._wind += (this.wind * 1.7 - this._wind) * Math.min(1, dt * 1.6);
        this._phase += dt * (0.35 + this._wind * 0.95);
        const e = camera && (this._e || (this._e = new THREE5.Vector3())).setFromMatrixPosition(camera.matrixWorld);
        for (const t of this.trees) {
          const q = this._place(t);
          if (!e) continue;
          const H = t.G.H * q.s.y, d = Math.hypot(e.x - q.p.x, e.y - (q.p.y + H * 0.5), e.z - q.p.z), zoom = camera.projectionMatrix.elements[5], part = camera.isOrthographicCamera ? H * zoom : H * zoom / Math.max(d, 0.01);
          t.leaves.visible = part > 0.85;
          const f = t.leaves.visible ? 1 : Math.min(1, Math.max(0.4, part * 1.6));
          t.crown.count = Math.round(t.G.N * f);
          t.fu.uLodS.value = Math.pow(f, -0.34);
          if (t.bloom) t.bloom.visible = part > 0.2;
        }
      }
      /** Remove one tree and free its memory. */
      remove(group) {
        const t = group.userData.handle;
        if (!t || !this.trees.delete(t)) return;
        group.removeFromParent();
        for (const m of [t.leaves, t.crown, t.bloom, t.wood]) if (m) {
          m.material.dispose();
          m.customDepthMaterial.dispose();
          if (m.isInstancedMesh) m.dispose();
          const g = m.geometry;
          if (m !== t.wood) {
            for (const n of ["position", "normal", "uv", "aPivot", "aTint"]) g.deleteAttribute(n);
            g.setIndex(null);
          }
          g.dispose();
        }
      }
      /** Free everything, textures included. */
      dispose() {
        for (const t of [...this.trees]) this.remove(t.group);
        for (const k of this._kinds.values()) {
          k.tex.map.dispose();
          k.tex.det.dispose();
          k.bark.map.dispose();
          k.bark.nor.dispose();
          k.bake.rt.dispose();
          k.hi.dispose();
          k.bake.geo.dispose();
          k.bloom && k.bloom.dispose();
        }
        this._kinds.clear();
      }
    };
  }
});

// The library's own modules are lazily initialised; this is the one call
// that wakes them up.
init_kit();

export { TwentyTrees, TREE_LIST, NAMES, SPECIES };
