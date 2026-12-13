import { useCallback, useEffect, useRef, useState } from 'react'
import { getDifficulty, levelToStumbleRate, levelToWpm, levelToWpmRange } from '../data/difficulty.js'
import { buildPassage, pickSentence } from '../data/textBank.js'
import { PLAYER_ACCENT } from '../data/botNames.js'
import { createBots, paceMultiplier } from './bots.js'
import { computeStats } from './stats.js'
import {
  METERS_PER_CHAR,
  advance,
  charsPerSecToMps,
  mpsToKmh,
  pruneHistory,
  syncedTarget,
  typingRate,
  wpmToMps,
} from './physics.js'

const SAMPLE_INTERVAL_MS = 250
const ROLLING_WINDOW_MS = 2000
const HUD_INTERVAL_MS = 100
// A tab switch can hand us a multi-second delta. Clamping keeps the field from
// teleporting down the track while the player was away.
const MAX_FRAME_DELTA_MS = 100
// On a quick machine with a small grid the track builds in well under a tenth
// of a second. The work is real, but flashing the bar up and away again is
// just noise, so hold it long enough to actually be read.
const MIN_LOADING_MS = 800

// The passage is a stream, not a block. Open with enough to fill the panel,
// then keep at least this much unread text in front of the caret so the words
// never run out before the finish line does.
const OPENING_CHARS = 150
const LOOKAHEAD_CHARS = 110

export const LANE_WIDTH = 3.3

// Length of the longest prefix of `typed` that matches `target` exactly.
// This - not raw keystroke count - is what you bank as track, so a wrong
// character stops you earning road until you correct it.
export function correctPrefixLength(typed, target) {
  let i = 0
  while (i < typed.length && typed[i] === target[i]) i++
  return i
}

