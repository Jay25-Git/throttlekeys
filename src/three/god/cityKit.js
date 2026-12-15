import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { SCENERY_LAYER } from '../skyline.js'
import { instanceInChunks } from '../instancing.js'

// Thirty real buildings, for God level only.
//
// Every other setting draws four procedural blocks whose facades are painted
// onto canvases at startup. These are modelled: a bakery, a fire station, a
// pagoda, a lighthouse, a wizard's tower. They are also thirty separate
// downloads of real geometry and real textures, which is most of what makes
// God level heavy and all of why it is a separate bundle.
//
// Packed from the kit's own low-triangle models by tools/pack-buildings.mjs:
// 42MB to 7MB, with the textures at 256px and the geometry meshopt-encoded.

const BASE = `${import.meta.env.BASE_URL}models/buildings/`

// All thirty of them. Which rank each one stands in is not decided here:
// it is decided by how tall the model turns out to be, once it is loaded.
// Guessing from the name puts a two-storey diner behind a cottage and calls
// it a skyline.
export const BUILDING_FILES = [
  'adobe-house',
  'apartments',
  'bakery',
  'barn',
  'brownstone',
  'castle',
  'church',
  'cinema',
  'cottage',
  'deco-tower',
  'diner',
  'factory',
  'firehouse',
  'gas-station',
  'lighthouse',
  'log-cabin',
  'mosque',
  'observatory',
  'offices',
  'pagoda',
  'palazzo',
  'saloon',
  'skyscraper',
  'suburban-house',
  'tavern',
  'temple',
  'town-hall',
  'villa',
  'windmill',
  'wizard-tower',
]

// Three ranks: shopfronts on the pavement, mid-rise behind them, and the
// tall ones at the back. Distances are close by the standards of the
// procedural city this replaces, because these are buildings at their true
// size - a diner is seven metres tall and a cottage six, and at a hundred
// metres behind a line of trees neither of them is there at all.
const RANKS = [
  { at: 28, every: 22, share: 0.4 },
  { at: 62, every: 34, share: 0.33 },
  { at: 112, every: 56, share: 0.27 },
]

// A street has a character. Rather than shuffling all thirty types down the
// whole road - which would put every type in every view, and a type is
// twenty-odd materials to draw - the road is cut into districts, and a
// district draws from a handful. Over a race you see most of the thirty; at
// any one moment you are looking at six.
const DISTRICT = 420 // metres
// Two per rank, not more. A material is a draw call per chunk it appears
// in, so it is the number of types in view, not the number of buildings,
// that the frame costs.
const PER_RANK = 2

// A gap every so often, so the row reads as blocks with streets between
// them rather than as a wall.
const CROSS_STREET_EVERY = 7

const rand = (min, max) => min + Math.random() * (max - min)
const pick = (list) => list[Math.floor(Math.random() * list.length)]

let loader = null
const getLoader = () => (loader ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder))

// Meshopt stores positions as normalised integers and keeps the real scale
// in the node transform. Multiplying a matrix into an attribute like that
// writes floats back into an Int16 array, where everything clamps to within
// a metre of the origin - which is how thirty buildings came out the size of
// packing crates. So the attributes that have to be transformed are widened
// to floats first.
//
// The same trap cost this project its cars once already; see the note in
// carKit.js.
function widen(geometry) {
  for (const name of ['position', 'normal', 'tangent']) {
    const a = geometry.getAttribute(name)
    if (!a || (a.array instanceof Float32Array && !a.normalized)) continue
    const out = new Float32Array(a.count * a.itemSize)
    for (let i = 0; i < a.count; i++) {
      out[i * a.itemSize] = a.getX(i)
      if (a.itemSize > 1) out[i * a.itemSize + 1] = a.getY(i)
      if (a.itemSize > 2) out[i * a.itemSize + 2] = a.getZ(i)
      if (a.itemSize > 3) out[i * a.itemSize + 3] = a.getW(i)
    }
    geometry.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize))
  }
  return geometry
}

// Bake a loaded building down to (geometry in its own space, material) pairs,
// merging anything that shares a material. These models arrive with one
// material per primitive, so very little merges - but the pass also flattens
// the node transforms, which is what lets the whole thing be instanced.
function flatten(root) {
  root.updateMatrixWorld(true)
  const byMaterial = new Map()
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry) return
    const geo = widen(o.geometry.clone()).applyMatrix4(o.matrixWorld)
    if (!byMaterial.has(o.material)) byMaterial.set(o.material, [])
    byMaterial.get(o.material).push(geo)
  })

  const parts = []
  for (const [material, list] of byMaterial) {
    if (list.length === 1) {
      parts.push({ geometry: list[0], material })
      continue
    }
    const merged = mergeGeometries(
      list.map((g) => g.toNonIndexed()),
      false,
    )
    if (merged) {
      list.forEach((g) => g.dispose())
      parts.push({ geometry: merged, material })
    } else {
      for (const geometry of list) parts.push({ geometry, material })
    }
  }
  return parts
}

