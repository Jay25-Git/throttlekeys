import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { cap, loft, loftBand, smoothStations } from './loft.js'

// A Lamborghini-styled wedge, built from geometry rather than a downloaded
// model. The bodywork is lofted through curved cross-sections, the tyres are
// turned on a lathe and the rear wing is a real extruded aerofoil, so the
// surfaces are smooth in both directions.
//
// Everything is authored facing +Z. Geometry is built once and shared by every
// car on the grid; only the materials differ. Each finished car is five meshes
// (shell plus four wheels), with the parts merged into material groups.

const WHEEL_R = 0.385
const AXLE_F = 1.4
const AXLE_R = -1.42
const TRACK = 0.97
const TYRE_W_F = 0.3
const TYRE_W_R = 0.36

const TAU = Math.PI * 2
const rad = (deg) => (deg * Math.PI) / 180

// --- Body stations ---------------------------------------------------------
// Low pointed nose rising over the front axle, pinched at the waist, then
// flaring into the rear haunches before the tail is cut off square.
export const BODY = [
  { z: 2.3, w: 0.46, bottom: 0.3, top: 0.44, nTop: 2.4, nBot: 2.6 },
  { z: 2.14, w: 0.78, bottom: 0.21, top: 0.53, nTop: 2.7, nBot: 3.2 },
  { z: 1.78, w: 0.92, bottom: 0.17, top: 0.64, nTop: 3.0, nBot: 4.2 },
  { z: 1.36, w: 0.99, bottom: 0.16, top: 0.79, nTop: 3.4, nBot: 5.0 },
  { z: 0.95, w: 0.95, bottom: 0.16, top: 0.74, nTop: 3.4, nBot: 5.4 },
  { z: 0.3, w: 0.92, bottom: 0.16, top: 0.76, nTop: 3.4, nBot: 5.4 },
  { z: -0.45, w: 0.97, bottom: 0.165, top: 0.84, nTop: 3.4, nBot: 5.2 },
  { z: -1.25, w: 1.06, bottom: 0.175, top: 0.92, nTop: 3.3, nBot: 4.8 },
  { z: -1.82, w: 1.02, bottom: 0.195, top: 0.86, nTop: 3.1, nBot: 4.2 },
  { z: -2.18, w: 0.95, bottom: 0.225, top: 0.75, nTop: 2.9, nBot: 3.6 },
  { z: -2.34, w: 0.86, bottom: 0.27, top: 0.65, nTop: 2.8, nBot: 3.2 },
]

// Greenhouse: steeply raked screen, short roof, fast rear glass. The lower
// half of this loft is buried inside the body.
export const CABIN = [
  { z: 1.0, w: 0.5, bottom: 0.42, top: 0.5, nTop: 2.4, nBot: 3.0 },
  { z: 0.66, w: 0.66, bottom: 0.42, top: 0.8, nTop: 2.5, nBot: 3.0 },
  { z: 0.22, w: 0.725, bottom: 0.42, top: 1.04, nTop: 2.6, nBot: 3.0 },
  { z: -0.24, w: 0.735, bottom: 0.42, top: 1.12, nTop: 2.7, nBot: 3.0 },
  { z: -0.72, w: 0.705, bottom: 0.42, top: 1.1, nTop: 2.8, nBot: 3.0 },
  { z: -1.14, w: 0.63, bottom: 0.42, top: 0.97, nTop: 2.9, nBot: 3.0 },
  { z: -1.46, w: 0.52, bottom: 0.42, top: 0.8, nTop: 3.0, nBot: 3.0 },
]

// --- Materials -------------------------------------------------------------

