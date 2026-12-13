import * as THREE from 'three'

export const SKY_TOP = '#121a2e'
export const SKY_HORIZON = '#3a4a6b'
export const SKY_LOW = '#15161c'
export const GROUND = '#0e0f13'

// A vertical gradient painted into a canvas. Used twice: as the sky dome, and
// (blurred by PMREM) as the environment that the car paint reflects.
function gradientCanvas(w = 32, h = 256) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  const grad = g.createLinearGradient(0, 0, 0, h)
  grad.addColorStop(0, SKY_TOP)
  grad.addColorStop(0.42, SKY_HORIZON)
  grad.addColorStop(0.52, SKY_LOW)
  grad.addColorStop(1, GROUND)
  g.fillStyle = grad
  g.fillRect(0, 0, w, h)

  // A soft warm glow near the horizon so reflections have somewhere to catch.
  const sun = g.createRadialGradient(w * 0.5, h * 0.46, 0, w * 0.5, h * 0.46, h * 0.18)
  sun.addColorStop(0, 'rgba(255, 214, 170, 0.85)')
  sun.addColorStop(1, 'rgba(255, 214, 170, 0)')
  g.fillStyle = sun
  g.fillRect(0, 0, w, h)
  return c
}

export function createSkyTexture() {
  const tex = new THREE.CanvasTexture(gradientCanvas())
  tex.mapping = THREE.EquirectangularReflectionMapping
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

// Blur the gradient into a proper PMREM so metal and clearcoat have something
// believable to reflect without shipping an HDR file.
export function createEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer)
  pmrem.compileEquirectangularShader()
  const sky = createSkyTexture()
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

  return { key, fill, rim }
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
