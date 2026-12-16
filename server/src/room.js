import {
  CLICK_PATTERN_AUTOCORR_LIMIT,
  CLICK_PATTERN_BUFFER,
  CLICK_PATTERN_CLEAR_CV,
  CLICK_PATTERN_CV_LIMIT,
  CLICK_PATTERN_MIN_SAMPLES,
  CLICK_PATTERN_STRIKES_TO_ACT,
  CLICK_PATTERN_STRIKE_COOLDOWN_MS,
  COUNTDOWN_MS,
  C_CONFIG,
  C_FINISH,
  C_PING,
  C_PROGRESS,
  C_READY,
  CLOCK_SLACK_MS,
  DEFAULT_CONFIG,
  GRID_MAX,
  GRID_MIN,
  MAX_MESSAGE_BYTES,
  MAX_PLAUSIBLE_WPM,
  MAX_PLAYERS,
  MIN_PROGRESS_GAP_MS,
  NAME_MAX,
  PLAUSIBILITY_MIN_CHARS,
  RACE_TIMEOUT_MS,
  S_CONFIG,
  S_ERROR,
  S_FINISHED,
  S_PONG,
  S_PROGRESS,
  S_RESULTS,
  S_ROSTER,
  S_START,
  S_WELCOME,
} from './protocol.js'

// One Durable Object per race room.
//
// A room is a single piece of state that exactly one authority has to own:
// who is on the grid, which seed everyone's passage comes from, and the one
// instant the lights go out. That is what a Durable Object is - a
// single-threaded actor with a stable name - so the room needs no lock, no
// Redis and no sticky sessions.
//
// What it deliberately does NOT own is the driving. Each client runs the same
// physics it always has and reports how far it has got; the room relays those
// reports and times the start. A typing race does not need server-side
// simulation, and asking for one would cost far more than it is worth.

const freshMeta = () => ({
  // Remembered from the first joiner's URL so the room can name itself to
  // the lobby index.
  code: '',
  // 'lobby' or 'racing'. The countdown is not a third state: clients derive
  // it from goAt, so nobody's lights go out early because their socket was
  // slow.
  phase: 'lobby',
  config: { ...DEFAULT_CONFIG },
  seed: 0,
  botSeed: 0,
  goAt: 0,
  grid: [],
  finishers: [],
})

export class RaceRoom {
  constructor(ctx, env) {
    this.ctx = ctx
    this.env = env
    // Live progress is deliberately not persisted. It is replaced ten times a
    // second, and a client whose socket drops just sends the next one.
    this.live = new Map()
    // Each racer's recent click-to-click gaps, in a click-mode race, and how
    // many separate stretches of suspiciously even clicking they have run up
    // - also not persisted, for the same reason: it describes this race, not
    // this player, and starts clean every time one begins.
    this.clickPatterns = new Map()
  }

  async meta() {
    if (!this._meta) this._meta = (await this.ctx.storage.get('meta')) ?? freshMeta()
    return this._meta
  }

  commit() {
    return this.ctx.storage.put('meta', this._meta)
  }

  // --- Sockets ------------------------------------------------------------
  // Identity lives on the socket as an attachment rather than in a Map, so it
  // survives hibernation: an idle room between races costs nothing, and wakes
  // up still knowing who is sitting in it.

  sockets() {
    return this.ctx.getWebSockets()
  }

  attOf(ws) {
    try {
      return ws.deserializeAttachment()
    } catch {
      return null
    }
  }

  patch(ws, changes) {
    const current = this.attOf(ws)
    if (!current) return null
    const next = { ...current, ...changes }
    ws.serializeAttachment(next)
    return next
  }

  send(ws, msg) {
    try {
      ws.send(JSON.stringify(msg))
    } catch {
      /* the socket went away mid-send; the close handler will tidy up */
    }
  }

  broadcast(msg, exceptId = null) {
    const text = JSON.stringify(msg)
    for (const ws of this.sockets()) {
      if (exceptId && this.attOf(ws)?.id === exceptId) continue
      try {
        ws.send(text)
      } catch {
        /* same */
      }
    }
  }

  roster(sockets = this.sockets()) {
    return sockets
      .map((ws) => this.attOf(ws))
      .filter(Boolean)
      .map(({ id, name, car, ready, waiting, host }) => ({ id, name, car, ready, waiting, host }))
  }

