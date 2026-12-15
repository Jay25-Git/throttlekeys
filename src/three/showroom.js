import * as THREE from 'three'
import { addLights, applyLighting, createEnvironment, createSkyTexture } from './env.js'

// Neutral, and the same every time you open the garage.
const SHOWROOM_TIME = 'noon'
import { CARS, buildCar, preloadCar } from './carKit.js'

// The garage: one car on a turntable, lit well enough to judge it by.
//
// This is the one place the expensive material profile is worth paying for -
// a single car, no track, nothing else moving - so the paint gets its
// clearcoat and the glass its transmission, exactly as the showroom the
// models were sent with.

const TURN_SPEED = 0.26 // radians a second when nobody is dragging

// How far in and out the camera may go, as a multiple of the distance that
// just fits the car in frame. Tight enough to read a wheel, loose enough to
// see the whole shape, and bounded so nobody ends up inside the bodywork or
// staring at a speck.
export const ZOOM_MIN = 0.62
export const ZOOM_MAX = 1.6

// How far up and down the camera may swing, in radians above the floor.
// Nearly straight down at the top, and stopped just above level at the
// bottom: there is nothing under the floor to look at, and dropping below it
// puts the camera inside the ground.
const PITCH_MIN = 0.04
const PITCH_MAX = Math.PI / 2 - 0.05

export default class Showroom {
  constructor(canvas) {
    this.canvas = canvas
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap

    this.scene = new THREE.Scene()
    // Lit by the game's original sky rather than whatever time of day the
    // player last raced at: a red evening sky turns every car orange, which
    // is no use at all when you are choosing a colour.
    this.scene.background = createSkyTexture(SHOWROOM_TIME)
    this.scene.environment = createEnvironment(this.renderer, SHOWROOM_TIME)
    this.lights = addLights(this.scene, 1)
    applyLighting(this.lights, SHOWROOM_TIME)

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(14, 64),
      new THREE.MeshStandardMaterial({ color: 0x14151a, roughness: 0.55, metalness: 0.15 }),
    )
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    this.scene.add(floor)

    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100)
    this.pivot = new THREE.Group()
    this.scene.add(this.pivot)

    this.car = null
    this.carId = null
    this.zoom = 1
    // Where the camera sits on its arc: a little above level to start, which
    // is the three-quarter view a car is usually photographed from.
    this.pitch = 0.22
    this.spin = 0.7
    this.dragging = false
    this.disposed = false
    this.lastFrame = performance.now()

    this.onResize()
    this.loop = this.loop.bind(this)
    this.raf = requestAnimationFrame(this.loop)
  }

  // Swap the car on the turntable. Resolves once it is actually standing
  // there, so the UI can show a spinner meanwhile.
  async show(id, color) {
    this.pending = id
    await preloadCar(id, { mode: 'showroom' })
    if (this.disposed || this.pending !== id) return // another car was picked

    if (this.car) {
      this.pivot.remove(this.car)
      this.car = null
    }
    this.car = buildCar(color ?? CARS[id].paint, id, 'showroom', { shadows: true })
    this.pivot.add(this.car)
    this.carId = id
    this.frameCamera()
  }

  setPaint(color) {
    this.car?.userData.paint.color.set(color)
  }

  // Sit the camera where the whole car fills the frame, whatever its size.
  //
  // On a wide canvas the horizontal field of view is much larger than the
  // vertical one, so fitting against the vertical alone parks the camera
  // miles away and leaves the car a speck. Both are checked and the tighter
  // one wins.
  frameCamera() {
    if (!this.car) return
    const box = new THREE.Box3().setFromObject(this.car)
    const size = box.getSize(new THREE.Vector3())
    // The car turns, so the widest it will ever look is its longest axis.
    const halfWide = Math.max(size.x, size.z) / 2
    const vFov = (this.camera.fov * Math.PI) / 180
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * this.camera.aspect)
    const fitted =
      Math.max(halfWide / Math.tan(hFov / 2), (size.y / 2) / Math.tan(vFov / 2)) * 1.22
    const distance = fitted * this.zoom

    // The camera rides an arc around the car: pitch lifts it over the roof,
    // and the look-at point stays on the car so it never slides out of frame.
    const aim = size.y * 0.45
    this.camera.position.set(
      0,
      aim + Math.sin(this.pitch) * distance,
      Math.cos(this.pitch) * distance,
    )
    this.camera.lookAt(0, aim, 0)
  }

  // `by` is a multiplier: 1.1 steps out, 0.9 steps in.
  setZoom(by) {
    this.zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, this.zoom * by))
    this.frameCamera()
    return this.zoom
  }

  // Horizontal drag spins the turntable, vertical drag swings the camera up
  // and over the roof.
  drag(dx, dy = 0) {
    this.pivot.rotation.y += dx * 0.01
    if (dy) {
      this.pitch = Math.min(PITCH_MAX, Math.max(PITCH_MIN, this.pitch + dy * 0.006))
      this.frameCamera()
    }
  }

  onResize() {
    const w = this.canvas.clientWidth || 640
    const h = this.canvas.clientHeight || 360
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / Math.max(h, 1)
    this.camera.updateProjectionMatrix()
    this.frameCamera()
  }

  loop() {
    if (this.disposed) return
    const now = performance.now()
    const dt = Math.min(now - this.lastFrame, 100) / 1000
    this.lastFrame = now
    if (!this.dragging) this.pivot.rotation.y += TURN_SPEED * dt
    this.renderer.render(this.scene, this.camera)
    this.raf = requestAnimationFrame(this.loop)
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.renderer.dispose()
  }
}
