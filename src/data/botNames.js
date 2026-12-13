const BOT_NAMES = [
  'Nitro',
  'Volt',
  'Mach',
  'Blitz',
  'Turbo',
  'Drift',
  'Ember',
  'Vector',
  'Quartz',
  'Rogue',
]

// Fixed hue order, assigned by lane index and never cycled, so neighbouring
// cars are always clearly different colours - unlike a shuffled roster, which
// could deal two reds side by side. The first five are the validated
// categorical palette; beyond that, with up to eleven cars on track, colour is
// a secondary cue and the name on the leaderboard is the real identifier.
const LANE_COLORS = [
  '#3987e5',
  '#d95926',
  '#199e70',
  '#c98500',
  '#d55181',
  '#8b7ef0',
  '#e05c5c',
  '#1fb9d4',
  '#9aad2b',
  '#b06dd8',
]

export const PLAYER_ACCENT = '#dde3ee'

export function pickBots(count) {
  const names = BOT_NAMES.slice()
  for (let i = names.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[names[i], names[j]] = [names[j], names[i]]
  }
  return names.slice(0, count).map((name, i) => ({
    name,
    accent: LANE_COLORS[i % LANE_COLORS.length],
  }))
}
