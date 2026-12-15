// trees.js: fifteen procedural low-poly trees for a three.js game (1 unit = 1 metre).
//
//   import { createTree, TREE_TYPES } from './trees.js';
//   const t = createTree('oak', { seed: 4, scale: 1 });   // any name in TREE_TYPES
//   scene.add(t);                     // base on y = 0
//   t.userData.update(timeSeconds);   // per frame: gentle wind sway (optional)
//   t.userData.height, t.userData.radius
//
// Each tree is 2–3 meshes (bark, leaves, extras) with merged geometry, so a street full of them stays cheap.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Ordered from largest to smallest.
export const TREE_TYPES = ['redwood', 'poplar', 'baobab', 'cypress', 'pine', 'willow', 'birch', 'oak',
  'maple', 'palm', 'acacia', 'cherry', 'fruit', 'sapling', 'bush'];
export const TREE_NAMES = { redwood: 'Redwood', poplar: 'Poplar', baobab: 'Baobab', cypress: 'Cypress', pine: 'Pine',
  willow: 'Weeping willow', birch: 'Birch', oak: 'Oak', maple: 'Autumn maple', palm: 'Palm', acacia: 'Acacia',
  cherry: 'Cherry blossom', fruit: 'Orange tree', sapling: 'Young sapling', bush: 'Flowering bush' };

/* ---------- shared materials ---------- */
const barkMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });
const leafMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, flatShading: true });
const frondMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, flatShading: true, side: THREE.DoubleSide });

/* ---------- wind, for the instanced roadside wood ---------- */
//
// A standalone tree (see `update()` in assemble() below) sways by rotating
// its whole canopy mesh. Once foliage.js has flattened and instanced that
// canopy across a few hundred copies there is no one mesh left to rotate -
// so the same motion is done again here, in the canopy materials' own
// shader, keyed off each instance's world position so copies do not move in
// step. Bark keeps its own material and never sways: a trunk bending with
// its leaves looks like rubber, not wind.
const windUniforms = { uTime: { value: 0 }, uWind: { value: 1 } };
function windify(shader) {
  shader.uniforms.uTime = windUniforms.uTime;
  shader.uniforms.uWind = windUniforms.uWind;
  shader.vertexShader = 'uniform float uTime;\nuniform float uWind;\n' + shader.vertexShader.replace(
    '#include <begin_vertex>',
    `#include <begin_vertex>
#ifdef USE_INSTANCING
    vec4 wp = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
#else
    vec4 wp = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
#endif
    // Higher off this tree's own base sways further, the same shape as the
    // live preview's rotation - just done per vertex instead of per mesh.
    float k = clamp(transformed.y * 0.12, 0.0, 1.0);
    float gust = sin(uTime * 0.7 + wp.x * 0.08 + wp.z * 0.05) * 0.5 + 0.5;
    float w = (sin(uTime * 1.6 + wp.x * 0.5 + wp.z * 0.33) * 0.6
             + sin(uTime * 3.1 + wp.x * 1.1 - wp.z * 0.8) * 0.25) * (0.35 + gust);
    transformed.x += w * k * uWind * 0.16;
    transformed.z += w * k * uWind * 0.1;`,
  );
}
leafMat.onBeforeCompile = windify;
frondMat.onBeforeCompile = windify;

export function updateTreeWind(t) {
  windUniforms.uTime.value = t;
}
export function setTreeWindStrength(k) {
  windUniforms.uWind.value = k;
}

/* ---------- helpers ---------- */
function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pick = (R, arr) => arr[Math.floor(R() * arr.length)];

// Same attributes on everything so the pieces merge: position, normal, color.
function prep(geo) {
  geo = geo.index ? geo.toNonIndexed() : geo;
  geo.deleteAttribute('uv');
  return geo;
}
// Move vertices a little (shared corners move together, so no cracks).
function jitter(geo, amt, R) {
  const p = geo.attributes.position, seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!seen.has(key)) seen.set(key, [(R() - 0.5) * amt, (R() - 0.5) * amt, (R() - 0.5) * amt]);
    const d = seen.get(key);
    p.setXYZ(i, p.getX(i) + d[0], p.getY(i) + d[1], p.getZ(i) + d[2]);
  }
  return geo;
}
// One colour per triangle from a palette, darker toward the bottom (cheap ambient occlusion).
function paint(geo, palette, R, { shadeY = null, spots = null } = {}) {
  const p = geo.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  let minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < p.count; i++) { minY = Math.min(minY, p.getY(i)); maxY = Math.max(maxY, p.getY(i)); }
  for (let i = 0; i < p.count; i += 3) {
    c.set(spots && R() < spots[1] ? spots[0] : pick(R, palette));
    c.offsetHSL(0, 0, (R() - 0.5) * 0.05);
    if (shadeY !== null) {
      const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
      c.multiplyScalar(1 - shadeY * (1 - (y - minY) / Math.max(0.001, maxY - minY)));
    }
    for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (i + k) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}
