import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// The car kit: five models in `public/models/cars/`, meshopt-compressed.
//
// Materials in these files are named `role|rrggbb`, so the look is rebuilt
// from the role rather than from whatever survived the export. The Veneno
// predates that convention and uses its original Blender names, mapped below.
//
// Geometry and every material except the paint are shared across the grid, so
// a race with eleven cars of one kind costs one copy of the mesh and eleven
// paint materials.

// `triangles` is measured from the files, and it matters: the four detailed
// cars are around twenty times the Veneno, and a grid of eleven of them does
// not hold a frame rate. See GRID_TRIANGLE_BUDGET below.
export const CARS = {
  veneno: {
    file: 'veneno', label: 'Veneno', blurb: 'Featherweight, and the only one that spins its wheels.',
    paint: 0x5c6168, triangles: 12483,
  },
  m4: {
    file: 'bmw', label: 'M4', blurb: 'Square-jawed coupe.',
    paint: 0x1d58b8, triangles: 221722,
  },
  chiron: {
    file: 'bugatti', label: 'Chiron', blurb: 'The heavy artillery.',
    paint: 0x1b3fa8, triangles: 342932,
  },
  challenger: {
    file: 'dodge', label: 'Challenger', blurb: 'Muscle, not finesse.',
    paint: 0xd2561a, triangles: 277877,
  },
  jesko: {
    file: 'jesko', label: 'Jesko', blurb: 'All wing, all intent.',
    paint: 0xe9e9ea, triangles: 240381, turn: Math.PI,
  },
}

// Measured on this machine: eleven detailed cars ran at 42fps with a 237ms
// 95th-percentile frame, which is a stutter you can feel, and took 14 seconds
// to build. Under this budget the same grid holds 60fps and builds in about
// three. The player's choice is always honoured; the bots give way.
export const GRID_TRIANGLE_BUDGET = 700000

// Fill a grid under the budget, every car type getting an equal turn rather
// than an independent coin flip per bot. A blind draw per slot can spend the
// whole budget on three Chirons before anything else gets a look in, which
// is what had the grid reading as mostly Venenos with the odd heavy car
// rather than a mix of five: once two or three heavy cars are seated the
// budget is gone, and from there every remaining draw rejects down to the
// featherweight regardless of which of the four heavy cars it tried.
//
// Walking a shuffled order of all five instead - one lap, then the next -
// means the budget is spent across every type once before it is ever asked
// to repeat one, so whichever of them do fit come out even. The Veneno
// still fills whatever the budget cannot fit a heavier car into; that part
// is the actual constraint, not something to paper over.
export function assignBotCars(playerCarId, bots, rnd = Math.random) {
  let spent = CARS[playerCarId]?.triangles ?? 0
  const order = [...CAR_IDS]
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }

  let cursor = 0
  for (const bot of bots) {
    let pick = null
    for (let tries = 0; tries < order.length; tries++) {
      const candidate = order[cursor % order.length]
      cursor++
      if (spent + CARS[candidate].triangles <= GRID_TRIANGLE_BUDGET) {
        pick = candidate
        break
      }
    }
    bot.carId = pick ?? DEFAULT_CAR
    spent += CARS[bot.carId].triangles
  }
  return spent
}

// The paints offered in the garage. Chosen to stay distinguishable from each
// other on a leaderboard dot as well as on a car, and to cover the obvious
// wants (a white one, a black one, a red one) without becoming a colour
// picker nobody asked for.
export const PAINTS = [
  { id: 'factory', label: 'Factory' }, // whatever the model was built in
  { id: 'white', label: 'Ice', hex: 0xdde3ee },
  { id: 'black', label: 'Graphite', hex: 0x24272e },
  { id: 'red', label: 'Rosso', hex: 0xc62436 },
  { id: 'orange', label: 'Arancio', hex: 0xd95926 },
  { id: 'yellow', label: 'Giallo', hex: 0xd9a41a },
  { id: 'green', label: 'Verde', hex: 0x199e70 },
  { id: 'teal', label: 'Lagoon', hex: 0x1fb9d4 },
  { id: 'blue', label: 'Blu', hex: 0x3987e5 },
  { id: 'purple', label: 'Viola', hex: 0x8b7ef0 },
  { id: 'pink', label: 'Rosa', hex: 0xd55181 },
]

