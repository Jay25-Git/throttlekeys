import * as THREE from 'three'

// Grit off the road, and the smoke that goes with it.
//
// One pool of particles for the whole grid, not one system per car. A pool
// is a single instanced mesh and a single draw call however many cars are
// kicking things up, and when it runs dry the cursor reuses the oldest slot
// - which is the right one to lose, because it is the faintest.
//
// Two looks share it. Grit is brown, small, heavy and thrown backwards off
// the rear wheels; smoke is pale, large, slow and rises. A car accelerating
// hard throws out a lot of both, a car cruising lifts a little grit, and a
// stationary car disturbs nothing.

const POOL = 520

// Speed at which anything comes off the road at all, and the speed by which
// it is at full strength.
const FROM = 12 // m/s
const FULL = 55

const GRIT_LIFE = 0.75 // seconds
const SMOKE_LIFE = 1.1

// Where it leaves the car, on a nose-forward shell 4.74m long.
const WHEEL = { x: 0.78, y: 0.12, z: -1.9 }

// Dust off a road, not soil: pale tan, because the dark brown it started as
// read like spilt oil once a few hundred of them had landed.
const GRIT = new THREE.Color('#9a8a6a')
const SMOKE = new THREE.Color('#c3beb6')

const tmpPos = new THREE.Vector3()
const tmpQuat = new THREE.Quaternion()
const tmpScale = new THREE.Vector3()
const tmpMatrix = new THREE.Matrix4()
const tmpBack = new THREE.Vector3()
const tmpEye = new THREE.Vector3()

// A billboard that drifts into the near plane is clipped by it, and a
// clipped quad is a wedge with a hard straight edge across the screen.
// Anything this close to the camera is simply not drawn; by then it is a
// full-screen smear of haze and no loss.
const NEAR_CLIP = 1.6

// A soft round blob. A hard-edged quad reads as a card turning to face you;
// a blurred one reads as dust.
function puffTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.45, 'rgba(255,255,255,0.55)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}

// Per-instance opacity. `instanceColor` is only three channels, so the
// fade rides on an attribute of its own and is multiplied in at the end of
// the fragment shader - one pool, one material, one draw call, and every
// particle still dies at its own rate.
function fadeable(material, alphas) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute float aAlpha;\nvarying float vAlpha;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n  vAlpha = aAlpha;',
      )
    shader.fragmentShader =
      'varying float vAlpha;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        '#include <opaque_fragment>\n  gl_FragColor.a *= vAlpha;',
      )
  }
  material.customProgramCacheKey = () => 'roadDust'
  return alphas
}

