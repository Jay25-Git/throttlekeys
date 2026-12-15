// buildings.js: four procedural buildings for a three.js game.
// 1 unit = 1 metre (same scale as carKit.js, where cars are 4.5 units long).
//
//   import { createBuilding } from './buildings.js';
//   const b = createBuilding('skyscraper', { seed: 3 });   // 'short' | 'medium' | 'tall' | 'skyscraper'
//   scene.add(b);                      // base sits on y = 0, centred on x/z
//   b.userData.setNight(1);            // 0 = day, 1 = night (window lights, light bands)
//   b.userData.update(timeSeconds);    // per frame: blinking aviation light
//   b.userData.footprint               // [width, depth] for collision boxes
//
// No image files: facades are drawn on canvases at load time. Give your scene an
// environment map (RoomEnvironment or an HDR) so the glass reflects.

import * as THREE from 'three';

export const BUILDING_TYPES = ['short', 'medium', 'tall', 'skyscraper'];

/* ---------- helpers ---------- */
function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const shade = (hex, k) => { const c = new THREE.Color(hex); c.offsetHSL(0, 0, k); return '#' + c.getHexString(); };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const LIT = ['#ffd59a', '#ffe7bd', '#fff3dc', '#cfe2ff', '#ffc97a'];

/* ---------- facade textures ---------- */
// Draws one face: colour map, emissive (lit windows) and a roughness/metalness map
// (G = roughness, B = metalness) so walls are matte and glass is glossy.
function facade(o) {
  const { cols, floors, style, wall, glass, frame = '#2a2c30', lit = 0.35, seed = 1 } = o;
  const cw = o.cw || 32, ch = o.ch || 40;
  const W = Math.min(2048, cols * cw), H = Math.min(2048, floors * ch);
  const sx = W / (cols * cw), sy = H / (floors * ch);
  const [cc, g] = canvas(W, H), [ce, e] = canvas(W, H), [cr, r] = canvas(W, H);
  const R = rng(seed);
  g.scale(sx, sy); e.scale(sx, sy); r.scale(sx, sy);

  const curtain = style === 'curtain';
  g.fillStyle = curtain ? frame : wall; g.fillRect(0, 0, cols * cw, floors * ch);
  e.fillStyle = '#000'; e.fillRect(0, 0, cols * cw, floors * ch);
  r.fillStyle = curtain ? 'rgb(0,90,230)' : 'rgb(0,225,0)'; r.fillRect(0, 0, cols * cw, floors * ch);

  // A little texture on solid walls (brick / render variation).
  if (!curtain) {
    for (let i = 0; i < cols * floors * 6; i++) {
      g.fillStyle = R() < 0.5 ? shade(wall, -0.03) : shade(wall, 0.025);
      g.fillRect(R() * cols * cw, R() * floors * ch, 3 + R() * 6, 1.5 + R() * 2);
    }
  }
  for (let f = 0; f < floors; f++) {
    // floor line
    if (style === 'punched' || style === 'ribbon') { g.fillStyle = shade(wall, -0.06); g.fillRect(0, f * ch + ch - 2, cols * cw, 2); }
    for (let c = 0; c < cols; c++) {
      let x, y, w, h;
      if (style === 'punched') { x = c * cw + cw * 0.22; w = cw * 0.56; y = f * ch + ch * 0.2; h = ch * 0.58; }
      else if (style === 'ribbon') { x = c * cw; w = cw; y = f * ch + ch * 0.26; h = ch * 0.5; }
      else if (style === 'storefront') { x = c * cw + 2; w = cw - 4; y = f * ch + ch * 0.1; h = ch * 0.88; }
      else { x = c * cw + 1.5; w = cw - 3; y = f * ch + ch * 0.16; h = ch * 0.84 - 1; }

      if (curtain) { // spandrel panel above the vision glass
        g.fillStyle = shade(glass, -0.07); g.fillRect(c * cw + 1.5, f * ch + 1, cw - 3, ch * 0.16 - 1.5);
      }
      // glass with a sky-ish gradient and slight per-pane variation
      const j = (R() - 0.5) * 0.06;
      const gr = g.createLinearGradient(0, y, 0, y + h);
      gr.addColorStop(0, shade(glass, 0.12 + j)); gr.addColorStop(0.55, shade(glass, j)); gr.addColorStop(1, shade(glass, -0.05 + j));
      g.fillStyle = gr; g.fillRect(x, y, w, h);
      r.fillStyle = 'rgb(0,14,150)'; r.fillRect(x, y, w, h);
      if (style === 'punched') {     // frame, mullion and a light sill
        g.strokeStyle = frame; g.lineWidth = 1.6; g.strokeRect(x, y, w, h);
        g.fillStyle = frame; g.fillRect(x + w / 2 - 0.6, y, 1.2, h);
        g.fillStyle = shade(wall, 0.12); g.fillRect(x - 2, y + h, w + 4, 2.2);
      } else if (style === 'ribbon') {
        g.fillStyle = frame; g.fillRect(x, y, 1.2, h);
      } else if (style === 'storefront') {
        g.strokeStyle = frame; g.lineWidth = 2.5; g.strokeRect(x, y, w, h);
        g.fillStyle = frame; g.fillRect(x, y + h * 0.22, w, 1.5);
      }
      // night lights: some rooms lit, some with blinds half down
      if (R() < lit) {
        e.fillStyle = LIT[Math.floor(R() * LIT.length)];
        e.globalAlpha = 0.55 + R() * 0.45;
        const blind = R() < 0.3 ? h * (0.25 + R() * 0.4) : 0;
        e.fillRect(x + 1, y + blind + 1, w - 2, h - blind - 2);
        e.globalAlpha = 1;
      }
    }
  }
  return { map: tex(cc, true), emissiveMap: tex(ce, true), rm: tex(cr, false) };
}

