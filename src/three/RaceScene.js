import * as THREE from 'three'
import {
  applyLighting,
  addLights,
  addSun,
  createEnvironment,
  createSkyTexture,
  DEFAULT_TIME,
  positionSun,
  SKY_LOW,
  SUN_DIRECTION,
  TIMES,
  timeOrDefault,
} from './env.js'
import Birds from './birds.js'
import { SCENERY_LAYER } from './skyline.js'
import { buildCar, disposeCar, preloadCar, preloadCars, updateCar } from './carKit.js'
import { buildWorld, disposeWorld } from './buildWorld.js'
import RearMirror from './mirror.js'
import { RAMP_LAUNCH_ANGLE, createTrack, jumpPose, rampSurfaceHeight } from './track.js'
import { SpeedAir, addExhaust, disposeExhaust, updateExhaust } from './effects.js'
import {
  BUILD_KEYS,
  DEFAULT_FOV,
  QUALITY,
  cleanFov,
  qualityOrDefault,
  setCustomQuality,
} from '../data/graphics.js'
import { loadGodLevel } from './god/index.js'

// How much wider the view goes at full speed, and how much wider again the
// bonnet camera sits. Both are relative to whatever field of view the player
// has set, so widening it does not throw the sense of speed away.
const FOV_AT_SPEED = 18
const COCKPIT_EXTRA = 10
// Speed at which the camera effects are at full strength.
const FAST = 60 // m/s, about 215 km/h
// Mounted above the scuttle and behind the bonnet's high point, looking down
// over the nose. Sitting at scuttle height cut the near plane into the
// bodywork; sitting too far forward left no bonnet in frame at all. From here
// the only things on screen are your own nose and the road.
const BONNET_EYE = { y: 1.12, z: 0.95 }
// Aim at a near point so the camera actually pitches down; aiming 40 metres
// out is geometrically level and pushes the bonnet off the bottom of frame.
const BONNET_AIM = { ahead: 20, y: 0.35 }

