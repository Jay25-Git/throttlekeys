import * as THREE from 'three'

// Occasional flocks crossing the sky. Each flock drifts in from one side,
// passes over the road and leaves; after a random gap it reappears somewhere
// else, so birds are a thing that happens now and then rather than permanent
// set dressing.

const FLOCKS = 3
const FLOCK_MIN = 5
const FLOCK_MAX = 9

const rand = (min, max) => min + Math.random() * (max - min)

let bodyGeo = null
let wingGeo = null
let birdMat = null

function birdParts() {
  if (!bodyGeo) {
    bodyGeo = new THREE.BoxGeometry(0.22, 0.2, 0.95)
    wingGeo = new THREE.BoxGeometry(1.5, 0.05, 0.42)
    // Flat dark silhouettes: against a bright sky that is what birds read as,
    // and it keeps them free of the scene's lighting entirely.
    birdMat = new THREE.MeshBasicMaterial({ color: 0x14161d })
  }
  return { bodyGeo, wingGeo, birdMat }
}

function makeBird() {
  const { bodyGeo, wingGeo, birdMat } = birdParts()
  const bird = new THREE.Group()
  bird.add(new THREE.Mesh(bodyGeo, birdMat))

  const wings = []
  for (const side of [-1, 1]) {
    // Pivot at the shoulder so the wing hinges instead of sliding.
    const pivot = new THREE.Object3D()
    const wing = new THREE.Mesh(wingGeo, birdMat)
    wing.position.x = (side * 1.5) / 2
    pivot.add(wing)
    bird.add(pivot)
    wings.push({ pivot, side })
  }

  bird.userData = { wings, phase: rand(0, Math.PI * 2), rate: rand(5.5, 8.5) }
  return bird
}

export default class Birds {
  constructor(scene, { raceDistance }) {
    this.raceDistance = raceDistance
    this.group = new THREE.Group()
    scene.add(this.group)

    this.flocks = []
    for (let i = 0; i < FLOCKS; i++) {
      const flock = {
        root: new THREE.Group(),
        birds: [],
        velocity: new THREE.Vector3(),
        // Stagger the first appearances so they don't all arrive at GO.
        delay: rand(2, 26),
        active: false,
      }
      const count = Math.round(rand(FLOCK_MIN, FLOCK_MAX))
      for (let b = 0; b < count; b++) {
        const bird = makeBird()
        // Loose V formation.
        const rank = b - (count - 1) / 2
        bird.position.set(rank * rand(1.4, 2.2), Math.abs(rank) * rand(-0.5, 0.5), -Math.abs(rank) * rand(1.6, 2.6))
        flock.birds.push(bird)
        flock.root.add(bird)
      }
      flock.root.visible = false
      this.group.add(flock.root)
      this.flocks.push(flock)
    }
  }

  // `z` is where the player currently is, so flocks spawn into view ahead.
  update(dt, z) {
    for (const flock of this.flocks) {
      if (!flock.active) {
        flock.delay -= dt
        if (flock.delay <= 0) this.launch(flock, z)
        continue
      }

      flock.root.position.addScaledVector(flock.velocity, dt)

      for (const bird of flock.birds) {
        const d = bird.userData
        d.phase += dt * d.rate
        const flap = Math.sin(d.phase)
        for (const { pivot, side } of d.wings) {
          pivot.rotation.z = side * (flap * 0.6 - 0.1)
        }
        // Gentle bob, slightly out of sync across the flock.
        bird.position.y += Math.sin(d.phase * 0.5) * dt * 0.6
      }

      // Retire once it is well behind the player or has crossed right out.
      const p = flock.root.position
      if (p.z < z - 90 || Math.abs(p.x) > 320) {
        flock.active = false
        flock.root.visible = false
        flock.delay = rand(8, 30)
      }
    }
  }

  launch(flock, z) {
    const side = Math.random() < 0.5 ? -1 : 1
    const ahead = rand(110, 260)
    flock.root.position.set(side * rand(70, 150), rand(22, 52), z + ahead)

    // Crossing the road at a shallow angle, generally drifting with the
    // direction of travel so they linger in frame rather than flicking past.
    const speed = rand(9, 16)
    flock.root.rotation.y = -side * rand(0.5, 1.1)
    flock.velocity.set(-side * speed * rand(0.6, 1.0), rand(-0.6, 0.6), speed * rand(-0.2, 0.5))

    flock.root.visible = true
    flock.active = true
  }

  dispose() {
    this.group.parent?.remove(this.group)
  }
}