// The hex a paint id means for a given car; 'factory' depends on the car.
export function paintHex(paintId, carId) {
  if (!paintId || paintId === 'factory') return CARS[carId]?.paint ?? 0xdde3ee
  return PAINTS.find((p) => p.id === paintId)?.hex ?? CARS[carId]?.paint ?? 0xdde3ee
}

export const CAR_IDS = Object.keys(CARS)
export const DEFAULT_CAR = 'veneno'
export const isCarId = (id) => Object.prototype.hasOwnProperty.call(CARS, id)

// The track, the cameras and the lane spacing are all built around a car this
// long, so every model is scaled to it however it was modelled.
const TARGET_LENGTH = 4.74

// The only separately-named parts: everything else is bodywork and gets
// merged. Only the Veneno actually has them.
const WHEEL_NAMES = ['wheel', 'wheel2', 'wheel3', 'wheel4']

const BASE = `${import.meta.env.BASE_URL}models/cars/`

// --- Materials -------------------------------------------------------------

// Two quality profiles, and the difference is not cosmetic nicety - it is the
// whole frame rate.
//
// Measured on this machine: eleven cars built from MeshPhysicalMaterial with
// clearcoat ran at 5fps with only 137k triangles on screen - barely more
// geometry than the car this game shipped with. The cost is per pixel, not per
// triangle: clearcoat adds a second specular lobe to every fragment, and a
// physical material is a heavier shader than a standard one before you even
// switch a feature on.
//
// So the track gets MeshStandardMaterial and no clearcoat, and the showroom -
// which draws exactly one car - gets the full thing.
const PHYSICAL_ONLY = [
  'clearcoat', 'clearcoatRoughness', 'transmission', 'thickness', 'ior',
  'sheen', 'sheenColor', 'sheenRoughness', 'specularIntensity', 'iridescence',
]

const maker = (mode) => (o) => {
  if (mode !== 'race') return new THREE.MeshPhysicalMaterial(o)
  const plain = { ...o }
  for (const key of PHYSICAL_ONLY) delete plain[key]
  return new THREE.MeshStandardMaterial(plain)
}

// Exporters write a placeholder base colour when a material had none; those
// values are meaningless, so the role's own default is used instead.
const PLACEHOLDER = ['e6e6e6', 'd0d0d0', 'cccccc', 'a3a3a3']
const unset = (hex) => !hex || PLACEHOLDER.includes(hex)
const col = (hex, fallback) => (unset(hex) ? fallback : parseInt(hex, 16))

// The Veneno was modelled before the role convention, so its Blender material
// names are translated into the same roles as the rest of the kit.
const VENENO_ROLES = {
  'BMD_CarPaint_0020': 'paint',
  car2: 'carbon',
  Glass: 'glass',
  mirror: 'mirror',
  interior: 'interior',
  'red metal': 'accent',
  'golden logo': 'gold',
  'white plastic': 'white',
  'red light': 'taillight',
  lights: 'headlight',
  rubber: 'rubber',
  'red rubber': 'accent_rubber',
  'wheel steel 2': 'rim',
  'wheel steel': 'rim_dark',
}