function makeMaterials(color) {
  return {
    paint: new THREE.MeshPhysicalMaterial({
      color,
      metalness: 0.45,
      roughness: 0.23,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x090c12,
      metalness: 0.35,
      roughness: 0.05,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
    }),
    carbon: new THREE.MeshStandardMaterial({ color: 0x0c0e12, metalness: 0.35, roughness: 0.42 }),
    trim: new THREE.MeshStandardMaterial({ color: 0x16181f, metalness: 0.55, roughness: 0.5 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xc9ced8, metalness: 1, roughness: 0.18 }),
    tyre: new THREE.MeshStandardMaterial({ color: 0x0f0f11, roughness: 0.95, metalness: 0 }),
    rim: new THREE.MeshStandardMaterial({ color: 0x9ea5b2, metalness: 1, roughness: 0.25 }),
    caliper: new THREE.MeshStandardMaterial({ color: 0xd4762a, metalness: 0.4, roughness: 0.42 }),
    head: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xbcd8ff,
      emissiveIntensity: 0.65,
      roughness: 0.25,
    }),
    tail: new THREE.MeshStandardMaterial({
      color: 0x200305,
      emissive: 0xd21024,
      emissiveIntensity: 0.85,
      roughness: 0.3,
    }),
  }
}

// Order matters: it is the material-group order of the merged geometry.
const SHELL_PARTS = ['paint', 'glass', 'carbon', 'trim', 'chrome', 'head', 'tail']
const WHEEL_PARTS = ['tyre', 'rim', 'chrome', 'trim', 'caliper']

// --- Shape helpers ---------------------------------------------------------

// A rounded rectangle, used as the footprint for extruded details so nothing
// on the car has a razor-sharp corner.
function roundedRect(w, h, r) {
  const s = new THREE.Shape()
  const x = w / 2
  const y = h / 2
  s.moveTo(-x + r, -y)
  s.lineTo(x - r, -y)
  s.quadraticCurveTo(x, -y, x, -y + r)
  s.lineTo(x, y - r)
  s.quadraticCurveTo(x, y, x - r, y)
  s.lineTo(-x + r, y)
  s.quadraticCurveTo(-x, y, -x, y - r)
  s.lineTo(-x, -y + r)
  s.quadraticCurveTo(-x, -y, -x + r, -y)
  return s
}

function extrude(shape, depth, bevel = 0.012) {
  return new THREE.ExtrudeGeometry(shape, {
    depth,
    curveSegments: 10,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  }).translate(0, 0, -depth / 2)
}

// A cambered aerofoil - thick rounded leading edge tapering to a fine trailing
// edge, the way a real wing section is drawn.
function aerofoilShape(chord, thickness, camber) {
  const s = new THREE.Shape()
  const half = chord / 2
  s.moveTo(-half, 0)
  s.bezierCurveTo(
    -half + chord * 0.1,
    thickness * 0.95 + camber,
    half - chord * 0.45,
    thickness + camber * 0.4,
    half,
    camber * 0.1,
  )
  s.bezierCurveTo(
    half - chord * 0.45,
    -thickness * 0.35 + camber * 0.2,
    -half + chord * 0.12,
    -thickness * 0.8,
    -half,
    0,
  )
  return s
}

// --- Geometry, built once for the whole session ----------------------------

let cached = null

