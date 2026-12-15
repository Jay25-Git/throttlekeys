import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { createTree, setTreeWindStrength, updateTreeWind } from './trees.js'
import { SCENERY_LAYER } from './skyline.js'
import { instanceInChunks } from './instancing.js'

// Trees along the verge, between the barrier and the buildings.
//
// Same trick as the city: a handful of prototypes built once, flattened, and
// drawn as instanced meshes. The tree kit already shares one bark material and
// one leaf material across every type, so the whole wood costs a couple of
// dozen draw calls however many trees are standing in it.

// Mostly ordinary roadside trees, with the odd big one behind them. Weighted
// rather than uniform so the verge looks planted, not sampled.
const MIX = [
  { type: 'oak', weight: 5 },
  { type: 'maple', weight: 4 },
  { type: 'birch', weight: 4 },
  { type: 'pine', weight: 4 },
  { type: 'cypress', weight: 3 },
  { type: 'cherry', weight: 2 },
  { type: 'acacia', weight: 2 },
  { type: 'poplar', weight: 2 },
  { type: 'bush', weight: 4 },
  { type: 'sapling', weight: 3 },
]

// Where the planting starts and stops, measured out from the road edge. The
// barrier posts stand at +2.6 and the near buildings at about +95, so this
// fills the gap that was bare grass.
const FROM_EDGE = 7
const TO_EDGE = 72

// Bushes and saplings are small enough to sit close in; big trees are kept
// back so nothing overhangs the barrier.
const NEAR_ONLY = new Set(['bush', 'sapling'])

const rand = (min, max) => min + Math.random() * (max - min)

// Bake a prototype down to (geometry in its own space, material) pairs, then
// merge everything sharing a material into one geometry.
//
// Merging is what makes the draw-call count bearable: a building is a dozen
// or more little meshes - roof, plant, bands, aerials - but only a handful of
// distinct materials, and each surviving pair becomes one instanced mesh.
function flatten(proto) {
  proto.updateMatrixWorld(true)
  const byMaterial = new Map()
  proto.traverse((o) => {
    if (!o.isMesh || !o.geometry) return
    const geo = o.geometry.clone().applyMatrix4(o.matrixWorld)
    if (!byMaterial.has(o.material)) byMaterial.set(o.material, [])
    byMaterial.get(o.material).push(geo)
  })

  const parts = []
  for (const [material, list] of byMaterial) {
    if (list.length === 1) {
      parts.push({ geometry: list[0], material })
      continue
    }
    // Attributes have to line up to merge; if they do not, keep them apart
    // rather than losing the mesh.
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

// Built once per session: the geometry is identical every race.
let cached = null
function prototypes() {
  if (!cached) {
    cached = new Map(
      MIX.map((m, i) => [m.type, flatten(createTree(m.type, { seed: 5 + i * 9 }))]),
    )
  }
  return cached
}

// `density` thins or thickens the planting. The mix and the spacing rules are
// the same at every quality: a Low verge is a sparser version of the same
// wood, not a different one.
export function buildTrees({ from, to, track, roadEdge, heightAt, density = 1, shadows = true }) {
  const group = new THREE.Group()
  // "None" means none, not the one clump `rand(9, 17) / density` places
  // before dividing by zero sends the loop straight past `to`.
  if (density <= 0) return group
  const parts = prototypes()
  const placements = new Map(MIX.map((m) => [m.type, []]))
  const bag = MIX.flatMap((m) => Array(m.weight).fill(m.type))

  for (let z = from; z < to; z += rand(9, 17) / density) {
    for (const side of [-1, 1]) {
      // One or two per slot, so the spacing is uneven the way planting is.
      const n = Math.random() < 0.45 * density ? 2 : 1
      for (let i = 0; i < n; i++) {
        const type = bag[Math.floor(Math.random() * bag.length)]
        const small = NEAR_ONLY.has(type)
        const out = small ? rand(FROM_EDGE, FROM_EDGE + 22) : rand(FROM_EDGE + 6, TO_EDGE)
        const along = z + rand(-6, 6)
        const off = side * (roadEdge + out)
        const at = track.placeAt(along, off)
        placements.get(type).push({
          along,
          x: at.x,
          z: at.z,
          y: heightAt(along, off),
          scale: rand(0.75, 1.35),
          rotY: Math.random() * Math.PI * 2,
        })
      }
    }
  }

  for (const [type, list] of placements) {
    if (!list.length) continue
    for (const mesh of instanceInChunks(parts.get(type), list, SCENERY_LAYER, shadows)) {
      group.add(mesh)
    }
  }

  group.userData = {
    count: [...placements.values()].reduce((n, l) => n + l.length, 0),
    // Shared across every call: there is only one roadside wood in a world
    // at a time, so there is only one clock and one strength to set.
    update(t) {
      updateTreeWind(t)
    },
    setWind(k) {
      setTreeWindStrength(k)
    },
  }
  return group
}