function makeMaterial(role, hex, paint, lamps, mode) {
  const P = maker(mode)
  switch (role) {
    case 'paint':
      return paint
    case 'paint2':
      return P({ color: col(hex, 0x0b1a2a), metalness: 0.7, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03 })
    case 'glass':
      // Transmission costs a whole extra render pass per frame on top of the
      // shader itself. The showroom draws exactly one car and can afford
      // it; so can Custom's "god" car graphics, which upgrades the one car
      // on the grid it applies to the same way. Nothing else gets it.
      return mode === 'showroom'
        ? P({ color: 0x9aa6b2, roughness: 0.02, transmission: 0.92, thickness: 0.05, ior: 1.5, envMapIntensity: 1.6, transparent: true, side: THREE.DoubleSide })
        : P({ color: 0x1a2026, metalness: 0.1, roughness: 0.03, transparent: true, opacity: 0.45, envMapIntensity: 1.6 })
    case 'mirror':
      return P({ color: 0xffffff, metalness: 1, roughness: 0.02 })
    case 'chrome':
      return P({ color: col(hex, 0xd8dbe0), metalness: 1, roughness: 0.12 })
    case 'rim':
      return P({ color: col(hex, 0xa0a5ab), metalness: 1, roughness: 0.2, clearcoat: 0.6 })
    case 'rim_dark':
      return P({ color: 0x2c2f34, metalness: 1, roughness: 0.35 })
    case 'rubber':
      return P({ color: 0x131315, roughness: 0.85 })
    case 'accent_rubber':
      return P({ color: 0xa30f18, roughness: 0.6 })
    case 'carbon':
      return P({ color: 0x15161a, metalness: 0.4, roughness: 0.38, clearcoat: 0.9, clearcoatRoughness: 0.08 })
    case 'interior':
      return P({ color: col(hex, 0x2a2629), roughness: 0.62 })
    case 'gloss_black':
      return P({ color: 0x0b0b0c, metalness: 0.2, roughness: 0.15, clearcoat: 1 })
    case 'caliper':
      return P({ color: col(hex, 0xc0121c), metalness: 0.3, roughness: 0.3, clearcoat: 1 })
    case 'accent':
      return P({ color: 0xb3121c, metalness: 0.55, roughness: 0.28, clearcoat: 1 })
    case 'gold':
      return P({ color: 0xd9a441, metalness: 1, roughness: 0.18 })
    case 'white':
      return P({ color: 0xe6e6e6, roughness: 0.4 })
    case 'headlight': {
      const m = P({ color: 0x2a2c30, metalness: 0.6, roughness: 0.08, emissive: new THREE.Color(0xdfefff), emissiveIntensity: 0 })
      lamps.head.push(m)
      return m
    }
    case 'taillight': {
      const m = P({ color: 0x5a0508, emissive: new THREE.Color(0xff1020), emissiveIntensity: 0.25, roughness: 0.1 })
      lamps.tail.push(m)
      return m
    }
    default:
      return P({ color: col(hex, 0x141416), roughness: 0.5 })
  }
}

// --- Shaded undersides -----------------------------------------------------

// Anything on the bodywork facing this far downwards is the underside of a
// plate, a vent lip or a diffuser fin. Those sit in shadow on a real car, and
// without them a layered tail reads as one flat sheet of paint. Only the
// Veneno needs this: the other four cars carry their own carbon and
// gloss-black materials for the same surfaces.
const UNDERSIDE_NORMAL_Y = -0.42

function shadeUndersides(mesh, shadeMat) {
  const geo = mesh.geometry
  const pos = geo.attributes.position
  const nor = geo.attributes.normal
  if (!nor) return false

  const tris = (geo.index ? geo.index.count : pos.count) / 3
  const read = (t, k) => (geo.index ? geo.index.getX(t * 3 + k) : t * 3 + k)

  const up = []
  const down = []
  for (let t = 0; t < tris; t++) {
    const a = read(t, 0)
    const b = read(t, 1)
    const c = read(t, 2)
    const ny = (nor.getY(a) + nor.getY(b) + nor.getY(c)) / 3
    ;(ny <= UNDERSIDE_NORMAL_Y ? down : up).push(t)
  }
  if (!down.length || !up.length) return false

  const order = up.concat(down)
  if (geo.index) {
    const src = geo.index.array.slice()
    for (let i = 0; i < order.length; i++) {
      const t = order[i]
      geo.index.setX(i * 3, src[t * 3])
      geo.index.setX(i * 3 + 1, src[t * 3 + 1])
      geo.index.setX(i * 3 + 2, src[t * 3 + 2])
    }
    geo.index.needsUpdate = true
  } else {
    // toCreasedNormals hands back non-indexed geometry, so the attributes
    // themselves are permuted instead.
    for (const name of Object.keys(geo.attributes)) {
      const attr = geo.attributes[name]
      const size = attr.itemSize
      const src = attr.array.slice()
      for (let i = 0; i < order.length; i++) {
        const t = order[i]
        for (let k = 0; k < 3; k++) {
          for (let c = 0; c < size; c++) {
            attr.array[(i * 3 + k) * size + c] = src[(t * 3 + k) * size + c]
          }
        }
      }
      attr.needsUpdate = true
    }
  }

  geo.clearGroups()
  geo.addGroup(0, up.length * 3, 0)
  geo.addGroup(up.length * 3, down.length * 3, 1)
  mesh.material = [mesh.material, shadeMat]
  return true
}

