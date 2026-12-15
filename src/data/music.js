// The soundtrack.
//
// Files live in `public/music/` and are fetched only when a track is actually
// about to play - they are several megabytes each, and loading eleven of them
// up front would cost more than the rest of the game put together.
//
// `source` is where each one came from, and is shown on the credits page.

export const TRACKS = [
  { id: 'tokyo-drift', title: 'Tokyo Drift', artist: 'Teriyaki Boyz', source: 'https://youtu.be/iuJDhFRDx9M' },
  { id: 'six-days', title: 'Six Days', artist: 'Tokyo Drift', source: 'https://youtu.be/MgY01n03QLU' },
  { id: 'gas-gas-gas', title: 'Gas Gas Gas', artist: 'Manuel', source: 'https://youtu.be/atuFSv2bLa8' },
  { id: 'metamorphosis', title: 'Metamorphosis', artist: 'INTERWORLD', source: 'https://youtu.be/NS9z2QHcZdY' },
  { id: 'dancin', title: 'Dancin (KRONO Remix)', artist: 'Aaron Smith', source: 'https://youtu.be/Cjp6RVrOOW0' },
  { id: 'mask-off', title: 'Mask Off (Aesthetic Remix)', artist: 'Future', source: 'https://youtu.be/6Qm7pHtPNmc' },
  { id: 'gangstas-paradise', title: "Gangsta's Paradise", artist: 'Coolio', source: 'https://youtu.be/fcsvE1zv1ek' },
  { id: 'dream-speedrun', title: 'Dream Speedrun Music', artist: 'Dream', source: 'https://youtu.be/7tTVYfgDf6g' },
  { id: 'notion', title: 'Notion', artist: 'The Rare Occasions', source: 'https://youtu.be/GGulE2TpwcM' },
  { id: 'careless-whisper', title: 'Careless Whisper', artist: 'George Michael', source: 'https://youtu.be/izGwDsrQ1eQ' },
  { id: 'foggy-day', title: 'foggy day', artist: 'unknown', source: 'https://youtu.be/H8wo3b7F1wE' },
]

export const TRACK_IDS = TRACKS.map((t) => t.id)
export const trackById = (id) => TRACKS.find((t) => t.id === id)
export const isTrackId = (id) => TRACK_IDS.includes(id)

// Off by default. A game that starts playing music at you unasked is a game
// people close.
export const DEFAULT_PLAYLIST = []

// 0 means "let each track finish". Anything else swaps on a timer.
export const DEFAULT_ROTATE_SECONDS = 0
export const MIN_ROTATE_SECONDS = 5
export const MAX_ROTATE_SECONDS = 600

export const fileFor = (id) => `${import.meta.env.BASE_URL}music/${id}.mp3`

// Most of these tracks have an intro you have heard enough times, so each one
// in the running order carries the second it should begin at. Nobody is going
// to cue up an hour into a four-minute song, and a start past the end would
// just skip the track, so the box is capped somewhere sensible.
export const MAX_START_SECONDS = 1200

export const cleanStart = (value) => {
  const n = Math.round(Number(value) || 0)
  if (n <= 0) return 0
  return Math.min(MAX_START_SECONDS, n)
}

// An entry is `{ id, start }`. A bare id is still accepted so that a running
// order saved before start times existed still plays.
const asEntry = (entry) => {
  if (typeof entry === 'string') return { id: entry, start: 0 }
  if (entry && typeof entry === 'object') return { id: entry.id, start: cleanStart(entry.start) }
  return null
}

// Keep only tracks this build knows, in the order given, without duplicates.
export function cleanPlaylist(list) {
  if (!Array.isArray(list)) return []
  const seen = new Set()
  const out = []
  for (const raw of list) {
    const entry = asEntry(raw)
    if (!entry || !isTrackId(entry.id) || seen.has(entry.id)) continue
    seen.add(entry.id)
    out.push(entry)
  }
  return out
}

// mm:ss, for showing a start time back to the player.
export function formatSeconds(total) {
  const s = Math.max(0, Math.round(total))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export const cleanRotate = (value) => {
  const n = Math.round(Number(value) || 0)
  if (n <= 0) return 0
  return Math.min(MAX_ROTATE_SECONDS, Math.max(MIN_ROTATE_SECONDS, n))
}
