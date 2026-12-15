import * as THREE from 'three'
import { buildSkyline } from './skyline.js'
import { buildTrees } from './foliage.js'
import { PAVING_TYPES, pavingTextures } from './paving.js'
import { buildRamps } from './rampMesh.js'
import { QUALITY, qualityOrDefault } from '../data/graphics.js'

export const MIN_ROAD_HALF_WIDTH = 12
const TILE_LENGTH = 20 // metres of road per texture tile
const RUN_IN = 140 // track behind the start line
const RUN_OUT = 260 // track beyond the finish
const STEP = 5 // metres between swept cross-sections

// Asphalt with lane markings painted exactly between the lanes this race is
// actually using, so nobody ends up driving along a white line.
function roadTexture(laneXs, halfWidth, { roadPixels, anisotropy }) {
  const px = roadPixels
  const c = document.createElement('canvas')
  c.width = roadPixels / 2
  c.height = px
  const g = c.getContext('2d')
  const W = halfWidth * 2
  const toPx = (metres) => ((metres + halfWidth) / W) * c.width

  g.fillStyle = '#1b1c21'
  g.fillRect(0, 0, c.width, c.height)

  // Grain scales with the canvas, so a bigger texture is more asphalt rather
  // than the same asphalt drawn larger.
  const specks = Math.round(2600 * (px / 1024) ** 2)
  for (let i = 0; i < specks; i++) {
    const v = 20 + Math.random() * 26
    g.fillStyle = `rgb(${v},${v + 1},${v + 4})`
    g.fillRect(Math.random() * c.width, Math.random() * c.height, 2, 2)
  }
  g.fillStyle = 'rgba(0,0,0,0.16)'
  for (const x of laneXs) {
    g.fillRect(toPx(x - 0.95), 0, (1.9 / W) * c.width, c.height)
  }

  g.fillStyle = 'rgba(226,226,220,0.82)'
  const dashW = (0.14 / W) * c.width
  for (let i = 0; i < laneXs.length - 1; i++) {
    const mid = (laneXs[i] + laneXs[i + 1]) / 2
    for (let y = 0; y < c.height; y += px / 5) {
      g.fillRect(toPx(mid) - dashW / 2, y, dashW, px / 10)
    }
  }

  const edgeW = (0.2 / W) * c.width
  for (const x of [-halfWidth + 0.7, halfWidth - 0.7]) {
    g.fillStyle = 'rgba(236,236,228,0.9)'
    g.fillRect(toPx(x) - edgeW / 2, 0, edgeW, c.height)
  }

  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = anisotropy
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function checkerTexture(cols = 8, rows = 2) {
  const c = document.createElement('canvas')
  c.width = cols * 32
  c.height = rows * 32
  const g = c.getContext('2d')
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      g.fillStyle = (x + y) % 2 ? '#101014' : '#ecece4'
      g.fillRect(x * 32, y * 32, 32, 32)
    }
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

// --- Sweeping -------------------------------------------------------------
// Every long surface - road, kerbs, barriers - is a strip of quads swept down
// the centreline, so it follows the corners instead of cutting across them.

function sweepRibbon(track, { from, to, left, right, y = 0 }) {
  const pos = []
  const uv = []
  const idx = []
  let rows = 0

  for (let z = from; z <= to; z += STEP) {
    const a = track.placeAt(z, left)
    const b = track.placeAt(z, right)
    pos.push(a.x, y, a.z, b.x, y, b.z)
    uv.push(0, z / TILE_LENGTH, 1, z / TILE_LENGTH)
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

// --- Ground -----------------------------------------------------------
// Flat paved city ground either side of the road.
//
// This replaced a swept, noise-displaced grass field. The waves looked good
// and cost a grid of some fifteen thousand vertices that had to be rebuilt
// every race; flat ground is two vertices a row and the frame time went to
// the cars and the city instead. The paving carries the detail now, in a
// texture, which is free.
//
// The pattern is the game's choice, not the player's: one of five, picked at
// random when the race is built.

// One paved sweep, with UVs measured in metres so the tile repeats at its
// true size however wide the apron is.
//
// `inner` matters: the apron used to run clean under the road, two
// centimetres below it, and two coplanar-ish surfaces that far from the
// camera flicker as the depth buffer loses the ability to tell them apart.
// Now it starts at the far edge of the kerb and the road is the only thing
// drawn over the road.
function sweepPaving(track, { from, to, inner, outer, px, py, side, y = -0.02 }) {
  const pos = []
  const uv = []
  const idx = []
  let rows = 0

  for (let z = from; z <= to; z += STEP) {
    const a = track.placeAt(z, side * inner)
    const b = track.placeAt(z, side * outer)
    pos.push(a.x, y, a.z, b.x, y, b.z)
    uv.push((side * inner) / px, z / py, (side * outer) / px, z / py)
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

// The ground is flat now, so anything standing on it stands at zero. Kept as
// a function because the trees ask the world where the ground is, and that
// should stay true if the ground ever stops being flat again.
export const groundHeightAt = () => 0

// A vertical strip, for barriers and kerb faces.
function sweepWall(track, { from, to, offset, bottom, top }) {
  const pos = []
  const uv = []
  const idx = []
  let rows = 0

  for (let z = from; z <= to; z += STEP) {
    const p = track.placeAt(z, offset)
    pos.push(p.x, bottom, p.z, p.x, top, p.z)
    uv.push(z / TILE_LENGTH, 0, z / TILE_LENGTH, 1)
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

// Scatter copies of one geometry down the verges, each turned to face along
// the road at that point.
function lineOfProps(geo, mat, track, { from, to, step, offsets, jitter = 0, y = 0 }) {
  const slots = []
  for (let z = from; z < to; z += step) {
    for (const lateral of offsets) {
      slots.push(track.placeAt(z, lateral + (Math.random() - 0.5) * jitter))
    }
  }

  const mesh = new THREE.InstancedMesh(geo, mat, slots.length)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  const scale = new THREE.Vector3(1, 1, 1)
  const pos = new THREE.Vector3()

  slots.forEach((slot, i) => {
    pos.set(slot.x, y, slot.z)
    q.setFromAxisAngle(up, slot.heading)
    m.compose(pos, q, scale)
    mesh.setMatrixAt(i, m)
  })
  mesh.instanceMatrix.needsUpdate = true
  mesh.castShadow = false
  mesh.receiveShadow = false
  return mesh
}

// A banner or line laid across the road, square to it.
function acrossRoad(geo, mat, track, z, lane = 0) {
  const p = track.placeAt(z, lane)
  const mesh = new THREE.Mesh(geo, mat)
  mesh.position.set(p.x, 0, p.z)
  mesh.rotation.y = p.heading
  return mesh
}

// `god` is the pack of extras loaded on demand for God level - grass, grown
// trees, road grit. Undefined on every other setting, and the world is built
// without so much as asking for it.
export function buildWorld(scene, { raceDistance, laneXs, track, quality, god, renderer }) {
  const q = QUALITY[qualityOrDefault(quality)]
  const group = new THREE.Group()
  const span = Math.abs(laneXs[laneXs.length - 1] - laneXs[0])
  const ROAD_HALF_WIDTH = Math.max(MIN_ROAD_HALF_WIDTH, span / 2 + 3.2)
  const from = -RUN_IN
  const to = raceDistance + RUN_OUT

  // --- Ground ---
  // God level puts a grass field either side instead, blades and all.
  let turf = null
  if (q.grass && god) {
    turf = god.buildGrassVerge({
      from,
      to,
      track,
      roadEdge: ROAD_HALF_WIDTH,
      anisotropy: q.anisotropy,
    })
    group.add(turf)
  } else {
  // Flat paving, swept with the road so the verge turns too.
  const paving = PAVING_TYPES[Math.floor(Math.random() * PAVING_TYPES.length)]
  const paved = pavingTextures(paving, 1 + Math.floor(Math.random() * 999))
  paved.map.wrapS = paved.map.wrapT = THREE.RepeatWrapping
  paved.bump.wrapS = paved.bump.wrapT = THREE.RepeatWrapping
  paved.map.anisotropy = q.anisotropy
  const pavingMat = new THREE.MeshStandardMaterial({
    map: paved.map,
    // The bump is what makes paving look laid rather than printed, and it is
    // the first thing to go when the frames matter more than the kerbs.
    bumpMap: q.groundBump ? paved.bump : null,
    bumpScale: 1.2,
    roughness: 0.88,
  })
  // One apron per side, starting outside the kerb, so nothing is drawn twice.
  for (const side of [-1, 1]) {
    const ground = new THREE.Mesh(
      sweepPaving(track, {
        from: from - 200,
        to: to + 200,
        inner: ROAD_HALF_WIDTH + 1.05,
        outer: 420,
        px: paved.px,
        py: paved.py,
        side,
      }),
      pavingMat,
    )
    ground.receiveShadow = true
    group.add(ground)
  }
  }

  // --- Road ---
  const tex = roadTexture(laneXs, ROAD_HALF_WIDTH, q)
  const road = new THREE.Mesh(
    sweepRibbon(track, { from, to, left: -ROAD_HALF_WIDTH, right: ROAD_HALF_WIDTH }),
    new THREE.MeshStandardMaterial({
      map: tex,
      // The road texture doubles as its own bump map: the speckle that reads
      // as grit in colour reads as grit in relief too, for one more texture
      // lookup and no extra memory.
      bumpMap: q.roadGrain ? tex : null,
      bumpScale: 0.22,
      roughness: 0.82,
      metalness: 0.05,
    }),
  )
  road.receiveShadow = true
  group.add(road)

  // Ramps, where the track found a straight long enough for one. `q.ramps`
  // only decides whether the track was asked to look for any in the first
  // place - see RaceScene's createTrack call - so an empty list here is the
  // normal, no-op shape of this when they are off.
  if (track.ramps?.length) group.add(buildRamps(track.ramps, track, ROAD_HALF_WIDTH, laneXs))

  // Kerbs along both edges.
  const kerbMat = new THREE.MeshStandardMaterial({ color: 0x24262c, roughness: 0.8 })
  for (const side of [-1, 1]) {
    const inner = side * (ROAD_HALF_WIDTH + 0.02)
    const outer = side * (ROAD_HALF_WIDTH + 1.1)
    const top = new THREE.Mesh(
      sweepRibbon(track, { from, to, left: inner, right: outer, y: 0.18 }),
      kerbMat,
    )
    top.receiveShadow = true
    group.add(top)
    group.add(new THREE.Mesh(sweepWall(track, { from, to, offset: inner, bottom: 0, top: 0.18 }), kerbMat))
  }

  // --- Barriers ---
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x8d94a2,
    metalness: 0.85,
    roughness: 0.42,
    side: THREE.DoubleSide,
  })
  for (const side of [-1, 1]) {
    group.add(
      new THREE.Mesh(
        sweepWall(track, { from, to, offset: side * (ROAD_HALF_WIDTH + 1.4), bottom: 0.57, top: 0.99 }),
        railMat,
      ),
    )
  }
  group.add(
    lineOfProps(
      new THREE.BoxGeometry(0.16, 0.9, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x3a3f48, roughness: 0.7, metalness: 0.4 }),
      track,
      {
        from,
        to,
        step: 9,
        offsets: [-(ROAD_HALF_WIDTH + 1.4), ROAD_HALF_WIDTH + 1.4],
        y: 0.45,
      },
    ),
  )

  // --- Light rigs ---
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2a2e36, roughness: 0.6, metalness: 0.5 })
  const housingMat = new THREE.MeshStandardMaterial({ color: 0x1b1e25, roughness: 0.55, metalness: 0.6 })
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfff4d8,
    emissive: 0xffd9a0,
    emissiveIntensity: 2.2,
    roughness: 0.4,
  })

  const poleX = ROAD_HALF_WIDTH + 2.6
  const rig = { from, to, step: 46 }
  const mirrored = (inset) => [-(poleX - inset), poleX - inset]

  group.add(lineOfProps(new THREE.BoxGeometry(0.26, 9, 0.26), poleMat, track, { ...rig, offsets: mirrored(0), y: 4.5 }))
  group.add(lineOfProps(new THREE.BoxGeometry(2.8, 0.16, 0.16), poleMat, track, { ...rig, offsets: mirrored(1.4), y: 8.72 }))
  group.add(lineOfProps(new THREE.BoxGeometry(1.15, 0.24, 0.52), housingMat, track, { ...rig, offsets: mirrored(2.7), y: 8.52 }))
  group.add(lineOfProps(new THREE.BoxGeometry(0.92, 0.05, 0.38), lampMat, track, { ...rig, offsets: mirrored(2.7), y: 8.38 }))

  // --- Verge cones ---
  group.add(
    lineOfProps(
      new THREE.ConeGeometry(0.28, 0.72, 8),
      new THREE.MeshStandardMaterial({ color: 0xd9541f, roughness: 0.7 }),
      track,
      {
        from,
        to,
        step: 23,
        offsets: [-(ROAD_HALF_WIDTH + 0.1), ROAD_HALF_WIDTH + 0.1],
        y: 0.36,
      },
    ),
  )

  // God level builds a city out of thirty modelled buildings; every other
  // setting repeats the four procedural blocks.
  const skyline =
    q.cityGrid && god?.city
      ? god.buildCity(god.city, {
          from,
          to,
          track,
          density: q.buildings,
          shadows: q.sceneryShadows,
        })
      : buildSkyline({
          from,
          to,
          track,
          density: q.buildings,
          shadows: q.sceneryShadows,
          grid: q.cityGrid,
        })
  group.add(skyline)

  // God level grows its trees rather than repeating them, and that is the
  // only wood it has: mixing the two put a flat-shaded cardboard tree next
  // to a grown one, which only made the grown one look borrowed.
  let living = null
  let foliage = null
  if (q.livingTrees && god && renderer) {
    living = god.plantLivingTrees(renderer, {
      from: from - 60,
      to: to + 60,
      track,
      roadEdge: ROAD_HALF_WIDTH,
      density: q.trees,
    })
    group.add(living)
  } else {
    foliage = buildTrees({
      from: from - 60,
      to: to + 60,
      track,
      roadEdge: ROAD_HALF_WIDTH,
      heightAt: groundHeightAt,
      density: q.trees,
      shadows: q.sceneryShadows,
    })
    // Wind is a setting of its own now, not tied to which quality tier drew
    // the trees - so it is set once here rather than baked into buildTrees.
    foliage.userData.setWind?.(q.wind ? 1 : 0)
    group.add(foliage)
  }

  // --- Start and finish ---
  const stripeMat = new THREE.MeshStandardMaterial({ map: checkerTexture(16, 2), roughness: 0.7 })
  const lineGeo = new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2, 2).rotateX(-Math.PI / 2)
  const start = acrossRoad(lineGeo, stripeMat, track, 0)
  start.position.y = 0.01
  group.add(start)

  const finishGeo = new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2, 3).rotateX(-Math.PI / 2)
  const finish = acrossRoad(finishGeo, stripeMat.clone(), track, raceDistance)
  finish.position.y = 0.012
  group.add(finish)

  group.add(buildGate(track, raceDistance, ROAD_HALF_WIDTH))

  scene.add(group)
  // One handle for everything the race loop or the time-of-day switch needs
  // to reach inside the world.
  group.userData = {
    setNight(k) {
      skyline.userData.setNight?.(k)
    },
    // Wind is toggled live, from the pause menu, without laying the track
    // again - so whichever of grass, grown crowns or the roadside wood is
    // actually standing has to be told directly rather than rebuilt.
    setWind(k) {
      turf?.userData.setWind?.(k)
      living?.userData.setWind?.(k)
      foliage?.userData.setWind?.(k)
    },
    update(t, dt, camera) {
      skyline.userData.update?.(t)
      // The grass and the crowns move on their own clock; everything else
      // in the world is nailed down.
      turf?.userData.update?.(t)
      living?.userData.update?.(dt, camera)
      foliage?.userData.update?.(t)
    },
    dispose() {
      living?.userData.dispose?.()
    },
  }

  return group
}