function facadeMaterial(f, extra = {}) {
  return new THREE.MeshPhysicalMaterial({
    map: f.map, roughnessMap: f.rm, metalnessMap: f.rm, roughness: 1, metalness: 1,
    emissiveMap: f.emissiveMap, emissive: 0xffffff, emissiveIntensity: 0, envMapIntensity: 1.25, ...extra
  });
}

/* ---------- builder ---------- */
class Kit {
  constructor(seed) { this.group = new THREE.Group(); this.seed = seed; this.night = []; this.tick = []; }
  // Box with facades on its four sides. y0 = bottom of the box.
  block(w, h, d, y0, opt) {
    const floors = Math.max(1, Math.round(h / (opt.floorH || 3.4)));
    const bay = opt.bay || 2.6;
    const fx = facade({ ...opt, cols: Math.max(1, Math.round(w / bay)), floors, seed: this.seed++ });
    const fz = facade({ ...opt, cols: Math.max(1, Math.round(d / bay)), floors, seed: this.seed++ });
    const mx = facadeMaterial(fx, opt.mat), mz = facadeMaterial(fz, opt.mat);
    this.night.push([mx, opt.nightGlow ?? 1.15], [mz, opt.nightGlow ?? 1.15]);
    const roof = opt.roof || this.roofMat;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [mz, mz, roof, roof, mx, mx]);
    m.position.y = y0 + h / 2;
    return this.add(m);
  }
  box(w, h, d, x, y, z, mat) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y + h / 2, z); return this.add(m);
  }
  // Glowing band (day: faint, night: bright)
  band(w, d, y, color, h = 0.35, day = 0.25, night = 3) {
    const mat = new THREE.MeshStandardMaterial({ color: 0x15171a, emissive: color, emissiveIntensity: day, roughness: 0.4 });
    this.night.push([mat, night, day]);
    return this.box(w, h, d, 0, y, 0, mat);
  }
  add(m) { m.castShadow = true; m.receiveShadow = true; this.group.add(m); return m; }
  get roofMat() { return this._roof || (this._roof = new THREE.MeshStandardMaterial({ color: 0x6e6f72, roughness: 0.92 })); }
  finish(type, height, footprint) {
    const g = this.group, night = this.night, tick = this.tick;
    g.name = 'building:' + type;
    g.userData = {
      type, height, footprint,
      setNight(k) { night.forEach(([m, on, off = 0]) => { m.emissiveIntensity = off + (on - off) * k; }); },
      update(t) { tick.forEach((fn) => fn(t)); }
    };
    g.userData.setNight(0);
    return g;
  }
}

