import {
  describeClickLevel,
  describeLevel,
  levelToCps,
  levelToCpsRange,
  levelToWpm,
  levelToWpmRange,
} from './difficulty.js'
import { METERS_PER_CHAR } from '../engine/physics.js'

// Two ways to drive the same car.
//
// The race underneath is identical - same track, same cars, same bots, same
// physics. All that changes is what the throttle is: a correct character, or
// a click. Everything downstream works in "units of input", and a mode is
// mostly the answer to two questions: how much road one unit buys, and what
// to call the rate on screen.

// A click is worth more road than a character because a person produces
// fewer of them. A good typist runs at around ten characters a second; a good
// clicker at six or seven. Pricing a click at seven metres puts the two modes
// within sight of each other, so a race takes about as long either way and
// the length slider means the same thing in both.
export const METERS_PER_CLICK = 7

export const MODES = {
  type: {
    id: 'type',
    label: 'Type test',
    blurb: 'Type the passage. Every correct character buys road.',
    metresPerUnit: METERS_PER_CHAR,
    // What one unit of input is, in the plural, for the results screen.
    unit: 'chars',
    // The rate shown on the HUD and charted afterwards.
    rate: 'wpm',
    rateLong: 'words per minute',
    // Clicking has no passage to choose, so the text tiers only apply here.
    hasText: true,
    prompt: 'Type to accelerate',
  },
  click: {
    id: 'click',
    label: 'Click test',
    blurb: 'Click anywhere on the road. Every click buys road.',
    metresPerUnit: METERS_PER_CLICK,
    unit: 'clicks',
    rate: 'cps',
    rateLong: 'clicks per second',
    hasText: false,
    prompt: 'Click anywhere to accelerate',
  },
}

export const MODE_IDS = ['type', 'click']
export const DEFAULT_MODE = 'type'

export const isModeId = (id) => MODE_IDS.includes(id)
export const modeOrDefault = (id) => (isModeId(id) ? id : DEFAULT_MODE)
export const getMode = (id) => MODES[modeOrDefault(id)]

// --- The opponent ladder --------------------------------------------------
//
// One dial from 1 to 100 drives both modes; it just means different things.
// The two ladders are deliberately scaled to the same road speed at the same
// level, so a level 60 bot is as hard to beat whichever mode you are in.

// Bot pace, in units of input per second. Typing is quoted in words per
// minute by convention, and a word is five characters.
export function botRate(modeId, level) {
  return modeOrDefault(modeId) === 'click' ? levelToCps(level) : (levelToWpm(level) * 5) / 60
}

export function botRateRange(modeId, level) {
  if (modeOrDefault(modeId) === 'click') return levelToCpsRange(level)
  return levelToWpmRange(level).map((wpm) => (wpm * 5) / 60)
}

// What the level means, in words, under the slider.
export function describePace(modeId, level) {
  return modeOrDefault(modeId) === 'click' ? describeClickLevel(level) : describeLevel(level)
}

// The same, as a number with its unit - "about 77 wpm", "about 5.2 cps".
export function describeRate(modeId, level) {
  if (modeOrDefault(modeId) === 'click') return `${levelToCps(level).toFixed(1)} cps`
  return `${Math.round(levelToWpm(level))} wpm`
}

// Turn banked input and elapsed time into the rate this mode reports.
export function rateOf(modeId, units, ms) {
  if (ms <= 0) return 0
  if (modeOrDefault(modeId) === 'click') return round1((units / ms) * 1000)
  return Math.round(units / 5 / (ms / 60000))
}

const round1 = (n) => Math.round(n * 10) / 10
