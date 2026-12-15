// Dev tool: renders one car on a turntable so the bodywork can actually be
// judged. Open /inspect.html; ?angle=rear|front|side|three-quarter picks the
// view, ?color=#rrggbb the paint.
import * as THREE from 'three'
import { buildCar, preloadCar } from './three/carKit.js'
import { buildInterior, DRIVER_EYE } from './three/buildInterior.js'
import { addLights, createEnvironment, createSkyTexture } from './three/env.js'

const params = new URLSearchParams(location.search)
const canvas = document.getElementById('view')

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
renderer.setSize(innerWidth, innerHeight, false)
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.05
renderer.shadowMap.enabled = true

const scene = new THREE.Scene()
scene.background = createSkyTexture()
scene.environment = createEnvironment(renderer)
addLights(scene, 1)

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(60, 60),
  new THREE.MeshStandardMaterial({ color: 0x1b1c21, roughness: 0.85 }),
)
ground.rotation.x = -Math.PI / 2
ground.receiveShadow = true
scene.add(ground)

const carId = new URLSearchParams(location.search).get('car') || 'veneno'
await preloadCar(carId, { mode: 'showroom' })
const car = buildCar(new THREE.Color(params.get('color') || '#d95926'), carId, 'showroom')
scene.add(car)

const cockpit = params.get('angle') === 'cockpit'
if (cockpit) {
  const interior = buildInterior()
  // ?only=trim|leather|metal|glow isolates one group of parts.
  const only = params.get('only')
  if (only) {
    const keys = Object.keys(interior.userData.materials)
    interior.children.forEach((m, i) => {
      m.visible = keys[i] === only
    })
  }
  car.add(interior)
  // From the driver's seat the shell would fill the lens, exactly as in game.
  car.children.forEach((c, i) => {
    if (i < car.children.length - 1) c.visible = false
  })
  car.children[car.children.length - 1].visible = true
}

const VIEWS = {
  rear: [0, 1.5, -7.5],
  front: [0, 1.5, 7.5],
  side: [8, 1.3, 0],
  'three-quarter': [5.2, 2.2, -5.6],
  'front-quarter': [5.2, 2.0, 5.2],
  top: [0.01, 8, -0.5],
}

const camera = new THREE.PerspectiveCamera(cockpit ? 72 : 38, innerWidth / innerHeight, 0.1, 200)
if (cockpit) {
  camera.position.copy(DRIVER_EYE)
  camera.lookAt(DRIVER_EYE.x + 0.02, DRIVER_EYE.y - 0.05, 40)
} else {
  camera.position.set(...(VIEWS[params.get('angle')] || VIEWS['three-quarter']))
  camera.lookAt(0, 0.62, 0)
}

// A readable fill so the shaded flank is not guesswork.
const inspectFill = new THREE.DirectionalLight(0xffffff, 1.1)
inspectFill.position.set(4, 6, 6)
scene.add(inspectFill)

renderer.render(scene, camera)
// Exposed so tooling can walk the car and check what actually got built.
window.__car = car
window.__ready = true