// Tapered cylinder from point a to point b.
function limb(a, b, r0, r1, seg = 6) {
  const dir = new THREE.Vector3().subVectors(b, a), len = dir.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1);
  g.translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  g.translate(a.x, a.y, a.z);
  return prep(g);
}
function blob(r, x, y, z, R, { sx = 1, sy = 1, sz = 1, detail = 1, rough = 0.35 } = {}) {
  const g = prep(new THREE.IcosahedronGeometry(r, detail));
  jitter(g, r * rough, R);
  g.scale(sx, sy, sz); g.translate(x, y, z);
  return g;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* ---------- assemble ---------- */
function assemble(type, parts, pivot, height, radius, seed) {
  const group = new THREE.Group();
  group.name = 'tree:' + type;
  const make = (geos, mat) => {
    if (!geos.length) return null;
    const m = new THREE.Mesh(mergeGeometries(geos), mat);
    m.castShadow = true; m.receiveShadow = true; group.add(m); return m;
  };
  make(parts.bark, barkMat);
  // Canopy pivots at the top of the trunk so it sways without leaving the trunk.
  const canopyGeos = parts.leaves.map((g) => g.translate(-pivot.x, -pivot.y, -pivot.z));
  const canopy = make(canopyGeos, parts.frond ? frondMat : leafMat);
  if (canopy) canopy.position.copy(pivot);
  if (parts.extra) { const e = make(parts.extra.map((g) => g.translate(-pivot.x, -pivot.y, -pivot.z)), leafMat); e.position.copy(pivot); }
  const phase = (seed % 97) * 0.37, sway = parts.sway ?? 0.025;
  const swayers = group.children.filter((m) => m !== group.children[0]);
  group.userData = {
    type, height, radius,
    update(t) {
      const a = Math.sin(t * 1.1 + phase) * sway + Math.sin(t * 2.7 + phase * 2) * sway * 0.3;
      swayers.forEach((m) => { m.rotation.z = a; m.rotation.x = a * 0.5; });
    }
  };
  return group;
}

/* ---------- the seven trees ---------- */
const BARK = ['#5b4331', '#634a36', '#523b2b'];

function oak(R) {
  const bark = [limb(V(0, 0, 0), V(0, 3.4, 0), 0.42, 0.26, 7)];
  const top = V(0, 3.4, 0), leaves = [];
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2 + R();
    const end = V(Math.cos(a) * 1.8, 5 + R(), Math.sin(a) * 1.8);
    bark.push(limb(top, end, 0.22, 0.1, 5));
  }
  leaves.push(blob(2.6, 0, 6.6, 0, R, { sy: 0.85 }));
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2 + R() * 0.5, d = 1.9 + R() * 0.7;
    leaves.push(blob(1.5 + R() * 0.7, Math.cos(a) * d, 5.6 + R() * 1.8, Math.sin(a) * d, R));
  }
  paint(bark[0], BARK, R); bark.slice(1).forEach((g) => paint(g, BARK, R));
  leaves.forEach((g) => paint(g, ['#4f8a3c', '#5c9a43', '#457a35', '#68a64a'], R, { shadeY: 0.35 }));
  return { parts: { bark, leaves }, pivot: top, height: 9.4, radius: 4.5 };
}

function pine(R) {
  const bark = [paint(limb(V(0, 0, 0), V(0, 9, 0), 0.34, 0.08, 6), BARK, R)];
  const leaves = [];
  const layers = 6;
  for (let i = 0; i < layers; i++) {
    const t = i / layers, r = 3.0 * (1 - t) + 0.5, h = 2.7 - t * 0.9;
    const g = prep(new THREE.ConeGeometry(r, h, 9, 1));
    jitter(g, 0.35, R);
    g.rotateY(R() * Math.PI);
    g.translate(0, 2.2 + i * 1.45 + h / 2, 0);
    leaves.push(paint(g, ['#2f5d3a', '#356a40', '#2a5233', '#3d7347'], R, { shadeY: 0.3 }));
  }
  return { parts: { bark, leaves, sway: 0.015 }, pivot: V(0, 2, 0), height: 12.3, radius: 3.5 };
}