export default class RaceScene {
  constructor(canvas, { quality, fov, customSettings } = {}) {
    // Held before anything is built: the city's density and the road's
    // texture are decided at build time, not switched on afterwards.
    this.quality = qualityOrDefault(quality)
    // Custom is a settings object resolved into a tier, not a tier of its
    // own - so it has to be resolved before the first read of QUALITY.custom
    // below, which is every read from here on.
    if (this.quality === 'custom') setCustomQuality(customSettings)
    this.fov = cleanFov(fov ?? DEFAULT_FOV)

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    })
    this.renderer.setPixelRatio(this.pixelRatio())
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap

    this.scene = new THREE.Scene()
    // Exposed for the performance probe, which counts what is on the grid.
    if (typeof window !== 'undefined') {
      window.__scene = this.scene
      window.__renderer = this.renderer
    }
    this.scene.background = createSkyTexture()
    this.scene.environment = createEnvironment(this.renderer)
    this.scene.fog = new THREE.Fog(SKY_LOW, 70, 460)

    // The far plane sits just past the fog, not two kilometres out. Fog hides
    // distant scenery but does not cull it: with a 2400m frustum the whole
    // city and every tree on the road was being drawn and then fogged to
    // invisible. Pulling it in lets the chunked scenery actually be culled.
    this.camera = new THREE.PerspectiveCamera(this.fov, 1, 0.3, 520)
    this.camera.layers.enable(SCENERY_LAYER)
    if (typeof window !== 'undefined') window.__camera = this.camera
    this.lights = addLights(this.scene, SCENERY_LAYER)
    this.sun = addSun(this.scene)

    this.mirror = new RearMirror(this.renderer)
    this.cameraMode = 'chase'

    // Name tags are DOM, not sprites - crisp text at any distance without a
    // texture atlas, and free text reflow for names of any length. Sat next
    // to the canvas in the same stacking context the HUD already uses,
    // rather than inside it, since they move every frame and the HUD does
    // not.
    this.nameLayer = document.createElement('div')
    this.nameLayer.className = 'race3d-nametags'
    canvas.parentNode?.insertBefore(this.nameLayer, canvas.nextSibling)
    this.nameTags = new Map()
    // The track is built across several frames, so it can outlive the scene
    // if the view unmounts mid-build - as it does on every StrictMode
    // double-mount. Touching a disposed renderer corrupts the shared WebGL
    // context, which showed up as a blown-out white sky.
    this.disposed = false

    this.state = null
    this.world = null
    this.birds = null
    this.air = null
    // The God-level pack: downloaded the first time that setting is used,
    // and null for everybody who never touches it.
    this.god = null
    this.dust = null
    this.track = null
    this.cars = new Map()
    this.prevSpeeds = new Map()
    // A slow average of acceleration, kept separately from the raw
    // frame-to-frame reading below - see the squat/dive comment further
    // down for why.
    this.pitchAccel = new Map()
    // Whether each racer was airborne last frame, so the instant landing
    // happens can actually be caught, and how far landing's own extra
    // nose-down kick has decayed since - see the landing comment further
    // down for why it is not just left to the jump's own landing pitch.
    this.wasAirborne = new Map()
    this.landDip = new Map()
    this.lastTime = performance.now()
    this.camPos = new THREE.Vector3()
    this.camLook = new THREE.Vector3()
    this.ready = false

    // After the grid is set up, not before: applying the quality walks the
    // cars, and on the first pass there are none.
    this.applyRange()
    this.applyShadows()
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

    // Car graphics upgrades one car on the grid, not the grid: the player's
    // own, to whatever material the Garage showroom uses. Fixed for the
    // whole race, the same as the car and paint chosen to drive it - there
    // is no rebuilding a mesh mid-corner the way the world can be rebuilt.
    const carGraphics = QUALITY[this.quality].carGraphics
    const playerCarMode =
      carGraphics === 'god' ? 'showroom' : carGraphics === 'extreme' ? 'hq' : 'race'

    const steps = [
      // Only the models this grid actually uses are fetched. The player's
      // own car is preloaded twice when its material is upgraded: once in
      // whatever everybody shares, once in its own.
      [
        'Rolling out the cars',
        () =>
          Promise.all([
            preloadCars([...new Set(racers.map((r) => r.carId))]),
            playerCarMode !== 'race' ? preloadCar(state.player.carId, { mode: playerCarMode }) : null,
          ]),
      ],
      [
        'Waking the world up',
        () =>
          this.loadGod((done, name) =>
            onProgress((1 + done) / (steps.length + 1), `Raising the ${name.replace('-', ' ')}`),
          ),
      ],
      ['Laying the road', () => {
        this.track = createTrack({
          raceDistance: state.raceDistance,
          ramps: QUALITY[this.quality].ramps,
        })
        state.track = this.track
        this.laneXs = laneXs
        this.createWorld()
      }],
      ['Raising the skyline', () => {
        if (QUALITY[this.quality].birds) {
          this.birds = new Birds(this.scene, { raceDistance: state.raceDistance })
        }
      }],
      ...racers.map((racer) => [
        `Rolling out ${racer.name}`,
        () => {
          const car = buildCar(
            new THREE.Color(racer.accent),
            racer.carId,
            racer.isPlayer ? playerCarMode : 'race',
            { shadows: !!racer.isPlayer },
          )
          car.position.set(racer.lane, 0, 0)
          this.scene.add(car)
          this.cars.set(racer.id, car)
          this.prevSpeeds.set(racer.id, 0)
          this.pitchAccel.set(racer.id, 0)
          this.wasAirborne.set(racer.id, false)
          this.landDip.set(racer.id, 0)
          const tag = document.createElement('div')
          tag.className = 'race3d-nametag'
          tag.textContent = racer.name
          this.nameLayer.appendChild(tag)
          this.nameTags.set(racer.id, tag)
        },
      ]),
      ['Finishing touches', () => {
        // Shadows and the extras depend on both the quality and the grid, so
        // they are settled once every car is on it.
        this.applyShadows()
        this.applyEffects()
        this.applyWind()
      }],
      ['Warming up', () => {
        const p = state.player
        const behind = this.track.placeAt(-9, p.lane)
        const ahead = this.track.placeAt(12, p.lane * 0.6)
        this.camPos.set(behind.x, 2.6, behind.z)
        this.camLook.set(ahead.x, 1.1, ahead.z)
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
      await run()
    }

    onProgress(1, 'Ready')
    this.ready = true
    this.update(state, 'ready')
  }

  // The world as this quality wants it. Also used when the quality changes
  // mid-race: the city's density and the road's texture are baked in here,
  // so the only way to change them is to lay the track again.
  // God level arrives in its own bundle; Custom can ask for a piece of it -
  // grown trees, grass, grit, a laid-out city - without asking for all four.
  // Only the city is its own download on top of the bundle, so that is the
  // one part gated separately.
  async loadGod(onProgress = () => {}) {
    const q = QUALITY[this.quality]
    if (!(q.livingTrees || q.grass || q.cityGrid || q.dust)) return
    this.god ??= await loadGodLevel()
    if (this.disposed) return
    // Cached across races: the city is the same thirty models every time.
    if (q.cityGrid) this.god.city ??= await this.god.loadCity(onProgress)
  }

  createWorld() {
    this.world = buildWorld(this.scene, {
      raceDistance: this.state.raceDistance,
      laneXs: this.laneXs,
      track: this.track,
      quality: this.quality,
      god: this.god,
      renderer: this.renderer,
    })
    // The time of day is chosen before the world exists, so the city has to
    // be told once it does - otherwise night falls on everything except the
    // windows.
    this.world.userData?.setNight?.(TIMES[timeOrDefault(this.timeOfDay)].night)
    // The road, the city and the trees never move. Freezing their matrices
    // takes a thousand-odd objects out of the per-frame matrix update without
    // changing where any of them are.
    this.world.traverse((o) => {
      o.updateMatrix()
      o.matrixAutoUpdate = false
      o.matrixWorldNeedsUpdate = true
    })
  }

  pixelRatio() {
    // Below 1 this renders smaller than the window and lets the display scale
    // it up, which is the cheapest frame rate there is.
    return Math.min(window.devicePixelRatio, QUALITY[this.quality].pixelRatio)
  }

  // How far you can see. The fog decides it and the far plane follows, since
  // anything past the fog is drawn and then fogged to nothing - which is all
  // cost and no picture.
  applyRange() {
    const time = TIMES[timeOrDefault(this.timeOfDay)]
    const [colour, near, far] = time.fog
    const reach = far * QUALITY[this.quality].distance
    this.scene.fog.color.set(colour)
    this.scene.fog.near = near
    this.scene.fog.far = reach
    this.camera.far = reach + 40
    this.camera.updateProjectionMatrix()
  }

  // Shadows are the most expensive thing in the frame, so this is the setting
  // that actually separates the tiers: off, your car only, or every car.
  applyShadows() {
    const q = QUALITY[this.quality]
    const on = q.shadows !== 'off'
    const type = q.softShadows ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap
    const changed = this.renderer.shadowMap.type !== type
    this.renderer.shadowMap.enabled = on
    this.renderer.shadowMap.type = type

    const { key } = this.lights
    key.castShadow = on
    if (key.shadow.mapSize.width !== q.shadowMap) {
      key.shadow.mapSize.set(q.shadowMap, q.shadowMap)
      // The map is already allocated at its old size; dropping it makes the
      // renderer build a new one.
      key.shadow.map?.dispose()
      key.shadow.map = null
    }

    const playerId = this.state?.player?.id
    for (const [id, car] of this.cars) {
      car.userData.setShadows?.(on && (q.shadows === 'all' || id === playerId))
    }
    // The city and the trees are instanced, and casting is per mesh.
    this.world?.traverse((o) => {
      if (o.isInstancedMesh && o.layers.isEnabled(SCENERY_LAYER)) {
        o.castShadow = on && q.sceneryShadows
      }
    })

    // Changing how shadows are sampled changes the shader, and three only
    // rebuilds those when a material asks it to.
    if (changed) {
      this.scene.traverse((o) => {
        const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []
        for (const m of mats) m.needsUpdate = true
      })
    }
  }

  // Streaking air and exhaust flame: Extreme and up, and cheap enough that
  // the setting people turn on for the look is not the one that costs them
  // it. Road grit is God level only, and needs its pack loaded first.
  applyEffects() {
    const q = QUALITY[this.quality]
    const wantAir = q.air
    if (wantAir && !this.air) this.air = new SpeedAir(this.scene, { dense: !!q.livingTrees })
    if (!wantAir && this.air) {
      this.air.dispose()
      this.air = null
    }
    if (q.dust && this.god && !this.dust) this.dust = new this.god.RoadDust(this.scene)
    // Thicker air is a different pool, not a louder one.
    if (wantAir && this.air && this.air.dense !== !!q.livingTrees) {
      this.air.dispose()
      this.air = new SpeedAir(this.scene, { dense: !!q.livingTrees })
    }
    if ((!q.dust || !this.god) && this.dust) {
      this.dust.dispose()
      this.dust = null
    }
    const playerId = this.state?.player?.id
    const wantExhaust = q.exhaust
    for (const [id, car] of this.cars) {
      const has = !!car.userData.flames
      const wantsLight = !!q.livingTrees && id === playerId
      // A car whose pipes need a light adding or taking away is rebuilt
      // rather than patched: there are four cones and one lamp in it.
      if (has && wantExhaust && !!car.userData.exhaustLight !== wantsLight) disposeExhaust(car)
      if (wantExhaust && !car.userData.flames) addExhaust(car, { light: wantsLight })
      else if (!wantExhaust && car.userData.flames) disposeExhaust(car)
    }
  }

  // The wind toggle doesn't rebuild anything - grass, grown crowns and the
  // roadside wood all take it live.
  applyWind() {
    this.world?.userData?.setWind?.(QUALITY[this.quality].wind ? 1 : 0)
  }

  // Everything the renderer can be told straight away is; the city's density
  // and the road's texture mean laying the track again, which is why this is
  // offered from a paused race rather than mid-corner.
  //
  // Custom is the one tier that can change under its own name: a dropdown
  // flipped while already on Custom does not change `id`, so the early exit
  // below only fires when neither the tier nor a Custom setting moved.
  async setQuality(id, customSettings) {
    const next = qualityOrDefault(id)
    const prevTier = { ...QUALITY[this.quality] }
    if (next === 'custom') setCustomQuality(customSettings)
    if (next === this.quality && next !== 'custom') return

    const rebuild = BUILD_KEYS.some((key) => prevTier[key] !== QUALITY[next][key]) && !!this.world
    this.quality = next

    this.renderer.setPixelRatio(this.pixelRatio())
    this.resize()
    this.applyRange()

    // Switching up to a setting that needs the God-level bundle mid-race
    // downloads it before the track can be laid again. The race is paused;
    // the wait is the point.
    await this.loadGod()
    if (this.disposed) return

    if (rebuild) {
      disposeWorld(this.world)
      this.world = null
      this.createWorld()
    }

    const wantBirds = QUALITY[next].birds
    if (wantBirds && !this.birds && this.state) {
      this.birds = new Birds(this.scene, { raceDistance: this.state.raceDistance })
    } else if (!wantBirds && this.birds) {
      this.birds.dispose()
      this.birds = null
    }

    this.applyShadows()
    this.applyEffects()
    this.applyWind()
  }

  // Widening the view is a taste, not a cheat: the speed boost is added on
  // top of whatever is set here rather than replacing it.
  setFov(value) {
    const next = cleanFov(value)
    if (next === this.fov) return
    // Move the camera by the difference rather than easing towards the new
    // value. This is changed from a stopped race, and a stopped race has no
    // elapsed time for the easing to run on - the slider would appear dead.
    this.camera.fov += next - this.fov
    this.camera.updateProjectionMatrix()
    this.fov = next
  }

  setCameraMode(mode) {
    // Both views are outside the car, so the whole shell stays visible either
    // way - from the bonnet camera you see your own nose stretching away.
    this.cameraMode = mode === 'cockpit' ? 'cockpit' : 'chase'
  }

  // The time of day. Sky, fog, every light, the exposure and the city's own
  // windows all move together; switching only some of them reads as a bug.
  //
  // Skies are built once each and kept: the environment is a PMREM, far too
  // expensive to regenerate every time somebody changes their mind.
  setTimeOfDay(id) {
    const timeId = timeOrDefault(id)
    if (this.timeOfDay === timeId) return
    this.timeOfDay = timeId
    const time = TIMES[timeId]

    if (!this.skies) this.skies = new Map()
    if (!this.skies.has(timeId)) {
      this.skies.set(timeId, {
        background: createSkyTexture(timeId),
        environment: createEnvironment(this.renderer, timeId),
      })
    }
    const sky = this.skies.get(timeId)
    this.scene.background = sky.background
    this.scene.environment = sky.environment

    // The fog, and with it the far plane: anything past the fog's far
    // distance is already invisible but still being drawn, and the city is
    // most of what the frame costs. Morning fogs in at 200m, so this alone
    // stops two thirds of the scenery being submitted there.
    this.applyRange()

    applyLighting(this.lights, timeId)
    // The sun disc belongs to the skies that actually have one in them.
    if (this.sun) this.sun.visible = time.sun
    this.renderer.toneMappingExposure = time.exposure
    this.world?.userData?.setNight?.(time.night)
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
    this.pitchAccel.clear()
    this.wasAirborne.clear()
    this.landDip.clear()
    for (const tag of this.nameTags.values()) tag.remove()
    this.nameTags.clear()
    if (this.world) {
      disposeWorld(this.world)
      this.world = null
    }
    this.track = null
    this.laneXs = null
    if (this.birds) {
      this.birds.dispose()
      this.birds = null
    }
    if (this.air) {
      this.air.dispose()
      this.air = null
    }
    if (this.dust) {
      this.dust.dispose()
      this.dust = null
    }
    this.ready = false
  }

  update(state, phase) {
    // The view drives setupRace explicitly so it can report loading progress;
    // nothing is drawn until that has finished.
    if (this.disposed || !state || state !== this.state || !this.ready) return

    const now = performance.now()
    // A paused race still draws - the pause menu sits over the road, not over
    // a blank screen - but nothing in it moves. Zero elapsed time is all that
    // takes: wheels stop turning, the camera stops drifting, the air stops.
    const dt = state.pausedAt != null ? 0 : Math.min((now - this.lastTime) / 1000, 0.1)
    this.lastTime = now

    const racers = [state.player, ...state.bots]
    for (const racer of racers) {
      const car = this.cars.get(racer.id)
      if (!car) continue
      const at = this.track.placeAt(racer.distance, racer.lane)

      // A ramp - climbing one or flying off it - sets the car's height and
      // pitch exactly, every frame: it is either resting on a surface whose
      // shape is already known, or following a solved physical arc, and
      // either way there is nothing to ease toward. Only flat ground, where
      // the car's attitude is a feeling rather than a fact, gets the lerp.
      const { y, pitch: exactPitch, onRamp } = this.rampPoseFor(racer, now)
      car.position.set(at.x, y, at.z)
      car.rotation.y = at.heading
      this.updateNameTag(racer, car)

      const prev = this.prevSpeeds.get(racer.id) ?? 0
      const accel = dt > 0 ? (racer.speed - prev) / dt : 0
      this.prevSpeeds.set(racer.id, racer.speed)

      // Typing is not a smooth throttle - every character lands a little
      // early or a little late, and the car's raw, frame-to-frame
      // acceleration jitters with it. Smoothed over a few tenths of a
      // second - long enough to average out single keystrokes, short
      // enough to still rise and fall with the pace itself.
      const prevSmoothed = this.pitchAccel.get(racer.id) ?? 0
      const smoothedAccel = prevSmoothed + (accel - prevSmoothed) * Math.min(1, dt * 3.2)
      this.pitchAccel.set(racer.id, smoothedAccel)

      // Squat is two things, not one: a lasting tilt that tracks how fast
      // the car actually is right now, which is what holds the nose up
      // through a fast, uneven stretch of typing instead of settling flat
      // the instant acceleration itself settles to zero at a steady pace -
      // and a quick burst of extra squat or dive on top of that, from the
      // smoothed acceleration above, for the moment the pace is still
      // climbing or has just fallen off. Reading only the burst, the way
      // this used to, is what let the tilt sink back to level the moment
      // the car stopped speeding up even though it was still going fast -
      // exactly backwards from "hold it until the pace actually drops".
      const fastness = THREE.MathUtils.clamp((racer.speed - 15) / 45, 0, 1)
      const burst = THREE.MathUtils.clamp(-smoothedAccel * 0.003, -0.02, 0.02)

      // Landing is its own moment, not just the last instant of the jump's
      // own dive. The jump already eases the nose down on the way in; the
      // instant the wheels are actually back on the road, the suspension
      // takes the rest of that momentum and dips a little further before
      // it settles - caught here as the frame airborne flips to grounded,
      // and played out as a kick that decays on its own, slower clock
      // rather than the quick one flat ground normally eases pitch on, so
      // it reads as a settle rather than a snap back to level.
      const airborneNow = !!racer.jump
      if (this.wasAirborne.get(racer.id) && !airborneNow) this.landDip.set(racer.id, 0.11)
      this.wasAirborne.set(racer.id, airborneNow)
      const prevDip = this.landDip.get(racer.id) ?? 0
      const dip = prevDip * Math.max(0, 1 - dt * 4.5)
      this.landDip.set(racer.id, dip)

      const wantPitch = onRamp
        ? exactPitch
        : THREE.MathUtils.clamp(-fastness * 0.03 + burst + dip, -0.055, 0.09)
      car.rotation.x += (wantPitch - car.rotation.x) * Math.min(1, dt * 20)
      car.rotation.order = 'YXZ'

      updateCar(car, { speed: racer.speed, dt, braking: accel < -2 })
      // Flame comes out of a car that is pulling, not one that is merely
      // moving, so the pipes follow acceleration rather than speed alone.
      if (car.userData.flames) {
        updateExhaust(car, { speed: racer.speed, boost: accel / 6, nitro: !!racer.nitro?.active })
      }
      this.dust?.emit(car, { speed: racer.speed, boost: accel / 6, dt })
    }

    // Blinking aviation lights on the towers, grass in the wind, and the
    // crowns of the grown trees.
    this.world?.userData?.update?.(now / 1000, dt, this.camera)
    this.updateCamera(state, dt, phase, now)
    this.updateShadowFocus(state)
    this.air?.update(dt, state.player.speed, this.camera, {
      nitro: !!state.player.nitro?.active,
      sprint: now < (state.player.sprintUntil ?? 0),
    })
    this.dust?.update(dt, this.camera)
    this.birds?.update(dt, state.player.distance)
    positionSun(this.sun, this.camera)

    // The mirror pass has to happen before the main render, since both write
    // to the same renderer.
    this.mirror.renderView(this.scene, {
      at: this.track.placeAt(state.player.distance - 0.4, state.player.lane),
      back: this.track.placeAt(state.player.distance - 60, state.player.lane),
      height: this.cameraMode === 'cockpit' ? 1.2 : 1.3,
    })
    this.renderer.render(this.scene, this.camera)
    this.mirror.draw()
  }

  // A ramp - climbing one or flying off it - sets a car's height and pitch
  // exactly, every frame: it is either resting on a surface whose shape is
  // already known, or following a solved physical arc, and either way there
  // is nothing to ease toward. Shared by the cars themselves and by both
  // cameras, which otherwise track the road under where the player's car
  // used to be rather than the car - the one place in the frame that
  // actually left it.
  rampPoseFor(racer, now) {
    if (racer.jump) {
      const pose = jumpPose((now - racer.jump.t0) / 1000, racer.jump.launch)
      return { y: pose.height, pitch: pose.pitch, onRamp: true }
    }
    const y = rampSurfaceHeight(this.track.ramps, racer.distance)
    // Negative, not the raw angle - the same nose-up-is-negative convention
    // the flat-ground squat/dive lean uses, so the car's front lifts to
    // match the ramp's climb instead of dipping into it.
    return y > 0 ? { y, pitch: -RAMP_LAUNCH_ANGLE, onRamp: true } : { y: 0, pitch: 0, onRamp: false }
  }

  // Positions one racer's name tag over their car, in screen pixels rather
  // than world space - it is a DOM element, not a sprite in the scene.
  updateNameTag(racer, car) {
    const tag = this.nameTags.get(racer.id)
    if (!tag) return
    if (!QUALITY[this.quality].names) {
      if (tag.style.display !== 'none') tag.style.display = 'none'
      return
    }
    this._tagWorld ??= new THREE.Vector3()
    this._tagView ??= new THREE.Vector3()
    const world = this._tagWorld.set(car.position.x, car.position.y + 1.85, car.position.z)
    const view = this._tagView.copy(world).applyMatrix4(this.camera.matrixWorldInverse)
    // Behind the near plane: skip the projection rather than draw it, since
    // the perspective divide throws a point back there onto the opposite
    // side of the screen instead of simply failing to show it.
    if (view.z > -this.camera.near) {
      tag.style.display = 'none'
      return
    }
    world.project(this.camera)
    const canvas = this.renderer.domElement
    const w = canvas.clientWidth || window.innerWidth
    const h = canvas.clientHeight || window.innerHeight
    const x = (world.x * 0.5 + 0.5) * w
    const y = (1 - (world.y * 0.5 + 0.5)) * h
    tag.style.display = ''
    tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`
  }

  updateCamera(state, dt, phase, now) {
    if (this.cameraMode === 'cockpit') this.updateCockpitCamera(state, dt, now)
    else this.updateChaseCamera(state, dt, phase, now)
  }

  updateChaseCamera(state, dt, phase, now) {
    const p = state.player
    const fast = THREE.MathUtils.clamp(p.speed / FAST, 0, 1)

    // Sit further back and lower as speed builds, which reads as acceleration
    // even when the road ahead is empty.
    const back = (phase === 'racing' ? 5.9 : 5.6) + fast * 2.1
    const height = 2.45 + fast * 0.45
    // However high the car itself is right now - on a ramp, or mid-jump -
    // the camera rides along at the same height above it, the same as it
    // always has above flat road.
    const carY = this.rampPoseFor(p, now).y

    const behind = this.track.placeAt(p.distance - back, p.lane)
    const ahead = this.track.placeAt(p.distance + 14 + fast * 10, p.lane * 0.55)
    const targetPos = new THREE.Vector3(behind.x, height + carY, behind.z)
    const targetLook = new THREE.Vector3(ahead.x, 0.82 + carY, ahead.z)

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

    this.applyFov(this.fov + FOV_AT_SPEED * fast, dt)
  }

  // Bonnet camera: mounted just in front of the windscreen, looking out over
  // the car's own nose. A little float with speed so it feels driven rather
  // than bolted on.
  updateCockpitCamera(state, dt, now) {
    const p = state.player
    const fast = THREE.MathUtils.clamp(p.speed / FAST, 0, 1)
    const t = performance.now() / 1000
    const carY = this.rampPoseFor(p, now).y

    const bob = Math.sin(t * 9) * 0.005 * fast + Math.sin(t * 5.3) * 0.004 * fast
    const shake = fast * fast * 0.014

    const nose = this.track.placeAt(p.distance + BONNET_EYE.z, p.lane)
    const ahead = this.track.placeAt(p.distance + BONNET_AIM.ahead, p.lane)

    this.camPos.set(
      nose.x + (Math.random() - 0.5) * shake,
      BONNET_EYE.y + carY + bob + (Math.random() - 0.5) * shake,
      nose.z,
    )
    this.camLook.set(ahead.x, BONNET_AIM.y + carY, ahead.z)

    this.camera.position.copy(this.camPos)
    this.camera.lookAt(this.camLook)
    this.applyFov(this.fov + COCKPIT_EXTRA + 8 * fast, dt)
  }

  applyFov(fov, dt) {
    if (Math.abs(this.camera.fov - fov) < 0.05) return
    this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 4)
    this.camera.updateProjectionMatrix()
  }

  // Keep the shadow frustum travelling with the player; otherwise shadows
  // vanish a few hundred metres into the race.
  updateShadowFocus(state) {
    const p = state.player
    const here = this.track.placeAt(p.distance, p.lane)
    const { key } = this.lights
    key.position.set(here.x - 18, 26, here.z - 12)
    key.target.position.set(here.x, 0, here.z + 6)
    key.target.updateMatrixWorld()

    // Rim light tracks the sun, which sits low down the road ahead.
    const { rim } = this.lights
    rim.position.set(
      here.x + SUN_DIRECTION.x * 60,
      SUN_DIRECTION.y * 60 + 8,
      here.z + SUN_DIRECTION.z * 60,
    )
    rim.target.position.set(here.x, 0.8, here.z)
    rim.target.updateMatrixWorld()
  }

  dispose() {
    this.disposed = true
    this.teardownRace()
    this.nameLayer.remove()
    this.mirror.dispose()
    this.scene.background?.dispose?.()
    this.scene.environment?.dispose?.()
    this.renderer.dispose()
  }
}
