import * as THREE from 'three'

// Grass instead of paving, for God level only.
//
// The blade and its wind come from the grass kit this game was sent; what is
// new is the shape of the field. The kit lays out a square of land, and a
// road needs a strip that follows every corner - so the ground is swept down
// the centreline the same way the paving is, and the blades are scattered in
// a band along it.
//
// Two things carry the field between them, because blades alone cannot. The
// ground is a tiling grass texture underneath everything, so the four
// hundred metres out to the fog reads as grass rather than as a flat green
// sheet; and real blades stand on top of it across the whole width a car
// window actually shows, thickest by the kerb and thinning as it goes, so
// there is no point where the field visibly switches from grass to picture
// of grass.

const STEP = 5 // metres between swept cross-sections, matching the road
const CHUNK = 120 // metres of verge per instanced mesh

// How far out the blades stand. Real blades now cover the whole visible
// field, not a strip by the kerb with a texture doing the rest of the work -
// so the band runs out to the same distance the turf itself does. Density
// still falls off across it, and falls off harder than before: most of the
// budget stays near the road, where a blade is actually big enough on
// screen to read as one, and the far reach of the band is thin rather than
// bare.
const BAND_FROM = 1.4
const BAND_TO = 65
// How hard the fall-off bites. Raising a uniform draw this far weights the
// near kerb hard, so the far two-thirds of the band spend a much smaller
// share of the budget without ever going to zero.
const BAND_BIAS = 2.8
const NEAR_PER_M2 = 16
const FAR_PER_M2 = 6

// God level already warns before it loads a separate city and grows its own
// trees; a thicker field is the same trade. However long the race, the
// blades stop here.
const MAX_BLADES = 850000

const rand = (min, max) => min + Math.random() * (max - min)

// --- The ground -----------------------------------------------------------

// Grass seen from a car: a tangle of light and dark green with the odd dry
// patch, which tiles without an obvious seam because nothing in it is
// regular. Drawn once and repeated every few metres.
function turfTexture(anisotropy) {
  const px = 512
  const c = document.createElement('canvas')
  c.width = c.height = px
  const g = c.getContext('2d')

  g.fillStyle = '#3f6b2a'
  g.fillRect(0, 0, px, px)

  // Broad patches first, so the field has areas rather than noise.
  for (let i = 0; i < 90; i++) {
    const r = 18 + Math.random() * 70
    g.fillStyle = `hsla(${86 + Math.random() * 26}, ${34 + Math.random() * 26}%, ${
      16 + Math.random() * 18
    }%, 0.5)`
    g.beginPath()
    g.arc(Math.random() * px, Math.random() * px, r, 0, Math.PI * 2)
    g.fill()
  }

  // Then the blades themselves, as short strokes. This is what stops it
  // reading as moss from thirty metres away.
  for (let i = 0; i < 7000; i++) {
    const x = Math.random() * px
    const y = Math.random() * px
    const len = 3 + Math.random() * 7
    const lean = (Math.random() - 0.5) * 4
    g.strokeStyle = `hsla(${80 + Math.random() * 34}, ${40 + Math.random() * 30}%, ${
      18 + Math.random() * 30
    }%, ${0.3 + Math.random() * 0.5})`
    g.lineWidth = 0.7 + Math.random() * 0.8
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + lean, y - len)
    g.stroke()
  }

  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = anisotropy
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

