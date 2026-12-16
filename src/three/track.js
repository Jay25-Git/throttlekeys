// The road is no longer a straight line down +Z. It wanders.
//
// The centreline is described as a function x = f(z) built from a few sine
// waves, which means position, heading and the sideways direction can all be
// solved exactly at any point without arc-length tables or curve sampling.
//
// Distance along the race is still measured in z. Gentle curves make the true
// arc length a couple of percent longer, and since every car is measured the
// same way the race stays fair.

// Curvature ramps in over the first stretch so the grid and the run to the
// first corner are dead straight, and flattens again before the finish line.
const LEAD_IN = 140
const LEAD_OUT = 110

// --- Ramps -------------------------------------------------------------
//
// Only on a straight: a ramp dropped onto a bend launches a car sideways off
// the road, not down it. Kept off the first stretch - a bot still warming up
// from the line has no business meeting one, and neither does a player who
// has not typed a word yet - and off the last 300m, so the ramp is part of
// the race rather than the reason it was decided.
const RAMP_START_BUFFER = 220
const RAMP_FINISH_BUFFER = 300
export const RAMP_RUN = 16 // metres of rising ramp
const RAMP_SPACING_MIN = 260 // no two ramps closer than this, start to start
const RAMP_SAMPLE_STEP = 10
// |dx/dz| below this reads as straight enough to build on - over the 16m of
// a ramp, even this drifts under two metres sideways, which the ramp's own
// mesh follows anyway. Tighter than this and most races under 1500m found
// nowhere straight enough for even one.
const RAMP_STRAIGHT_SLOPE = 0.1

// A booster pad sits on the straight in front of every ramp - close enough
// that there is no ordinary road left to bleed the burst of speed off
// again before the ramp's own base, far enough back that crossing it and
// reaching the ramp are still two separate moments. `RAMP_START_BUFFER`
// already keeps the earliest ramp a good way past the line, so the pad
// in front of it never needs a buffer of its own.
export const BOOST_PAD_LENGTH = 5
const BOOST_PAD_GAP = 10

// Walks the whole course once, while it is being laid, looking for straight
// enough stretches with room to spare on both sides of them.
function findRamps(slopeAt, raceDistance) {
  const from = RAMP_START_BUFFER
  const to = raceDistance - RAMP_FINISH_BUFFER
  const ramps = []
  if (to - from < RAMP_RUN) return ramps

  let cursor = from
  while (cursor <= to - RAMP_RUN) {
    let straight = true
    for (let s = 0; s <= RAMP_RUN; s += RAMP_RUN / 2) {
      if (Math.abs(slopeAt(cursor + s)) > RAMP_STRAIGHT_SLOPE) {
        straight = false
        break
      }
    }
    if (straight) {
      ramps.push({
        start: cursor,
        end: cursor + RAMP_RUN,
        boostEnd: cursor - BOOST_PAD_GAP,
        boostStart: cursor - BOOST_PAD_GAP - BOOST_PAD_LENGTH,
      })
      cursor += RAMP_SPACING_MIN
    } else {
      cursor += RAMP_SAMPLE_STEP
    }
  }
  return ramps
}

// The ramp a car standing at `z` is on, if any. Used both to decide whether
// it has the speed to clear it and, every frame after that, to find it
// again while it is still airborne.
export function rampAt(ramps, z) {
  return ramps?.find((r) => z >= r.start && z < r.end) ?? null
}

// The booster pad belonging to whichever ramp, if any, has one under `z` -
// shared by the physics, which fires the multiplier once per crossing, and
// the mesh, so both agree on exactly the same stretch of road.
export function boosterAt(ramps, z) {
  return ramps?.find((r) => z >= r.boostStart && z < r.boostEnd) ?? null
}

// How tall the ramp's own climbing surface is at `z` - zero off a ramp,
// rising in a straight line across one. Shared by the car (so driving over
// one at a sane height does not mean clipping through it) and its mesh (so
// the two always agree on the same shape).
export const RAMP_PEAK_HEIGHT = 1.7

export function rampSurfaceHeight(ramps, z) {
  const ramp = rampAt(ramps, z)
  return ramp ? RAMP_PEAK_HEIGHT * ((z - ramp.start) / (ramp.end - ramp.start)) : 0
}

// The angle a car leaves a ramp at - the ramp's own slope, since the car was
// following its surface right up to the edge.
export const RAMP_LAUNCH_ANGLE = Math.atan2(RAMP_PEAK_HEIGHT, RAMP_RUN)

// Real projectile motion from here down - launched at the ramp's own slope,
// falling under gravity, until it is back down at the height it left the
// ramp's base at. Exaggerated gravity rather than 9.8: a car is not a shell
// casing, and the point is a jump that reads as one at race speeds, not a
// slow-motion float. Everything else - how high, how long, how far, how it
// is pitched at every instant - falls out of that one number and the speed
// that cleared the ramp, which is the whole of what "use physics" means
// here: nothing about the arc is authored, only discovered.
const RAMP_GRAVITY = 22