export class RoadDust {
  constructor(scene) {
    this.texture = puffTexture()
    this.material = new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      depthWrite: false,
      fog: true,
    })

    const geo = new THREE.PlaneGeometry(1, 1)
    this.alphas = new THREE.InstancedBufferAttribute(new Float32Array(POOL), 1)
    geo.setAttribute('aAlpha', this.alphas)
    fadeable(this.material, this.alphas)

    this.mesh = new THREE.InstancedMesh(geo, this.material, POOL)
    // The pool follows the cars down the road; its bounding sphere would be
    // wrong the moment anything moved.
    this.mesh.frustumCulled = false
    this.mesh.castShadow = false
    this.mesh.receiveShadow = false
    this.mesh.renderOrder = 1
    scene.add(this.mesh)

    this.slots = Array.from({ length: POOL }, () => ({
      life: 0,
      max: 1,
      heavy: true,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      size: 0,
      grow: 0,
      alpha: 0,
    }))
    this.next = 0
    this.carry = new Map()

    // Nothing is alive yet, so nothing is drawn.
    for (let i = 0; i < POOL; i++) {
      tmpMatrix.compose(tmpPos.set(0, -50, 0), tmpQuat.identity(), tmpScale.setScalar(0))
      this.mesh.setMatrixAt(i, tmpMatrix)
      this.mesh.setColorAt(i, GRIT)
    }
    this.mesh.instanceMatrix.needsUpdate = true
  }

  take() {
    const slot = this.slots[this.next]
    const index = this.next
    this.next = (this.next + 1) % POOL
    return [slot, index]
  }

  // `speed` in m/s and `boost` how hard the car is pulling. Rolling lifts
  // grit; working makes smoke as well.
  emit(car, { speed, boost, dt }) {
    const strength = THREE.MathUtils.clamp((speed - FROM) / (FULL - FROM), 0, 1)
    if (strength <= 0) return
    const pulled = THREE.MathUtils.clamp(boost, 0, 1)

    // The fraction left over is carried to the next frame rather than
    // rounded away, or a slow frame rate would quietly emit less.
    const want = (strength * 30 + pulled * strength * 44) * dt
    const carried = (this.carry.get(car.uuid) ?? 0) + want
    const n = Math.min(24, Math.floor(carried))
    this.carry.set(car.uuid, carried - n)

    tmpBack.set(0, 0, -1).applyQuaternion(car.quaternion)

    for (let i = 0; i < n; i++) {
      const smoke = Math.random() < 0.28 + pulled * 0.34
      const side = Math.random() < 0.5 ? -1 : 1
      const [slot, index] = this.take()

      tmpPos.set(side * WHEEL.x, WHEEL.y, WHEEL.z)
      car.localToWorld(tmpPos)
      slot.pos.copy(tmpPos)

      // Thrown back down the road rather than carried along with the car:
      // the dust hangs where it was lifted and the car drives out of it.
      slot.vel
        .copy(tmpBack)
        .multiplyScalar(smoke ? 2 + strength * 5 : 5 + strength * 13)
      slot.vel.x += (Math.random() - 0.5) * 2.4
      slot.vel.y += smoke ? 0.9 + Math.random() * 1.5 : 1.4 + Math.random() * 2.6
      slot.vel.z += (Math.random() - 0.5) * 2.4

      slot.heavy = !smoke
      slot.max = smoke ? SMOKE_LIFE : GRIT_LIFE
      slot.life = slot.max
      // Smoke was five metres across by the end of its life, which from
      // behind read as patches of fog lying on the tarmac rather than as
      // something a car had just done.
      slot.size = smoke ? 0.3 + Math.random() * 0.45 : 0.09 + Math.random() * 0.12
      slot.grow = smoke ? 1.9 : 0.3
      slot.alpha = (smoke ? 0.17 : 0.4) * (0.45 + strength * 0.55)
      this.mesh.setColorAt(index, smoke ? SMOKE : GRIT)
    }
    if (n > 0 && this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
  }

  update(dt, camera) {
    // Billboarded: a flat quad reads as a puff only while it faces you.
    camera.getWorldQuaternion(tmpQuat)
    camera.getWorldPosition(tmpEye)

    for (let i = 0; i < POOL; i++) {
      const slot = this.slots[i]
      if (slot.life <= 0) {
        if (this.alphas.array[i] !== 0) {
          this.alphas.array[i] = 0
          tmpMatrix.compose(slot.pos, tmpQuat, tmpScale.setScalar(0))
          this.mesh.setMatrixAt(i, tmpMatrix)
        }
        continue
      }

      slot.life -= dt
      const left = Math.max(0, slot.life / slot.max)
      slot.vel.multiplyScalar(1 - Math.min(1, dt * 2.6))
      slot.vel.y -= dt * (slot.heavy ? 7 : 0.6)
      slot.pos.addScaledVector(slot.vel, dt)
      if (slot.pos.y < 0.03) {
        slot.pos.y = 0.03
        slot.vel.y *= -0.25
        // Grit that has landed has nowhere left to go. Letting it live out
        // its span lying flat leaves dark smears down the lane like spilt
        // oil, so it is given just long enough to settle and puff out.
        if (slot.heavy) slot.life = Math.min(slot.life, 0.12)
      }

      const size = slot.size * (1 + (1 - left) * slot.grow)
      const close = slot.pos.distanceTo(tmpEye) < NEAR_CLIP + size
      tmpScale.setScalar(close ? 0 : size)
      tmpMatrix.compose(slot.pos, tmpQuat, tmpScale)
      this.mesh.setMatrixAt(i, tmpMatrix)
      // Smoke fades out from the start; grit holds its colour and goes in a
      // hurry at the end, the way something falling out of the air does.
      this.alphas.array[i] = slot.alpha * (slot.heavy ? Math.min(1, left * 2.2) : left)
    }
    this.mesh.instanceMatrix.needsUpdate = true
    this.alphas.needsUpdate = true
  }

  dispose() {
    this.mesh.geometry.dispose()
    this.material.dispose()
    this.texture.dispose()
    this.mesh.parent?.remove(this.mesh)
  }
}