// NOTE: merging a car's meshes by material was tried here and reverted.
//
// It looked like free money - the models arrive as ~37 separate meshes each
// and every one is a draw call - but these GLBs are meshopt-quantized: vertex
// positions are normalized integers whose real scale lives in the node
// transform. Baking those matrices into the attributes and merging produced
// geometry a thousandth of its proper size, so the cars vanished. It also
// bought very little, because most of their materials are used by exactly one
// mesh and so had nothing to merge with.
//
// If this is worth revisiting, instance the duplicate cars instead: nine
// identical Venenos could share one draw call per material with per-instance
// paint colour.

// --- Loading ---------------------------------------------------------------

let loader = null
const templates = new Map() // `${id}|${glass}` -> template

function getLoader() {
  if (!loader) loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  return loader
}

export function carLoaded(id, mode = 'race') {
  return templates.has(`${id}|${mode}`)
}

// Loads one car and prepares a template that `buildCar` clones per racer.
export async function preloadCar(id = DEFAULT_CAR, { mode = 'race' } = {}) {
  const def = CARS[id]
  if (!def) throw new Error(`unknown car "${id}"`)
  const key = `${id}|${mode}`
  if (templates.has(key)) return templates.get(key)

  const promise = (async () => {
    const gltf = await getLoader().loadAsync(`${BASE}${def.file}.pack.glb`)
    const root = gltf.scene
    const P = maker(mode)
    const paint = P({ color: def.paint, metalness: 0.75, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.03 })
    const lamps = { head: [], tail: [] }
    const made = {}
    const bodywork = []

    root.traverse((o) => {
      if (!o.isMesh) return
      const src = o.material?.name ?? ''
      const [role, hex] = VENENO_ROLES[src] ? [VENENO_ROLES[src], ''] : src.split('|')
      made[src] ??= makeMaterial(role, hex, paint, lamps, mode)
      o.material = made[src]
      // The Veneno is modelled in flat slabs; creasing recovers the hard
      // edges the exporter smoothed away.
      if (id === 'veneno') o.geometry = toCreasedNormals(o.geometry, THREE.MathUtils.degToRad(38))
      o.castShadow = role !== 'glass'
      o.receiveShadow = true
      if (role === 'paint') bodywork.push(o)
    })

    if (id === 'veneno') {
      const shade = maker(mode)({ name: 'underside', color: 0x17191d, metalness: 0.3, roughness: 0.62 })
      for (const mesh of bodywork) shadeUndersides(mesh, shade)
    }

    // Normalise: nose +Z, wheels on the ground, centred, scaled to length.
    if (def.turn) root.rotation.y = def.turn
    root.updateMatrixWorld(true)
    let box = new THREE.Box3().setFromObject(root)
    root.scale.multiplyScalar(TARGET_LENGTH / (box.max.z - box.min.z))
    root.updateMatrixWorld(true)
    box = new THREE.Box3().setFromObject(root)
    const centre = box.getCenter(new THREE.Vector3())
    root.position.set(root.position.x - centre.x, root.position.y - box.min.y, root.position.z - centre.z)

    // Only the Veneno keeps its wheels as separate objects; the rest have
    // them welded into the body, so those cars simply do not spin them.
    const wheels = WHEEL_NAMES.map((n) => root.getObjectByName(n))
      .filter(Boolean)

    const wrapper = new THREE.Group()
    wrapper.add(root)
    const size = new THREE.Box3().setFromObject(wrapper).getSize(new THREE.Vector3())

    const template = { id, object: wrapper, paint, lamps, wheels, size }
    templates.set(key, template)
    return template
  })()

  templates.set(key, promise)
  const resolved = await promise
  templates.set(key, resolved)
  return resolved
}

// Unknown ids are dropped rather than thrown: one racer announcing a car this
// build has never heard of should not stop the race from starting.
export const preloadCars = (ids, opts) =>
  Promise.all(ids.filter(isCarId).map((id) => preloadCar(id, opts)))

