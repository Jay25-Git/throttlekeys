import * as THREE from 'three'

export const SKY_TOP = '#121a2e'
export const SKY_HORIZON = '#3a4a6b'
export const SKY_LOW = '#15161c'
export const GROUND = '#0e0f13'

// Four times of day. Each one is a whole look - sky, fog, every light, the
// exposure and whether the city has its windows on - because changing only
// some of them reads as a bug rather than as a time of day.
//
// `fog` is [near, far] in metres. Far has to stay under the camera's far
// plane (520m) or scenery pops in at the edge of the frustum instead of
// fading out of the haze.
export const TIMES = {
  morning: {
    label: 'Morning',
    hint: 'Cold and fogged in',
    sky: { top: '#5d6f88', horizon: '#9aa9b8', low: '#b7bfc4', ground: '#6b7076' },
    glow: 'rgba(226, 232, 236, 0.75)',
    // The whole point of the morning: you can see a few hundred metres and
    // the city is a suggestion behind it.
    fog: ['#aab4bd', 18, 200],
    exposure: 1.0,
    sun: false,
    night: 0,
    lights: {
      hemi: [0xbccadb, 1.25],
      key: [0xdfe8f2, 1.1],
      fill: [0x9fb0c4, 0.75],
      rim: [0xc9d6e4, 0.45],
    },
  },
  // The look the game shipped with, and the one the garage is lit by: a deep
  // blue dome with the sun low and warm down the road. A literally bright
  // white midday was tried and washed the whole scene out.
  noon: {
    label: 'Midday',
    hint: 'Sun down the road',
    sky: { top: SKY_TOP, horizon: SKY_HORIZON, low: SKY_LOW, ground: GROUND },
    glow: 'rgba(255, 214, 170, 0.85)',
    fog: [SKY_LOW, 70, 460],
    exposure: 1.05,
    sun: true,
    night: 0,
    lights: {
      hemi: [0x9fb6e8, 1.1],
      key: [0xfff0dc, 2.4],
      fill: [0x6f8fd0, 0.7],
      rim: [0xffb87a, 0.9],
    },
  },
  evening: {
    label: 'Evening',
    hint: 'Red sky, sun on the nose',
    sky: { top: '#2a1430', horizon: '#9c3a2c', low: '#d2622f', ground: '#2b1a16' },
    glow: 'rgba(255, 168, 96, 0.95)',
    // The sky is red; the city is not. A fog this saturated washed every
    // building the same orange and the frame lost its depth, so the haze is
    // pulled back towards brown and starts further out.
    fog: ['#5e3b31', 85, 455],
    exposure: 1.08,
    sun: true,
    night: 0,
    lights: {
      hemi: [0xae8c82, 1.05],
      key: [0xffd0a0, 2.4],
      fill: [0x8e6f8c, 0.7],
      rim: [0xff8a4a, 0.95],
    },
  },
  night: {
    label: 'Night',
    hint: 'Lit windows and headlights',
    // Not simply "darker": the warm band at the horizon goes out and the dome
    // collapses towards one deep blue, which is what makes lit windows read
    // as the brightest thing in the frame.
    sky: { top: '#05070f', horizon: '#0b1225', low: '#070810', ground: '#05060a' },
    glow: 'rgba(90, 120, 190, 0.35)',
    fog: ['#070810', 70, 460],
    exposure: 1.3,
    sun: false,
    night: 1,
    lights: {
      hemi: [0x2b3550, 0.42],
      key: [0x9ab0e0, 0.5],
      fill: [0x4a5f96, 0.3],
      rim: [0x6c7fb5, 0.25],
    },
  },
}

export const TIME_IDS = Object.keys(TIMES)
export const DEFAULT_TIME = 'evening'
export const timeOrDefault = (id) => (TIMES[id] ? id : DEFAULT_TIME)

// A vertical gradient painted into a canvas. Used twice: as the sky dome, and
// (blurred by PMREM) as the environment that the car paint reflects.
function gradientCanvas(timeId = DEFAULT_TIME, w = 32, h = 256) {
  const time = TIMES[timeOrDefault(timeId)]
  const sky = time.sky
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  const grad = g.createLinearGradient(0, 0, 0, h)
  grad.addColorStop(0, sky.top)
  grad.addColorStop(0.42, sky.horizon)
  grad.addColorStop(0.52, sky.low)
  grad.addColorStop(1, sky.ground)
  g.fillStyle = grad
  g.fillRect(0, 0, w, h)

  // A soft glow near the horizon so reflections have somewhere to catch:
  // sunset by day, the city's own light bouncing off the haze by night.
  const sun = g.createRadialGradient(w * 0.5, h * 0.46, 0, w * 0.5, h * 0.46, h * 0.18)
  sun.addColorStop(0, time.glow)
  sun.addColorStop(1, time.glow.replace(/[\d.]+\)$/, '0)'))
  g.fillStyle = sun
  g.fillRect(0, 0, w, h)

  // Stars, only at night and only above the horizon.
  if (time.night) {
    for (let i = 0; i < 90; i++) {
      const y = Math.random() * h * 0.44
      g.fillStyle = `rgba(214, 226, 255, ${0.25 + Math.random() * 0.55})`
      g.fillRect(Math.random() * w, y, 1, 1)
    }
  }
  return c
}

