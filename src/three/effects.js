import * as THREE from 'three'

// The two things Extreme adds that you can see rather than measure: air
// streaking past at speed, and flame out of the exhausts.
//
// Both are deliberately cheap. The streaks are one instanced mesh of a single
// quad and the flames are four small cones, all additive with depth writing
// off - no shadows, no lighting, nothing that touches the shadow pass. They
// are the last thing that should cost frames on the setting people turn on
// because they have frames to spare.

// --- Air ------------------------------------------------------------------

const STREAKS = 150
// God level gets more air rather than bigger air. Turning the opacity and
// the length up instead reads as scratches on the lens; the only thing that
// reads as wind is more of it.
const STREAKS_DENSE = 240
// Nothing shows below the first speed and it is at full strength by the
// second. Walking pace with the air tearing past would look ridiculous -
// but pitched too high, the setting is on and nobody ever sees it, which
// reads as broken rather than as subtle. 94 km/h asked for 80+ wpm before
// anything showed at all; a good deal of ordinary fast typing never got
// there. Pulled down to speeds a brisk pace actually reaches.
const AIR_FROM = 14 // m/s, about 50 km/h
const AIR_FULL = 40 // m/s, about 144 km/h

// `slot.z` is camera-space depth, so it is negative in front of the eye.
// Streaks spawn ahead, travel towards the camera, pass it and are recycled.
// Getting that sign backwards - as this did - leaves almost every streak
// behind the camera and the few that are not sitting exactly on the near
// plane, where the clipper cuts each one into a wedge across the sky.
//
// Streaks live in a tube around the camera: never in the middle of the
// screen, where they would sit on top of the car and the road ahead.
//
// The tube is wide and the streaks in it are short. Length in metres is not
// what you see - what you see is the angle it subtends, and a five-metre
// streak three metres from your eye draws as a line clean across the sky.
// Keeping them out at the edge of frame and down to a metre is what turns a
// jump to hyperspace back into air going past.
const INNER = 4.5
const OUTER = 13
const AHEAD = 26
const BEHIND = 2

// Nitro's single violet, and the booster pad's own violet-and-yellow -
// one shared material colour at a time, the same way the plain streak
// colour always was, rather than per-instance vertex colours. Per-instance
// colours on this particular InstancedMesh + MeshBasicMaterial combination
// rendered nothing at all here - every streak invisible even forced to
// solid red at full opacity - so the sprint's two-tone look comes from
// alternating the one shared colour quickly instead of painting two
// colours on at once.
const AIR_COLOR = new THREE.Color(0xdfe6f2)
const NITRO_COLOR = new THREE.Color(0xb84bff)
const SPRINT_COLORS = [new THREE.Color(0xb84bff), new THREE.Color(0xffe14b)]
const SPRINT_FLICKER_MS = 70

export class SpeedAir {
  constructor(scene, { dense = false } = {}) {
    const count = dense ? STREAKS_DENSE : STREAKS
    this.group = new THREE.Group()
    this.group.frustumCulled = false
    this.material = new THREE.MeshBasicMaterial({
      color: 0xdfe6f2,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      // Fogging the air would hide it exactly where it is thickest.
      fog: false,
      side: THREE.DoubleSide,
    })
    // A unit-long quad standing on its edge, stretched down z per instance.
    const geo = new THREE.PlaneGeometry(0.05, 1).rotateX(Math.PI / 2)
    this.mesh = new THREE.InstancedMesh(geo, this.material, count)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 3
    this.group.add(this.mesh)

    this.slots = Array.from({ length: count }, () => this.spawn(-Math.random() * AHEAD))
    this.matrix = new THREE.Matrix4()
    this.pos = new THREE.Vector3()
    this.quat = new THREE.Quaternion()
    this.scale = new THREE.Vector3(1, 1, 1)
    this.visible = false
    this.dense = dense
    this.sprintClock = 0
    scene.add(this.group)
  }