function palm(R) {
  // Curved, ringed trunk
  const bark = [], seg = 9, lean = 0.9 + R() * 0.6, dirA = R() * Math.PI * 2;
  const pts = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    pts.push(V(Math.cos(dirA) * lean * t * t, t * 7.6, Math.sin(dirA) * lean * t * t));
  }
  for (let i = 0; i < seg; i++) {
    const r0 = 0.32 - i * 0.012, r1 = 0.3 - i * 0.012;
    bark.push(paint(limb(pts[i], pts[i + 1], r0, r1, 7), [i % 2 ? '#a8875c' : '#8f7049'], R));
  }
  const top = pts[seg];
  // Fronds: tapered drooping strips with a midrib fold
  const leaves = [], N = 10;
  for (let f = 0; f < N; f++) {
    const a = f / N * Math.PI * 2 + R() * 0.3, len = 3.6 + R() * 0.8, droop = 0.55 + R() * 0.3;
    const pos = [], steps = 7;
    const ring = (s) => {
      const t = s / steps, w = Math.sin(Math.PI * Math.min(1, t * 1.15)) * 0.55 + 0.04;
      const out = t * len, y = Math.sin(t * Math.PI * 0.55) * 0.9 - t * t * len * droop;
      const cx = Math.cos(a), cz = Math.sin(a), px = -cz, pz = cx;
      const mid = V(cx * out, y, cz * out);
      return [mid.clone().add(V(px * w, -0.12 * w, pz * w)), mid.clone().add(V(0, 0.08, 0)), mid.clone().add(V(-px * w, -0.12 * w, -pz * w))];
    };
    for (let s = 0; s < steps; s++) {
      const A = ring(s), B = ring(s + 1);
      for (const [i, j] of [[0, 1], [1, 2]]) pos.push(...A[i].toArray(), ...B[i].toArray(), ...B[j].toArray(), ...A[i].toArray(), ...B[j].toArray(), ...A[j].toArray());
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.translate(top.x, top.y, top.z);
    leaves.push(paint(g, ['#4c8f3a', '#5aa043', '#3f7d33'], R));
  }
  const extra = [];
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + 0.4;
    extra.push(paint(blob(0.2, top.x + Math.cos(a) * 0.3, top.y - 0.35, top.z + Math.sin(a) * 0.3, R, { rough: 0.1, detail: 0 }), ['#6b4a2b'], R));
  }
  return { parts: { bark, leaves, extra, frond: true, sway: 0.04 }, pivot: top, height: 8.6, radius: 4.2 };
}

function birch(R) {
  const bark = [], leaves = [];
  const trunks = [[0, 0, 0.26, 9], [0.5, 0.25, 0.17, 7.2]];
  const WHITE = ['#ece8de', '#e2ddd0', '#f2efe7'];
  trunks.forEach(([x, z, r, h], k) => {
    const lean = V(x * 1.6, h, z * 1.6);
    const g = prep(new THREE.CylinderGeometry(r * 0.45, r, h, 7, 8));
    g.translate(0, h / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), lean.clone().normalize()));
    g.translate(x, 0, z);
    bark.push(paint(g, WHITE, R, { spots: ['#2e2b28', 0.18] }));
    const top = lean.clone().add(V(x, 0, z));
    for (let i = 0; i < 4; i++)
      leaves.push(blob(1.1 + R() * 0.5, top.x + (R() - 0.5) * 1.4, top.y - 2.6 + i * 0.9, top.z + (R() - 0.5) * 1.4, R, { sy: 1.35 }));
  });
  leaves.forEach((g) => paint(g, ['#8cbf4a', '#9ccc55', '#7fb143', '#b4d466'], R, { shadeY: 0.25 }));
  return { parts: { bark, leaves, sway: 0.035 }, pivot: V(0, 5, 0), height: 10.3, radius: 2.4 };
}