  async broadcastRoster(sockets = this.sockets()) {
    const meta = await this.meta()
    this.broadcast({ t: S_ROSTER, racers: this.roster(sockets), phase: meta.phase })
    await this.announce(sockets)
  }

  // Tell the lobby index what this room looks like now. Fire-and-forget: a
  // failure here must never stop a race.
  async announce(sockets = this.sockets()) {
    if (!this.env?.LOBBY) return
    const meta = await this.meta()
    if (!meta.code) return
    const roster = this.roster(sockets)
    const body = {
      code: meta.code,
      players: roster.length,
      phase: meta.phase,
      host: roster.find((r) => r.host)?.name ?? '',
      mode: meta.config.mode,
      difficultyId: meta.config.difficultyId,
      raceMeters: meta.config.raceMeters,
    }
    try {
      const id = this.env.LOBBY.idFromName('global')
      await this.env.LOBBY.get(id).fetch('https://lobby/announce', {
        method: 'POST',
        body: JSON.stringify(body),
      })
    } catch {
      /* the index is a convenience, not a dependency */
    }
  }

  // --- Joining ------------------------------------------------------------

  async fetch(request) {
    const url = new URL(request.url)

    // Used by the Worker to find a room code nobody is sitting in.
    if (url.pathname === '/probe') {
      return Response.json({ players: this.sockets().length })
    }

    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('expected a websocket upgrade', { status: 426 })
    }

    const existing = this.sockets()
    if (existing.length >= MAX_PLAYERS) {
      return new Response('room full', { status: 409 })
    }

    const meta = await this.meta()
    // The room learns its own code from the first person through the door.
    const code = url.searchParams.get('code') ?? ''
    if (code && meta.code !== code) {
      meta.code = code
      await this.commit()
    }
    const pair = new WebSocketPair()
    const client = pair[0]
    const server = pair[1]
    this.ctx.acceptWebSocket(server)

    const me = {
      id: crypto.randomUUID().slice(0, 8),
      name: cleanName(url.searchParams.get('name'), this.roster(existing)),
      car: cleanCar(url.searchParams.get('car')),
      ready: false,
      // Arriving mid-race means watching this one out from the lobby rather
      // than being dropped onto a track everyone else is halfway down.
      waiting: meta.phase === 'racing',
      host: existing.length === 0,
      // Kept only to hand to the ban list if this connection turns out to be
      // an autoclicker - never broadcast, since roster() only ever echoes
      // the named fields it explicitly picks out.
      ip: request.headers.get('CF-Connecting-IP') ?? '',
    }
    server.serializeAttachment(me)

    this.send(server, {
      t: S_WELCOME,
      you: me,
      room: {
        code: url.searchParams.get('code') ?? '',
        phase: meta.phase,
        config: meta.config,
        racers: this.roster(),
      },
    })
    await this.broadcastRoster()

