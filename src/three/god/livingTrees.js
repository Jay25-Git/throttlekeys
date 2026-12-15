import * as THREE from 'three'
import { SPECIES, TwentyTrees } from './twentyTrees.js'

// The verge at God level: real trees instead of repeated ones.
//
// Every other setting draws four low-poly prototypes a few hundred times.
// This grows a tree - trunk, branches, leaf sprays, bark - per species and
// seed, and bends the whole crown in the vertex shader, so the wood leans
// and the leaves flutter at different rates the way a real tree does.
//
// Growing one is not cheap, which is the trade. A couple of dozen are grown
// and the rest of the verge is planted with copies of those, each its own
// object so each is frustum-culled on its own: of a hundred trees beside a
// three-kilometre road, only the handful in front of you is submitted.
//
// Copies share their species' material, and the wind phase lives in that
// material - so every copy of one species sways in step. Standing still you
// would notice. At a hundred and eighty it is weather.

// How many distinct trees to grow. More is better looking and slower to
// start; this is most of the loading time God level adds.
const GROWN = 20

// How far apart they stand along the road, per side, and how far out. God
// level plants nothing else - the low-poly kit the other settings use is not
// drawn at all - so this is the whole verge.
const SPACING = 33
const FROM_EDGE = 8
const TO_EDGE = 19

// --- Detail at distance ---------------------------------------------------
//
// The kit does this for the trees it grew, but a copy is not one of them: it
// is an ordinary Object3D the library has never heard of, so its crown would
// draw every leaf at every distance. Left alone that is fifteen million
// triangles of foliage, nearly all of it a few pixels across.
//
// So the same rule is applied here. `part` is how much of the screen the
// tree's height covers; below the first threshold the detailed leaf spray is
// dropped for the baked crown behind it, and the crown itself thins out with
// distance after that.
const LEAF_CUTOFF = 0.85
const MIN_CROWN = 0.18

// Species that belong on a road, in the order they are grown. Twenty are
// available; a coconut palm beside a city dual carriageway is not one.
const ROADSIDE = [
  'oak',
  'birch',
  'beech',
  'aspen',
  'poplar',
  'cypress',
  'cherry',
  'jmaple',
  'smaple',
  'ginkgo',
  'magnolia',
  'olive',
  'jacaranda',
  'pine',
  'spruce',
  'acacia',
  'willow',
]

const rand = (min, max) => min + Math.random() * (max - min)
const eye = new THREE.Vector3()

export function plantLivingTrees(renderer, { from, to, track, roadEdge, density = 1 }) {
  // "None" means none - checked before a tree is grown, not after, since
  // growing twenty of them is most of what God level's loading bar is for.
  if (density <= 0) return new THREE.Group()

  const kit = new TwentyTrees(renderer, { wind: 0.55, textureSize: 512 })
  const group = new THREE.Group()

  // Only species this build of the library actually knows.
  const known = new Set(SPECIES.map((s) => s.id))
  const menu = ROADSIDE.filter((id) => known.has(id))

  // The grown originals are never added to the scene; they are the stock the
  // verge is planted from, and the handles the kit animates.
  const stock = []
  for (let i = 0; i < GROWN; i++) {
    const id = menu[i % menu.length]
    const tree = kit.create(id, { seed: 101 + i * 37, castShadow: true, receiveShadow: true })
    const handle = tree.userData.handle
    stock.push({
      tree,
      // Which child is which, read off the kit's own handle rather than
      // guessed from the order they were added.
      leafIndex: tree.children.indexOf(handle.leaves),
      crownIndex: tree.children.indexOf(handle.crown),
      crownMax: handle.crown.count,
      height: handle.G.H,
    })
  }

  const planted = []
  for (let z = from; z < to; z += rand(SPACING * 0.7, SPACING * 1.3) / density) {
    for (const side of [-1, 1]) {
      const source = stock[Math.floor(Math.random() * stock.length)]
      const copy = source.tree.clone()
      const scale = rand(0.8, 1.25)
      const out = side * (roadEdge + rand(FROM_EDGE, TO_EDGE))
      const at = track.placeAt(z + rand(-8, 8), out)
      copy.position.set(at.x, 0, at.z)
      copy.rotation.y = Math.random() * Math.PI * 2
      copy.scale.setScalar(scale)
      // The verge never moves, so neither do these.
      copy.updateMatrix()
      copy.matrixAutoUpdate = false
      copy.matrixWorldNeedsUpdate = true
      group.add(copy)
      planted.push({
        leaves: copy.children[source.leafIndex],
        crown: copy.children[source.crownIndex],
        crownMax: source.crownMax,
        height: source.height * scale,
        at: copy.position,
      })
    }
  }

  group.userData = {
    planted: planted.length,
    grown: stock.length,
    // The kit swings the originals, which is what the copies are reading
    // through the shared materials; the detail falloff is per copy, because
    // every copy is at a different distance.
    update(dt, camera) {
      kit.update(dt, camera)
      if (!camera) return
      eye.setFromMatrixPosition(camera.matrixWorld)
      const zoom = camera.projectionMatrix.elements[5]
      for (const t of planted) {
        const d = Math.hypot(eye.x - t.at.x, eye.y - (t.at.y + t.height * 0.5), eye.z - t.at.z)
        const part = (t.height * zoom) / Math.max(d, 0.01)
        t.leaves.visible = part > LEAF_CUTOFF
        t.crown.count = Math.round(
          t.crownMax * Math.min(1, Math.max(MIN_CROWN, part * 1.6)),
        )
      }
    },
    setWind(value) {
      kit.wind = value
    },
    dispose() {
      // The copies share everything with their original, so disposing the
      // kit frees the lot - the clones only need unhooking.
      group.clear()
      kit.dispose()
    },
  }
  return group
}
