// paving.js: a flat piece of paved city ground (plaza / pavement / empty lot) for three.js.
// 1 unit = 1 metre. Same block shape as grass.js, so plots can sit side by side.
//
//   import { createPavedLand, PAVING_TYPES } from './paving.js';
//   const plot = createPavedLand({ width: 20, depth: 20, pattern: 'slabs', seed: 1 });
//   scene.add(plot);                  // walking surface is exactly y = 0
//   plot.userData.heightAt(x, z)      // always 0 (flat), same API as the grass land
//
// Options: width, depth, thickness, pattern (see PAVING_TYPES), kerb (granite edge, default true),
//          details (manhole cover + drain, default true), seed.
// No image files: the paving is drawn on canvases at load time.

import * as THREE from 'three';

export const PAVING_TYPES = ['slabs', 'sidewalk', 'brick', 'basketweave', 'hex'];
export const PAVING_NAMES = { slabs: 'Concrete slabs', sidewalk: 'Sidewalk concrete', brick: 'Red brick', basketweave: 'Sandstone basketweave', hex: 'Hexagon tiles' };

function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const PPM = 256;                         // texture pixels per metre
// Each pattern: period in metres (texture repeats every px × py), joint colour, and the pavers.
const PATTERNS = {
  slabs: { px: 2, py: 2, joint: '#7d7a73', gap: 0.008, colors: ['#b9b6ae', '#c3c0b8', '#aeaba3', '#bdb9b0', '#b3b0a8'],
    shapes: () => grid(0.5, 0.5, 4, 4, 0) },
  sidewalk: { px: 3, py: 3, joint: '#8a867d', gap: 0.006, colors: ['#cbc7bd', '#c5c1b6', '#d0ccc2'], brush: true,
    shapes: () => grid(1.5, 1.5, 2, 2, 0) },
  brick: { px: 2, py: 2, joint: '#8d8577', gap: 0.007, colors: ['#9e4a35', '#a8553c', '#8f4230', '#b0603f', '#974634', '#a24f3a'],
    shapes: () => grid(0.2, 0.1, 10, 20, 0.1) },
  basketweave: { px: 2, py: 2, joint: '#9a8c74', gap: 0.007, colors: ['#cdb48c', '#c2a67b', '#d6bf98', '#b89c72', '#c9ad83'],
    shapes: () => basket(0.1, 5) },
  hex: { px: 0.54 * 4, py: Math.sqrt(3) * 0.18 * 6, joint: '#4c4e51', gap: 0.008, colors: ['#6f7276', '#7a7d81', '#66696d', '#73767a', '#808387'],
    shapes: () => hexes(0.18, 8, 6) }
};
// Rectangles [x, y, w, h] in metres; `offset` shifts every other row (running bond).
function grid(w, h, nx, ny, offset) {
  const out = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) out.push({ rect: [i * w + (j % 2) * offset, j * h, w, h] });
  return out;
}
function basket(u, n) {                  // 2u × 2u cells, pairs of bricks, alternating direction
  const out = [];
  for (let j = 0; j < n * 2; j++) for (let i = 0; i < n * 2; i++) {
    const x = i * 2 * u, y = j * 2 * u;
    if ((i + j) % 2) out.push({ rect: [x, y, 2 * u, u] }, { rect: [x, y + u, 2 * u, u] });
    else out.push({ rect: [x, y, u, 2 * u] }, { rect: [x + u, y, u, 2 * u] });
  }
  return out;
}
function hexes(r, cols, rows) {          // flat-topped hexagons
  const out = [], hh = Math.sqrt(3) * r;
  for (let c = 0; c < cols; c++) for (let j = 0; j < rows; j++) {
    const cx = c * 1.5 * r, cy = j * hh + (c % 2) * hh / 2;
    out.push({ poly: Array.from({ length: 6 }, (_, k) => [cx + r * Math.cos(k * Math.PI / 3), cy + r * Math.sin(k * Math.PI / 3)]) });
  }
  return out;
}