    return new Response(null, { status: 101, webSocket: client })
  }

  // --- Messages -----------------------------------------------------------

  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > MAX_MESSAGE_BYTES) return
    let msg
    try {
      msg = JSON.parse(raw)
    } catch {
      return
    }
    const me = this.attOf(ws)
    if (!me) return

    switch (msg.t) {
      // Answered with the server's own clock so the client can work out its
      // offset and hit goAt at the same instant as everyone else.
      case C_PING:
        return this.send(ws, { t: S_PONG, c: msg.c, now: Date.now() })
      case C_READY:
        return this.onReady(ws, !!msg.ready)
      case C_CONFIG:
        return this.onConfig(ws, me, msg)
      case C_PROGRESS:
        return this.onProgress(ws, me, msg)
      case C_FINISH:
        return this.onFinish(ws, me, msg)
    }
  }

  async onReady(ws, ready) {
    const meta = await this.meta()
    const me = this.attOf(ws)
    if (!me || me.waiting || meta.phase !== 'lobby') return
    this.patch(ws, { ready })
    await this.broadcastRoster()
    await this.maybeStart()
  }

  async onConfig(ws, me, msg) {
    const meta = await this.meta()
    if (!me.host || meta.phase !== 'lobby') return
    meta.config = sanitiseConfig(msg, meta.config)
    await this.commit()
    this.broadcast({ t: S_CONFIG, config: meta.config })
  }

  async onProgress(ws, me, msg) {
    const meta = await this.meta()
    if (meta.phase !== 'racing' || me.waiting) return

    const chars = Math.max(0, Math.floor(Number(msg.c) || 0))
    const ms = Math.max(0, Math.floor(Number(msg.m) || 0))
    const now = Date.now()
    const prev = this.live.get(me.id)

    // Three cheap checks, in order of how often they fire: too chatty, going
    // backwards, going impossibly fast.
    if (prev && now - prev.at < MIN_PROGRESS_GAP_MS) return
    if (prev && (chars < prev.chars || ms < prev.ms)) return
    if (!plausible(chars, ms) || !onTheClock(ms, meta.goAt, now)) {
      return this.send(ws, { t: S_ERROR, msg: 'progress rejected' })
    }

    this.live.set(me.id, { chars, ms, at: now })

    // Click-pattern detection is click mode only - a typing test is not what
    // "autoclicker" means - and only ever runs here online: offline, there is
    // no room to report into and nothing to check.
    if (meta.config.mode === 'click') {
      const flagged = await this.trackClickPattern(ws, me, msg.k)
      if (flagged) return
    }

    this.broadcast({ t: S_PROGRESS, i: me.id, c: chars, m: ms }, me.id)
  }

  // A speed cap catches someone absurdly fast; it says nothing about a
  // patient autoclicker running at an entirely ordinary rate. What gives
  // that away is not how fast it clicks but how evenly - see CLICK_PATTERN_*
  // in protocol.js. Returns true once this racer has just been removed for
  // it, so onProgress knows not to relay the message that got them caught.
  async trackClickPattern(ws, me, rawDeltas) {
    const deltas = sanitiseDeltas(rawDeltas)
    if (!deltas.length) return false

    let state = this.clickPatterns.get(me.id)
    if (!state) {
      state = { deltas: [], strikes: 0, lastStrikeAt: 0 }
      this.clickPatterns.set(me.id, state)
    }
    state.deltas.push(...deltas)
    if (state.deltas.length > CLICK_PATTERN_BUFFER) {
      state.deltas.splice(0, state.deltas.length - CLICK_PATTERN_BUFFER)
    }
    if (state.deltas.length < CLICK_PATTERN_MIN_SAMPLES) return false

    const stats = clickStats(state.deltas)
    if (!stats) return false

    const now = Date.now()
    if (stats.cv < CLICK_PATTERN_CV_LIMIT && Math.abs(stats.autocorr) < CLICK_PATTERN_AUTOCORR_LIMIT) {
      // Spaced out rather than counted on every message: without this, one
      // bad stretch of clicks would rack up three strikes in the time it
      // takes to send three reports of essentially the same data.
      if (now - state.lastStrikeAt >= CLICK_PATTERN_STRIKE_COOLDOWN_MS) {
        state.strikes++
        state.lastStrikeAt = now
      }
    } else if (stats.cv > CLICK_PATTERN_CLEAR_CV) {
      state.strikes = 0
    }

    if (state.strikes < CLICK_PATTERN_STRIKES_TO_ACT) return false

    await this.disqualifyForAutoClicking(ws, me)
    return true
  }

  async disqualifyForAutoClicking(ws, me) {
    this.clickPatterns.delete(me.id)
    this.send(ws, {
      t: S_ERROR,
      msg: 'Removed: your clicks matched an automated pattern, not a human hand.',
    })
    if (me.ip) await this.banIp(me.ip)
    await this.onGone(ws)
  }

  // Best effort, the same as announce() to the lobby index: a ban that
  // fails to write is not worse than letting a confirmed autoclicker keep
  // racing, but it is also not worth failing the removal over.
  async banIp(ip) {
    if (!this.env?.BANLIST) return
    try {
      const id = this.env.BANLIST.idFromName('global')
      await this.env.BANLIST.get(id).fetch('https://banlist/ban', {
        method: 'POST',
        body: JSON.stringify({ ip }),
      })
    } catch {
      /* see above */
    }
  }

  async onFinish(ws, me, msg) {
    const meta = await this.meta()
    if (meta.phase !== 'racing' || me.waiting) return
    if (meta.finishers.some((f) => f.id === me.id)) return

    const ms = Math.max(1, Math.floor(Number(msg.m) || 0))
    const chars = this.live.get(me.id)?.chars ?? 0
    // The finish has to square with the progress already reported, otherwise
    // a racer could crawl the whole race and then claim a ten-second time.
    if (!plausible(chars, ms) || !onTheClock(ms, meta.goAt, Date.now())) {
      return this.send(ws, { t: S_ERROR, msg: 'finish rejected' })
    }

    const place = meta.finishers.length + 1
    meta.finishers.push({ id: me.id, name: me.name, ms, chars, place })
    await this.commit()
    this.broadcast({ t: S_FINISHED, i: me.id, m: ms, place })

    const driving = this.roster().filter((p) => !p.waiting)
    if (driving.every((p) => meta.finishers.some((f) => f.id === p.id))) {
      await this.endRace()
    }
  }

  // --- Race lifecycle -----------------------------------------------------

  async maybeStart() {
    const meta = await this.meta()
    if (meta.phase !== 'lobby') return
    const driving = this.roster().filter((p) => !p.waiting)
    if (!driving.length || !driving.every((p) => p.ready)) return

    meta.seed = randomSeed()
    meta.botSeed = randomSeed()
    meta.goAt = Date.now() + COUNTDOWN_MS
    meta.phase = 'racing'
    meta.finishers = []

    // The grid is settled here, once, so every client draws the same cars in
    // the same lanes. Bots fill whatever the humans have not taken.
    const botCount = Math.max(0, clamp(meta.config.gridSize, GRID_MIN, GRID_MAX) - driving.length)
    const bots = Array.from({ length: botCount }, (_, i) => `bot:${i}`)
    meta.grid = shuffle([...driving.map((p) => p.id), ...bots], meta.seed)

    await this.commit()
    this.live.clear()
    this.clickPatterns.clear()
    // A race nobody finishes still has to end.
    await this.ctx.storage.setAlarm(meta.goAt + RACE_TIMEOUT_MS)

    await this.announce()
    this.broadcast({
      t: S_START,
      seed: meta.seed,
      botSeed: meta.botSeed,
      goAt: meta.goAt,
      grid: meta.grid,
      config: meta.config,
    })
  }

  async endRace() {
    const meta = await this.meta()
    const standings = meta.finishers.slice()

    // Anyone still driving when the race closes is ranked behind the
    // finishers, by how much of the passage they banked.
    this.roster()
      .filter((p) => !p.waiting && !standings.some((s) => s.id === p.id))
      .map((p) => ({ id: p.id, name: p.name, ms: null, chars: this.live.get(p.id)?.chars ?? 0 }))
      .sort((a, b) => b.chars - a.chars)
      .forEach((p, i) => standings.push({ ...p, place: meta.finishers.length + i + 1 }))

    this.broadcast({ t: S_RESULTS, standings })

    meta.phase = 'lobby'
    meta.finishers = []
    meta.goAt = 0
    meta.grid = []
    await this.commit()
    this.live.clear()
    this.clickPatterns.clear()
    await this.ctx.storage.deleteAlarm()

    // Everyone is un-readied for the next one, and whoever was waiting out
    // the last race joins the grid.
    for (const ws of this.sockets()) this.patch(ws, { ready: false, waiting: false })
    await this.broadcastRoster()
  }

  async alarm() {
    const meta = await this.meta()
    if (meta.phase === 'racing') await this.endRace()
  }

  // --- Leaving ------------------------------------------------------------

  async webSocketClose(ws) {
    await this.onGone(ws)
  }

  async webSocketError(ws) {
    await this.onGone(ws)
  }

  async onGone(ws) {
    const me = this.attOf(ws)
    try {
      ws.close(1000, 'bye')
    } catch {
      /* already gone */
    }
    if (!me) return
    this.live.delete(me.id)
    this.clickPatterns.delete(me.id)

    // A closing socket can still show up in getWebSockets(), so the room is
    // read as whoever is left rather than whoever is listed.
    const remaining = this.sockets().filter((s) => s !== ws)
    if (me.host && remaining.length) this.patch(remaining[0], { host: true })

    const meta = await this.meta()
    if (meta.phase === 'racing') {
      const driving = this.roster(remaining).filter((p) => !p.waiting)
      const allDone = driving.every((p) => meta.finishers.some((f) => f.id === p.id))
      if (!driving.length || allDone) {
        await this.endRace()
        return
      }
    }
    await this.broadcastRoster(remaining)
  }
}

