// Driving model.
//
// Your car is not glued to your progress bar - it has momentum. How fast you
// have been going over the last moment sets a TARGET speed; the car eases
// toward it. Stop, and the target falls to zero, so the car coasts down and
// rolls to a stop instead of freezing in place.
//
// Nothing here knows what the throttle is. The race feeds it a rate in units
// of input per second and what one unit is worth in metres; a character and
// a click go through the same model and come out driving the same way.

// Each correctly typed character is worth this much track. A click is worth
// more, because people produce fewer of them - see data/modes.js.
export const METERS_PER_CHAR = 5

// How far back we look to judge "how fast is this person going right now".
// Short enough to feel responsive, long enough not to jitter between inputs.
export const RATE_WINDOW_MS = 1000

// Easing rates, per second. Pulling away is brisk; coasting down is slow and
// heavy, which is what gives the car its weight.
const ACCEL_K = 2.0
const COAST_K = 0.85

// Below this the car has effectively stopped.
const STOP_EPSILON = 0.4

// A weak spring that keeps the car honest about how much track it has paid
// for, without pinning it: strong enough to resync over a few seconds, far too
// gentle to cancel the momentum that makes the car feel heavy.
const SYNC_K = 0.3
const SYNC_LIMIT = 6

// Nudge the target speed so distance drifts back toward what has been typed.
// Never returns a negative target - the car coasts to a stop, it never reverses.
export function syncedTarget(rateSpeed, earned, distance) {
  const drift = (earned - distance) * SYNC_K
  return Math.max(0, rateSpeed + Math.max(-SYNC_LIMIT, Math.min(SYNC_LIMIT, drift)))
}

export const mpsToKmh = (mps) => mps * 3.6
// Input rate to road speed. `metresPerUnit` is the mode's exchange rate.
export const rateToMps = (unitsPerSec, metresPerUnit) => unitsPerSec * metresPerUnit

// Ease `speed` toward `target`, then integrate into distance.
export function advance(speed, target, dt) {
  const k = target > speed ? ACCEL_K : COAST_K
  // Exponential approach, framerate-independent.
  let next = target + (speed - target) * Math.exp(-k * dt)
  if (target <= 0 && next < STOP_EPSILON) next = 0
  return next
}

// How much input the player has banked recently, in units per second.
// `history` is an ordered list of { t, chars } samples - "chars" because
// that is what they were first, and what the wire still calls them.
export function inputRate(history, now) {
  if (history.length < 2) return 0
  const cutoff = now - RATE_WINDOW_MS
  let oldest = history[0]
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i].t <= cutoff) {
      oldest = history[i]
      break
    }
  }
  const dt = now - oldest.t
  if (dt <= 0) return 0
  return Math.max(0, ((history[history.length - 1].chars - oldest.chars) / dt) * 1000)
}

// Trim samples we will never look at again.
export function pruneHistory(history, now) {
  const cutoff = now - RATE_WINDOW_MS * 2
  let drop = 0
  while (drop < history.length - 2 && history[drop + 1].t < cutoff) drop++
  if (drop > 0) history.splice(0, drop)
}
