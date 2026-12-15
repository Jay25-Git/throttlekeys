import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BUILDING_TYPES, createBuilding } from './buildings.js'
import { instanceInChunks } from './instancing.js'

// Layer the skyline sits on. Only the hemisphere light reaches this layer, so
// the city keeps its own colour and lit windows without the key light flaring
// the top of every near tower into a white slab.
export const SCENERY_LAYER = 1

// The city is four buildings - short, medium, tall, skyscraper - built once
// and then repeated down both sides of the road.
//
// Repeating them is not a shortcut, it is the only way to afford them. Each
// is a detailed group of a dozen or so meshes, and the road needs well over a
// hundred buildings; cloning would be north of a thousand draw calls, which is
// what cost this game its frame rate once already. So each prototype is
// flattened into one InstancedMesh per material, and the whole city costs
// roughly as many draw calls as one building does.
//
// Sharing the materials has a second payoff: `setNight` on a prototype reaches
// every copy of it at once, because they are all drawing with the same
// material objects.

// How often each type turns up, and how far back it stands. Tall things go to
// the back rank so the near row does not wall the track in.
// Weighted towards the small and medium blocks: a street of skyscrapers reads
// as a wall, and the tall ones only register as tall when there is something
// ordinary next to them.
const MIX = [
  { type: 'short', weight: 7, ranks: [0, 1] },
  { type: 'medium', weight: 6, ranks: [0, 1] },
  { type: 'tall', weight: 2, ranks: [1] },
  { type: 'skyscraper', weight: 1, ranks: [1] },
]

// Near rank and far rank: [distance from the centreline, how much it scatters]
const RANKS = [
  [95, 24],
  [172, 58],
]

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

// Built once for the whole session. The facades are drawn onto canvases at
// construction, which is the expensive part of a race loading - and the city
// is identical every time, so paying for it twice is pure waste.
let cached = null

function city() {
  if (!cached) {
    // A fixed seed each: the city should look the same every race rather than
    // reshuffling itself behind you.
    const prototypes = BUILDING_TYPES.map((type, i) => ({
      type,
      object: createBuilding(type, { seed: 11 + i * 17 }),
    }))
    cached = {
      prototypes,
      parts: new Map(prototypes.map((p) => [p.type, flatten(p.object)])),
    }
  }
  return cached
}

// A city laid out rather than scattered: four ranks of buildings squared up
// to the road at fixed setbacks, with a gap every so often for a side
// street. It is what the difference between a skyline and a city is - real
// streets line up, and the eye knows it immediately.
//
// Only God level builds this. Everywhere else the scattered version reads
// better at a glance and costs a third of the buildings.
const STREET_RANKS = [62, 104, 158, 226]
const BLOCK = 26 // metres of frontage per building
const CROSS_STREET_EVERY = 6 // blocks between side streets

function gridPlacements(from, to, track, density, placements, bag) {
  const step = BLOCK / Math.max(0.5, density)
  let block = 0
  for (let z = from; z < to; z += step, block++) {
    // A side street: leave the whole row out, both sides, so the gap runs
    // away from the road the way a real junction does.
    if (block % CROSS_STREET_EVERY === CROSS_STREET_EVERY - 1) continue
    for (const side of [-1, 1]) {
      for (let rank = 0; rank < STREET_RANKS.length; rank++) {
        // The back ranks are taller, and the near ones are the ordinary
        // blocks that make the tall ones read as tall.
        const wanted = rank < 2 ? [0] : [1]
        const choices = bag.filter((m) => m.ranks.some((r) => wanted.includes(r)))
        const pick = choices[Math.floor(Math.random() * choices.length)]
        if (!pick) continue
        const at = track.placeAt(z, side * STREET_RANKS[rank])
        placements.get(pick.type).push({
          along: z,
          x: at.x,
          z: at.z,
          scale: rand(0.9, 1.22),
          // Square to the road, and facing it.
          rotY: at.heading + (side < 0 ? Math.PI : 0),
        })
      }
    }
  }
}

// `density` scales how closely the city is packed - the street is the same
// street at every quality, with more or less of it standing in the gaps.
export function buildSkyline({ from, to, track, density = 1, shadows = true, grid = false }) {
  const group = new THREE.Group()
  // Custom's "no buildings" asks for exactly that - not the one lonely block
  // `rand(22, 34) / density` places before a division by zero sends the loop
  // straight past `to`.
  if (density <= 0) return group
  const { prototypes, parts } = city()
  const placements = new Map(BUILDING_TYPES.map((t) => [t, []]))

  const bag = MIX.flatMap((m) => Array(m.weight).fill(m))

  if (grid) {
    gridPlacements(from, to, track, density, placements, bag)
  } else {
  // Close spacing and a small skip chance: gaps in a city read as missing
  // buildings rather than as open ground.
  for (let z = from; z < to; z += rand(22, 34) / density) {
    for (const side of [-1, 1]) {
      for (let rank = 0; rank < RANKS.length; rank++) {
        if (Math.random() < 0.08) continue
        // Pick a type that belongs in this rank.
        const choices = bag.filter((m) => m.ranks.includes(rank))
        const pick = choices[Math.floor(Math.random() * choices.length)]
        if (!pick) continue

        const [dist, spread] = RANKS[rank]
        const at = track.placeAt(z + rand(-16, 16), side * (dist + rand(-spread, spread)))
        placements.get(pick.type).push({
          along: z,
          x: at.x,
          z: at.z,
          // Uniform only: squashing a building sideways stretches its windows
          // into something no building has ever had.
          scale: rand(0.82, 1.3),
          rotY: at.heading + rand(-0.4, 0.4),
        })
      }
    }
  }
  }

  for (const { type } of prototypes) {
    const list = placements.get(type)
    if (!list.length) continue
    for (const mesh of instanceInChunks(parts.get(type), list, SCENERY_LAYER, shadows)) {
      group.add(mesh)
    }
  }

  // The prototypes themselves are never added to the scene; they are kept
  // only as handles on the shared materials.
  group.userData = {
    buildings: prototypes.map((p) => p.object),
    setNight(k) {
      for (const p of prototypes) p.object.userData.setNight(k)
    },
    update(t) {
      for (const p of prototypes) p.object.userData.update?.(t)
    },
    count: [...placements.values()].reduce((n, l) => n + l.length, 0),
  }

  return group
}
