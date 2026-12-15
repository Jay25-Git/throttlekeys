import * as THREE from 'three'

// Grass instead of paving, for God level only.
//
// The blade and its wind come from the grass kit this game was sent; what is
// new is the shape of the field. The kit lays out a square of land, and a
// road needs a strip that follows every corner - so the ground is swept down
// the centreline the same way the paving is, and the blades are scattered in
// a band along it.
//
// Blades are the expensive part and there is no way round that: this is a
// quarter of a million of them. They are cut into short chunks along the
// road so the frustum throws away all but the few hundred metres in front of
// you, which is the only reason it runs at all.

const STEP = 5 // metres between swept cross-sections, matching the road
const CHUNK = 120 // metres of verge per instanced mesh

// How wide the mown band is, and how thickly it is planted. Past the band
// the ground is still green, just bare - by then it is a hundred metres away
// and behind a line of trees.
const BAND_FROM = 2.2
const BAND_TO = 11
const BLADES_PER_M2 = 6

// However long the race, the blades stop here. A four-kilometre marathon
// would otherwise ask for half a gigabyte of instance matrices.
const MAX_BLADES = 320000

const rand = (min, max) => min + Math.random() * (max - min)

// --- The ground itself ----------------------------------------------------

// Swept exactly like the paving, but coloured per vertex rather than
// textured: grass that tiles is grass you can see tiling.
function sweepTurf(track, { from, to, inner, outer, side }) {
  const pos = []
  const col = []
  const idx = []
  const c = new THREE.Color()
  let rows = 0

  for (let z = from; z <= to; z += STEP) {
    const a = track.placeAt(z, side * inner)
    const b = track.placeAt(z, side * outer)
    pos.push(a.x, -0.02, a.z, b.x, -0.02, b.z)
    for (const edge of [0, 1]) {
      // Drifts of lighter and darker green, so a field a kilometre long
      // does not read as one flat sheet of colour.
      const shade = Math.sin(z * 0.013 + edge * 2.1) * 0.5 + Math.sin(z * 0.047) * 0.3
      c.set('#44702c').offsetHSL(shade * 0.012, shade * 0.05, shade * 0.045)
      col.push(c.r, c.g, c.b)
    }
    rows++
  }
  for (let i = 0; i < rows - 1; i++) {
    const p = i * 2
    idx.push(p, p + 2, p + 1, p + 1, p + 2, p + 3)
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

// --- One blade ------------------------------------------------------------

function bladeGeometry() {
  const p = []
  const cl = []
  const idx = []
  const segs = 4
  const base = new THREE.Color('#2c5420')
  const tip = new THREE.Color('#b5d665')
  const c = new THREE.Color()

  for (let s = 0; s <= segs; s++) {
    const t = s / segs
    const w = 0.5 * (1 - t) * (1 - t * 0.15)
    const bend = t * t * 0.18
    c.copy(base).lerp(tip, t ** 0.8)
    if (s < segs) {
      p.push(-w, t, bend, w, t, bend)
      cl.push(c.r, c.g, c.b, c.r, c.g, c.b)
    } else {
      p.push(0, 1, bend)
      cl.push(c.r, c.g, c.b)
    }
  }
  for (let s = 0; s < segs - 1; s++) {
    const a = s * 2
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }
  const last = (segs - 1) * 2
  idx.push(last, last + 1, last + 2)

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3))
  // Every normal straight up: a blade lit properly from both faces flickers
  // as it turns, and soft even lighting is what a field of them wants.
  geo.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(Array(p.length / 3).fill([0, 1, 0]).flat(), 3),
  )
  geo.setIndex(idx)
  return geo
}

