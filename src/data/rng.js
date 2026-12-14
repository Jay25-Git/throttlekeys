// A seeded random number generator.
//
// Online races need every screen to agree on things that were previously free
// to be random: which sentences come next, and what the filler bots are like.
// The server picks one number and sends it; everyone derives the same race
// from it, which is far cheaper than streaming the text itself.
//
// mulberry32 is used because it is four lines, has no state beyond one 32-bit
// integer, and is identical in every JavaScript engine - which is the whole
// requirement. It is not cryptographic and does not need to be.

export function makeRng(seed) {
  let a = (seed >>> 0) || 1
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Offline races pass this and behave exactly as they always did.
export const unseeded = Math.random

// `rnd` is a function returning 0..1 - either a seeded generator or Math.random.
export const between = (rnd, min, max) => min + rnd() * (max - min)
