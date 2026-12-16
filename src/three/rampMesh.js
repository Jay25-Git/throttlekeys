import * as THREE from 'three'
import { RAMP_LAUNCH_ANGLE, RAMP_PEAK_HEIGHT } from './track.js'

// The ramps themselves, as a wedge rather than a sculpture: a car crosses
// one in under a second at speed, and the slope it climbs, the lip it
// leaves from, and an arrow painted in every lane are the only things that
// matter about its shape.

const SEGMENTS = 6
// `side: THREE.DoubleSide` on the body: the simplest possible wedge is three
// flat faces with no particular winding guarantee, and this is one mesh
// that must never go invisible from the approach it is built for.
const BODY_MAT = new THREE.MeshStandardMaterial({
  color: 0x2b2c33,
  roughness: 0.8,
  metalness: 0.15,
  side: THREE.DoubleSide,
})
const LIP_MAT = new THREE.MeshStandardMaterial({
  color: 0xff5a1f,
  emissive: 0xff5a1f,
  emissiveIntensity: 0.55,
  roughness: 0.4,
})
const ARROW_MAT = new THREE.MeshStandardMaterial({
  color: 0xff5a1f,
  emissive: 0xff5a1f,
  emissiveIntensity: 0.9,
  roughness: 0.5,
  side: THREE.DoubleSide,
  polygonOffset: true,
  // Pulled towards the camera in depth, not in position: this sits flush on
  // the ramp's own surface and would otherwise z-fight with it.
  polygonOffsetFactor: -4,
})

// The booster pad in front of every ramp: a different colour from the ramp
// itself on purpose - violet and purple rather than the ramp's own orange -
// so the two read as two different things even at a glance, the pad being
// what to hit and the ramp being what it is for.
const BOOST_MAT = new THREE.MeshStandardMaterial({
  color: 0x7a2de0,
  emissive: 0x8b3dff,
  emissiveIntensity: 0.85,
  roughness: 0.4,
  side: THREE.DoubleSide,
})
const BOOST_ARROW_MAT = new THREE.MeshStandardMaterial({
  color: 0xe3b3ff,
  emissive: 0xcf7bff,
  emissiveIntensity: 1.2,
  roughness: 0.4,
  side: THREE.DoubleSide,
  polygonOffset: true,
  polygonOffsetFactor: -4,
})

// One arrow shape, built once and reused for every lane on every ramp: a
// flat triangle-and-shaft painted on the ramp's own surface, pointing up it.
function arrowGeometry() {
  const p = [
    // Head.
    0, 0, 0.8, -0.6, 0, -0.1, 0.6, 0, -0.1,
    // Shaft.
    -0.22, 0, -0.1, -0.22, 0, -0.75, 0.22, 0, -0.75,
    -0.22, 0, -0.1, 0.22, 0, -0.75, 0.22, 0, -0.1,
  ]
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  geo.computeVertexNormals()
  return geo
}
const ARROW_GEO = arrowGeometry()

export function buildRamps(ramps, track, roadHalfWidth, laneXs) {
  const group = new THREE.Group()
  for (const ramp of ramps ?? []) {
    group.add(buildOneRamp(ramp, track, roadHalfWidth, laneXs))
    group.add(buildBoosterPad(ramp, track, roadHalfWidth))
  }
  return group
}

// A glowing strip on the road itself, with three arrows on it rather than
// one per lane - it is one pad shared by every lane, not a lane marking -
// pointing the way the ramp's own arrows do. Whatever crosses it gets
// multiplied straight into useRaceEngine's applyBooster; this only has to
// agree with that on where the pad actually is, which is why both read
// `boostStart`/`boostEnd` off the same ramp object rather than each
// re-deriving their own.
function buildBoosterPad(ramp, track, hw) {
  const group = new THREE.Group()
  const { boostStart, boostEnd } = ramp
  if (boostStart == null) return group
  const mid = (boostStart + boostEnd) / 2
  const length = boostEnd - boostStart
  const here = track.placeAt(mid, 0)

  const pad = new THREE.Mesh(
    new THREE.PlaneGeometry(hw * 2 + 0.4, length).rotateX(-Math.PI / 2),
    BOOST_MAT,
  )
  pad.position.set(here.x, 0.03, here.z)
  pad.rotation.y = here.heading
  pad.receiveShadow = true
  group.add(pad)

  // Fixed at three, regardless of how many lanes the grid actually has -
  // this marks the pad, not a lane to be in, so it does not grow or shrink
  // with the size of the field the way the ramp's own per-lane arrows do.
  for (const offset of [-hw * 0.55, 0, hw * 0.55]) {
    const arrow = new THREE.Mesh(ARROW_GEO, BOOST_ARROW_MAT)
    const at = track.placeAt(mid, offset)
    arrow.position.set(at.x, 0.05, at.z)
    arrow.rotation.y = at.heading
    arrow.scale.setScalar(1.1)
    group.add(arrow)
  }
  return group
}