function buildShellGeometry() {
  const parts = Object.fromEntries(SHELL_PARTS.map((k) => [k, []]))
  const add = (key, geo) => parts[key].push(geo)

  const body = smoothStations(BODY, 4)
  const cabin = smoothStations(CABIN, 4)

  // --- Shell ---
  add('paint', loft(body, 40))
  add('paint', cap(body[body.length - 1], 40))
  add('glass', loft(cabin, 32))

  // Painted roof skin over the glass, so the greenhouse reads as body plus
  // screen rather than one dark blob.
  add('paint', loftBand(cabin.slice(5, 20), rad(55), rad(125), 18, 0.012))

  // Sill and underfloor in carbon, sitting just proud of the lower flanks.
  add('carbon', loftBand(body.slice(6, 34), rad(188), rad(352), 20, 0.01))

  // --- Front end ---
  add(
    'carbon',
    extrude(roundedRect(1.86, 0.44, 0.12), 0.04).rotateX(Math.PI / 2).translate(0, 0.155, 1.94),
  )
  for (const side of [-1, 1]) {
    add(
      'carbon',
      extrude(roundedRect(0.34, 0.18, 0.06), 0.04)
        .rotateY(rad(90))
        .translate(side * 0.74, 0.24, 1.9),
    )
    add(
      'trim',
      extrude(roundedRect(0.5, 0.22, 0.08), 0.05)
        .rotateY(side * rad(14))
        .translate(side * 0.6, 0.32, 2.12),
    )
  }
  add('trim', extrude(roundedRect(0.82, 0.17, 0.07), 0.05).translate(0, 0.3, 2.16))

  // Y-signature headlights, following the nose rake.
  for (const side of [-1, 1]) {
    add(
      'head',
      extrude(roundedRect(0.46, 0.06, 0.028), 0.04)
        .rotateZ(side * rad(15))
        .rotateY(-side * rad(12))
        .translate(side * 0.52, 0.47, 2.03),
    )
    add(
      'head',
      extrude(roundedRect(0.055, 0.21, 0.025), 0.04)
        .rotateZ(side * rad(30))
        .rotateY(-side * rad(12))
        .translate(side * 0.4, 0.42, 2.02),
    )
    add(
      'head',
      extrude(roundedRect(0.055, 0.15, 0.025), 0.04)
        .rotateZ(-side * rad(26))
        .rotateY(-side * rad(12))
        .translate(side * 0.66, 0.42, 1.98),
    )
  }

  // --- Flanks ---
  for (const side of [-1, 1]) {
    add(
      'carbon',
      extrude(roundedRect(0.9, 0.3, 0.1), 0.05)
        .rotateY(rad(90))
        .translate(side * 1.02, 0.52, -0.62),
    )
    for (let i = 0; i < 3; i++) {
      add(
        'trim',
        extrude(roundedRect(0.74, 0.035, 0.016), 0.04)
          .rotateY(rad(90))
          .translate(side * 1.055, 0.43 + i * 0.09, -0.62),
      )
    }

    // Mirror on an aerofoil stalk.
    add(
      'trim',
      extrude(aerofoilShape(0.26, 0.04, 0), 0.05)
        .rotateY(rad(90))
        .translate(side * 1.12, 0.79, 0.52),
    )
    add(
      'trim',
      extrude(roundedRect(0.15, 0.095, 0.04), 0.06)
        .rotateY(side * rad(22))
        .translate(side * 1.2, 0.84, 0.5),
    )
  }

  // --- Engine deck ---
  for (let i = 0; i < 5; i++) {
    add(
      'trim',
      extrude(roundedRect(1.02 - i * 0.03, 0.035, 0.016), 0.09).translate(
        0,
        0.835 - i * 0.012,
        -1.3 - i * 0.145,
      ),
    )
  }
  add('carbon', extrude(roundedRect(0.34, 0.1, 0.045), 0.5).translate(0, 0.9, -1.12))

  // --- Rear wing ---
  // Mounted on visible uprights rather than floating: the aerofoil sits just
  // clear of the engine deck, with short end plates rather than slabs.
  add(
    'carbon',
    extrude(aerofoilShape(0.38, 0.065, 0.028), 1.26)
      .rotateY(rad(90))
      .rotateX(rad(-10))
      .translate(0, 1.04, -1.96),
  )
  for (const side of [-1, 1]) {
    add(
      'carbon',
      extrude(roundedRect(0.36, 0.2, 0.06), 0.025)
        .rotateY(rad(90))
        .translate(side * 0.64, 1.03, -1.96),
    )
    add(
      'trim',
      extrude(roundedRect(0.1, 0.26, 0.04), 0.07)
        .rotateY(rad(90))
        .rotateZ(rad(6))
        .translate(side * 0.46, 0.92, -1.94),
    )
  }

  // --- Tail ---
  add('tail', extrude(roundedRect(1.12, 0.085, 0.04), 0.05).translate(0, 0.615, -2.33))
  for (const side of [-1, 1]) {
    add(
      'tail',
      extrude(roundedRect(0.3, 0.13, 0.05), 0.05)
        .rotateZ(side * rad(17))
        .rotateY(side * rad(20))
        .translate(side * 0.74, 0.6, -2.3),
    )
    add('trim', extrude(roundedRect(0.14, 0.038, 0.018), 0.03).translate(side * 0.52, 0.33, -2.3))
  }

  // Diffuser: a curved tray with upright strakes.
  add(
    'carbon',
    extrude(roundedRect(1.56, 0.3, 0.1), 0.05).rotateX(rad(72)).translate(0, 0.27, -2.18),
  )
  for (let i = -2; i <= 2; i++) {
    add(
      'trim',
      extrude(roundedRect(0.34, 0.2, 0.05), 0.028)
        .rotateY(rad(90))
        .rotateX(rad(10))
        .translate(i * 0.3, 0.28, -2.2),
    )
  }

  // Quad pipes, each with a chromed outer lip.
  for (const x of [-0.42, -0.16, 0.16, 0.42]) {
    add(
      'trim',
      new THREE.CylinderGeometry(0.052, 0.052, 0.16, 14)
        .rotateX(Math.PI / 2)
        .translate(x, 0.34, -2.33),
    )
    add('chrome', new THREE.TorusGeometry(0.055, 0.014, 8, 14).translate(x, 0.34, -2.39))
  }

  return parts
}