function cherry(R) {
  const bark = [paint(limb(V(0, 0, 0), V(0.3, 2.3, 0), 0.34, 0.24, 7), ['#4a3530', '#3f2c28'], R)];
  const top = V(0.3, 2.3, 0), leaves = [], ends = [];
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2 + R() * 0.6, d = 2.2 + R() * 0.8;
    const mid = V(top.x + Math.cos(a) * d * 0.5, 3.4 + R() * 0.5, Math.sin(a) * d * 0.5);
    const end = V(top.x + Math.cos(a) * d, 4.4 + R() * 0.6, Math.sin(a) * d);
    bark.push(paint(limb(top, mid, 0.18, 0.12, 5), ['#4a3530'], R), paint(limb(mid, end, 0.12, 0.06, 5), ['#4a3530'], R));
    ends.push(end);
  }
  const PINK = ['#f2a7c3', '#f7c6d9', '#e88aae', '#fbd8e6', '#f5b5cd'];
  ends.forEach((e) => leaves.push(blob(1.3 + R() * 0.4, e.x, e.y + 0.4, e.z, R, { sy: 0.7 })));
  leaves.push(blob(2.0, top.x, 5.0, 0, R, { sy: 0.6, sx: 1.2, sz: 1.2 }));
  leaves.forEach((g) => paint(g, PINK, R, { shadeY: 0.2 }));
  return { parts: { bark, leaves, sway: 0.02 }, pivot: top, height: 6.4, radius: 4 };
}

function maple(R) {
  const bark = [paint(limb(V(0, 0, 0), V(0, 3, 0), 0.36, 0.24, 7), BARK, R)];
  const top = V(0, 3, 0), leaves = [];
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + R();
    bark.push(paint(limb(top, V(Math.cos(a) * 1.3, 4.8, Math.sin(a) * 1.3), 0.18, 0.08, 5), BARK, R));
  }
  leaves.push(blob(2.4, 0, 6.2, 0, R, { sy: 1.1 }));
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + R() * 0.5;
    leaves.push(blob(1.3 + R() * 0.5, Math.cos(a) * 1.8, 5.2 + R() * 2.2, Math.sin(a) * 1.8, R));
  }
  leaves.forEach((g) => paint(g, ['#d9542b', '#e8892f', '#c23b22', '#f0b03a', '#e06a2c'], R, { shadeY: 0.3 }));
  return { parts: { bark, leaves }, pivot: top, height: 8.8, radius: 3.9 };
}

function cypress(R) {
  const bark = [paint(limb(V(0, 0, 0), V(0, 3, 0), 0.24, 0.16, 6), BARK, R)];
  const leaves = [];
  // Flame shape: stacked, narrowing blobs
  const n = 7;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), r = 1.35 * Math.sin(Math.PI * (0.18 + t * 0.78)) + 0.25;
    leaves.push(blob(r, (R() - 0.5) * 0.2, 1.6 + i * 1.55, (R() - 0.5) * 0.2, R, { sy: 1.5, rough: 0.3 }));
  }
  leaves.forEach((g) => paint(g, ['#2c4f2e', '#355d35', '#264627', '#3e6a3b'], R, { shadeY: 0.3 }));
  return { parts: { bark, leaves, sway: 0.018 }, pivot: V(0, 1.5, 0), height: 13, radius: 1.6 };
}


function redwood(R) {
  const RED = ['#7a3b24', '#8a4a2e', '#6b3320'];
  const bark = [paint(limb(V(0, 0, 0), V(0, 27, 0), 1.15, 0.3, 9), RED, R)];
  // root flare
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + R(); bark.push(paint(limb(V(Math.cos(a) * 1.6, 0, Math.sin(a) * 1.6), V(0, 2.6, 0), 0.5, 0.3, 5), RED, R)); }
  const leaves = [], n = 9;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), r = 3.4 - t * 2.4, y = 11 + i * 2.2;
    for (let k = 0; k < 3; k++) {
      const a = k / 3 * Math.PI * 2 + i, d = r * 0.55;
      leaves.push(blob(r * 0.75, Math.cos(a) * d, y + R() * 0.6, Math.sin(a) * d, R, { sy: 0.7 }));
    }
  }
  leaves.forEach((g) => paint(g, ['#2f5a33', '#3a6a3b', '#28502c', '#41723f'], R, { shadeY: 0.3 }));
  return { parts: { bark, leaves, sway: 0.01 }, pivot: V(0, 10, 0), height: 30, radius: 4.2 };
}