function buildOneRamp({ start, end }, track, hw, laneXs) {
  const group = new THREE.Group()
  const len = end - start
  const at = (t, lane, y) => {
    const p = track.placeAt(start + len * t, lane)
    return [p.x, y, p.z]
  }

  // The climbing surface, swept the same way the road itself is: a strip of
  // quads rising from the ground to the peak.
  const pos = []
  const idx = []
  for (let i = 0; i <= SEGMENTS; i++) {
    const t = i / SEGMENTS
    const y = RAMP_PEAK_HEIGHT * t
    pos.push(...at(t, -hw, y), ...at(t, hw, y))
  }
  for (let i = 0; i < SEGMENTS; i++) {
    const p = i * 2
    idx.push(p, p + 2, p + 1, p + 1, p + 2, p + 3)
  }
  const top = new THREE.BufferGeometry()
  top.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  top.setIndex(idx)
  top.computeVertexNormals()
  const topMesh = new THREE.Mesh(top, BODY_MAT)
  topMesh.castShadow = true
  topMesh.receiveShadow = true
  group.add(topMesh)

  // Two side walls, and the vertical launch face at the top - each the
  // simplest flat panel that shape can be, since what a car sees of a ramp
  // from the road is its climb and its edge, never its sides.
  for (const lane of [-hw, hw]) {
    const g = new THREE.BufferGeometry()
    const p = [...at(0, lane, 0), ...at(1, lane, RAMP_PEAK_HEIGHT), ...at(1, lane, 0)]
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
    g.computeVertexNormals()
    const wall = new THREE.Mesh(g, BODY_MAT)
    wall.castShadow = true
    group.add(wall)
  }

  const faceGeo = new THREE.BufferGeometry()
  const a = at(1, -hw, 0)
  const b = at(1, hw, 0)
  const c = at(1, hw, RAMP_PEAK_HEIGHT)
  const d = at(1, -hw, RAMP_PEAK_HEIGHT)
  faceGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3),
  )
  faceGeo.computeVertexNormals()
  group.add(new THREE.Mesh(faceGeo, BODY_MAT))

  // A bright lip right at the launch edge, so a ramp reads as one from as
  // far back as the fog allows rather than as a grey bump in the road.
  const lipWidth = hw * 2 + 0.4
  const lip = new THREE.Mesh(new THREE.BoxGeometry(lipWidth, 0.1, 1), LIP_MAT)
  const pTop = track.placeAt(end - 0.5, 0)
  lip.position.set(pTop.x, RAMP_PEAK_HEIGHT + 0.05, pTop.z)
  lip.rotation.y = pTop.heading
  lip.castShadow = true
  group.add(lip)

  // One arrow per lane, lying flat on the climbing surface itself - tilted
  // to the same angle a car driving up it is - so there is no mistaking
  // which strip of road to be on well before the lip comes into view.
  const t = 0.42
  const arrowY = RAMP_PEAK_HEIGHT * t + 0.02 // a hair proud of the surface
  for (const lane of laneXs ?? [0]) {
    const arrow = new THREE.Mesh(ARROW_GEO, ARROW_MAT)
    const [x, , z] = at(t, lane, arrowY)
    arrow.position.set(x, arrowY, z)
    arrow.rotation.order = 'YXZ'
    arrow.rotation.y = track.placeAt(start + len * t, lane).heading
    arrow.rotation.x = RAMP_LAUNCH_ANGLE
    arrow.scale.setScalar(1.3)
    group.add(arrow)
  }

  return group
}
