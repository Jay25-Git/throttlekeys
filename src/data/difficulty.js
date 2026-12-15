// The six tiers now choose only what you TYPE. How fast the opponents are and
// how long the race runs are separate sliders, so you can take symbol soup
// against gentle bots or plain prose against monsters.
export const DIFFICULTIES = [
  {
    id: 'easy',
    label: 'Easy',
    blurb: 'Short common words. A gentle warm-up.',
    pool: 'simple',
    accent: '#4ade80',
  },
  {
    id: 'medium',
    label: 'Medium',
    blurb: 'Everyday vocabulary at a steady clip.',
    pool: 'common',
    accent: '#38bdf8',
  },
  {
    id: 'hard',
    label: 'Hard',
    blurb: 'Punctuation joins the party.',
    pool: 'punctuated',
    accent: '#a78bfa',
  },
  {
    id: 'extreme',
    label: 'Extreme',
    blurb: 'Numbers, brackets and percent signs.',
    pool: 'punctNumbers',
    accent: '#fb923c',
  },
  {
    id: 'hacker',
    label: 'Hacker',
    blurb: 'Raw source code. Mind the semicolons.',
    pool: 'code',
    accent: '#f43f5e',
  },
  {
    id: 'god',
    label: 'God',
    blurb: 'Symbol soup at inhuman speed. Good luck.',
    pool: 'codeSymbols',
    accent: '#fbbf24',
  },
]

export const getDifficulty = (id) =>
  DIFFICULTIES.find((d) => d.id === id) ?? DIFFICULTIES[0]

export const MIN_BOTS = 2
export const MAX_BOTS = 10
export const DEFAULT_BOTS = 3

// --- Opponent level -------------------------------------------------------
// One dial from 1 to 100. Level 1 is a slow two-finger typist; level 100 is
// faster than any human has typed in competition, which is the point.

export const MIN_LEVEL = 1
export const MAX_LEVEL = 100
export const DEFAULT_LEVEL = 30

const SLOWEST_WPM = 14
const FASTEST_WPM = 230

const clampLevel = (level) => Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, Math.round(level)))

export const levelFraction = (level) => (clampLevel(level) - MIN_LEVEL) / (MAX_LEVEL - MIN_LEVEL)

export function levelToWpm(level) {
  return SLOWEST_WPM + (FASTEST_WPM - SLOWEST_WPM) * levelFraction(level)
}

// The grid is not a single speed: bots spread either side of the level so
// there is a race within the race.
export function levelToWpmRange(level) {
  const mid = levelToWpm(level)
  const spread = mid * 0.11
  return [Math.max(6, mid - spread), mid + spread]
}

// --- The same dial, in clicks -------------------------------------------
//
// Clicking is quoted in clicks per second rather than words per minute. The
// two ends are chosen so a bot at any level covers the same ground in either
// mode: a click is worth seven metres and a character five, so 13.5 clicks a
// second is the same road speed as 230 words a minute.

const SLOWEST_CPS = 0.9
const FASTEST_CPS = 13.5

export function levelToCps(level) {
  return SLOWEST_CPS + (FASTEST_CPS - SLOWEST_CPS) * levelFraction(level)
}

export function levelToCpsRange(level) {
  const mid = levelToCps(level)
  const spread = mid * 0.11
  return [Math.max(0.4, mid - spread), mid + spread]
}

// Quicker typists fumble less often.
export function levelToStumbleRate(level) {
  return 0.55 - 0.46 * levelFraction(level)
}

// A plain-language read on the dial, shown under the slider. The rungs are
// the same height in both modes; only the names of them change.
export function describeClickLevel(level) {
  const l = clampLevel(level)
  if (l <= 10) return 'One finger, no hurry'
  if (l <= 25) return 'Casual clicker'
  if (l <= 45) return 'Steady drumming'
  if (l <= 60) return 'Quick fingers'
  if (l <= 75) return 'Seriously fast'
  if (l <= 90) return 'Competition pace'
  return 'Not with one hand'
}

export function describeLevel(level) {
  const l = clampLevel(level)
  if (l <= 10) return 'Learning the keys'
  if (l <= 25) return 'Casual typist'
  if (l <= 45) return 'Office pace'
  if (l <= 60) return 'Quick hands'
  if (l <= 75) return 'Seriously fast'
  if (l <= 90) return 'Competition pace'
  return 'Inhuman'
}

// --- Race length ----------------------------------------------------------
// Measured in metres of road, which is what the slider shows. One correctly
// typed character buys five metres, so the length also sets how much you type.

export const MIN_RACE_M = 400
export const MAX_RACE_M = 4000
export const DEFAULT_RACE_M = 1200
export const RACE_STEP_M = 100

export function describeRace(metres) {
  if (metres <= 600) return 'Sprint'
  if (metres <= 1200) return 'Short'
  if (metres <= 2000) return 'Standard'
  if (metres <= 3000) return 'Long haul'
  return 'Marathon'
}
