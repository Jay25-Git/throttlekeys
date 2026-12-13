import * as THREE from 'three'
import { buildSkyline } from './skyline.js'

export const MIN_ROAD_HALF_WIDTH = 12
const TILE_LENGTH = 20 // metres of road per texture tile
const RUN_IN = 140 // track behind the start line
const RUN_OUT = 260 // track beyond the finish

// Asphalt with lane markings painted exactly between the lanes this race is
// actually using, so nobody ends up driving along a white line.
function roadTexture(laneXs, ROAD_HALF_WIDTH) {
  const px = 1024
  const c = document.createElement('canvas')
  c.width = 512
  c.height = px
  const g = c.getContext('2d')
  const W = ROAD_HALF_WIDTH * 2
  const toPx = (metres) => ((metres + ROAD_HALF_WIDTH) / W) * c.width

  g.fillStyle = '#1b1c21'
  g.fillRect(0, 0, c.width, c.height)

  // Coarse aggregate so the surface is not a flat grey slab.
  for (let i = 0; i < 2600; i++) {
    const v = 20 + Math.random() * 26
    g.fillStyle = `rgb(${v},${v + 1},${v + 4})`
    g.fillRect(Math.random() * c.width, Math.random() * c.height, 2, 2)
  }
  // Faint darker tyre paths down each lane.
  g.fillStyle = 'rgba(0,0,0,0.16)'
  for (const x of laneXs) {
    g.fillRect(toPx(x - 0.95), 0, (1.9 / W) * c.width, c.height)
  }

  // Dashed dividers at the midpoint of every neighbouring pair of lanes.
  g.fillStyle = 'rgba(226,226,220,0.82)'
  const dashW = (0.14 / W) * c.width
  for (let i = 0; i < laneXs.length - 1; i++) {
    const mid = (laneXs[i] + laneXs[i + 1]) / 2
    for (let y = 0; y < c.height; y += px / 5) {
      g.fillRect(toPx(mid) - dashW / 2, y, dashW, px / 10)
    }
  }

  // Solid edge lines.
  const edgeW = (0.2 / W) * c.width
  for (const x of [-ROAD_HALF_WIDTH + 0.7, ROAD_HALF_WIDTH - 0.7]) {
    g.fillStyle = 'rgba(236,236,228,0.9)'
    g.fillRect(toPx(x) - edgeW / 2, 0, edgeW, c.height)
  }

  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = 8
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

// Scatter copies of one geometry down both verges in a single draw call.
function lineOfProps(geo, mat, { from, to, step, offsets, jitter = 0, y = 0 }) {
  const slots = []
  for (let z = from; z < to; z += step) {
    for (const x of offsets) {
      slots.push([x + (Math.random() - 0.5) * jitter, y, z])
    }
  }
  const mesh = new THREE.InstancedMesh(geo, mat, slots.length)
  const m = new THREE.Matrix4()
  slots.forEach(([x, yy, z], i) => m.makeTranslation(x, yy, z) && mesh.setMatrixAt(i, m))
  mesh.instanceMatrix.needsUpdate = true
  mesh.castShadow = false
  mesh.receiveShadow = false
  return mesh
}

export function buildWorld(scene, { raceDistance, laneXs }) {
  // Widen the carriageway so every lane fits with a shoulder either side.
  const span = Math.abs(laneXs[laneXs.length - 1] - laneXs[0])
  const ROAD_HALF_WIDTH = Math.max(MIN_ROAD_HALF_WIDTH, span / 2 + 3.2)
  const group = new THREE.Group()
  const length = raceDistance + RUN_IN + RUN_OUT
  const midZ = raceDistance / 2 - RUN_IN / 2 + RUN_OUT / 2

  // --- Ground ------------------------------------------------------------
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(900, length + 600),
    new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: 1 }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.position.set(0, -0.02, midZ)
  ground.receiveShadow = true
  group.add(ground)

  // --- Road --------------------------------------------------------------
  const tex = roadTexture(laneXs, ROAD_HALF_WIDTH)
  tex.repeat.set(1, length / TILE_LENGTH)
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2, length),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82, metalness: 0.05 }),
  )
  road.rotation.x = -Math.PI / 2
  road.position.set(0, 0, midZ)
  road.receiveShadow = true
  group.add(road)

  // Kerbs along both edges.
  const kerbMat = new THREE.MeshStandardMaterial({ color: 0x24262c, roughness: 0.8 })
  for (const side of [-1, 1]) {
    const kerb = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.18, length), kerbMat)
    kerb.position.set(side * (ROAD_HALF_WIDTH + 0.5), 0.09, midZ)
    kerb.receiveShadow = true
    group.add(kerb)
  }

  // --- Barriers ----------------------------------------------------------
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x8d94a2,
    metalness: 0.85,
    roughness: 0.42,
  })
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, length), railMat)
    rail.position.set(side * (ROAD_HALF_WIDTH + 1.4), 0.78, midZ)
    group.add(rail)
  }
  group.add(
    lineOfProps(
      new THREE.BoxGeometry(0.16, 0.9, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x3a3f48, roughness: 0.7, metalness: 0.4 }),
      {
        from: -RUN_IN,
        to: raceDistance + RUN_OUT,
        step: 9,
        offsets: [-(ROAD_HALF_WIDTH + 1.4), ROAD_HALF_WIDTH + 1.4],
        y: 0.45,
      },
    ),
  )

  // --- Light rigs --------------------------------------------------------
  // Pole, arm reaching over the carriageway, dark housing, and a small
  // emissive panel on its underside. A bare glowing box here reads as a white
  // slab when you pass right under one.
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2a2e36, roughness: 0.6, metalness: 0.5 })
  const housingMat = new THREE.MeshStandardMaterial({ color: 0x1b1e25, roughness: 0.55, metalness: 0.6 })
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfff4d8,
    emissive: 0xffd9a0,
    emissiveIntensity: 2.2,
    roughness: 0.4,
  })

  const poleX = ROAD_HALF_WIDTH + 2.6
  const rigSpan = { from: -RUN_IN, to: raceDistance + RUN_OUT, step: 46 }
  const mirrored = (inset) => [-(poleX - inset), poleX - inset]

  group.add(
    lineOfProps(new THREE.BoxGeometry(0.26, 9, 0.26), poleMat, {
      ...rigSpan,
      offsets: mirrored(0),
      y: 4.5,
    }),
  )
  group.add(
    lineOfProps(new THREE.BoxGeometry(2.8, 0.16, 0.16), poleMat, {
      ...rigSpan,
      offsets: mirrored(1.4),
      y: 8.72,
    }),
  )
  group.add(
    lineOfProps(new THREE.BoxGeometry(1.15, 0.24, 0.52), housingMat, {
      ...rigSpan,
      offsets: mirrored(2.7),
      y: 8.52,
    }),
  )
  group.add(
    lineOfProps(new THREE.BoxGeometry(0.92, 0.05, 0.38), lampMat, {
      ...rigSpan,
      offsets: mirrored(2.7),
      y: 8.38,
    }),
  )

  // --- Verge scenery: pylons near, blocky skyline far --------------------
  group.add(
    lineOfProps(
      new THREE.ConeGeometry(0.28, 0.72, 8),
      new THREE.MeshStandardMaterial({ color: 0xd9541f, roughness: 0.7 }),
      {
        from: -RUN_IN,
        to: raceDistance + RUN_OUT,
        step: 23,
        offsets: [-(ROAD_HALF_WIDTH + 0.1), ROAD_HALF_WIDTH + 0.1],
        y: 0.36,
      },
    ),
  )
  group.add(buildSkyline({ from: -RUN_IN, to: raceDistance + RUN_OUT }))

  // --- Start and finish --------------------------------------------------
  const stripeMat = new THREE.MeshStandardMaterial({
    map: checkerTexture(16, 2),
    roughness: 0.7,
  })
  const startLine = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2, 2), stripeMat)
  startLine.rotation.x = -Math.PI / 2
  startLine.position.set(0, 0.01, 0)
  group.add(startLine)

  const finishLine = new THREE.Mesh(
    new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2, 3),
    stripeMat.clone(),
  )
  finishLine.rotation.x = -Math.PI / 2
  finishLine.position.set(0, 0.012, raceDistance)
  group.add(finishLine)

  group.add(buildGate(raceDistance, ROAD_HALF_WIDTH))

  scene.add(group)
  return group
}

function buildGate(z, ROAD_HALF_WIDTH) {
  const gate = new THREE.Group()
  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x191c23,
    metalness: 0.6,
    roughness: 0.45,
  })
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.3, 11, 1.3), pillarMat)
    pillar.position.set(side * (ROAD_HALF_WIDTH + 1.2), 5.5, z)
    pillar.castShadow = true
    gate.add(pillar)
  }

  const beam = new THREE.Mesh(
    new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2 + 4, 1.9, 1.1),
    pillarMat,
  )
  beam.position.set(0, 10.4, z)
  gate.add(beam)

  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2 + 3.4, 2.4),
    new THREE.MeshStandardMaterial({
      map: checkerTexture(20, 2),
      emissive: 0xffffff,
      emissiveIntensity: 0.22,
      side: THREE.DoubleSide,
      roughness: 0.6,
    }),
  )
  banner.position.set(0, 8.4, z - 0.02)
  gate.add(banner)

  return gate
}

export function disposeWorld(group) {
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
