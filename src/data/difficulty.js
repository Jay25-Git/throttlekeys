// Single source of truth for the six tiers. Everything else (menu cards, bot
// speeds, passage generation) derives from this list.
export const DIFFICULTIES = [
  {
    id: 'easy',
    label: 'Easy',
    blurb: 'Short common words. A gentle warm-up.',
    botWpm: [28, 40],
    pool: 'simple',
    raceChars: 165,
    stumbleRate: 0.5,
    accent: '#4ade80',
  },
  {
    id: 'medium',
    label: 'Medium',
    blurb: 'Everyday vocabulary at a steady clip.',
    botWpm: [45, 60],
    pool: 'common',
    raceChars: 193,
    stumbleRate: 0.42,
    accent: '#38bdf8',
  },
  {
    id: 'hard',
    label: 'Hard',
    blurb: 'Punctuation joins the party.',
    botWpm: [65, 85],
    pool: 'punctuated',
    raceChars: 220,
    stumbleRate: 0.34,
    accent: '#a78bfa',
  },
  {
    id: 'extreme',
    label: 'Extreme',
    blurb: 'Numbers, brackets and percent signs.',
    botWpm: [90, 110],
    pool: 'punctNumbers',
    raceChars: 248,
    stumbleRate: 0.26,
    accent: '#fb923c',
  },
  {
    id: 'hacker',
    label: 'Hacker',
    blurb: 'Raw source code. Mind the semicolons.',
    botWpm: [115, 135],
    pool: 'code',
    raceChars: 248,
    stumbleRate: 0.18,
    accent: '#f43f5e',
  },
  {
    id: 'god',
    label: 'God',
    blurb: 'Symbol soup at inhuman speed. Good luck.',
    botWpm: [145, 170],
    pool: 'codeSymbols',
    raceChars: 275,
    stumbleRate: 0.1,
    accent: '#fbbf24',
  },
]

export const getDifficulty = (id) =>
  DIFFICULTIES.find((d) => d.id === id) ?? DIFFICULTIES[0]

export const MIN_BOTS = 2
export const MAX_BOTS = 10
export const DEFAULT_BOTS = 3