// Window lights, signs and lamps. The kit names them, and gives them an
// emissive map or factor; either is enough to find them, and the name is
// only used to tell a lit window from something that merely glows a little.
function lamps(parts) {
  const found = []
  for (const { material } of parts) {
    const emissive = material.emissive && material.emissive.getHex() !== 0
    if (!emissive && !material.emissiveMap) continue
    const name = material.name ?? ''
    const byNight = /^(lit|glow|sign)/.test(name) ? 1 : 0.35
    // Off by day, on at night - and whatever the model shipped with is the
    // brightness it comes back to.
    material.emissiveIntensity = 0
    found.push([material, Math.max(byNight, 0.35)])
  }
  return found
}

const cache = new Map()

async function prototypeOf(name) {
  if (!cache.has(name)) {
    cache.set(
      name,
      getLoader()
        .loadAsync(`${BASE}${name}.glb`)
        .then((gltf) => {
          const parts = flatten(gltf.scene)
          const box = new THREE.Box3().setFromObject(gltf.scene)
          return { parts, lamps: lamps(parts), height: box.max.y - box.min.y }
        }),
    )
  }
  return cache.get(name)
}

// Fetch every model this race needs. Called from the loading bar, which is
// where the several seconds it takes belong.
export async function loadCity(onProgress = () => {}) {
  const protos = new Map()
  let done = 0
  for (const name of BUILDING_FILES) {
    protos.set(name, await prototypeOf(name))
    onProgress(++done / BUILDING_FILES.length, name)
  }
  return protos
}

// Sort the thirty by how tall they actually are and cut them into the three
// ranks. Doing it by measurement rather than by name is what keeps a street
// looking like a street: whatever the kit contains, the low things end up
// on the pavement and the high ones end up behind them.
function ranksByHeight(protos) {
  const sorted = [...protos.entries()]
    .filter(([, p]) => p)
    .sort((a, b) => a[1].height - b[1].height)
    .map(([name]) => name)

  const out = []
  let cut = 0
  for (let i = 0; i < RANKS.length; i++) {
    const take = i === RANKS.length - 1
      ? sorted.length - cut
      : Math.max(1, Math.round(sorted.length * RANKS[i].share))
    out.push({ ...RANKS[i], names: sorted.slice(cut, cut + take) })
    cut += take
  }
  return out
}

export function buildCity(protos, { from, to, track, density = 1, shadows = true }) {
  const group = new THREE.Group()
  // "None" means none: density only thins the street out below this, it
  // does not empty it (the per-rank step below has its own floor).
  if (density <= 0) return group
  const placements = new Map(BUILDING_FILES.map((n) => [n, []]))
  const ranks = ranksByHeight(protos)

  let block = 0
  for (let z = from; z < to; z += DISTRICT) {
    // This district's character: a couple of types per rank, drawn once and
    // then repeated the length of the district.
    const palette = ranks.map((rank) => {
      const chosen = new Set()
      while (chosen.size < Math.min(PER_RANK, rank.names.length)) chosen.add(pick(rank.names))
      return [...chosen]
    })

    for (let r = 0; r < ranks.length; r++) {
      const rank = ranks[r]
      const step = rank.every / Math.max(0.4, density)
      for (let along = z; along < Math.min(z + DISTRICT, to); along += step, block++) {
        if (block % CROSS_STREET_EVERY === CROSS_STREET_EVERY - 1) continue
        for (const side of [-1, 1]) {
          const name = pick(palette[r])
          const out = side * (rank.at + rand(-6, 6))
          const at = track.placeAt(along + rand(-3, 3), out)
          placements.get(name).push({
            along,
            x: at.x,
            z: at.z,
            // The models stand on the ground at their own centre and face
            // +Z, so turning them to the road is one rotation.
            rotY: at.heading + (side < 0 ? Math.PI : 0) + rand(-0.04, 0.04),
            scale: rand(0.92, 1.18),
          })
        }
      }
    }
  }

  let standing = 0
  for (const [name, list] of placements) {
    if (!list.length) continue
    const proto = protos.get(name)
    if (!proto) continue
    for (const mesh of instanceInChunks(proto.parts, list, SCENERY_LAYER, shadows)) {
      group.add(mesh)
    }
    standing += list.length
  }

  // Every type that is standing, so the lights can be turned on at dusk.
  const lit = []
  for (const [name, list] of placements) {
    if (!list.length) continue
    const proto = protos.get(name)
    if (proto) lit.push(...proto.lamps)
  }

  if (typeof window !== 'undefined') {
    window.__city = {
      standing,
      types: [...placements].filter(([, l]) => l.length).length,
      heights: Object.fromEntries(
        [...placements]
          .filter(([, l]) => l.length)
          .slice(0, 5)
          .map(([n, l]) => [n, [l.length, Math.round(protos.get(n)?.height ?? 0)]]),
      ),
    }
  }

  group.userData = {
    count: standing,
    setNight(k) {
      for (const [material, full] of lit) material.emissiveIntensity = full * k
    },
    update() {},
  }
  return group
}