// --- Instances -------------------------------------------------------------

let shadowTexture = null
function contactShadow(size) {
  if (!shadowTexture) {
    const c = document.createElement('canvas')
    c.width = c.height = 128
    const g = c.getContext('2d')
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 62)
    grad.addColorStop(0, 'rgba(255,255,255,1)')
    grad.addColorStop(0.45, 'rgba(255,255,255,0.7)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, 128, 128)
    shadowTexture = new THREE.CanvasTexture(c)
  }
  const blob = new THREE.Mesh(
    new THREE.PlaneGeometry(size.x * 1.5, size.z * 1.18),
    new THREE.MeshBasicMaterial({
      map: shadowTexture,
      color: 0x000000,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  )
  blob.rotation.x = -Math.PI / 2
  blob.position.y = 0.015
  return blob
}

// One racer's car. Geometry and every material but the paint are shared with
// the rest of the grid; the paint is cloned so each car can be its own colour.
//
// `shadows` is the single most expensive thing about a car. Measured on Intel
// integrated graphics: eleven cars casting into the shadow map ran at 8fps,
// and the same grid with casting off ran at 60 - with MORE triangles on
// screen, because the cost is re-rendering every mesh into the map, not
// drawing it once. So the player's car casts, and the rest of the field keeps
// the contact shadow underneath it, which is what reads as weight anyway.
export function buildCar(color, id = DEFAULT_CAR, mode = 'race', { shadows = false } = {}) {
  const template = templates.get(`${id}|${mode}`)
  if (!template || typeof template.then === 'function') {
    throw new Error(`preloadCar("${id}") has to finish before buildCar()`)
  }

  const car = new THREE.Group()
  const model = template.object.clone(true)
  const paint = template.paint.clone()
  paint.color.set(color)

  const tails = []
  // Which meshes would cast if casting were on. Kept so the setting can be
  // turned back on mid-race without rebuilding the car - the flag is per
  // mesh, and glass never casts whatever the quality is.
  const casters = []
  model.traverse((o) => {
    if (!o.isMesh || !o.material) return
    const swap = (m) => {
      if (m === template.paint) return paint
      if (template.lamps.tail.includes(m)) {
        // Brake lights have to flare per car, not for the whole grid at once.
        const own = m.clone()
        tails.push(own)
        return own
      }
      return m
    }
    o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material)
    if (o.castShadow) casters.push(o)
    if (!shadows) o.castShadow = false
  })

  const blob = contactShadow(template.size)
  car.add(model, blob)

  const wheels = WHEEL_NAMES.map((n) => model.getObjectByName(n))
    .filter(Boolean)

  let wheelRadius = 0.36
  if (wheels.length) {
    const box = new THREE.Box3().setFromObject(wheels[0])
    wheelRadius = Math.max(0.1, (box.max.y - box.min.y) / 2)
  }

  car.userData = {
    carId: id,
    wheels,
    tails,
    paint,
    shadowMaterial: blob.material,
    wheelRadius,
    setShadows(on) {
      for (const mesh of casters) mesh.castShadow = on
    },
  }
  return car
}

// Spin the wheels to match ground speed and flare the tail lights when the
// driver is off the throttle.
// Below this the car has stopped as far as the eye is concerned, and a wheel
// that creeps round while the car sits still looks broken.
const ROLLING_THRESHOLD = 0.15 // metres a second

export function updateCar(car, { speed, dt, braking }) {
  const { wheels, tails, wheelRadius } = car.userData
  if (Math.abs(speed) > ROLLING_THRESHOLD) {
    const spin = (speed * dt) / wheelRadius
    for (const w of wheels) w.rotation.x += spin
  }

  const target = braking ? 6 : 0.25
  for (const m of tails) {
    m.emissiveIntensity += (target - m.emissiveIntensity) * Math.min(1, dt * 8)
  }
}

// Geometry and the shared materials outlive the race; only what was cloned
// for this one car is released.
export function disposeCar(car) {
  const { paint, tails, shadowMaterial } = car.userData
  paint?.dispose()
  tails?.forEach((m) => m.dispose())
  shadowMaterial?.dispose()
}