function buildGate(track, z, halfWidth) {
  const gate = new THREE.Group()
  const at = track.placeAt(z, 0)
  gate.position.set(at.x, 0, at.z)
  gate.rotation.y = at.heading

  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x191c23, metalness: 0.6, roughness: 0.45 })
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.3, 11, 1.3), pillarMat)
    pillar.position.set(side * (halfWidth + 1.2), 5.5, 0)
    pillar.castShadow = true
    gate.add(pillar)
  }

  const beam = new THREE.Mesh(new THREE.BoxGeometry(halfWidth * 2 + 4, 1.9, 1.1), pillarMat)
  beam.position.set(0, 10.4, 0)
  gate.add(beam)

  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(halfWidth * 2 + 3.4, 2.4),
    new THREE.MeshStandardMaterial({
      map: checkerTexture(20, 2),
      emissive: 0xffffff,
      emissiveIntensity: 0.22,
      side: THREE.DoubleSide,
      roughness: 0.6,
    }),
  )
  banner.position.set(0, 8.4, -0.02)
  gate.add(banner)

  return gate
}

export function disposeWorld(group) {
  // The grown trees own textures and render targets of their own, and their
  // kit is the only thing that knows about them.
  group.userData?.dispose?.()
  group.traverse((o) => {
    if (o.isMesh || o.isInstancedMesh) {
      o.geometry.dispose()
      const mats = Array.isArray(o.material) ? o.material : [o.material]
      mats.forEach((m) => {
        m.map?.dispose()
        m.dispose()
      })
    }
  })
  group.parent?.remove(group)
}