function buildWheelGeometry(width) {
  const parts = Object.fromEntries(WHEEL_PARTS.map((k) => [k, []]))
  const add = (key, geo) => parts[key].push(geo)

  const hw = width / 2
  const rimR = WHEEL_R * 0.73
  const shoulder = Math.min(0.09, width * 0.3)

  // Tyre turned on a lathe: a flat tread rolling into rounded shoulders, then
  // down the sidewall to the bead. Far smoother than a plain cylinder.
  const profile = [new THREE.Vector2(rimR, -hw), new THREE.Vector2(WHEEL_R - shoulder, -hw)]
  for (let i = 1; i <= 7; i++) {
    const a = (i / 7) * (Math.PI / 2)
    profile.push(
      new THREE.Vector2(
        WHEEL_R - shoulder + shoulder * Math.sin(a),
        -hw + shoulder * (1 - Math.cos(a)),
      ),
    )
  }
  profile.push(new THREE.Vector2(WHEEL_R, hw - shoulder))
  for (let i = 1; i <= 7; i++) {
    const a = (i / 7) * (Math.PI / 2)
    profile.push(
      new THREE.Vector2(
        WHEEL_R - shoulder * (1 - Math.cos(a)),
        hw - shoulder + shoulder * Math.sin(a),
      ),
    )
  }
  profile.push(new THREE.Vector2(rimR, hw))
  add('tyre', new THREE.LatheGeometry(profile, 36).rotateZ(Math.PI / 2))

  // Rim barrel, plus a face dishing in toward the hub.
  add(
    'rim',
    new THREE.LatheGeometry(
      [new THREE.Vector2(rimR, -hw * 0.92), new THREE.Vector2(rimR, hw * 0.92)],
      36,
    ).rotateZ(Math.PI / 2),
  )

  const dish = []
  for (let i = 0; i <= 8; i++) {
    const t = i / 8
    dish.push(new THREE.Vector2(rimR * (1 - 0.86 * t), hw * (0.92 - 0.42 * t * t)))
  }
  add('rim', new THREE.LatheGeometry(dish, 36).rotateZ(Math.PI / 2))

  // Five twin-spokes, tapering from hub to rim.
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * TAU
    for (const lean of [-1, 1]) {
      const spoke = new THREE.Shape()
      spoke.moveTo(-0.045, 0.1)
      spoke.quadraticCurveTo(-0.055, rimR * 0.55, -0.028, rimR * 0.96)
      spoke.lineTo(0.028, rimR * 0.96)
      spoke.quadraticCurveTo(0.052, rimR * 0.55, 0.045, 0.1)
      spoke.quadraticCurveTo(0, 0.04, -0.045, 0.1)
      add(
        'rim',
        extrude(spoke, 0.035, 0.008)
          .rotateZ(lean * rad(7))
          .rotateZ(angle)
          .rotateY(rad(90))
          .translate(hw * 0.52, 0, 0),
      )
    }
  }

  add(
    'chrome',
    new THREE.CylinderGeometry(0.068, 0.058, 0.07, 18)
      .rotateZ(Math.PI / 2)
      .translate(hw * 0.62, 0, 0),
  )

  // Disc, and a caliper curved to hug it.
  add(
    'trim',
    new THREE.CylinderGeometry(WHEEL_R * 0.64, WHEEL_R * 0.64, width * 0.5, 28).rotateZ(
      Math.PI / 2,
    ),
  )
  add(
    'caliper',
    new THREE.TorusGeometry(WHEEL_R * 0.66, 0.045, 8, 14, rad(72))
      .rotateY(rad(90))
      .rotateX(rad(58))
      .translate(-width * 0.06, 0, 0),
  )

  return parts
}

