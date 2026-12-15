// Turns the raw keystroke log into everything the results screen shows.
// A keystroke event is { t, index, expected, actual, correct } and is recorded
// for EVERY keypress, including ones the player later backspaced away.

const CHARS_PER_WORD = 5

export function computeStats({ keystrokes, samples, target, elapsedMs }) {
  const minutes = Math.max(elapsedMs, 1) / 60000
  const typedCount = keystrokes.length
  const correctCount = keystrokes.filter((k) => k.correct).length

  const grossWpm = typedCount / CHARS_PER_WORD / minutes
  const netWpm = correctCount / CHARS_PER_WORD / minutes
  const accuracy = typedCount ? (correctCount / typedCount) * 100 : 100

  return {
    grossWpm: round(grossWpm),
    netWpm: round(netWpm),
    accuracy: round(accuracy, 1),
    elapsedMs,
    typedCount,
    correctCount,
    errorCount: typedCount - correctCount,
    consistency: consistencyOf(samples),
    mistakes: groupMistakes(keystrokes, target),
    missedKeys: missedKeyFrequency(keystrokes),
    // Timestamps of every wrong keystroke, for the markers on the chart.
    errorEvents: keystrokes
      .filter((k) => !k.correct)
      .map((k) => ({ t: k.t, expected: displayChar(k.expected), actual: displayChar(k.actual) })),
    samples,
  }
}

const round = (n, places = 0) => {
  const f = 10 ** places
  return Math.round(n * f) / f
}

// Coefficient of variation across the rolling-pace samples, expressed so that
// 100 = perfectly even pace. Ignores the noisy first second.
function consistencyOf(samples) {
  const values = samples.filter((s) => s.t > 1000).map((s) => s.rate)
  if (values.length < 3) return null
  const mean = values.reduce((a, c) => a + c, 0) / values.length
  if (mean <= 0) return null
  const variance =
    values.reduce((a, c) => a + (c - mean) ** 2, 0) / values.length
  return round(Math.max(0, 100 - (Math.sqrt(variance) / mean) * 100), 1)
}

// Maps a character index in the passage back to the word containing it.
function buildWordIndex(target) {
  const words = []
  let start = 0
  for (let i = 0; i <= target.length; i++) {
    if (i === target.length || target[i] === ' ') {
      if (i > start) words.push({ text: target.slice(start, i), start, end: i })
      start = i + 1
    }
  }
  return words
}

const wordAt = (words, index) =>
  words.find((w) => index >= w.start && index < w.end)

// Groups wrong keystrokes by the word they landed in, and renders what the
// player actually produced for that word so they can see it side by side.
function groupMistakes(keystrokes, target) {
  const words = buildWordIndex(target)
  const byWord = new Map()

  for (const k of keystrokes) {
    if (k.correct) continue
    const word = wordAt(words, k.index)
    // A wrong keystroke on a space belongs to the word just finished.
    const owner = word ?? wordAt(words, k.index - 1)
    if (!owner) continue
    if (!byWord.has(owner.start)) {
      byWord.set(owner.start, { word: owner.text, start: owner.start, chars: new Map() })
    }
    const entry = byWord.get(owner.start)
    // Keep the first wrong character typed at each position: that is the
    // mistake, later ones are the player hunting for the fix.
    if (!entry.chars.has(k.index)) {
      entry.chars.set(k.index, { expected: k.expected, actual: k.actual })
    }
  }

  return [...byWord.values()]
    .sort((a, b) => a.start - b.start)
    .map((entry) => {
      const typedAs = [...entry.word].map((ch, i) => {
        const slip = entry.chars.get(entry.start + i)
        return slip
          ? { char: displayChar(slip.actual), wrong: true, expected: ch }
          : { char: ch, wrong: false }
      })
      // Slips on the space after the word sit past its last character. Show
      // them trailing the word rather than dropping them, which would render
      // a "mistake" identical to the expected text.
      const wordEnd = entry.start + entry.word.length
      for (const [index, slip] of [...entry.chars].sort((a, b) => a[0] - b[0])) {
        if (index >= wordEnd) {
          typedAs.push({
            char: displayChar(slip.actual),
            wrong: true,
            expected: displayChar(slip.expected),
          })
        }
      }
      return { word: entry.word, typedAs, slips: entry.chars.size }
    })
}

// Which characters the player fails most often, worst first.
function missedKeyFrequency(keystrokes) {
  const counts = new Map()
  for (const k of keystrokes) {
    if (k.correct || !k.expected) continue
    counts.set(k.expected, (counts.get(k.expected) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([char, count]) => ({ char: keyLabel(char), count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8)
}

const displayChar = (ch) => (ch === ' ' ? '␣' : ch ?? '∅')

// The strip renders keycaps, where a lone glyph for whitespace is unreadable.
const keyLabel = (ch) => (ch === ' ' ? 'space' : ch)

// --- The click test -------------------------------------------------------
//
// A much shorter story. There is no wrong click, so there is no accuracy, no
// mistakes and nothing to correct - only how many, how fast, and how evenly.
// The shape matches computeStats so the results screen can render either.
export function computeClickStats({ clicks, samples, elapsedMs }) {
  const seconds = Math.max(elapsedMs, 1) / 1000
  const count = clicks.length

  return {
    cps: round(count / seconds, 2),
    peakCps: round(peakOf(samples), 1),
    elapsedMs,
    clickCount: count,
    consistency: consistencyOf(samples),
    samples,
    // Nothing to mark on the chart: every click counted.
    errorEvents: [],
  }
}

// The best rolling second of the run, which is the number a clicker cares
// about even when the average is what wins the race.
function peakOf(samples) {
  const usable = samples.filter((s) => s.t > 1000).map((s) => s.rate)
  return usable.length ? Math.max(...usable) : 0
}

export function formatTime(ms) {
  const total = ms / 1000
  if (total < 60) return `${total.toFixed(1)}s`
  const m = Math.floor(total / 60)
  return `${m}m ${(total - m * 60).toFixed(1)}s`
}

export const ordinal = (n) => {
  const suffix = ['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] ?? ['th', 'st', 'nd', 'rd'][n % 100] ?? 'th'
  return `${n}${suffix}`
}