export function useRaceEngine() {
  const [phase, setPhase] = useState('menu')
  const [config, setConfig] = useState(null)
  const [target, setTarget] = useState('')
  const [typed, setTyped] = useState('')
  const [countdown, setCountdown] = useState(null)
  const [results, setResults] = useState(null)
  const [hud, setHud] = useState(null)
  const [load, setLoad] = useState({ progress: 0, label: '' })

  const st = useRef(null)
  const timers = useRef([])
  const loadStartedAt = useRef(0)
  // The 3D view registers a draw function here; the race loop calls it with
  // fresh state every frame so there is only ever one animation loop.
  const renderer = useRef(null)

  const clearTimers = () => {
    timers.current.forEach(clearTimeout)
    timers.current = []
  }

  const start = useCallback(({ difficultyId, botCount, botLevel, raceMeters }) => {
    const difficulty = getDifficulty(difficultyId)
    // Distance is fixed up front by the length slider; the text simply keeps
    // coming until the car crosses the line.
    const raceDistance = raceMeters
    const opening = buildPassage(difficulty.pool, OPENING_CHARS)

    // Opponent speed comes from the 1-100 dial, not from the text tier.
    const opponents = {
      botWpm: levelToWpmRange(botLevel),
      stumbleRate: levelToStumbleRate(botLevel),
    }
    const estimatedSeconds = raceDistance / wpmToMps(levelToWpm(botLevel))
    const bots = createBots(opponents, botCount, estimatedSeconds)
    const field = botCount + 1
    // Put the player near the middle of the grid so the chase camera has
    // traffic on both sides.
    const playerLane = Math.floor((field - 1) / 2)
    const laneX = (i) => (i - (field - 1) / 2) * LANE_WIDTH

    let cursor = 0
    bots.forEach((bot) => {
      if (cursor === playerLane) cursor++
      bot.lane = laneX(cursor)
      bot.speed = 0
      bot.distance = 0
      cursor++
    })

    st.current = {
      difficulty,
      botLevel,
      target: opening.text,
      lastSentence: opening.lastIndex,
      raceDistance,
      bots,
      player: {
        id: 'player',
        name: 'You',
        accent: PLAYER_ACCENT,
        isPlayer: true,
        lane: laneX(playerLane),
        speed: 0,
        distance: 0,
        chars: 0,
        finishedAt: null,
      },
      goAt: null,
      firstKeyAt: null,
      lastKeyAt: null,
      lastFrameAt: null,
      lastSampleAt: 0,
      lastHudAt: 0,
      topSpeed: 0,
      keystrokes: [],
      samples: [],
      progress: [{ t: 0, chars: 0 }],
      rateHistory: [{ t: 0, chars: 0 }],
    }

    clearTimers()
    setConfig({ difficultyId, botCount, botLevel, raceMeters })
    setTarget(opening.text)
    setTyped('')
    setResults(null)
    setHud(emptyHud(field))
    setCountdown(null)
    setLoad({ progress: 0, label: 'Building the track' })
    loadStartedAt.current = performance.now()
    // Hold here until the 3D view reports the track is built. Building the
    // scene blocks the main thread, and starting the lights before that would
    // burn most of the countdown on a frozen frame.
    setPhase('loading')
  }, [])

  // Called by the 3D view as the track is assembled.
  const reportProgress = useCallback((progress, label) => {
    setLoad({ progress, label })
  }, [])

  // Called by the 3D view once everything is on screen. The player now sits on
  // the grid and starts the race themselves.
  const onSceneReady = useCallback(() => {
    if (!st.current) return
    setLoad({ progress: 1, label: 'Ready' })
    const held = performance.now() - loadStartedAt.current
    const wait = Math.max(0, MIN_LOADING_MS - held)
    timers.current.push(
      setTimeout(() => {
        if (st.current) setPhase('ready')
      }, wait),
    )
  }, [])

  const beginCountdown = useCallback(() => {
    if (!st.current) return
    setCountdown(3)
    setPhase('countdown')
    clearTimers()
    timers.current.push(setTimeout(() => setCountdown(2), 1000))
    timers.current.push(setTimeout(() => setCountdown(1), 2000))
    timers.current.push(setTimeout(() => setCountdown('GO'), 3000))
    timers.current.push(
      setTimeout(() => {
        if (!st.current) return
        const now = performance.now()
        st.current.goAt = now
        st.current.lastFrameAt = now
        setCountdown(null)
        setPhase('racing')
      }, 3600),
    )
  }, [])

  const reset = useCallback(() => {
    clearTimers()
    st.current = null
    setPhase('menu')
    setTyped('')
    setResults(null)
    setCountdown(null)
    setHud(null)
  }, [])

  const finish = useCallback(() => {
    const s = st.current
    if (!s || s.player.finishedAt == null) return
    const elapsedMs = s.firstKeyAt == null ? 0 : s.lastKeyAt - s.firstKeyAt
    setResults({
      difficulty: s.difficulty,
      standings: buildStandings(s),
      topSpeedKmh: Math.round(mpsToKmh(s.topSpeed)),
      stats: computeStats({
        keystrokes: s.keystrokes,
        samples: s.samples,
        target: s.target,
        elapsedMs: Math.max(elapsedMs, 1),
      }),
      raceMs: s.player.finishedAt,
    })
    setPhase('results')
  }, [])

  // One loop drives physics, the 3D view, and the HUD.
  useEffect(() => {
    if (!['loading', 'ready', 'countdown', 'racing'].includes(phase)) return
    let raf
    const tick = () => {
      const s = st.current
      if (!s) return
      const now = performance.now()

      if (phase === 'racing' && s.goAt != null) {
        const dt = Math.min(now - s.lastFrameAt, MAX_FRAME_DELTA_MS) / 1000
        s.lastFrameAt = now
        stepPhysics(s, dt, now)
        sampleAndHud(s, now, setHud)
      }

      renderer.current?.(s, phase)

      if (s.player.finishedAt != null) {
        finish()
        return
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [phase, finish])

  useEffect(() => clearTimers, [])

  const onType = useCallback(
    (value) => {
      const s = st.current
      if (!s || s.player.finishedAt != null) return
      const next = value.slice(0, s.target.length)
      const now = performance.now()

      if (next.length > typed.length) {
        if (s.firstKeyAt == null) s.firstKeyAt = now
        for (let i = typed.length; i < next.length; i++) {
          s.keystrokes.push({
            t: now - s.firstKeyAt,
            index: i,
            expected: s.target[i],
            actual: next[i],
            correct: next[i] === s.target[i],
          })
        }
        s.lastKeyAt = now
      }

      s.player.chars = correctPrefixLength(next, s.target)
      s.rateHistory.push({ t: now, chars: s.player.chars })

      // Top the stream up before the caret gets near the end.
      let grown = s.target
      while (grown.length - next.length < LOOKAHEAD_CHARS) {
        const { text, index } = pickSentence(s.difficulty.pool, s.lastSentence)
        s.lastSentence = index
        grown += ' ' + text
      }
      if (grown !== s.target) {
        s.target = grown
        setTarget(grown)
      }

      setTyped(next)
    },
    [typed],
  )

  return {
    phase,
    config,
    target,
    typed,
    countdown,
    results,
    hud,
    load,
    stateRef: st,
    rendererRef: renderer,
    start,
    reportProgress,
    onSceneReady,
    beginCountdown,
    reset,
    onType,
    replay: useCallback(() => {
      if (config) start(config)
    }, [config, start]),
  }
}

function stepPhysics(s, dt, now) {
  const { player } = s

  // --- Player: typing rate sets the target speed, the car eases toward it ---
  s.rateHistory.push({ t: now, chars: player.chars })
  pruneHistory(s.rateHistory, now)
  const earned = player.chars * METERS_PER_CHAR
  const targetSpeed = syncedTarget(
    charsPerSecToMps(typingRate(s.rateHistory, now)),
    earned,
    player.distance,
  )

  player.speed = advance(player.speed, targetSpeed, dt)
  player.distance += player.speed * dt
  if (player.speed > s.topSpeed) s.topSpeed = player.speed

  // The race is over the instant the car touches the line - same rule as the
  // bots. Typing stops there; anything still in the passage is simply track
  // you never needed.
  if (player.finishedAt == null && player.distance >= s.raceDistance) {
    player.distance = s.raceDistance
    player.finishedAt = now - s.goAt
  }

  // --- Bots: steady pace with their own human-ish wobble ---
  const elapsed = (now - s.goAt) / 1000
  for (const bot of s.bots) {
    if (bot.finishedAt != null) continue
    const want = wpmToMps(bot.baseWpm) * paceMultiplier(bot, elapsed)
    bot.speed = advance(bot.speed, want, dt)
    bot.distance += bot.speed * dt
    if (bot.distance >= s.raceDistance) {
      bot.distance = s.raceDistance
      bot.finishedAt = now - s.goAt
    }
  }
}

function sampleAndHud(s, now, setHud) {
  if (s.firstKeyAt != null) {
    const since = now - s.firstKeyAt
    if (since - s.lastSampleAt >= SAMPLE_INTERVAL_MS) {
      s.lastSampleAt = since
      pushSample(s, since)
    }
  }
  if (now - s.lastHudAt >= HUD_INTERVAL_MS) {
    s.lastHudAt = now
    setHud(readHud(s, now))
  }
}

function pushSample(s, t) {
  s.progress.push({ t, chars: s.player.chars })
  const cutoff = t - ROLLING_WINDOW_MS
  let ref = s.progress[0]
  for (let i = s.progress.length - 1; i >= 0; i--) {
    if (s.progress[i].t <= cutoff) {
      ref = s.progress[i]
      break
    }
  }
  const dChars = s.player.chars - ref.chars
  const dt = t - ref.t
  s.samples.push({
    t,
    wpm: dt > 0 ? Math.round(dChars / 5 / (dt / 60000)) : 0,
    cumWpm: t > 0 ? Math.round(s.player.chars / 5 / (t / 60000)) : 0,
  })
}

const emptyHud = (fieldSize) => ({
  kmh: 0,
  wpm: 0,
  accuracy: 100,
  elapsedMs: 0,
  progress: 0,
  place: 1,
  fieldSize,
  board: [],
})

function readHud(s, now) {
  const { player } = s
  const total = s.keystrokes.length
  const correct = s.keystrokes.filter((k) => k.correct).length
  const elapsedMs = s.firstKeyAt ? now - s.firstKeyAt : 0

  const board = rank(s).map((r, i) => ({
    id: r.id,
    name: r.name,
    accent: r.accent,
    isPlayer: !!r.isPlayer,
    place: i + 1,
    progress: Math.min(1, r.distance / s.raceDistance),
    kmh: Math.round(mpsToKmh(r.speed)),
  }))

  return {
    kmh: Math.round(mpsToKmh(player.speed)),
    wpm: elapsedMs > 0 ? Math.round(player.chars / 5 / (elapsedMs / 60000)) : 0,
    accuracy: total ? Math.round((correct / total) * 100) : 100,
    elapsedMs,
    progress: Math.min(1, player.distance / s.raceDistance),
    place: board.findIndex((r) => r.isPlayer) + 1,
    fieldSize: s.bots.length + 1,
    stalled: player.speed < 1 && elapsedMs > 0,
    board,
  }
}

// Finished racers rank by finish time; everyone still driving ranks by how far
// down the track they have got.
function rank(s) {
  return [s.player, ...s.bots].sort((a, b) => {
    if (a.finishedAt != null && b.finishedAt != null) return a.finishedAt - b.finishedAt
    if (a.finishedAt != null) return -1
    if (b.finishedAt != null) return 1
    return b.distance - a.distance
  })
}

function buildStandings(s) {
  const ordered = rank(s)
  const winnerTime = ordered[0].finishedAt
  return ordered.map((r, i) => ({
    id: r.id,
    name: r.name,
    accent: r.accent,
    isPlayer: !!r.isPlayer,
    finishedAt: r.finishedAt,
    targetWpm: r.targetWpm != null ? Math.round(r.targetWpm) : null,
    place: i + 1,
    progress: Math.min(1, r.distance / s.raceDistance),
    gapMs: r.finishedAt != null && winnerTime != null ? r.finishedAt - winnerTime : null,
  }))
}