// Merge each material's parts into one buffer, then hand back a single
// geometry with one group per material - five meshes per car instead of sixty.
function mergeParts(parts, order) {
  const geometries = []
  const materials = []
  for (const key of order) {
    const list = parts[key]
    if (!list || !list.length) continue
    const merged = mergeGeometries(
      list.map((g) => g.toNonIndexed()),
      false,
    )
    list.forEach((g) => g.dispose())
    geometries.push(merged)
    materials.push(key)
  }
  return { geometry: mergeGeometries(geometries, true), materials }
}

function geometrySet() {
  if (!cached) {
    cached = {
      shell: mergeParts(buildShellGeometry(), SHELL_PARTS),
      wheelFront: mergeParts(buildWheelGeometry(TYRE_W_F), WHEEL_PARTS),
      wheelRear: mergeParts(buildWheelGeometry(TYRE_W_R), WHEEL_PARTS),
      shadow: new THREE.PlaneGeometry(3.3, 5.8),
      shadowMap: contactShadowTexture(),
    }
  }
  return cached
}

// A blurred oval, so the shade under the car has no hard edge.
let contactTex = null
function contactShadowTexture() {
  if (contactTex) return contactTex
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 62)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.45, 'rgba(255,255,255,0.7)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  contactTex = new THREE.CanvasTexture(c)
  return contactTex
}

export function buildCar(color) {
  const set = geometrySet()
  const mats = makeMaterials(color)
  const car = new THREE.Group()

  const shell = new THREE.Mesh(
    set.shell.geometry,
    set.shell.materials.map((k) => mats[k]),
  )
  shell.castShadow = true
  shell.receiveShadow = true
  car.add(shell)

  const wheels = []
  for (const [x, z, front] of [
    [TRACK, AXLE_F, true],
    [-TRACK, AXLE_F, true],
    [TRACK, AXLE_R, false],
    [-TRACK, AXLE_R, false],
  ]) {
    const source = front ? set.wheelFront : set.wheelRear
    const wheel = new THREE.Mesh(
      source.geometry,
      source.materials.map((k) => mats[k]),
    )
    wheel.position.set(x, WHEEL_R, z)
    wheel.castShadow = true
    car.add(wheel)
    wheels.push(wheel)
  }

  const blob = new THREE.Mesh(
    set.shadow,
    new THREE.MeshBasicMaterial({
      map: set.shadowMap,
      color: 0x000000,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  )
  blob.rotation.x = -Math.PI / 2
  blob.position.y = 0.015
  car.add(blob)

  car.userData = { wheels, materials: mats, shadowMaterial: blob.material }
  return car
}

// Spin the wheels to match ground speed and flare the tail lights when the
// driver is off the throttle.
export function updateCar(car, { speed, dt, braking }) {
  const { wheels, materials } = car.userData
  const spin = (speed * dt) / WHEEL_R
  for (const w of wheels) w.rotation.x += spin

  const target = braking ? 2.6 : 0.85
  const tail = materials.tail
  tail.emissiveIntensity += (target - tail.emissiveIntensity) * Math.min(1, dt * 8)
}

// Geometry is shared between cars and across races, so only the per-car
// materials are disposed here.
export function disposeCar(car) {
  const { materials, shadowMaterial } = car.userData
  Object.values(materials).forEach((m) => m.dispose())
  shadowMaterial?.dispose()
}
