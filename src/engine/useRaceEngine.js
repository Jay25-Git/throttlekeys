import { useCallback, useEffect, useRef, useState } from 'react'
import { getDifficulty, levelToStumbleRate } from '../data/difficulty.js'
import { botRate, botRateRange, getMode, rateOf } from '../data/modes.js'
import { buildPassage, pickSentence } from '../data/textBank.js'
import { laneAccent } from '../data/botNames.js'
import { makeRng, unseeded } from '../data/rng.js'
import { DEFAULT_CAR, assignBotCars, isCarId, paintHex } from '../three/carKit.js'
import { timeOrDefault } from '../three/env.js'
import { cleanPlaylist, cleanRotate } from '../data/music.js'
import { createBots, paceMultiplier } from './bots.js'
import { computeClickStats, computeStats } from './stats.js'
import { boosterAt, rampAt, rampLaunch, rampSurfaceHeight } from '../three/track.js'
import {
  BOOST_PAD_MULTIPLIER,
  METERS_PER_CHAR,
  MIN_RAMP_SPEED,
  NITRO,
  NITRO_BOOST_MPS,
  NITRO_DURATION_MS,
  NITRO_JUMP_FACTOR,
  NITRO_MAX_USES,
  REVERSE_SPEED,
  SPRINT_WIND_MS,
  advance,
  inputRate,
  mpsToKmh,
  pruneHistory,
  rateToMps,
  syncedTarget,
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
  // Pausing is a solo thing. Nine other people cannot be asked to wait while
  // somebody reads the graphics settings, so online races never stop.
  const [paused, setPaused] = useState(false)
  const [config, setConfig] = useState(null)
  const [target, setTarget] = useState('')
  const [typed, setTyped] = useState('')
  const [countdown, setCountdown] = useState(null)
  // Only so the click surface can show a count; the race itself reads the
  // number off the state ref.
  const [clicks, setClicks] = useState(0)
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

  // One setup path for both kinds of race. Offline, everything is drawn from
  // Math.random and the player starts the race themselves. Online, `room`
  // carries the server's seeds and grid, and the start is on the server's
  // clock - but from here down the two are the same race.
  const begin = useCallback((options) => {
    const { difficultyId, botCount, botLevel, raceMeters, room = null } = options
    // Type test or click test. Everything from here down is the same race;
    // the mode only decides what the throttle is and what one press of it
    // buys in metres of road.
    const mode = getMode(options.mode)
    // The car the player picked in the garage; the grid fills out around it.
    const carId = isCarId(options.carId) ? options.carId : DEFAULT_CAR
    const timeOfDay = timeOrDefault(options.timeOfDay)
    const music = cleanPlaylist(options.music)
    const musicRotate = cleanRotate(options.musicRotate)
    // The paint picked in the garage is the player's colour everywhere: on
    // the car, on the leaderboard dot and in the standings.
    const accent = `#${paintHex(options.carPaint, carId).toString(16).padStart(6, '0')}`
    const difficulty = getDifficulty(difficultyId)
    const raceDistance = raceMeters
    const metresPerUnit = mode.metresPerUnit

    // Seeded online so every screen types the same passage and meets the same
    // bots; unseeded offline, where nobody else has to agree.
    const textRng = room ? makeRng(room.seed) : unseeded
    const botRng = room ? makeRng(room.botSeed) : unseeded
    // No passage in the click test: there is nothing to read, and building
    // one would only be thrown away.
    const opening = mode.hasText
      ? buildPassage(difficulty.pool, OPENING_CHARS, textRng)
      : { text: '', lastIndex: -1 }

    const opponents = {
      botRate: botRateRange(mode.id, botLevel),
      stumbleRate: levelToStumbleRate(botLevel),
    }
    const estimatedSeconds = raceDistance / rateToMps(botRate(mode.id, botLevel), metresPerUnit)

    const grid = room ? room.grid : null
    const botSlots = grid ? grid.filter((id) => isBotId(id)).length : botCount
    const bots = createBots(opponents, botSlots, estimatedSeconds, botRng)
    // A varied grid, drawn deterministically so an online race looks the same
    // on every screen, and kept under the triangle budget so it holds a frame
    // rate however heavy a car the player picked.
    assignBotCars(carId, bots, botRng)

    const field = grid ? grid.length : botSlots + 1
    const laneX = (i) => (i - (field - 1) / 2) * LANE_WIDTH

    const player = {
      id: room ? room.you.id : 'player',
      name: 'You',
      accent,
      carId,
      isPlayer: true,
      lane: 0,
      speed: 0,
      distance: 0,
      // Banked input: correct characters typed, or clicks made. Called
      // `chars` throughout because that is what the wire calls it.
      chars: 0,
      finishedAt: null,
      // Held while Ctrl+Shift (or a long press, in the click test) is down.
      // Typing is paused for exactly as long as this is true - see onType.
      reversing: false,
      // Set the instant a ramp is cleared at speed; cleared again once the
      // jump's own duration has played out. See applyRampGate below.
      jump: null,
      // Which ramp (if any) is currently being climbed - set once on entry,
      // cleared on launch or on backing off it. Not the same thing as
      // `jump`: this is true for the whole slow climb, `jump` only for the
      // instant the car is actually in the air.
      rampCommitted: null,
      // True only while stopped dead against a ramp too slow to climb - the
      // HUD's cue to reverse and come back at it.
      lowMomentum: false,
      // Which booster pad (if any) was just multiplied into - set on
      // crossing, cleared on leaving, so one crossing is one multiply. See
      // applyRampGate below.
      boostedPad: null,
      // When the last mistake-free, brisk-enough stretch began, and the
      // earliest time the next nitro is allowed to start - see NITRO in
      // physics.js and stepPhysics below.
      nitroCleanSince: null,
      nitroNextAt: 0,
      nitro: { active: false, until: 0 },
      // How many more times nitro can be cashed in this race - the streak
      // itself can be rebuilt without limit, but each full tank spent
      // counts against this too, on top of the ordinary reset clock.
      nitroUsesLeft: NITRO_MAX_USES,
      // Until when the booster pad's own violet-and-yellow wind replaces
      // the ordinary streaking air - set on crossing the pad below.
      sprintUntil: 0,
    }

    let others
    if (grid) {
      // The server fixed the lane order, so every screen draws the same cars
      // in the same places - including which one is on the inside line.
      const names = new Map(room.racers.map((r) => [r.id, r.name]))
      let nextBot = 0
      others = []
      grid.forEach((id, i) => {
        if (id === player.id) {
          player.lane = laneX(i)
        } else if (isBotId(id)) {
          const bot = bots[nextBot++]
          if (!bot) return
          bot.id = id
          bot.lane = laneX(i)
          bot.accent = laneAccent(i)
          others.push(bot)
        } else {
          const racer = remoteRacer(id, names.get(id) ?? 'Racer', laneX(i), laneAccent(i))
          // `??` is not enough here: the server sends an empty string for a
          // racer who announced no car, and an empty string is not nullish.
          const theirs = room.cars?.[id]
          racer.carId = isCarId(theirs) ? theirs : DEFAULT_CAR
          others.push(racer)
        }
      })
    } else {
      // Offline the player sits near the middle of the grid, so the chase
      // camera has traffic on both sides.
      const playerLane = Math.floor((field - 1) / 2)
      player.lane = laneX(playerLane)
      let cursor = 0
      bots.forEach((bot) => {
        if (cursor === playerLane) cursor++
        bot.lane = laneX(cursor)
        bot.speed = 0
        bot.distance = 0
        cursor++
      })
      others = bots
    }

    st.current = {
      mode,
      // What one unit of input is worth. Five metres a character, seven a
      // click; everything downstream multiplies by this and asks no further
      // questions.
      metresPerUnit,
      difficulty,
      botLevel,
      target: opening.text,
      lastSentence: opening.lastIndex,
      textRng,
      raceDistance,
      bots: others,
      player,
      room,
      // The instant the lights went out, in two clocks: the local one drives
      // the physics, the server one is what every reported time is measured
      // against.
      goAt: null,
      // Set while an offline race is stopped; see pause() below.
      pausedAt: null,
      // Everything the player is scored on is measured from the server's GO;
      // this is the gap between that and the moment racing actually began
      // here. Zero offline, and almost always zero online.
      lateMs: 0,
      serverGoAt: room ? room.goAt : null,
      firstInputAt: null,
      lastInputAt: null,
      // Every click, for the pace chart. Empty in the type test, which has
      // the keystroke log instead.
      clicks: [],
      lastFrameAt: null,
      lastSampleAt: 0,
      lastHudAt: 0,
      topSpeed: 0,
      // Smoothed frame rate for the HUD. A raw per-frame number flickers
      // too much to read, so it eases towards the truth.
      fps: 0,
      keystrokes: [],
      samples: [],
      progress: [{ t: 0, chars: 0 }],
      rateHistory: [{ t: 0, chars: 0 }],
    }

    clearTimers()
    setConfig({
      mode: mode.id,
      difficultyId,
      botCount: botSlots,
      botLevel,
      raceMeters,
      carId,
      timeOfDay,
      music,
      musicRotate,
      // Whether anybody else is waiting on this race, which decides whether
      // it can be stopped.
      online: !!room,
    })
    setTarget(opening.text)
    setTyped('')
    setClicks(0)
    setResults(null)
    setHud(readHud(st.current, performance.now()))
    setCountdown(null)
    setLoad({ progress: 0, label: 'Building the track' })
    loadStartedAt.current = performance.now()
    // Hold here until the 3D view reports the track is built. Building the
    // scene blocks the main thread, and starting the lights before that would
    // burn most of the countdown on a frozen frame.
    setPhase('loading')
  }, [])

  const start = useCallback((cfg) => begin(cfg), [begin])

  const startOnline = useCallback(
    (room) =>
      begin({
        // The host picked the test, same as the weather.
        mode: room.config.mode,
        difficultyId: room.config.difficultyId,
        botLevel: room.config.botLevel,
        raceMeters: room.config.raceMeters,
        botCount: 0,
        carId: room.carId,
        carPaint: room.carPaint,
        // The host decides what time of day the room races at.
        timeOfDay: room.config.timeOfDay,
        // Each player's own, not the room's.
        music: room.music,
        musicRotate: room.musicRotate,
        room,
      }),
    [begin],
  )

  // Called by the 3D view as the track is assembled.
  const reportProgress = useCallback((progress, label) => {
    setLoad({ progress, label })
  }, [])

  // The lights, on the server's clock. Ticks rather than a fixed schedule,
  // because the track may have taken most of the countdown to build.
  const runServerCountdown = useCallback(() => {
    const s = st.current
    if (!s?.room) return
    setPhase('countdown')

    const tick = () => {
      const current = st.current
      if (!current?.room) return
      const left = current.serverGoAt - current.room.net.now()
      if (left > 0) {
        setCountdown(Math.min(3, Math.ceil(left / 1000)))
        timers.current.push(setTimeout(tick, Math.min(250, left)))
        return
      }
      // Late to our own start - a slow track build, or a backgrounded tab.
      // The local clock still starts now, because the bots' warm-up and mood
      // are read off it and winding it back would have them leave the line at
      // full pace. The lateness is carried separately and added to finishing
      // times, so the race is scored from the server's GO without the field
      // being handed free speed.
      current.goAt = performance.now()
      current.lateMs = -left
      current.lastFrameAt = current.goAt
      setCountdown('GO')
      setPhase('racing')
      timers.current.push(setTimeout(() => setCountdown(null), 600))
    }
    tick()
  }, [])

  // Called by the 3D view once everything is on screen.
  const onSceneReady = useCallback(() => {
    if (!st.current) return
    setLoad({ progress: 1, label: 'Ready' })
    if (st.current.room) {
      runServerCountdown()
      return
    }
    // Offline the player sits on the grid and starts the race themselves.
    const held = performance.now() - loadStartedAt.current
    const wait = Math.max(0, MIN_LOADING_MS - held)
    timers.current.push(
      setTimeout(() => {
        if (st.current) setPhase('ready')
      }, wait),
    )
  }, [runServerCountdown])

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
    setClicks(0)
    setResults(null)
    setCountdown(null)
    setHud(null)
  }, [])

  const finish = useCallback(() => {
    const s = st.current
    if (!s || s.player.finishedAt == null) return
    const elapsedMs = Math.max(
      s.firstInputAt == null ? 0 : s.lastInputAt - s.firstInputAt,
      1,
    )
    setResults({
      mode: s.mode,
      difficulty: s.difficulty,
      standings: buildStandings(s),
      online: !!s.room,
      topSpeedKmh: Math.round(mpsToKmh(s.topSpeed)),
      stats: s.mode.hasText
        ? computeStats({
            keystrokes: s.keystrokes,
            samples: s.samples,
            target: s.target,
            elapsedMs,
          })
        : computeClickStats({ clicks: s.clicks, samples: s.samples, elapsedMs }),
      raceMs: s.player.finishedAt,
    })
    setPhase('results')
  }, [])

  // --- Messages from the room ---------------------------------------------

  const onRemoteProgress = useCallback((id, chars, ms) => {
    const racer = st.current?.bots.find((r) => r.id === id)
    if (!racer?.isRemote) return
    // Fed into the same rate history the player's own car runs on, so a
    // remote car accelerates, coasts and rolls to a stop with exactly the
    // weight of every other car - and a dropped packet looks like a lift off
    // the throttle rather than a freeze.
    racer.rateHistory.push({ t: performance.now(), chars })
    racer.chars = chars
    racer.earned = chars * (st.current?.metresPerUnit ?? METERS_PER_CHAR)
    racer.lastReportMs = ms
  }, [])

  const onRemoteFinish = useCallback((id, ms) => {
    const s = st.current
    const racer = s?.bots.find((r) => r.id === id)
    if (!racer?.isRemote) return
    racer.finishedAt = ms
    racer.distance = s.raceDistance
  }, [])

  // The server's standings are the authority on who beat whom. They arrive
  // once everyone is in, which may be after this player's results are already
  // on screen - so they are merged in rather than waited for.
  const applyServerStandings = useCallback((standings) => {
    setResults((current) => {
      if (!current) return current
      const byId = new Map(standings.map((s) => [s.id, s]))
      const merged = current.standings.map((row) => {
        const official = byId.get(row.id)
        return official ? { ...row, finishedAt: official.ms } : row
      })
      return { ...current, standings: rerank(merged) }
    })
  }, [])

  // --- Pausing -------------------------------------------------------------
  //
  // The race is measured in wall-clock milliseconds, so stopping it is not
  // enough: every timestamp the result is built from has to be moved forward
  // by however long the pause lasted, or the time spent in the menu is time
  // the player is charged for. Keystroke times are already stored relative to
  // the first key, so moving that moves them too.

  const pause = useCallback(() => {
    const s = st.current
    if (!s || s.room || s.pausedAt != null) return
    s.pausedAt = performance.now()
    setPaused(true)
  }, [])

  const resume = useCallback(() => {
    const s = st.current
    if (!s || s.pausedAt == null) return
    const gap = performance.now() - s.pausedAt
    s.goAt += gap
    s.lastFrameAt = performance.now()
    if (s.firstInputAt != null) s.firstInputAt += gap
    if (s.lastInputAt != null) s.lastInputAt += gap
    // Typing rate is read off a window of recent history, so those stamps
    // move too or the first second back reads as a second of not typing.
    // Model bots keep no history - their pace is a function of goAt, which
    // has already moved.
    for (const history of [s.rateHistory, ...s.bots.map((b) => b.rateHistory)]) {
      for (const point of history ?? []) point.t += gap
    }
    s.pausedAt = null
    setPaused(false)
  }, [])

  // Leaving the race for any reason clears the pause with it.
  useEffect(() => {
    if (phase !== 'racing' && paused) {
      if (st.current) st.current.pausedAt = null
      setPaused(false)
    }
  }, [phase, paused])

  // --- The loop ------------------------------------------------------------

  useEffect(() => {
    if (!['loading', 'ready', 'countdown', 'racing'].includes(phase)) return
    let raf
    const tick = () => {
      const s = st.current
      if (!s) return
      const now = performance.now()

      if (phase === 'racing' && s.goAt != null && s.pausedAt == null) {
        const frameMs = now - s.lastFrameAt
        if (frameMs > 0 && frameMs < 500) {
          s.fps += (1000 / frameMs - s.fps) * (s.fps ? 0.08 : 1)
        }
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
      if (!s || s.player.finishedAt != null || s.pausedAt != null) return
      // Reversing pauses typing the same way it pauses the clock on nitro:
      // one or the other, never both from the same keystroke.
      if (s.player.reversing) return
      const next = value.slice(0, s.target.length)
      const now = performance.now()

      if (next.length > typed.length) {
        if (s.firstInputAt == null) s.firstInputAt = now
        for (let i = typed.length; i < next.length; i++) {
          const correct = next[i] === s.target[i]
          s.keystrokes.push({
            t: now - s.firstInputAt,
            index: i,
            expected: s.target[i],
            actual: next[i],
            correct,
          })
          // A single mistake anywhere in the stretch costs the whole nitro
          // streak, not just the character itself.
          if (!correct) s.player.nitroCleanSince = now
        }
        s.lastInputAt = now
      }

      s.player.chars = correctPrefixLength(next, s.target)
      s.rateHistory.push({ t: now, chars: s.player.chars })
      if (s.room && s.goAt != null) {
        s.room.net.progress(s.player.chars, s.room.net.now() - s.serverGoAt)
      }

      // Top the stream up before the caret gets near the end. Online this
      // draws from the seeded generator, so a quick typist pulls the same
      // sentences out of it as a slow one - just sooner.
      let grown = s.target
      while (grown.length - next.length < LOOKAHEAD_CHARS) {
        const { text, index } = pickSentence(s.difficulty.pool, s.lastSentence, s.textRng)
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

  // The click test's throttle. One press is one unit of road, and that is
  // the whole of it - there is nothing to get wrong, so there is no accuracy
  // and nothing to correct.
  const onClick = useCallback(() => {
    const s = st.current
    if (!s || s.mode.hasText) return
    if (s.player.finishedAt != null || s.pausedAt != null || s.goAt == null) return
    if (s.player.reversing) return

    const now = performance.now()
    if (s.firstInputAt == null) s.firstInputAt = now
    s.lastInputAt = now
    s.player.chars++
    s.clicks.push({ t: now - s.firstInputAt })
    s.rateHistory.push({ t: now, chars: s.player.chars })
    if (s.room) {
      // The gap since the previous click, not this click's own timestamp -
      // what the room's autoclicker check actually reads. `undefined` on
      // the very first click, which has no previous one to measure from.
      const n = s.clicks.length
      const gap = n >= 2 ? Math.round(s.clicks[n - 1].t - s.clicks[n - 2].t) : undefined
      s.room.net.progress(s.player.chars, s.room.net.now() - s.serverGoAt, gap)
    }
    setClicks(s.player.chars)
  }, [])

  // Ctrl+Shift held (or a long press, in the click test): back the car up to
  // get a run-up at a ramp that was too slow to climb. `active` is the held
  // state itself, not an edge - called on every keydown/keyup and on every
  // pointer down/up, so it is idempotent either way.
  const setReversing = useCallback((active) => {
    const s = st.current
    if (!s || s.player.finishedAt != null) return
    s.player.reversing = !!active
  }, [])

  return {
    phase,
    paused,
    clicks,
    onClick,
    pause,
    resume,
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
    startOnline,
    reportProgress,
    onSceneReady,
    beginCountdown,
    reset,
    onType,
    setReversing,
    onRemoteProgress,
    onRemoteFinish,
    applyServerStandings,
    replay: useCallback(() => {
      if (config) start(config)
    }, [config, start]),
  }
}

const isBotId = (id) => id.startsWith('bot:')

function remoteRacer(id, name, lane, accent) {
  return {
    id,
    name,
    accent,
    isRemote: true,
    lane,
    speed: 0,
    distance: 0,
    chars: 0,
    earned: 0,
    finishedAt: null,
    rateHistory: [{ t: 0, chars: 0 }],
    jump: null,
    nitro: { active: false },
  }
}

function stepPhysics(s, dt, now) {
  const { player } = s

  // --- Nitro: a clean, brisk streak earns three seconds of boost -----------
  //
  // "Brisk" and "how long" are each test's own numbers, not one converted
  // into the other - see NITRO in physics.js. The clock resets on a mistake,
  // on falling under pace, and on reversing, all three being "not currently
  // earning it"; the reset timer is separate from the streak timer, so a
  // streak that finishes well inside the window does not pay out again
  // before the reset has actually elapsed.
  const nitroCfg = NITRO[s.mode.hasText ? 'type' : 'click']
  if (player.nitroCleanSince == null) player.nitroCleanSince = now
  const rawRate = inputRate(s.rateHistory, now)
  const rateMps = rateToMps(rawRate, s.metresPerUnit)
  if (player.reversing || rawRate < nitroCfg.minRate) player.nitroCleanSince = now
  if (
    !player.nitro.active &&
    player.nitroUsesLeft > 0 &&
    now >= player.nitroNextAt &&
    now - player.nitroCleanSince >= nitroCfg.windowMs
  ) {
    player.nitro = { active: true, until: now + NITRO_DURATION_MS }
    player.nitroCleanSince = now
    player.nitroNextAt = now + nitroCfg.resetMs
    player.nitroUsesLeft -= 1
  } else if (player.nitro.active && now >= player.nitro.until) {
    player.nitro = { active: false, until: 0 }
  }

  // --- Player: input rate sets the target speed, the car eases toward it ---
  s.rateHistory.push({ t: now, chars: player.chars })
  pruneHistory(s.rateHistory, now)
  const earned = player.chars * s.metresPerUnit

  let targetSpeed
  if (player.reversing) {
    targetSpeed = -REVERSE_SPEED
  } else {
    targetSpeed = syncedTarget(rateMps, earned, player.distance)
    if (player.nitro.active) targetSpeed += NITRO_BOOST_MPS
  }

  // `true`: the player is the one car allowed to actually go backwards.
  player.speed = advance(player.speed, targetSpeed, dt, true)
  player.distance = Math.max(0, player.distance + player.speed * dt)
  if (player.speed > s.topSpeed) s.topSpeed = player.speed
  applyRampGate(player, s.track, now, true)

  // The race is over the instant the car touches the line - same rule as the
  // bots. Input stops there; anything still in the passage is simply track
  // you never needed.
  if (player.finishedAt == null && player.distance >= s.raceDistance) {
    player.distance = s.raceDistance
    player.finishedAt = now - s.goAt + s.lateMs
    if (s.room) s.room.net.finish(s.room.net.now() - s.serverGoAt)
  }

  // Bot pace is a function of how long THIS race has been running locally, so
  // a late start must not fast-forward them through their warm-up.
  const elapsed = (now - s.goAt) / 1000
  for (const racer of s.bots) {
    if (racer.finishedAt != null) continue

    if (racer.isRemote) {
      // Driven by reports rather than by a model, but through the same
      // physics, so the car has the same weight as everyone else's.
      pruneHistory(racer.rateHistory, now)
      const want = syncedTarget(
        rateToMps(inputRate(racer.rateHistory, now), s.metresPerUnit),
        racer.earned,
        racer.distance,
      )
      racer.speed = advance(racer.speed, want, dt)
      racer.distance = Math.min(s.raceDistance, racer.distance + racer.speed * dt)
      // A remote car cannot reverse any more than a bot can - it is simply
      // denied the jump if it is too slow when it reaches one.
      applyRampGate(racer, s.track, now, false)
      // Crossing the line is the server's call, not ours: it decides the
      // order, so the car waits on the line for the word.
      continue
    }

    // --- Bots: steady pace with their own human-ish wobble, plus a nitro
    // burst of their own. They have no accuracy to lose and no reverse to
    // reach for, so theirs is simply a clock: three boosted seconds in
    // every ten, phase-shifted per bot so the grid does not light up at
    // once. `warmup` already is a per-bot random seconds value - reused
    // here rather than drawing a fresh one.
    const want = rateToMps(racer.baseRate, s.metresPerUnit) * paceMultiplier(racer, elapsed)
    const cycle = nitroCfg.resetMs / 1000
    const phase = (elapsed + racer.warmup * 53) % cycle
    const nitroActive = phase < NITRO_DURATION_MS / 1000
    racer.nitro = { active: nitroActive }
    racer.speed = advance(racer.speed, nitroActive ? want + NITRO_BOOST_MPS : want, dt)
    racer.distance += racer.speed * dt
    applyRampGate(racer, s.track, now, false)
    if (racer.distance >= s.raceDistance) {
      racer.distance = s.raceDistance
      racer.finishedAt = now - s.goAt + s.lateMs
    }
  }
}

// The pad in front of a ramp: a multiplier on whatever speed a car is
// already doing when it crosses, fired once per approach rather than once
// per tick spent inside the pad's own short span - tracked by the pad
// object itself rather than a plain flag, the same way a climbed ramp is,
// so leaving it and coming back (a reverse-and-retry, say) arms it again.
// Never while rolling backwards through it: the pad is there to help a
// car reach the ramp, not to send a reversing one further from it.
function applyBooster(racer, ramps, now) {
  const pad = boosterAt(ramps, racer.distance)
  if (!pad) {
    racer.boostedPad = null
    return
  }
  if (pad !== racer.boostedPad && racer.speed > 0) {
    racer.speed *= BOOST_PAD_MULTIPLIER
    racer.boostedPad = pad
    // A different wind for exactly as long as this lasts, not the
    // ordinary streaking air - see RaceScene, which reads this back.
    racer.sprintUntil = now + SPRINT_WIND_MS
  }
}

// A car is still a car's width short of the top of the ramp when this
// fires, not already past it - the point is to launch before the surface
// it was following runs out, not after.
const RAMP_LAUNCH_TRIGGER = 0.5

// Shared by the player, the bots and the remote racers.
//
// A ramp is two separate questions, not one: can this car climb it at all
// (asked once, the instant it is reached, and only the player can fail it
// and try again), and has it now reached the far edge still on the
// surface it has been riding since (asked every tick after that, for
// everyone, since nothing here has anything to gain by denying a slow bot
// its jump rather than just giving it a small one).
//
// Getting those confused - launching the instant a ramp is reached, speed
// allowing - is what had a car snap from the ground straight to the
// height of the far edge: it never actually rode the slope in between,
// because there was no "in between" in the code, only "entered" and
// "launched" with nothing in it. Climbing itself needs nothing added here
// at all - rampSurfaceHeight already puts the car at the right height for
// wherever it is on the ramp, every frame, for exactly as long as this
// function leaves `racer.jump` alone.
function applyRampGate(racer, track, now, canReverse) {
  if (racer.jump && now - racer.jump.t0 >= racer.jump.launch.duration * 1000) racer.jump = null
  if (racer.jump) return // airborne - let the jump play out untouched

  const ramps = track?.ramps
  if (!ramps?.length) return

  applyBooster(racer, ramps, now)

  // Already climbing one: tracked by the ramp object itself, not re-derived
  // from distance each tick - at speed, a single frame's travel can carry
  // distance past the ramp's own `end`, and from that tick on rampAt can no
  // longer see it. Checked against the remembered ramp instead, so the
  // frame that matters most - the one where the edge is actually reached -
  // is never the one that gets missed.
  if (racer.rampCommitted) {
    const ramp = racer.rampCommitted
    if (racer.distance >= ramp.end - RAMP_LAUNCH_TRIGGER) {
      const launchSpeed = racer.nitro?.active ? racer.speed * NITRO_JUMP_FACTOR : racer.speed
      // Wherever it actually is counts as the launch height, clamped inside
      // the ramp's own span - not always the full peak - so a launch fired
      // a touch early, or a tick that overshot the edge, both pick up the
      // jump from exactly the height the climb had already reached instead
      // of snapping to one.
      const at = Math.min(racer.distance, ramp.end - 0.001)
      const startHeight = rampSurfaceHeight(ramps, Math.max(ramp.start, at))
      racer.jump = { ramp, t0: now, launch: rampLaunch(Math.max(launchSpeed, 1), startHeight) }
      racer.rampCommitted = null
    }
    return
  }

  // Not on one yet: has a new ramp just been reached? Asked once, the
  // instant it has - below the line, only the player can back up and come
  // again; a bot or a remote car simply climbs regardless, since neither
  // has any way to retry a ramp it stopped at.
  const ramp = rampAt(ramps, racer.distance)
  if (!ramp) return

  if (racer.speed < MIN_RAMP_SPEED && canReverse) {
    racer.distance = ramp.start
    racer.lowMomentum = true
    return // re-asked next tick, pinned at the base until speed is back
  }
  racer.rampCommitted = ramp
  racer.lowMomentum = false
}

function sampleAndHud(s, now, setHud) {
  if (s.firstInputAt != null) {
    const since = now - s.firstInputAt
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
  // Charted in the mode's own unit: words a minute when typing, clicks a
  // second when clicking.
  s.samples.push({
    t,
    rate: rateOf(s.mode.id, dChars, dt),
    cumRate: rateOf(s.mode.id, s.player.chars, t),
  })
}

function readHud(s, now) {
  const { player } = s
  const total = s.keystrokes.length
  const correct = s.keystrokes.filter((k) => k.correct).length
  const elapsedMs = s.firstInputAt ? now - s.firstInputAt : 0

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
    fps: Math.round(s.fps),
    kmh: Math.round(mpsToKmh(player.speed)),
    mode: s.mode.id,
    // The headline number, in whichever unit this mode counts in - the
    // pace right now, the same one-second window nitro itself reads,
    // not the race's lifetime average. Averaged over the whole race so
    // far, one early click landing a few milliseconds after the line
    // could read back as something like 60 cps - true of the maths, not
    // of anything the player actually did - and it stayed slow to catch
    // up with a real change in pace for the rest of the race. This is
    // also the one number that should agree with whether the nitro bar
    // is filling, since it is reading the same thing nitro is.
    rate: rateOf(s.mode.id, inputRate(s.rateHistory, now), 1000),
    rateLabel: s.mode.rate,
    units: player.chars,
    unitLabel: s.mode.unit,
    accuracy: total ? Math.round((correct / total) * 100) : 100,
    elapsedMs,
    progress: Math.min(1, player.distance / s.raceDistance),
    place: board.findIndex((r) => r.isPlayer) + 1,
    fieldSize: s.bots.length + 1,
    stalled: player.speed < 1 && elapsedMs > 0,
    reversing: player.reversing,
    lowMomentum: player.lowMomentum && !player.reversing,
    nitro: player.nitro.active,
    // How full the nitro tank is building towards the next charge - 0
    // once a charge is actually running (the tank badge covers that) or
    // once there are none left to earn, so the bar only ever means "on
    // the way to the next one".
    nitroCharge:
      player.nitro.active || player.nitroUsesLeft <= 0
        ? 0
        : Math.min(
            1,
            Math.max(0, (now - player.nitroCleanSince) / NITRO[s.mode.hasText ? 'type' : 'click'].windowMs),
          ),
    nitroUsesLeft: player.nitroUsesLeft,
    jumping: !!player.jump,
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
    // A bot's advertised pace, in the mode's unit, for the standings line.
    pace: r.targetRate != null ? rateOf(s.mode.id, r.targetRate, 1000) : null,
    paceLabel: s.mode.rate,
    place: i + 1,
    progress: Math.min(1, r.distance / s.raceDistance),
    gapMs: r.finishedAt != null && winnerTime != null ? r.finishedAt - winnerTime : null,
  }))
}

// Re-sort and re-number after the server's times land on an existing board.
function rerank(rows) {
  const ordered = rows.slice().sort((a, b) => {
    if (a.finishedAt != null && b.finishedAt != null) return a.finishedAt - b.finishedAt
    if (a.finishedAt != null) return -1
    if (b.finishedAt != null) return 1
    return b.progress - a.progress
  })
  const winnerTime = ordered[0]?.finishedAt
  return ordered.map((r, i) => ({
    ...r,
    place: i + 1,
    gapMs: r.finishedAt != null && winnerTime != null ? r.finishedAt - winnerTime : null,
  }))
}