  // `z` is camera-space: negative is in front.
  spawn(z) {
    const angle = Math.random() * Math.PI * 2
    const radius = INNER + Math.random() * (OUTER - INNER)
    return {
      x: Math.cos(angle) * radius,
      // Squashed vertically and sat a little high. The road is solid and
      // the streaks are behind it, so everything below eye level is drawn
      // and then hidden - the half that shows is the half worth spawning.
      y: Math.sin(angle) * radius * 0.5 + 1.6,
      z,
      length: 0.4 + Math.random() * 1.2,
    }
  }

  // `speed` in m/s, `camera` so the tube sits in front of wherever you are
  // looking without any of this having to know about the track. `nitro`
  // turns the air itself violet for exactly as long as the boost lasts -
  // the same colour the exhaust runs, so the whole car reads as burning a
  // different fuel rather than just going faster. `sprint` is the booster
  // pad's own moment, and wins over nitro if both are somehow true at
  // once: a violet-and-yellow sprinkle across the streaks rather than one
  // flat colour, since the pad is a different thing happening, not a
  // harder nitro.
  update(dt, speed, camera, { nitro = false, sprint = false } = {}) {
    const strength = THREE.MathUtils.clamp((speed - AIR_FROM) / (AIR_FULL - AIR_FROM), 0, 1)
    this.material.opacity = strength * (this.dense ? 0.16 : 0.22) * (nitro || sprint ? 1.6 : 1)
    if (sprint) {
      // Flicks between the two colours rather than blending them - a
      // violet-and-yellow strobe, not a muddy average of the two.
      this.sprintClock += dt * 1000
      const tick = Math.floor(this.sprintClock / SPRINT_FLICKER_MS) % 2
      this.material.color.copy(SPRINT_COLORS[tick])
    } else {
      this.sprintClock = 0
      this.material.color.copy(nitro ? NITRO_COLOR : AIR_COLOR)
    }
    const showing = strength > 0.01 || nitro || sprint
    if (showing !== this.visible) {
      this.visible = showing
      this.group.visible = showing
    }
    if (!showing) return

    this.group.position.copy(camera.position)
    this.group.quaternion.copy(camera.quaternion)

    // Past the car faster than the car is going: the streaks are the air, and
    // air you are driving through reads as quicker than the speedometer.
    const travel = (speed * 1.45 + 20) * dt
    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i]
      slot.z += travel
      if (slot.z > BEHIND) Object.assign(slot, this.spawn(-AHEAD - Math.random() * 8))
      this.pos.set(slot.x, slot.y, slot.z)
      // A streak straddling the near plane is clipped into a hard-edged
      // wedge. There is nothing to see in the last metre anyway.
      const scale = slot.z > -1.2 ? 0 : slot.length * (0.5 + strength * 1.1)
      this.scale.set(1, 1, scale)
      this.matrix.compose(this.pos, this.quat, this.scale)
      this.mesh.setMatrixAt(i, this.matrix)
    }
    this.mesh.instanceMatrix.needsUpdate = true
  }

  dispose() {
    this.mesh.geometry.dispose()
    this.material.dispose()
    this.group.parent?.remove(this.group)
  }
}

// --- Exhaust --------------------------------------------------------------

// Where the pipes are, on a car normalised to 4.74m long with its nose at +Z.
const PIPE = { x: 0.34, y: 0.42, z: -2.26 }
const FLAME_FROM = 18 // m/s before anything shows at all

