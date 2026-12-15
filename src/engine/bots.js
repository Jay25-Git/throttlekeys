import { pickBots } from '../data/botNames.js'
import { between, unseeded } from '../data/rng.js'
import { advance } from './physics.js'

// Pace here is in units of input per second - characters in the type test,
// clicks in the click test. Nothing below cares which: a bot that hesitates
// hesitates the same way whether it is looking for a key or lifting a finger,
// and every number in this file is a ratio of one pace to another.

// Every random draw below goes through the generator handed to createBots, so
// an online grid can be rebuilt identically on every screen from one seed.
const ranger = (rnd) => (min, max) => between(rnd, min, max)
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const smoothstep = (t) => t * t * (3 - 2 * t)

// --- The shape of a human at a keyboard -----------------------------------
//
// Nobody launches at their top speed and holds it. A real typist spends the
// first few seconds finding the rhythm, then spends the race drifting between
// fluent stretches and sticky ones, with the odd fumble and the occasional
// pause on a word they have to think about. A clicker does all four as well,
// for different reasons and on much the same timescale. None of them can see
// where the player is.

// Settling in: bots leave the line at roughly half pace and take this long to
// reach their natural rhythm, so nobody rockets away at GO.
const WARMUP_SECONDS = 7
const WARMUP_START = 0.45

// Long "mood" swings - the fluent and sticky stretches.
const MOOD_MIN = 0.74
const MOOD_MAX = 1.24
const MOOD_DRIFT = 0.19

// Short fumbles, and rarer pauses on a word that needs thinking about.
const STUMBLE_FACTOR = 0.3
const THINK_FACTOR = 0.12

// `field` is { botRate: [min, max], stumbleRate } derived from the 1-100
// opponent level, so the text tier no longer decides how fast anyone is.
export function createBots(field, count, raceSeconds, rnd = unseeded) {
  const rand = ranger(rnd)
  const [minRate, maxRate] = field.botRate
  const midRate = (minRate + maxRate) / 2
  const horizon = Math.max(raceSeconds * 1.9, 30)

  return pickBots(count, rnd).map((persona, i) => {
    const targetRate = rand(minRate, maxRate)
    const bot = {
      id: `bot-${i}`,
      isPlayer: false,
      name: persona.name,
      accent: persona.accent,
      targetRate,
      baseRate: targetRate,
      chars: 0,
      distance: 0,
      speed: 0,
      finishedAt: null,
      // Everyone settles in at their own rate.
      warmup: rand(WARMUP_SECONDS * 0.7, WARMUP_SECONDS * 1.3),
      mood: makeMood(horizon, rand),
      // Fine texture on top of the mood, so the speed is never perfectly flat.
      waves: [
        { freq: rand(0.3, 0.55), phase: rand(0, Math.PI * 2), amp: 0.045 },
        { freq: rand(0.8, 1.4), phase: rand(0, Math.PI * 2), amp: 0.025 },
      ],
      pauses: schedulePauses(field.stumbleRate, horizon, rand),
    }

    // All of that costs time, which would leave every bot slower than its tier
    // advertises. Measure the actual average over a race of roughly this bot's
    // own length and scale the base speed by it, so the ladder stays honest.
    const ownSeconds = (raceSeconds * midRate) / targetRate
    bot.baseRate = targetRate / meanPace(bot, ownSeconds)
    return bot
  })
}

// A bounded random walk sampled every few seconds and smoothed between points.
// Walking rather than sampling independently is what produces stretches of
// being on a roll, instead of twitching above and below par every few seconds.
function makeMood(horizon, rand) {
  const step = rand(3.5, 5.5)
  const values = [rand(0.9, 1.1)]
  for (let t = step; t <= horizon + step * 2; t += step) {
    values.push(clamp(values[values.length - 1] + rand(-MOOD_DRIFT, MOOD_DRIFT), MOOD_MIN, MOOD_MAX))
  }
  return { step, values }
}

function moodAt(mood, elapsed) {
  const { step, values } = mood
  const i = clamp(Math.floor(elapsed / step), 0, values.length - 2)
  const t = clamp((elapsed - i * step) / step, 0, 1)
  return values[i] + (values[i + 1] - values[i]) * smoothstep(t)
}

// Fumbles are frequent and brief; think-pauses are rare and longer. Higher
// tiers do both less often.
function schedulePauses(rate, horizon, rand) {
  const out = []
  for (let i = 0; i < Math.round(rate * horizon); i++) {
    const start = rand(0.5, horizon)
    out.push({ start, end: start + rand(0.18, 0.45), factor: STUMBLE_FACTOR })
  }
  for (let i = 0; i < Math.round(rate * horizon * 0.22); i++) {
    const start = rand(2, horizon)
    out.push({ start, end: start + rand(0.5, 1.1), factor: THINK_FACTOR })
  }
  return out.sort((a, b) => a.start - b.start)
}

// Returns a speed multiplier around 1.0. Deliberately has no knowledge of the
// player's position: the only way to beat a bot is to out-pace it.
export function paceMultiplier(bot, elapsed) {
  let m = moodAt(bot.mood, elapsed)

  for (const w of bot.waves) {
    m += Math.sin(elapsed * w.freq * Math.PI * 2 + w.phase) * w.amp
  }

  if (elapsed < bot.warmup) {
    const t = smoothstep(Math.max(0, elapsed) / bot.warmup)
    m *= WARMUP_START + (1 - WARMUP_START) * t
  }

  for (const p of bot.pauses) {
    if (p.start > elapsed) break // sorted, so nothing later can match
    if (elapsed < p.end) {
      m *= p.factor
      break
    }
  }

  return clamp(m, 0.08, 1.5)
}

// Average pace actually achieved over a race. This has to simulate the same
// speed easing the race loop uses, not just average the raw multiplier: a
// third-of-a-second fumble barely dents a car's momentum, so averaging the
// multiplier directly would wildly overstate what hesitating costs and leave
// every bot over-compensated and too quick.
function meanPace(bot, raceSeconds) {
  const window = Math.max(raceSeconds, 6)
  const dt = 1 / 40
  let speed = 0
  let total = 0
  let steps = 0
  for (let t = 0; t < window; t += dt) {
    // Eased in multiplier units; the easing is linear, so this is the same
    // trajectory the real car follows divided by its base speed.
    speed = advance(speed, paceMultiplier(bot, t), dt)
    total += speed
    steps++
  }
  return clamp(total / steps, 0.35, 1.4)
}