// Solved once, at the instant a ramp is cleared: the vertical and
// along-track components of leaving at this speed and this angle, and how
// long until height returns to zero - the positive root of
// 0 = startHeight + vy0*t - 0.5*g*t^2.
//
// `startHeight` is wherever the car actually was when it launched, not
// always the ramp's own full peak - a launch triggered a touch before the
// true edge (or, at speed, a tick that landed slightly past it) leaves at
// whatever height that was, so the jump always picks up from exactly where
// the climb left off instead of snapping to the peak regardless.
export function rampLaunch(speed, startHeight = RAMP_PEAK_HEIGHT) {
  const vy0 = speed * Math.sin(RAMP_LAUNCH_ANGLE)
  const vx0 = speed * Math.cos(RAMP_LAUNCH_ANGLE)
  const duration = (vy0 + Math.sqrt(vy0 * vy0 + 2 * RAMP_GRAVITY * startHeight)) / RAMP_GRAVITY
  return { vy0, vx0, duration, startHeight }
}

// A car is not a shell in free-fall - absent a hand on it, it leaves a ramp
// at the ramp's own angle and holds that attitude, the same rigid body it
// was on the way up. So pitch is not read off the instantaneous velocity
// vector (which levels out at the apex and would have the nose dropping
// while the car is still rising): it holds the exact angle the car left
// the ramp at for as long as it is still climbing - height still
// increasing, vertical velocity still positive - and only starts easing
// towards a nose-down landing attitude the instant that stops being true,
// at the real apex this launch solves for rather than an arbitrary
// fraction of the total airtime. The ease itself is timed off how far
// through the actual fall it is, so it always finishes the dip exactly as
// the wheels reach the ground regardless of how long the fall back down
// takes.
//
// Pitch sign follows the same convention the ordinary squat/dive lean
// already uses on flat ground: negative is nose/front up, positive is
// nose/front down. `atan2(vy0, vx0)` is the ramp's geometric climb angle,
// which is positive - so leaving the ramp nose-up means negating it, and
// the landing attitude, nose dipping down, is a small positive value.
const JUMP_LANDING_PITCH = 0.14

// Height and pitch at `elapsed` seconds into a jump launched as `launch`
// above. Height is the real projectile arc; pitch is the attitude curve
// described above, continuous with the ramp's own angle at elapsed = 0.
export function jumpPose(elapsed, launch) {
  const height = Math.max(
    0,
    launch.startHeight + launch.vy0 * elapsed - 0.5 * RAMP_GRAVITY * elapsed * elapsed,
  )
  const liftAngle = -Math.atan2(launch.vy0, Math.max(launch.vx0, 1))
  // The real apex of this launch's own arc - where vy0 - g*t hits zero -
  // not a fraction of `duration` guessed to land near it.
  const apex = launch.vy0 / RAMP_GRAVITY
  let pitch = liftAngle
  if (elapsed > apex) {
    const fallDuration = Math.max(launch.duration - apex, 0.0001)
    const t = clamp01((elapsed - apex) / fallDuration)
    const e = t * t * (3 - 2 * t)
    pitch = liftAngle + (JUMP_LANDING_PITCH - liftAngle) * e
  }
  return { height, pitch }
}

export function createTrack({ raceDistance, bend = 1, ramps = true }) {
  // Longer races get more corners, not bigger ones.
  const spanTurns = Math.max(2, Math.round(raceDistance / 420))
  const waves = []

  for (let i = 0; i < 3; i++) {
    // Wavelengths chosen so the components never line up into a repeat.
    const wavelength = (raceDistance / spanTurns) * (1 + i * 0.73) * (0.85 + Math.random() * 0.3)
    waves.push({
      k: (Math.PI * 2) / wavelength,
      amp: (26 / (i + 1)) * bend * (0.7 + Math.random() * 0.6),
      phase: Math.random() * Math.PI * 2,
    })
  }

  // 0 at the line, 1 through the middle, easing back to 0 at the finish.
  const envelope = (z) => {
    const inFade = smoothstep(clamp01(z / LEAD_IN))
    const outFade = smoothstep(clamp01((raceDistance - z) / LEAD_OUT))
    return Math.min(inFade, outFade)
  }

  const envelopeSlope = (z) => {
    const h = 2
    return (envelope(z + h) - envelope(z - h)) / (2 * h)
  }

  // Lateral position of the centreline.
  const offsetAt = (z) => {
    const e = envelope(z)
    if (e <= 0) return 0
    let x = 0
    for (const w of waves) x += Math.sin(z * w.k + w.phase) * w.amp
    return x * e
  }

  // dx/dz - the product rule, because the envelope varies too.
  const slopeAt = (z) => {
    const e = envelope(z)
    const de = envelopeSlope(z)
    let x = 0
    let dx = 0
    for (const w of waves) {
      x += Math.sin(z * w.k + w.phase) * w.amp
      dx += Math.cos(z * w.k + w.phase) * w.amp * w.k
    }
    return dx * e + x * de
  }

  // Position of a car `lane` metres right of the centreline at distance z,
  // measured perpendicular to the road rather than straight across.
  const placeAt = (z, lane) => {
    const slope = slopeAt(z)
    const len = Math.hypot(slope, 1)
    // Tangent is (slope, 0, 1)/len, so the right-hand normal is (1, 0, -slope)/len.
    return {
      x: offsetAt(z) + (lane * 1) / len,
      z: z - (lane * slope) / len,
      heading: Math.atan2(slope, 1),
      slope,
    }
  }

  return { offsetAt, slopeAt, placeAt, raceDistance, ramps: ramps ? findRamps(slopeAt, raceDistance) : [] }
}

const clamp01 = (v) => Math.min(1, Math.max(0, v))
const smoothstep = (t) => t * t * (3 - 2 * t)
