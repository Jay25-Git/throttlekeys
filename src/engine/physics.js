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

// --- Ramps, reverse and nitro -----------------------------------------------
//
// Everything below is still "nothing here knows what the throttle is" - a
// speed in m/s, not a typing rate - so a ramp gates a clicker exactly as hard
// as a typist, and nitro is earned the same way in both tests.

// Below this, a ramp cannot be climbed - the car noses into the base of it
// and stops rather than stalling halfway up. Comfortably under a default
// bot's cruising speed (~30 m/s at level 30) and over what a stalled or
// just-started car is doing, so it gates idling, not ordinary pace.
export const MIN_RAMP_SPEED = 16

// Holding reverse targets this many m/s backward. Modest - this is about
// buying a run-up, not actually driving backward anywhere useful.
export const REVERSE_SPEED = 9

// Nitro asks for a clean, brisk streak and pays out three seconds of boost -
// but "brisk" and "how long" are tuned per test rather than converted
// through one shared road speed. Thirty-six words a minute for five seconds
// is a stretch of fluent typing; 7 clicks a second for five is the same
// kind of stretch for a clicker, not the same number run through a
// conversion that would have asked a clicker for a road speed a typist
// never has to reach. Each one resets on its own clock too, independent of
// how long the streak that earned it actually took.
export const NITRO_DURATION_MS = 3000
export const NITRO = {
  type: { minRate: 3.0, windowMs: 5000, resetMs: 5000 }, // 3.0 chars/s = 36 wpm
  click: { minRate: 7, windowMs: 5000, resetMs: 15000 }, // 7 clicks/s
}
// A flat bonus on top of whatever target speed typing already earned, not a
// multiplier - a multiplier rewards someone already going fast far more than
// someone who just climbed out of a stall, which is backwards.
export const NITRO_BOOST_MPS = 11
// A ramp entered mid-nitro launches further - this is the one place nitro's
// bonus speed is converted into something other than flat road speed.
export const NITRO_JUMP_FACTOR = 1.45
// The player only gets to cash the streak in so many times a race - the
// streak itself can be rebuilt any number of times, but each full tank
// spent counts against this rather than against the clock alone.
export const NITRO_MAX_USES = 3

// The pad in front of every ramp: whatever speed a car crosses it at gets
// multiplied, not added to - the point is to turn even a car that stalled
// at the ramp's own base a moment ago into one that clears it easily, not
// to hand everyone the same fixed push nitro already does.
export const BOOST_PAD_MULTIPLIER = 2
// How long the pad's own violet-and-yellow sprint wind replaces the
// ordinary streaking air for, once crossed.
export const SPRINT_WIND_MS = 1200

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
//
// `allowReverse` is the one thing that changes: without it, zero is a floor
// the car coasts down to and stops at - fine for every car that never backs
// up. With it (the player, and only while reverse is actually held), the
// floor is lifted so a negative target is a real negative speed rather than
// being read as "coasting to a stop" and snapped back to zero.
export function advance(speed, target, dt, allowReverse = false) {
  const k = target > speed ? ACCEL_K : COAST_K
  // Exponential approach, framerate-independent.
  let next = target + (speed - target) * Math.exp(-k * dt)
  if (allowReverse) {
    if (target === 0 && Math.abs(next) < STOP_EPSILON) next = 0
  } else if (target <= 0 && next < STOP_EPSILON) {
    next = 0
  }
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