// Swept exactly like the paving, with UVs in metres so the turf tiles at its
// true size however wide the apron is.
function sweepTurf(track, { from, to, inner, outer, side, tile }) {
  const pos = []
  const uv = []
  const idx = []
  let rows = 0

  for (let z = from; z <= to; z += STEP) {
    const a = track.placeAt(z, side * inner)
    const b = track.placeAt(z, side * outer)
    pos.push(a.x, -0.02, a.z, b.x, -0.02, b.z)
    uv.push((side * inner) / tile, z / tile, (side * outer) / tile, z / tile)
    rows++
  }
  for (let i = 0; i < rows - 1; i++) {
    const p = i * 2
    idx.push(p, p + 2, p + 1, p + 1, p + 2, p + 3)
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

// --- One blade ------------------------------------------------------------

// Three segments, not four, and narrow: a blade of grass is a thin sharp
// thing, and at this count every triangle is paid for a quarter of a million
// times. Five triangles each.
function bladeGeometry() {
  const p = []
  const cl = []
  const idx = []
  const segs = 3
  const base = new THREE.Color('#2d5a21')
  // Green at the tip, not straw. Several hundred thousand tips is most of
  // what you see, and a yellow one turns a verge into a wheat field.
  const tip = new THREE.Color('#8fc14a')
  const c = new THREE.Color()

  for (let s = 0; s <= segs; s++) {
    const t = s / segs
    // Tapering harder than the kit's blade, so it comes to a sharp point
    // rather than a stub.
    const w = 0.5 * (1 - t) ** 2.4
    const bend = t * t * 0.22
    c.copy(base).lerp(tip, t ** 0.7)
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
  // Every normal straight up: a blade lit properly on both faces flickers as
  // it turns, and soft even lighting is what a field of them wants.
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
//
// The per-blade tint is hashed from that same position rather than stored.
// A colour attribute for half a million blades is six megabytes to say what
// two lines of arithmetic can.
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
      transformed += dir * w * k * 0.24 * uWind;
      transformed.y -= abs(w) * k * 0.04 * uWind;
      float hash = fract(sin(wp.x * 12.9898 + wp.z * 78.233) * 43758.5453);
      vColor *= 0.78 + hash * 0.42;`,
      )
  }
}

export function buildGrassVerge({ from, to, track, roadEdge, anisotropy = 8 }) {
  const group = new THREE.Group()
  const uniforms = { uTime: { value: 0 }, uWind: { value: 1 } }

  // --- Ground, one apron a side, starting outside the kerb ---
  const turf = turfTexture(anisotropy)
  const turfMat = new THREE.MeshStandardMaterial({ map: turf, roughness: 0.96 })
  for (const side of [-1, 1]) {
    const mesh = new THREE.Mesh(
      sweepTurf(track, {
        from: from - 200,
        to: to + 200,
        inner: roadEdge + 1.05,
        outer: 420,
        side,
        tile: 4,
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
    roughness: 0.78,
  })
  mat.onBeforeCompile = windify(uniforms)

  const width = BAND_TO - BAND_FROM
  const mean = (NEAR_PER_M2 + FAR_PER_M2) / 2
  const wanted = Math.round(width * (to - from) * 2 * mean)
  const scale = Math.min(1, MAX_BLADES / Math.max(1, wanted))
  const perChunk = Math.max(1, Math.round(width * CHUNK * 2 * mean * scale))

  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const size = new THREE.Vector3()
  const at = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0)

  let total = 0
  for (let z0 = from; z0 < to; z0 += CHUNK) {
    const mesh = new THREE.InstancedMesh(geo, mat, perChunk)
    for (let i = 0; i < perChunk; i++) {
      const along = z0 + Math.random() * CHUNK
      const side = Math.random() < 0.5 ? -1 : 1
      // Biased towards the road: raising a uniform draw to BAND_BIAS puts
      // most of the blades in the near part of the band, which is the part
      // anyone sees, while the tail still reaches every metre out to the
      // edge of the field instead of stopping dead.
      const t = Math.random() ** BAND_BIAS
      const out = side * (roadEdge + BAND_FROM + t * width)
      const p = track.placeAt(along, out)
      // Clumps: a field is not evenly sown, and the taller patches are what
      // the wind shows up in.
      const patch = 0.72 + 0.56 * (Math.sin(p.x * 0.5) * Math.sin(p.z * 0.45) * 0.5 + 0.5)
      at.set(p.x, -0.02, p.z)
      q.setFromAxisAngle(up, Math.random() * Math.PI * 2)
      // Thinner than before and sharper at the tip (see bladeGeometry), with
      // the height pushed up for the extra volume a field this size needs.
      size.set(0.018 + Math.random() * 0.014, (0.26 + Math.random() * 0.38) * patch, 0.022)
      mesh.setMatrixAt(i, m.compose(at, q, size))
    }
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
    // Grass takes shadow but does not cast it. Half a million blades in the
    // shadow pass is the end of the frame rate, and the pass gains nothing
    // visible from them.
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