const metal = (color, rough = 0.3) => new THREE.MeshPhysicalMaterial({ color, metalness: 1, roughness: rough });
const matte = (color, rough = 0.85) => new THREE.MeshStandardMaterial({ color, roughness: rough });
const glassRail = () => new THREE.MeshPhysicalMaterial({ color: 0xbfd7e6, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.35, envMapIntensity: 1.5 });

function acUnit(k, x, y, z, s = 1) {
  k.box(2 * s, 1.2 * s, 1.5 * s, x, y, z, matte(0xb9bcc0, 0.6));
  const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.45 * s, 0.45 * s, 0.06, 20), matte(0x2b2d31, 0.5));
  fan.position.set(x, y + 1.2 * s + 0.03, z); k.add(fan);
}

/* ---------- 1. Short: corner shop, 2 floors (12 × 10 × 8 m) ---------- */
function short(seed) {
  const k = new Kit(seed);
  const W = 12, D = 10;
  const brick = '#a4503a';
  k.block(W, 4.2, D, 0, { style: 'storefront', wall: '#3a2b26', glass: '#4f6f7f', frame: '#1d1a18', floorH: 4.2, bay: 3, lit: 0.9, nightGlow: 1.8 });
  k.box(W + 0.4, 0.5, D + 0.4, 0, 4.2, 0, matte(0xe7dcc6, 0.7));                       // sign band
  k.block(W, 3.4, D, 4.7, { style: 'punched', wall: brick, glass: '#3e5a6a', frame: '#efe6d6', bay: 2.4, lit: 0.45 });
  k.box(W + 0.6, 0.45, D + 0.6, 0, 8.1, 0, matte(0xe7dcc6, 0.7));                      // cornice
  k.box(W, 0.9, 0.3, 0, 8.55, D / 2 - 0.15, matte(0x8f4533));                          // parapet
  k.box(W, 0.9, 0.3, 0, 8.55, -D / 2 + 0.15, matte(0x8f4533));
  k.box(0.3, 0.9, D, W / 2 - 0.15, 8.55, 0, matte(0x8f4533));
  k.box(0.3, 0.9, D, -W / 2 + 0.15, 8.55, 0, matte(0x8f4533));
  acUnit(k, -2.5, 8.1 + 0.45, -1.5); acUnit(k, 2, 8.1 + 0.45, 1);

  // Striped awnings over the shop front and the side
  const [c, g] = canvas(256, 64);
  for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#f3ead8' : '#1f7a78'; g.fillRect(i * 16, 0, 16, 64); }
  const awnTex = tex(c, true); awnTex.wrapS = THREE.RepeatWrapping;
  const awnMat = new THREE.MeshStandardMaterial({ map: awnTex, roughness: 0.8, side: THREE.DoubleSide });
  const awn = (len, x, z, ry) => {
    const t = awnTex.clone(); t.repeat.set(len / 4, 1); t.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.12, 2), awnMat.clone()); m.material.map = t;
    m.position.set(x, 3.55, z); m.rotation.set(0, ry, 0); m.rotateX(0.38); k.add(m);
  };
  awn(W - 1, 0, D / 2 + 0.9, 0);
  awn(D - 2, W / 2 + 0.9, 0, -Math.PI / 2);
  // Shop sign light
  const sign = new THREE.MeshStandardMaterial({ color: 0x1f7a78, emissive: 0x3fe0d0, emissiveIntensity: 0.3 });
  k.night.push([sign, 2.2, 0.3]);
  k.box(5, 0.36, 0.08, 0, 4.27, D / 2 + 0.22, sign);
  return k.finish('short', 9, [W, D]);
}

