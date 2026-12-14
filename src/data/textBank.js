import simple from './sentences/simple.js'
import common from './sentences/common.js'
import punctuated from './sentences/punctuated.js'
import punctNumbers from './sentences/punctNumbers.js'
import code from './sentences/code.js'
import codeSymbols from './sentences/codeSymbols.js'
import { unseeded } from './rng.js'

// Races are built from premade sentences rather than sampled words. Real
// prose has rhythm - your hands learn the shape of a phrase and can run at it
// - whereas a bag of unrelated words forces you to read every token cold.

const toLines = (block) =>
  block
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

export const SENTENCES = {
  simple: toLines(simple),
  common: toLines(common),
  punctuated: toLines(punctuated),
  punctNumbers: toLines(punctNumbers),
  code: toLines(code),
  codeSymbols: toLines(codeSymbols),
}

// Race length is budgeted in characters, not words. WPM is defined as
// characters over five, and a line of code packs far more characters into a
// "word" than prose does - budgeting by word count would make the code tiers
// run nearly twice as long as the others for no reason.

// Pick a sentence, never the same one twice running.
//
// `rnd` is the source of randomness. Offline it is Math.random; in an online
// race every client passes a generator seeded with the same number from the
// server, so everyone types the identical passage without a word of it going
// over the wire.
export function pickSentence(poolName, lastIndex = -1, rnd = unseeded) {
  const pool = SENTENCES[poolName] ?? SENTENCES.common
  let index
  do {
    index = Math.floor(rnd() * pool.length)
  } while (index === lastIndex && pool.length > 1)
  return { text: pool[index], index }
}

// Enough whole sentences to cover `minChars`. Used for the opening block; the
// race engine then keeps the stream topped up as you type.
export function buildPassage(poolName, minChars, rnd = unseeded) {
  const parts = []
  let chars = 0
  let last = -1

  while (chars < minChars) {
    const { text, index } = pickSentence(poolName, last, rnd)
    last = index
    parts.push(text)
    chars += text.length + 1
  }

  return { text: parts.join(' '), lastIndex: last }
}