function poplar(R) {
  const bark = [paint(limb(V(0, 0, 0), V(0, 8, 0), 0.34, 0.14, 7), ['#6e6458', '#7d7366'], R)];
  const leaves = [];
  for (let i = 0; i < 7; i++) {
    const t = i / 6, r = 1.7 * Math.sin(Math.PI * (0.2 + t * 0.72)) + 0.35;
    leaves.push(blob(r, (R() - 0.5) * 0.3, 4 + i * 2, (R() - 0.5) * 0.3, R, { sy: 1.45 }));
  }
  leaves.forEach((g) => paint(g, ['#7fae45', '#8fbd4e', '#6e9c3d', '#a3c95c'], R, { shadeY: 0.3 }));
  return { parts: { bark, leaves, sway: 0.02 }, pivot: V(0, 3.5, 0), height: 18, radius: 2.1 };
}

function baobab(R) {
  const GREY = ['#8a7a68', '#9b8b77', '#7a6b5b'];
  const trunk = prep(new THREE.CylinderGeometry(1.5, 2.3, 9, 10, 4));
  jitter(trunk, 0.25, R); trunk.translate(0, 4.5, 0);
  const bark = [paint(trunk, GREY, R, { shadeY: 0.25 })], leaves = [];
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2 + R() * 0.4, d = 3 + R() * 1.6;
    const base = V(Math.cos(a) * 0.8, 8.6, Math.sin(a) * 0.8), end = V(Math.cos(a) * d, 12 + R() * 1.8, Math.sin(a) * d);
    bark.push(paint(limb(base, end, 0.55, 0.22, 6), GREY, R));
    leaves.push(blob(1.1 + R() * 0.5, end.x, end.y + 0.5, end.z, R, { sy: 0.6 }));
  }
  leaves.forEach((g) => paint(g, ['#6f9a3c', '#7ea844', '#5f8a34'], R, { shadeY: 0.25 }));
  return { parts: { bark, leaves, sway: 0.012 }, pivot: V(0, 9, 0), height: 15, radius: 6 };
}

function willow(R) {
  const bark = [paint(limb(V(0, 0, 0), V(0, 3.8, 0), 0.5, 0.32, 7), BARK, R)];
  const top = V(0, 3.8, 0), leaves = [];
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + R();
    bark.push(paint(limb(top, V(Math.cos(a) * 2, 6.6, Math.sin(a) * 2), 0.24, 0.1, 5), BARK, R));
  }
  leaves.push(blob(3.2, 0, 7.6, 0, R, { sy: 0.55 }));
  // hanging curtains of leaves around the rim
  const n = 16;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + R() * 0.2, d = 2.9 + R() * 0.7;
    leaves.push(blob(0.7, Math.cos(a) * d, 5.4 - R() * 0.6, Math.sin(a) * d, R, { sx: 0.6, sz: 0.6, sy: 3.3, rough: 0.25 }));
  }
  leaves.forEach((g) => paint(g, ['#8ab54a', '#9cc35a', '#7aa43f', '#a9cc68'], R, { shadeY: 0.3 }));
  return { parts: { bark, leaves, sway: 0.035 }, pivot: top, height: 10.5, radius: 4.4 };
}

function acacia(R) {
  const B = ['#5a4535', '#4d3a2c'];
  const bark = [paint(limb(V(0, 0, 0), V(0.4, 2.6, 0), 0.32, 0.24, 7), B, R)];
  const fork = V(0.4, 2.6, 0), leaves = [];
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2 + R() * 0.5, d = 1.8 + R() * 0.8;
    const end = V(fork.x + Math.cos(a) * d, 5.6 + R() * 0.4, Math.sin(a) * d);
    bark.push(paint(limb(fork, end, 0.2, 0.1, 5), B, R));
  }
  leaves.push(blob(3.6, 0.4, 6.4, 0, R, { sy: 0.22, rough: 0.25 }));
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + R() * 0.4, d = 2.4 + R();
    leaves.push(blob(1.5, 0.4 + Math.cos(a) * d, 6.1 + R() * 0.5, Math.sin(a) * d, R, { sy: 0.32 }));
  }
  leaves.forEach((g) => paint(g, ['#6b8f3a', '#7a9c41', '#5e8233'], R, { shadeY: 0.35 }));
  return { parts: { bark, leaves, sway: 0.015 }, pivot: fork, height: 7, radius: 4.8 };
}