export function pavingTextures(name, seed) {
  const P = PATTERNS[name], R = rng(seed);
  const W = Math.round(P.px * PPM), H = Math.round(P.py * PPM);
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d')]; };
  const [cc, g] = mk(), [cb, b] = mk();
  g.fillStyle = P.joint; g.fillRect(0, 0, W, H);
  b.fillStyle = '#000'; b.fillRect(0, 0, W, H);
  const gap = P.gap * PPM;
  // Draw a shape 9 times (shifted by the period) so pavers that cross the edge wrap seamlessly.
  const each = (fn) => { for (const dx of [-W, 0, W]) for (const dy of [-H, 0, H]) fn(dx, dy); };
  const path = (ctx, s, dx, dy, inset) => {
    ctx.beginPath();
    if (s.rect) { const [x, y, w, h] = s.rect.map((v) => v * PPM); ctx.rect(x + dx + inset, y + dy + inset, w - 2 * inset, h - 2 * inset); }
    else {
      const cx = s.poly.reduce((a, p) => a + p[0], 0) / 6 * PPM, cy = s.poly.reduce((a, p) => a + p[1], 0) / 6 * PPM;
      s.poly.forEach(([x, y], k) => {
        const px = x * PPM, py = y * PPM, len = Math.hypot(px - cx, py - cy), f = (len - inset) / len;
        ctx[k ? 'lineTo' : 'moveTo'](cx + (px - cx) * f + dx, cy + (py - cy) * f + dy);
      });
      ctx.closePath();
    }
  };
  for (const s of P.shapes()) {
    const col = new THREE.Color(P.colors[Math.floor(R() * P.colors.length)]).offsetHSL(0, (R() - 0.5) * 0.03, (R() - 0.5) * 0.04);
    const hex = '#' + col.getHexString(), hi = '#' + col.clone().offsetHSL(0, 0, 0.035).getHexString();
    each((dx, dy) => {
      path(g, s, dx, dy, gap / 2); g.fillStyle = hex; g.fill();
      path(g, s, dx, dy, gap / 2 + 2.5); g.strokeStyle = hi; g.lineWidth = 1.2; g.stroke();   // worn bevel highlight
      // bump: raised paver with a soft bevel
      path(b, s, dx, dy, gap / 2); b.fillStyle = '#9a9a9a'; b.fill();
      path(b, s, dx, dy, gap / 2 + 3); b.fillStyle = '#fff'; b.fill();
    });
  }
  // speckle / aggregate
  for (let i = 0; i < W * H / 40; i++) {
    g.fillStyle = R() < 0.5 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.08)';
    g.fillRect(R() * W, R() * H, 1 + R() * 1.5, 1 + R() * 1.5);
  }
  if (P.brush) { // broom finish lines on poured concrete
    g.globalAlpha = 0.05;
    for (let y = 0; y < H; y += 2) { g.fillStyle = R() < 0.5 ? '#000' : '#fff'; g.fillRect(0, y, W, 1); }
    g.globalAlpha = 1;
  }
  // soft stains and wear
  for (let i = 0; i < 6; i++) {
    const x = R() * W, y = R() * H, r = 30 + R() * 90;
    each((dx, dy) => {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      gr.addColorStop(0, `rgba(40,35,30,${0.05 + R() * 0.05})`); gr.addColorStop(1, 'rgba(40,35,30,0)');
      g.fillStyle = gr; g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
    });
  }
  const tex = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return { map: tex(cc, true), bump: tex(cb, false), px: P.px, py: P.py };
}