// --- Helpers --------------------------------------------------------------

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(v) || lo)))

// A client reports a handful of its own recent click-to-click gaps per
// message, not a whole log - bounded and range-checked the same as anything
// else a socket hands over, since this is still just a number from the wire.
const MAX_DELTAS_PER_MESSAGE = 10
function sanitiseDeltas(raw) {
  if (!Array.isArray(raw)) return []
  return raw
    .slice(0, MAX_DELTAS_PER_MESSAGE)
    .map(Number)
    .filter((n) => Number.isFinite(n) && n > 5 && n < 10000)
}

// Coefficient of variation and lag-1 autocorrelation of a run of click gaps.
// Low CV says the gaps are all nearly the same length; autocorrelation near
// zero says each one was drawn independently of the last, with no drift or
// rhythm carrying over - together, a pattern a timer produces and a hand
// essentially never does by accident.
function clickStats(deltas) {
  const n = deltas.length
  const mean = deltas.reduce((a, b) => a + b, 0) / n
  if (mean <= 0) return null
  const variance = deltas.reduce((a, b) => a + (b - mean) ** 2, 0) / n
  const cv = Math.sqrt(variance) / mean
  let cov = 0
  for (let i = 0; i < n - 1; i++) cov += (deltas[i] - mean) * (deltas[i + 1] - mean)
  cov /= Math.max(1, n - 1)
  const autocorr = variance > 0 ? cov / variance : 0
  return { cv, autocorr }
}