// The wind, in the vertex shader: a slow gust rolling across the field with
// two faster ripples on top, all keyed off the blade's own world position so
// neighbours move together and distant clumps do not.
function windify(uniforms) {
  return (shader) => {
    shader.uniforms.uTime = uniforms.uTime
    shader.uniforms.uWind = uniforms.uWind
    shader.vertexShader =
      'uniform float uTime;\nuniform float uWind;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      vec4 wp = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      float k = position.y * position.y;
      float gust = sin(uTime * 0.7 + wp.x * 0.08 + wp.z * 0.05) * 0.5 + 0.5;
      float w = (sin(uTime * 1.9 + wp.x * 0.45 + wp.z * 0.3) * 0.55
               + sin(uTime * 3.7 + wp.x * 1.3 - wp.z * 0.9) * 0.2) * (0.4 + gust);
      vec3 dir = inverse(mat3(instanceMatrix)) * vec3(0.8, 0.0, 0.45);
      transformed += dir * w * k * 0.22 * uWind;
      transformed.y -= abs(w) * k * 0.04 * uWind;`,
      )
  }
}

export function buildGrassVerge({ from, to, track, roadEdge }) {
  const group = new THREE.Group()
  const uniforms = { uTime: { value: 0 }, uWind: { value: 1 } }

  // --- Ground, one apron a side, starting outside the kerb ---
  const turfMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 })
  for (const side of [-1, 1]) {
    const mesh = new THREE.Mesh(
      sweepTurf(track, {
        from: from - 200,
        to: to + 200,
        inner: roadEdge + 1.05,
        outer: 420,
        side,
      }),
      turfMat,
    )
    mesh.receiveShadow = true
    group.add(mesh)
  }

  // --- Blades ---
  const geo = bladeGeometry()
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.75,
  })
  mat.onBeforeCompile = windify(uniforms)

  const bandArea = (BAND_TO - BAND_FROM) * (to - from) * 2
  const wanted = Math.round(bandArea * BLADES_PER_M2)
  const density = Math.min(1, MAX_BLADES / Math.max(1, wanted))
  const perChunk = Math.max(
    1,
    Math.round((BAND_TO - BAND_FROM) * CHUNK * 2 * BLADES_PER_M2 * density),
  )

  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const scale = new THREE.Vector3()
  const at = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0)
  const c = new THREE.Color()
  const HUES = ['#ffffff', '#f2ffe0', '#e6f5c8', '#fff3cc', '#d9efc0']

  let total = 0
  for (let z0 = from; z0 < to; z0 += CHUNK) {
    const mesh = new THREE.InstancedMesh(geo, mat, perChunk)
    for (let i = 0; i < perChunk; i++) {
      const along = z0 + Math.random() * CHUNK
      const side = Math.random() < 0.5 ? -1 : 1
      const out = side * rand(roadEdge + BAND_FROM, roadEdge + BAND_TO)
      const p = track.placeAt(along, out)
      // Clumps: a field is not evenly sown, and the taller patches are what
      // the wind shows up in.
      const patch = 0.75 + 0.5 * (Math.sin(p.x * 0.5) * Math.sin(p.z * 0.45) * 0.5 + 0.5)
      at.set(p.x, -0.02, p.z)
      q.setFromAxisAngle(up, Math.random() * Math.PI * 2)
      scale.set(0.06 + Math.random() * 0.05, (0.3 + Math.random() * 0.42) * patch, 0.06)
      mesh.setMatrixAt(i, m.compose(at, q, scale))
      c.set(HUES[Math.floor(Math.random() * HUES.length)]).multiplyScalar(0.85 + Math.random() * 0.25)
      mesh.setColorAt(i, c)
    }
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
    // Grass takes shadow but does not cast it. A quarter of a million blades
    // in the shadow pass is the end of the frame rate, and the pass gains
    // nothing visible from them.
    mesh.castShadow = false
    mesh.receiveShadow = true
    group.add(mesh)
    total += perChunk
  }

  group.userData = {
    blades: total,
    update(t) {
      uniforms.uTime.value = t
    },
    setWind(k) {
      uniforms.uWind.value = k
    },
  }
  return group
}