export function createSkyTexture(timeId = DEFAULT_TIME) {
  const tex = new THREE.CanvasTexture(gradientCanvas(timeId))
  tex.mapping = THREE.EquirectangularReflectionMapping
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

// Blur the gradient into a proper PMREM so metal and clearcoat have something
// believable to reflect without shipping an HDR file.
export function createEnvironment(renderer, timeId = DEFAULT_TIME) {
  const pmrem = new THREE.PMREMGenerator(renderer)
  pmrem.compileEquirectangularShader()
  const sky = createSkyTexture(timeId)
  const env = pmrem.fromEquirectangular(sky).texture
  pmrem.dispose()
  sky.dispose()
  return env
}

export function addLights(scene, sceneryLayer) {
  const hemi = new THREE.HemisphereLight(0x9fb6e8, 0x1a1a20, 1.1)
  // The only light that reaches the distant scenery.
  hemi.layers.enable(sceneryLayer)
  scene.add(hemi)

  // Key light, low and slightly behind, so the wedge noses catch a highlight.
  const key = new THREE.DirectionalLight(0xfff0dc, 2.4)
  key.position.set(-18, 26, -12)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.camera.near = 1
  key.shadow.camera.far = 90
  const extent = 26
  key.shadow.camera.left = -extent
  key.shadow.camera.right = extent
  key.shadow.camera.top = extent
  key.shadow.camera.bottom = -extent
  key.shadow.bias = -0.0012
  key.shadow.normalBias = 0.02
  scene.add(key)
  scene.add(key.target)

  // Cool fill from the opposite side to keep the shadowed flank readable.
  const fill = new THREE.DirectionalLight(0x6f8fd0, 0.7)
  fill.position.set(16, 10, 14)
  scene.add(fill)

  // Warm rim from where the sun actually is, down the road ahead.
  const rim = new THREE.DirectionalLight(0xffb87a, 0.9)
  scene.add(rim)
  scene.add(rim.target)

  return { hemi, key, fill, rim }
}

// Retune the lights for the time of day. The key light is the sun, so at
// night it becomes a weak cool moon and most of what you see comes from the
// hemisphere light and the buildings' own windows.
export function applyLighting(lights, timeId) {
  const spec = TIMES[timeOrDefault(timeId)].lights
  for (const name of ['hemi', 'key', 'fill', 'rim']) {
    const [colour, intensity] = spec[name]
    lights[name].color.set(colour)
    lights[name].intensity = intensity
  }
}

// --- The sun --------------------------------------------------------------
// A disc plus a wide soft halo, sitting low and ahead so you drive into the
// sunset. Both ignore fog and are re-anchored to the camera each frame, so the
// sun stays put in the sky instead of sliding past like scenery.

function discTexture(inner, outer, stops) {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(128, 128, inner, 128, 128, outer)
  for (const [at, colour] of stops) grad.addColorStop(at, colour)
  g.fillStyle = grad
  g.fillRect(0, 0, 256, 256)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

// Where the sun sits relative to the camera: ahead, low, a little to the left.
export const SUN_DIRECTION = new THREE.Vector3(-0.26, 0.085, 1).normalize()
const SUN_RANGE = 1150

export function addSun(scene) {
  const sun = new THREE.Group()

  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: discTexture(0, 128, [
        [0, 'rgba(255,206,150,0.5)'],
        [0.35, 'rgba(255,170,110,0.2)'],
        [1, 'rgba(255,150,100,0)'],
      ]),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  )
  halo.scale.set(620, 620, 1)
  sun.add(halo)

  const disc = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: discTexture(0, 128, [
        [0, 'rgba(255,248,232,1)'],
        [0.42, 'rgba(255,224,170,0.95)'],
        [0.52, 'rgba(255,186,120,0.35)'],
        [1, 'rgba(255,170,110,0)'],
      ]),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  )
  disc.scale.set(165, 165, 1)
  sun.add(disc)

  // Drawn last and never occluding anything.
  sun.renderOrder = -1
  scene.add(sun)
  return sun
}

export function positionSun(sun, camera) {
  sun.position.copy(camera.position).addScaledVector(SUN_DIRECTION, SUN_RANGE)
}