function randomSeed() {
  return crypto.getRandomValues(new Uint32Array(1))[0] >>> 0 || 1
}

// Nobody types 300 wpm for forty characters, but plenty of people hit it for
// four. The rate is only judged once there is enough of it to mean something.
function plausible(chars, ms) {
  if (chars < PLAUSIBILITY_MIN_CHARS) return true
  if (ms <= 0) return false
  return chars / 5 / (ms / 60000) <= MAX_PLAUSIBLE_WPM
}

// A racer times their own race, so the claim is checked against the clock the
// room started: you cannot report four seconds of racing one second after GO.
function onTheClock(ms, goAt, now) {
  if (!goAt) return false
  return ms <= now - goAt + CLOCK_SLACK_MS
}

// The car is only ever echoed back to other clients, which validate it
// themselves, so this just has to be short and boring.
function cleanCar(raw) {
  const car = String(raw ?? '').toLowerCase()
  return /^[a-z0-9]{1,16}$/.test(car) ? car : ''
}

function cleanName(raw, taken) {
  const stripped = String(raw ?? '')
    .split('')
    .filter((ch) => ch >= ' ' && ch !== '')
    .join('')
    .trim()
    .slice(0, NAME_MAX)
  const base = stripped || 'Racer'
  if (!taken.some((p) => p.name === base)) return base
  for (let n = 2; n < 99; n++) {
    const candidate = `${base.slice(0, NAME_MAX - 3)} ${n}`
    if (!taken.some((p) => p.name === candidate)) return candidate
  }
  return base
}

// Mirrors TIME_IDS in the game. The room only has to know they are the five
// strings it will accept; what they look like is the client's business.
const TIMES_OF_DAY = ['morning', 'noon', 'evening', 'night']

// Mirrors MODE_IDS in the game, for the same reason.
const MODES = ['type', 'click']

function sanitiseConfig(msg, current) {
  const ids = ['easy', 'medium', 'hard', 'extreme', 'hacker', 'god']
  return {
    // Undefined means "not part of this update", which is how a host can
    // move one slider without resetting the rest.
    mode: MODES.includes(msg.mode) ? msg.mode : current.mode,
    timeOfDay: TIMES_OF_DAY.includes(msg.timeOfDay) ? msg.timeOfDay : current.timeOfDay,
    difficultyId: ids.includes(msg.difficultyId) ? msg.difficultyId : current.difficultyId,
    raceMeters: clamp(msg.raceMeters ?? current.raceMeters, 400, 4000),
    botLevel: clamp(msg.botLevel ?? current.botLevel, 1, 100),
    gridSize: clamp(msg.gridSize ?? current.gridSize, GRID_MIN, GRID_MAX),
  }
}

// Seeded shuffle, so the lane order the server picks is reproducible from the
// seed alone - handy when a client has to rebuild the grid after a reconnect.
function shuffle(items, seed) {
  const rand = mulberry32(seed)
  const out = items.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    const swap = out[i]
    out[i] = out[j]
    out[j] = swap
  }
  return out
}

function mulberry32(seed) {
  let a = seed >>> 0
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