function noiseTexture(base, spread, R, size = 128) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, size, size);
  for (let i = 0; i < size * size / 6; i++) {
    const col = new THREE.Color(base).offsetHSL(0, 0, (R() - 0.5) * spread);
    g.fillStyle = '#' + col.getHexString(); const s = 1 + R() * 3; g.fillRect(R() * size, R() * size, s, s);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function createPavedLand(opt = {}) {
  const { width = 20, depth = 20, thickness = 3, pattern = 'slabs', kerb = true, details = true, seed = 1 } = opt;
  if (!PATTERNS[pattern]) throw new Error('Unknown paving pattern ' + pattern);
  const R = rng(seed + 101);
  const group = new THREE.Group();
  group.name = 'pavedLand:' + pattern;
  const k = kerb ? 0.3 : 0;                          // kerb band width

  /* ---------- paved top ---------- */
  const T = pavingTextures(pattern, seed);
  const iw = width - 2 * k, id = depth - 2 * k;
  T.map.repeat.set(iw / T.px, id / T.py); T.bump.repeat.copy(T.map.repeat);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(iw, id),
    new THREE.MeshStandardMaterial({ map: T.map, bumpMap: T.bump, bumpScale: 1.2, roughness: 0.88 }));
  top.rotation.x = -Math.PI / 2;
  top.receiveShadow = true;
  group.add(top);

  /* ---------- granite kerb around the edge (flush, so plots can be joined) ---------- */
  if (kerb) {
    const kt = noiseTexture('#8e8f91', 0.12, R); kt.repeat.set(width / 2, 0.3);
    const km = new THREE.MeshStandardMaterial({ map: kt, roughness: 0.7 });
    const band = (w, d, x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.25, d), km); m.position.set(x, -0.125 + 0.001, z); m.receiveShadow = true; group.add(m); };
    band(width, k, 0, depth / 2 - k / 2); band(width, k, 0, -depth / 2 + k / 2);
    band(k, depth - 2 * k, width / 2 - k / 2, 0); band(k, depth - 2 * k, -width / 2 + k / 2, 0);
  }

  /* ---------- layered sides: paver course, sand bed, gravel sub-base, soil ---------- */
  const LAYERS = [
    [0.1, noiseTexture(PATTERNS[pattern].colors[0], 0.08, R)],
    [0.08, noiseTexture('#cdb98f', 0.1, R)],
    [0.45, noiseTexture('#8b867c', 0.35, R)],
    [thickness - 0.63, noiseTexture('#5f4630', 0.18, R)]
  ];
  let y = 0;
  LAYERS.forEach(([h, t], i) => {
    t.repeat.set(width / 2, Math.max(1, h / 0.5));
    const m = new THREE.Mesh(new THREE.BoxGeometry(width, h, depth), new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }));
    m.position.y = y - h / 2 - (i === 0 ? 0.002 : 0);
    if (i === 0) m.scale.set(0.9995, 1, 0.9995);     // stay under the paved top
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    y -= h;
  });

  /* ---------- details: manhole cover and a drain grate ---------- */
  if (details) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#3a3b3d'; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill();
    g.strokeStyle = '#55575a'; g.lineWidth = 6;
    for (const r of [118, 92, 60, 28]) { g.beginPath(); g.arc(128, 128, r, 0, 7); g.stroke(); }
    for (let a = 0; a < 12; a++) { g.beginPath(); g.moveTo(128 + Math.cos(a * Math.PI / 6) * 28, 128 + Math.sin(a * Math.PI / 6) * 28); g.lineTo(128 + Math.cos(a * Math.PI / 6) * 118, 128 + Math.sin(a * Math.PI / 6) * 118); g.stroke(); }
    const mt = new THREE.CanvasTexture(c); mt.colorSpace = THREE.SRGBColorSpace;
    const metal = new THREE.MeshStandardMaterial({ map: mt, metalness: 0.7, roughness: 0.55, transparent: true });
    const cover = new THREE.Mesh(new THREE.CircleGeometry(0.33, 40), metal);
    cover.rotation.x = -Math.PI / 2; cover.position.set(width * 0.22, 0.004, -depth * 0.18); cover.receiveShadow = true;
    group.add(cover);

    const d = document.createElement('canvas'); d.width = 128; d.height = 64;
    const dg = d.getContext('2d');
    dg.fillStyle = '#2f3032'; dg.fillRect(0, 0, 128, 64);
    dg.fillStyle = '#0d0d0e'; for (let x = 10; x < 120; x += 12) dg.fillRect(x, 8, 6, 48);
    const dt = new THREE.CanvasTexture(d); dt.colorSpace = THREE.SRGBColorSpace;
    const drain = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.3), new THREE.MeshStandardMaterial({ map: dt, metalness: 0.6, roughness: 0.5 }));
    drain.rotation.x = -Math.PI / 2; drain.position.set(-width * 0.3, 0.004, depth / 2 - k - 0.3); drain.receiveShadow = true;
    group.add(drain);
  }

  group.userData = {
    size: [width, depth], pattern,
    heightAt: () => 0,
    update() {},
    dispose() { group.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.bumpMap?.dispose(); o.material.dispose(); } }); }
  };
  return group;
}