// A cone of flame per pipe, pointing back down the road. Two per pipe: a
// hotter core inside a wider orange one, which is what stops it reading as an
// orange traffic cone stuck to the bumper.
//
// Both are small. Anything approaching the length of the car reads as a spike
// bolted to the bumper rather than as something coming out of a pipe.
//
// `light` adds a real one behind the car, which throws the flame onto the
// road and the barriers instead of leaving it a decal floating in the dark.
// A point light is not free - it is evaluated by every material it reaches -
// so only God level asks for it, and only for the car you are driving.
export function addExhaust(car, { light = false } = {}) {
  const flames = []
  for (const side of [-1, 1]) {
    for (const [colour, radius, length, lift] of [
      [0xff8a2b, 0.075, 0.42, 0],
      [0xffd089, 0.035, 0.2, 0.008],
    ]) {
      const mesh = new THREE.Mesh(
        new THREE.ConeGeometry(radius, length, 8, 1, true),
        new THREE.MeshBasicMaterial({
          color: colour,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        }),
      )
      // The cone is built pointing +Y; tipped back it points out of the car.
      mesh.rotation.x = -Math.PI / 2
      mesh.position.set(side * PIPE.x, PIPE.y + lift, PIPE.z - length / 2)
      mesh.visible = false
      mesh.castShadow = false
      mesh.renderOrder = 2
      car.add(mesh)
      flames.push({ mesh, length, baseColor: colour })
    }
  }
  if (light) {
    const lamp = new THREE.PointLight(0xff7a22, 0, 9, 2)
    lamp.position.set(0, PIPE.y + 0.1, PIPE.z - 0.5)
    lamp.castShadow = false
    car.add(lamp)
    car.userData.exhaustLight = lamp
  }

  car.userData.flames = flames
  return flames
}

// Violet rather than orange, and bigger: nitro is a different fire, not a
// harder push on the same one, and it has to read as a different fire from
// a glance at the HUD, not just up close.
const NITRO_COLORS = [0xb043ff, 0xe3b3ff]

// Called every frame for whichever cars have pipes. `boost` is how hard the
// car is pulling, which is when a real one spits flame. `nitro` overrides
// all of it: full, steady, violet, for exactly as long as the boost lasts.
export function updateExhaust(car, { speed, boost, nitro = false }) {
  const flames = car.userData.flames
  if (!flames) return
  const hot = THREE.MathUtils.clamp((speed - FLAME_FROM) / 40, 0, 1)
  const pulled = THREE.MathUtils.clamp(boost, 0, 1)
  // Mostly a flicker at the pipe when cruising; a real flare when pulling;
  // nitro does not wait on either.
  const strength = nitro ? 1 : hot * (0.14 + 0.86 * pulled)
  // Flames are not steady. Flickering them per frame is the difference
  // between fire and a lamp.
  const flicker = 0.65 + Math.random() * 0.35
  flames.forEach(({ mesh, baseColor }, i) => {
    const showing = strength > 0.02
    mesh.visible = showing
    if (!showing) return
    mesh.material.color.set(nitro ? NITRO_COLORS[i % 2] : baseColor)
    mesh.material.opacity = strength * flicker * (nitro ? 0.95 : 0.8)
    // A proper long tail of fire, not just a brighter version of the usual
    // flare - this is the one place nitro is unmissable in the mirror.
    const stretch = nitro ? 3.4 : 1
    mesh.scale.set(nitro ? 1.5 : 1, (0.5 + strength * flicker * 0.8) * stretch, nitro ? 1.5 : 1)
  })

  // The light flashes rather than glows: a bang out of the pipe, not a lamp
  // left on. Squaring the flicker is what makes it bang.
  const lamp = car.userData.exhaustLight
  if (lamp) {
    lamp.intensity = strength * flicker * flicker * 9 * (nitro ? 1.4 : 1)
    if (nitro) lamp.color.set(NITRO_COLORS[0])
    // Hotter flares run whiter, the way a real one does.
    else lamp.color.setHSL(0.07 - pulled * 0.025, 1 - pulled * 0.35, 0.5 + pulled * 0.12)
  }
}

export function disposeExhaust(car) {
  for (const { mesh } of car.userData.flames ?? []) {
    mesh.geometry.dispose()
    mesh.material.dispose()
    mesh.parent?.remove(mesh)
  }
  car.userData.exhaustLight?.parent?.remove(car.userData.exhaustLight)
  car.userData.exhaustLight = null
  car.userData.flames = null
}
