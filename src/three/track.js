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

export function createTrack({ raceDistance, bend = 1 }) {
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

  return { offsetAt, slopeAt, placeAt, raceDistance }
}

const clamp01 = (v) => Math.min(1, Math.max(0, v))
const smoothstep = (t) => t * t * (3 - 2 * t)