function fruit(R) {
  const bark = [paint(limb(V(0, 0, 0), V(0, 1.9, 0), 0.2, 0.14, 6), BARK, R)];
  const leaves = [blob(1.8, 0, 3.1, 0, R, { sy: 0.9 })];
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + R(); leaves.push(blob(0.9, Math.cos(a) * 1.3, 2.7 + R() * 0.8, Math.sin(a) * 1.3, R)); }
  leaves.forEach((g) => paint(g, ['#3f7d33', '#4b8c3a', '#356c2c'], R, { shadeY: 0.3 }));
  const extra = [];
  for (let i = 0; i < 16; i++) {
    const u = R() * Math.PI * 2, v = 0.15 + R() * 0.75, r = 2.08;
    const g = blob(0.17, Math.cos(u) * Math.sin(v * Math.PI) * r, 3.1 + Math.cos(v * Math.PI) * r * 0.9, Math.sin(u) * Math.sin(v * Math.PI) * r, R, { rough: 0.05, detail: 1 });
    extra.push(paint(g, [R() < 0.75 ? '#f39a1e' : '#f5d23a'], R));
  }
  return { parts: { bark, leaves, extra, sway: 0.02 }, pivot: V(0, 1.9, 0), height: 4.9, radius: 2 };
}

function sapling(R) {
  const bark = [paint(limb(V(0, 0, 0), V(0.05, 2.3, 0), 0.07, 0.04, 5), BARK, R),
    paint(limb(V(0.25, 0, 0.05), V(0.25, 1.6, 0.05), 0.04, 0.035, 5), ['#b08a5a'], R),     // support stake
    paint(limb(V(0.25, 1.2, 0.05), V(0.03, 1.2, 0), 0.02, 0.02, 4), ['#3a6a3b'], R)];      // tie
  const leaves = [blob(0.62, 0, 2.6, 0, R), blob(0.45, 0.35, 2.3, 0.2, R), blob(0.42, -0.3, 2.95, -0.1, R)];
  leaves.forEach((g) => paint(g, ['#7cb342', '#8bc34a', '#6da338'], R, { shadeY: 0.25 }));
  return { parts: { bark, leaves, sway: 0.05 }, pivot: V(0, 1.6, 0), height: 3.3, radius: 0.8 };
}

function bush(R) {
  const bark = [paint(limb(V(0, 0, 0), V(0, 0.3, 0), 0.18, 0.12, 5), BARK, R)];
  const leaves = [blob(0.95, 0, 0.85, 0, R, { sy: 0.8 })];
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + R(); leaves.push(blob(0.6 + R() * 0.2, Math.cos(a) * 0.75, 0.6 + R() * 0.3, Math.sin(a) * 0.75, R)); }
  leaves.forEach((g) => paint(g, ['#3f7d3a', '#4d8c41', '#386f34'], R, { shadeY: 0.35 }));
  const extra = [], FLOWER = pick(R, [['#e84d8a', '#f06ea0'], ['#f7f2f5', '#fff8e8'], ['#f5c542', '#f7d66a']]);
  for (let i = 0; i < 22; i++) {
    const u = R() * Math.PI * 2, v = R() * 0.45;
    extra.push(paint(blob(0.09, Math.cos(u) * Math.sin(v * Math.PI) * 1.15, 0.75 + Math.cos(v * Math.PI) * 0.95, Math.sin(u) * Math.sin(v * Math.PI) * 1.15, R, { detail: 0, rough: 0.1 }), FLOWER, R));
  }
  return { parts: { bark, leaves, extra, sway: 0.03 }, pivot: V(0, 0.2, 0), height: 1.8, radius: 1.5 };
}

const MAKERS = { redwood, poplar, baobab, cypress, pine, willow, birch, oak, maple, palm, acacia, cherry, fruit, sapling, bush };

/**
 * @param {string} type  one of TREE_TYPES
 * @param {{seed?: number, scale?: number}} opt  seed changes the shape; scale sizes the whole tree
 */
export function createTree(type, opt = {}) {
  const make = MAKERS[type];
  if (!make) throw new Error('Unknown tree type ' + type);
  const seed = opt.seed ?? 1, s = opt.scale ?? 1;
  const { parts, pivot, height, radius } = make(rng(seed * 9973 + type.length));
  const g = assemble(type, parts, pivot, height * s, radius * s, seed);
  g.scale.setScalar(s);
  return g;
}
