import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// A full driver's interior - dash, binnacle, wheel, seats, pillars.
//
// NOT used in the race any more: the in-car camera was moved out onto the
// bonnet, so nothing here is ever on screen during a race. It is kept because
// it is complete and the inspector still renders it
// (/inspect.html?angle=cockpit); delete this file and the inspector's cockpit
// branch if the in-car view is never coming back.

// Seated well back in the tub, so the dash sits a realistic arm's length away
// rather than filling the lens.
export const DRIVER_EYE = new THREE.Vector3(-0.32, 0.9, -0.3)

const rad = (deg) => (deg * Math.PI) / 180

function roundedBox(w, h, d, r = 0.03) {
  const shape = new THREE.Shape()
  const x = w / 2
  const y = h / 2
  const rr = Math.min(r, x * 0.9, y * 0.9)
  shape.moveTo(-x + rr, -y)
  shape.lineTo(x - rr, -y)
  shape.quadraticCurveTo(x, -y, x, -y + rr)
  shape.lineTo(x, y - rr)
  shape.quadraticCurveTo(x, y, x - rr, y)
  shape.lineTo(-x + rr, y)
  shape.quadraticCurveTo(-x, y, -x, y - rr)
  shape.lineTo(-x, -y + rr)
  shape.quadraticCurveTo(-x, -y, -x + rr, -y)
  return new THREE.ExtrudeGeometry(shape, {
    depth: d,
    curveSegments: 6,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
  }).translate(0, 0, -d / 2)
}

let cached = null