/* ---------- 2. Medium: apartment block, 7 floors (16 × 12 × 25 m) ---------- */
function medium(seed) {
  const k = new Kit(seed);
  const W = 16, D = 12, fh = 3.2, n = 6;
  k.block(W, 4.4, D, 0, { style: 'storefront', wall: '#5b4b42', glass: '#45606d', frame: '#2b2420', floorH: 4.4, bay: 4, lit: 0.6 });
  k.box(W + 0.5, 0.4, D + 0.5, 0, 4.4, 0, matte(0xd8cfc2, 0.7));
  k.block(W, fh * n, D, 4.8, { style: 'punched', wall: '#d9875b', glass: '#3d5868', frame: '#f4eee4', floorH: fh, bay: 2.66, lit: 0.4 });
  const top = 4.8 + fh * n;
  k.box(W + 0.7, 0.5, D + 0.7, 0, top, 0, matte(0xf1e9dc, 0.7));                      // cornice
  k.box(W, 1, 0.3, 0, top + 0.5, D / 2 - 0.15, matte(0xc77a51));
  k.box(W, 1, 0.3, 0, top + 0.5, -D / 2 + 0.15, matte(0xc77a51));
  k.box(0.3, 1, D, W / 2 - 0.15, top + 0.5, 0, matte(0xc77a51));
  k.box(0.3, 1, D, -W / 2 + 0.15, top + 0.5, 0, matte(0xc77a51));

  // Balconies on the front, every other bay, staggered by floor
  const slab = matte(0xf1e9dc, 0.6), rail = glassRail(), bar = metal(0x2a2c30, 0.4);
  const bw = 4.2;
  for (let f = 1; f < n; f++) {
    const y = 4.8 + f * fh - 0.1;
    for (const x of (f % 2 ? [-5.3, 0, 5.3] : [-2.65, 2.65])) {
      k.box(bw, 0.22, 1.5, x, y, D / 2 + 0.75, slab);
      k.box(bw, 1, 0.05, x, y + 0.22, D / 2 + 1.47, rail);
      k.box(bw, 0.06, 0.08, x, y + 1.22, D / 2 + 1.47, bar);
    }
  }
  // Water tank on legs + stair hut
  const wood = matte(0x7a5236, 0.8), legM = metal(0x3a3d42, 0.5);
  for (const [lx, lz] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) k.box(0.2, 2.2, 0.2, 3.5 + lx, top + 0.5, -2 + lz, legM);
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 3, 24), wood); tank.position.set(3.5, top + 0.5 + 2.2 + 1.5, -2); k.add(tank);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.85, 1.2, 24), matte(0x4a3424)); cap.position.set(3.5, top + 0.5 + 2.2 + 3.6, -2); k.add(cap);
  k.box(3.5, 2.8, 3, -4, top + 0.5, -2.5, matte(0xc77a51, 0.8));
  acUnit(k, -4, top + 0.5, 2.5, 0.8);
  return k.finish('medium', top + 7.3, [W, D]);
}

/* ---------- 3. Tall: office tower, 17 floors (20 × 20 × 66 m) ---------- */
function tall(seed) {
  const k = new Kit(seed);
  const W = 20, fh = 3.6, n = 15;
  // Double-height glass lobby with stone columns
  k.block(W - 2, 7, W - 2, 0, { style: 'storefront', wall: '#2a2f33', glass: '#5c8592', frame: '#1c2024', floorH: 7, bay: 4.5, lit: 0.95, nightGlow: 1.6 });
  const stone = matte(0xcfc6b8, 0.55);
  for (let i = -2; i <= 2; i++) for (const s of [1, -1]) {
    k.box(0.9, 7, 0.9, i * 4.5, 0, s * (W / 2 - 0.45), stone);
    k.box(0.9, 7, 0.9, s * (W / 2 - 0.45), 0, i * 4.5, stone);
  }
  k.box(W + 0.6, 0.8, W + 0.6, 0, 7, 0, stone);
  // Teal curtain wall
  const y1 = 7.8;
  k.block(W, fh * n, W, y1, { style: 'curtain', glass: '#1d6670', frame: '#c9cfd3', floorH: fh, bay: 2.5, lit: 0.42,
    mat: { clearcoat: 0.4, clearcoatRoughness: 0.05 } });
  // Bronze vertical fins (one instanced mesh)
  const finH = fh * n, perSide = 9, fins = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, finH, 0.7), metal(0x9a6f45, 0.35), perSide * 4);
  const m4 = new THREE.Matrix4(); let idx = 0;
  for (let i = 0; i < perSide; i++) {
    const t = -W / 2 + (i + 0.5) * (W / perSide);
    for (const [x, z, ry] of [[t, W / 2 + 0.35, 0], [t, -W / 2 - 0.35, 0], [W / 2 + 0.35, t, Math.PI / 2], [-W / 2 - 0.35, t, Math.PI / 2]]) {
      m4.makeRotationY(ry).setPosition(x, y1 + finH / 2, z); fins.setMatrixAt(idx++, m4);
    }
  }
  k.add(fins);
  const y2 = y1 + fh * n;
  k.band(W + 0.8, W + 0.8, y2, 0xffb35c, 0.45, 0.3, 3);
  // Set-back crown with a glowing ribbon and plant room
  k.block(W - 5, 6, W - 5, y2 + 0.45, { style: 'ribbon', wall: '#c9cfd3', glass: '#1d6670', frame: '#9aa3a8', floorH: 3, bay: 3, lit: 0.8 });
  k.band(W - 4.4, W - 4.4, y2 + 6.45, 0xffb35c, 0.35, 0.3, 3);
  k.box(7, 3, 6, 0, y2 + 6.8, 0, matte(0x8e9499, 0.7));
  acUnit(k, -4.5, y2 + 6.8, 4, 1.1); acUnit(k, 4.5, y2 + 6.8, -4, 1.1);
  return k.finish('tall', y2 + 9.8, [W, W]);
}

