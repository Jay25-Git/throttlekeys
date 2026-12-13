import * as THREE from 'three'
import {
  addLights,
  addSun,
  createEnvironment,
  createSkyTexture,
  positionSun,
  SKY_LOW,
  SUN_DIRECTION,
} from './env.js'
import Birds from './birds.js'
import { SCENERY_LAYER } from './skyline.js'
import { buildCar, disposeCar, updateCar } from './buildCar.js'
import { buildWorld, disposeWorld } from './buildWorld.js'
import RearMirror from './mirror.js'

const BASE_FOV = 62
const MAX_FOV = 80
// Speed at which the camera effects are at full strength.
const FAST = 60 // m/s, about 215 km/h
const COCKPIT_FOV = 72
// Just outside the windscreen, level with the scuttle: you look along your own
// bonnet rather than out from behind the glass.
const BONNET_EYE = { y: 0.88, z: 1.05 }

export default class RaceScene {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap

    this.scene = new THREE.Scene()
    this.scene.background = createSkyTexture()
    this.scene.environment = createEnvironment(this.renderer)
    this.scene.fog = new THREE.Fog(SKY_LOW, 70, 460)

    this.camera = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.3, 2400)
    this.camera.layers.enable(SCENERY_LAYER)
    this.lights = addLights(this.scene, SCENERY_LAYER)
    this.sun = addSun(this.scene)

    this.mirror = new RearMirror(this.renderer)
    this.cameraMode = 'chase'
    // The track is built across several frames, so it can outlive the scene
    // if the view unmounts mid-build - as it does on every StrictMode
    // double-mount. Touching a disposed renderer corrupts the shared WebGL
    // context, which showed up as a blown-out white sky.
    this.disposed = false

    this.state = null
    this.world = null
    this.birds = null
    this.cars = new Map()
    this.prevSpeeds = new Map()
    this.lastTime = performance.now()
    this.camPos = new THREE.Vector3()
    this.camLook = new THREE.Vector3()
    this.ready = false

    this.resize()
  }

  resize() {
    const canvas = this.renderer.domElement
    const w = canvas.clientWidth || window.innerWidth
    const h = canvas.clientHeight || window.innerHeight
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / Math.max(h, 1)
    this.camera.updateProjectionMatrix()
    this.mirror.resize(w, h)
  }

  // Built in steps with a frame between each, so the loading bar can actually
  // paint. Resolves once everything is on screen and the shaders are compiled.
  async setupRace(state, onProgress = () => {}) {
    this.teardownRace()
    this.state = state

    const racers = [state.player, ...state.bots]
    const laneXs = racers.map((r) => r.lane).sort((a, b) => a - b)
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))

    const steps = [
      ['Laying the road', () => {
        this.world = buildWorld(this.scene, { raceDistance: state.raceDistance, laneXs })
      }],
      ['Raising the skyline', () => {
        this.birds = new Birds(this.scene, { raceDistance: state.raceDistance })
      }],
      ...racers.map((racer) => [
        `Rolling out ${racer.name}`,
        () => {
          const car = buildCar(new THREE.Color(racer.accent))
          car.position.set(racer.lane, 0, 0)
          this.scene.add(car)
          this.cars.set(racer.id, car)
          this.prevSpeeds.set(racer.id, 0)
        },
      ]),
      ['Warming up', () => {
        const p = state.player
        this.camPos.set(p.lane, 2.6, -9)
        this.camLook.set(p.lane * 0.6, 1.1, 12)
        this.camera.position.copy(this.camPos)
        this.camera.lookAt(this.camLook)
        // Compiling now means the first frame of the race does not stutter.
        this.renderer.compile(this.scene, this.camera)
      }],
    ]

    for (let i = 0; i < steps.length; i++) {
      const [label, run] = steps[i]
      onProgress(i / steps.length, label)
      await frame()
      if (this.disposed || this.state !== state) return
      run()
    }

    onProgress(1, 'Ready')
    this.ready = true
    this.update(state, 'ready')
  }

  setCameraMode(mode) {
    // Both views are outside the car, so the whole shell stays visible either
    // way - from the bonnet camera you see your own nose stretching away.
    this.cameraMode = mode === 'cockpit' ? 'cockpit' : 'chase'
  }

  setMirror(on) {
    this.mirror.setEnabled(on)
  }

  teardownRace() {
    for (const car of this.cars.values()) {
      this.scene.remove(car)
      disposeCar(car)
    }
    this.cars.clear()
    this.prevSpeeds.clear()
    if (this.world) {
      disposeWorld(this.world)
      this.world = null
    }
    if (this.birds) {
      this.birds.dispose()
      this.birds = null
    }
    this.ready = false
  }

  update(state, phase) {
    // The view drives setupRace explicitly so it can report loading progress;
    // nothing is drawn until that has finished.
    if (this.disposed || !state || state !== this.state || !this.ready) return

    const now = performance.now()
    const dt = Math.min((now - this.lastTime) / 1000, 0.1)
    this.lastTime = now

    const racers = [state.player, ...state.bots]
    for (const racer of racers) {
      const car = this.cars.get(racer.id)
      if (!car) continue
      car.position.set(racer.lane, 0, racer.distance)

      const prev = this.prevSpeeds.get(racer.id) ?? 0
      const accel = dt > 0 ? (racer.speed - prev) / dt : 0
      this.prevSpeeds.set(racer.id, racer.speed)

      // Squat under power, dive when lifting off.
      const pitch = THREE.MathUtils.clamp(-accel * 0.0035, -0.035, 0.035)
      car.rotation.x += (pitch - car.rotation.x) * Math.min(1, dt * 6)

      updateCar(car, { speed: racer.speed, dt, braking: accel < -2 })
    }

    this.updateCamera(state, dt, phase)
    this.updateShadowFocus(state)
    this.birds?.update(dt, state.player.distance)
    positionSun(this.sun, this.camera)

    // The mirror pass has to happen before the main render, since both write
    // to the same renderer.
    this.mirror.renderView(this.scene, {
      lane: state.player.lane,
      distance: state.player.distance,
      height: this.cameraMode === 'cockpit' ? 1.1 : 1.3,
    })
    this.renderer.render(this.scene, this.camera)
    this.mirror.draw()
  }

  updateCamera(state, dt, phase) {
    if (this.cameraMode === 'cockpit') this.updateCockpitCamera(state, dt)
    else this.updateChaseCamera(state, dt, phase)
  }

  updateChaseCamera(state, dt, phase) {
    const p = state.player
    const fast = THREE.MathUtils.clamp(p.speed / FAST, 0, 1)

    // Sit further back and lower as speed builds, which reads as acceleration
    // even when the road ahead is empty.
    const back = (phase === 'racing' ? 5.9 : 5.6) + fast * 2.1
    const height = 2.45 + fast * 0.45

    const targetPos = new THREE.Vector3(p.lane, height, p.distance - back)
    const targetLook = new THREE.Vector3(p.lane * 0.55, 0.82, p.distance + 14 + fast * 10)

    // Follow with a little lag so the car breathes inside the frame.
    const follow = 1 - Math.exp(-dt * 7)
    this.camPos.lerp(targetPos, follow)
    this.camLook.lerp(targetLook, follow)

    const shake = fast * fast * 0.07
    this.camera.position.set(
      this.camPos.x + (Math.random() - 0.5) * shake,
      this.camPos.y + (Math.random() - 0.5) * shake,
      this.camPos.z,
    )
    this.camera.lookAt(this.camLook)
    this.camera.rotation.z += (Math.random() - 0.5) * shake * 0.01

    this.applyFov(BASE_FOV + (MAX_FOV - BASE_FOV) * fast, dt)
  }

  // Bonnet camera: mounted just in front of the windscreen, looking out over
  // the car's own nose. A little float with speed so it feels driven rather
  // than bolted on.
  updateCockpitCamera(state, dt) {
    const p = state.player
    const fast = THREE.MathUtils.clamp(p.speed / FAST, 0, 1)
    const t = performance.now() / 1000

    const bob = Math.sin(t * 9) * 0.005 * fast + Math.sin(t * 5.3) * 0.004 * fast
    const shake = fast * fast * 0.014

    this.camPos.set(
      p.lane + (Math.random() - 0.5) * shake,
      BONNET_EYE.y + bob + (Math.random() - 0.5) * shake,
      p.distance + BONNET_EYE.z,
    )
    this.camLook.set(p.lane, BONNET_EYE.y - 0.14, p.distance + 40)

    this.camera.position.copy(this.camPos)
    this.camera.lookAt(this.camLook)
    this.applyFov(COCKPIT_FOV + 8 * fast, dt)
  }

  applyFov(fov, dt) {
    if (Math.abs(this.camera.fov - fov) < 0.05) return
    this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 4)
    this.camera.updateProjectionMatrix()
  }

  // Keep the shadow frustum travelling with the player; otherwise shadows
  // vanish a few hundred metres into the race.
  updateShadowFocus(state) {
    const z = state.player.distance
    const { key } = this.lights
    key.position.set(state.player.lane - 18, 26, z - 12)
    key.target.position.set(state.player.lane, 0, z + 6)
    key.target.updateMatrixWorld()

    // Rim light tracks the sun, which sits low down the road ahead.
    const { rim } = this.lights
    rim.position.set(
      state.player.lane + SUN_DIRECTION.x * 60,
      SUN_DIRECTION.y * 60 + 8,
      z + SUN_DIRECTION.z * 60,
    )
    rim.target.position.set(state.player.lane, 0.8, z)
    rim.target.updateMatrixWorld()
  }

  dispose() {
    this.disposed = true
    this.teardownRace()
    this.mirror.dispose()
    this.scene.background?.dispose?.()
    this.scene.environment?.dispose?.()
    this.renderer.dispose()
  }
}