function buildGeometry() {
  const trim = [] // mouldings, dash, pillars
  const leather = [] // seats and wheel rim
  const metal = [] // brightwork
  const glow = [] // instruments

  // --- Tub: floor, door cards, bulkhead, headlining ---
  trim.push(roundedBox(1.32, 0.05, 2.0, 0.04).translate(0, 0.33, -0.35))
  trim.push(roundedBox(1.28, 0.58, 0.07, 0.04).translate(0, 0.62, -1.2))
  trim.push(roundedBox(1.14, 0.05, 1.2, 0.04).rotateX(rad(-3)).translate(0, 1.2, -0.45))
  for (const side of [-1, 1]) {
    trim.push(roundedBox(0.08, 0.36, 1.5, 0.04).translate(side * 0.66, 0.53, -0.3))
    metal.push(roundedBox(0.06, 0.045, 1.45, 0.02).translate(side * 0.63, 0.73, -0.3))
    // A-pillar, raked back from the scuttle to the roof.
    trim.push(roundedBox(0.06, 0.86, 0.09, 0.028).rotateX(rad(42)).translate(side * 0.62, 0.99, 0.63))
  }
  trim.push(roundedBox(1.2, 0.08, 0.14, 0.04).rotateX(rad(-6)).translate(0, 1.18, 0.6))

  // --- Dash ---
  // Main moulding, then a raised scuttle lip against the base of the screen.
  trim.push(roundedBox(1.3, 0.32, 0.5, 0.06).rotateX(rad(-10)).translate(0, 0.58, 0.55))
  trim.push(roundedBox(1.28, 0.06, 0.22, 0.03).rotateX(rad(-26)).translate(0, 0.76, 0.82))

  // Binnacle hooding the dials, square in front of the driver.
  // A brow, not a box: a solid hood in front of the dials would hide them.
  trim.push(roundedBox(0.44, 0.05, 0.13, 0.025).rotateX(rad(-30)).translate(-0.32, 0.862, 0.26))
  trim.push(roundedBox(0.44, 0.2, 0.05, 0.03).rotateX(rad(-12)).translate(-0.32, 0.74, 0.27))
  for (const [x, r] of [[-0.39, 0.05], [-0.238, 0.035]]) {
    glow.push(
      new THREE.CylinderGeometry(r, r, 0.012, 22).rotateX(rad(78)).translate(x, 0.742, 0.235),
    )
    // Dark bezel, so each dial reads as an instrument rather than a lamp.
    trim.push(
      new THREE.TorusGeometry(r + 0.009, 0.009, 8, 20).rotateX(rad(78)).translate(x, 0.742, 0.234),
    )
  }

  // Centre stack, angled toward the driver.
  trim.push(roundedBox(0.3, 0.34, 0.08, 0.04).rotateX(rad(-14)).rotateY(rad(11)).translate(0.06, 0.62, 0.5))
  glow.push(roundedBox(0.21, 0.15, 0.012, 0.02).rotateX(rad(-14)).rotateY(rad(11)).translate(0.055, 0.67, 0.46))

  // Vents either side of the stack.
  for (const x of [-0.56, 0.5]) {
    metal.push(roundedBox(0.17, 0.055, 0.03, 0.02).rotateX(rad(-10)).translate(x, 0.65, 0.57))
  }

  // --- Steering wheel: flat-bottomed rim, three spokes, boss ---
  const wheel = []
  wheel.push(new THREE.TorusGeometry(0.168, 0.022, 10, 30, rad(292)).rotateZ(rad(124)))
  for (const a of [rad(0), rad(126), rad(234)]) {
    wheel.push(
      roundedBox(0.05, 0.15, 0.024, 0.018)
        .rotateZ(-a)
        .translate(Math.sin(a) * 0.075, Math.cos(a) * 0.075, 0),
    )
  }
  wheel.push(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 18).rotateX(rad(90)))
  const wheelGeo = mergeGeometries(wheel.map((g) => g.toNonIndexed()), false)
  wheelGeo.rotateX(rad(-26))
  wheelGeo.translate(-0.32, 0.68, 0.14)
  leather.push(wheelGeo)

  // --- Seats ---
  for (const x of [-0.33, 0.33]) {
    leather.push(roundedBox(0.46, 0.11, 0.5, 0.06).translate(x, 0.41, -0.58))
    leather.push(roundedBox(0.46, 0.64, 0.13, 0.06).rotateX(rad(11)).translate(x, 0.7, -0.86))
    leather.push(roundedBox(0.25, 0.18, 0.11, 0.045).rotateX(rad(11)).translate(x, 1.02, -0.94))
    for (const side of [-1, 1]) {
      leather.push(
        roundedBox(0.08, 0.46, 0.12, 0.035).rotateX(rad(11)).translate(x + side * 0.2, 0.72, -0.82),
      )
    }
  }

  // --- Console and shifter ---
  trim.push(roundedBox(0.26, 0.2, 1.0, 0.05).translate(0, 0.43, -0.32))
  metal.push(new THREE.CylinderGeometry(0.017, 0.017, 0.15, 12).translate(0, 0.58, -0.04))
  metal.push(new THREE.SphereGeometry(0.034, 14, 12).translate(0, 0.655, -0.04))

  // Interior mirror on the header rail.
  trim.push(roundedBox(0.3, 0.08, 0.04, 0.025).rotateX(rad(-7)).translate(0.1, 1.11, 0.52))

  const group = (list) =>
    list.length ? mergeGeometries(list.map((g) => g.toNonIndexed()), false) : null

  cached = {
    trim: group(trim),
    leather: group(leather),
    metal: group(metal),
    glow: group(glow),
  }
  return cached
}

export function buildInterior() {
  const set = cached ?? buildGeometry()
  const group = new THREE.Group()

  const materials = {
    trim: new THREE.MeshStandardMaterial({ color: 0x1a1c23, roughness: 0.78, metalness: 0.12 }),
    leather: new THREE.MeshStandardMaterial({ color: 0x272a33, roughness: 0.84, metalness: 0.04 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xb5bbc6, roughness: 0.28, metalness: 1 }),
    glow: new THREE.MeshStandardMaterial({
      color: 0x0a1626,
      emissive: 0x4d9bf0,
      emissiveIntensity: 0.95,
      roughness: 0.4,
    }),
  }

  for (const [key, geo] of Object.entries(set)) {
    if (!geo) continue
    group.add(new THREE.Mesh(geo, materials[key]))
  }

  group.userData = { materials }
  return group
}

export function disposeInterior(group) {
  Object.values(group.userData.materials).forEach((m) => m.dispose())
}