/* ---------- 4. Skyscraper: 3 tapering tiers + crown + spire (~190 m) ---------- */
function skyscraper(seed) {
  const k = new Kit(seed);
  const fh = 3.8, glass = { style: 'curtain', glass: '#1b3a66', frame: '#d6dde4', floorH: fh, bay: 2.8, lit: 0.38, mat: { clearcoat: 0.5, clearcoatRoughness: 0.04 } };
  const silver = metal(0xc9d1d9, 0.22);
  const tiers = [[30, 7.8, 17], [25, 0, 14], [20, 0, 11]];       // [width, y offset, floors]
  // Lobby
  k.block(28, 7.8, 28, 0, { style: 'storefront', wall: '#22262c', glass: '#577a96', frame: '#14171b', floorH: 7.8, bay: 4.6, lit: 0.95 });
  k.box(31, 0.6, 31, 0, 7.8, 0, silver);
  let y = 8.4;
  tiers.forEach(([w, , floors], i) => {
    const h = floors * fh;
    k.block(w, h, w, y, glass);
    // corner fins
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.box(0.6, h, 0.6, sx * (w / 2 + 0.1), y, sz * (w / 2 + 0.1), silver);
    y += h;
    k.band(w + 1, w + 1, y, 0x58d6ff, 0.5, 0.35, 3.5);      // cyan light band at each set-back
    y += 0.5;
    if (i < tiers.length - 1) k.box(w, 0.25, w, 0, y - 0.25, 0, silver);
  });
  // Crown: louvred top with a lit lantern
  k.block(14, 9, 14, y, { style: 'ribbon', wall: '#d6dde4', glass: '#58d6ff', frame: '#9fb3c4', floorH: 1.5, bay: 1.4, lit: 1, nightGlow: 1.2 });
  y += 9;
  k.box(15, 0.6, 15, 0, y, 0, silver);
  y += 0.6;
  k.box(8, 4, 8, 0, y, 0, matte(0x8e9499, 0.6));
  y += 4;
  // Spire with aviation light
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.9, 28, 16), silver); spire.position.y = y + 14; k.add(spire);
  const tip = new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff2020, emissiveIntensity: 2 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 12), tip); bulb.position.y = y + 28.4; k.add(bulb);
  k.tick.push((t) => { tip.emissiveIntensity = (t % 1.6) < 0.25 ? 6 : 0.3; });
  return k.finish('skyscraper', y + 29, [30, 30]);
}

const MAKERS = { short, medium, tall, skyscraper };

/**
 * @param {'short'|'medium'|'tall'|'skyscraper'} type
 * @param {{seed?: number}} opt  different seeds change which windows are lit and the pane tints
 */
export function createBuilding(type, opt = {}) {
  const make = MAKERS[type];
  if (!make) throw new Error('Unknown building type ' + type);
  return make(opt.seed ?? 1);
}
