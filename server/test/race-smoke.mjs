// Drives two sockets through a whole race against a local `wrangler dev`.
//
// Start the room server first:  npm run dev
// Then in another terminal:     npm run smoke
//
// The race is deliberately short (400m is 80 characters) and typed at a pace
// that is quick but legal, because the room checks reported times against its
// own clock - so this test takes about four seconds of real racing.

const BASE = process.env.ROOMS ?? 'http://127.0.0.1:8787'
const WS = BASE.replace(/^http/, 'ws')
// The deployed server only answers origins on its allowlist, so testing it
// means claiming to be the game. Locally this is unset and "null" covers it.
const ORIGIN = process.env.ORIGIN
const headers = ORIGIN ? { Origin: ORIGIN } : undefined
const get = (path) => fetch(`${BASE}${path}`, { headers })
const RACE_METERS = 400
const CHARS_TO_WIN = RACE_METERS / 5
const PACE_MS = 4000

let failures = 0
const check = (name, ok, detail = '') => {
  console.log(`${ok ? '  PASS' : '  FAIL'}  ${name}${detail ? ' - ' + detail : ''}`)
  if (!ok) failures++
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

class Peer {
  constructor(name) {
    this.name = name
    this.seen = []
    this.waiters = []
  }

  async connect(code) {
    this.ws = new WebSocket(`${WS}/ws?code=${code}&name=${encodeURIComponent(this.name)}`, {
      headers,
    })
    this.ws.addEventListener('message', (e) => {
      const msg = JSON.parse(e.data)
      // Handed to a waiter OR queued, never both: a message that is also left
      // in the queue gets picked up again by the next wait for its type.
      const hit = this.waiters.findIndex((w) => w.type === msg.t)
      if (hit >= 0) this.waiters.splice(hit, 1)[0].resolve(msg)
      else this.seen.push(msg)
    })
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true })
      this.ws.addEventListener('error', () => reject(new Error(`${this.name} could not connect`)), {
        once: true,
      })
    })
    return this
  }

  send(msg) {
    this.ws.send(JSON.stringify(msg))
  }

  // Messages already in hand count: a broadcast can easily land before anyone
  // gets round to asking for it.
  next(type, timeout = 8000) {
    const queued = this.seen.findIndex((m) => m.t === type)
    if (queued >= 0) return Promise.resolve(this.seen.splice(queued, 1)[0])
    return new Promise((resolve, reject) => {
      const waiter = { type, resolve }
      this.waiters.push(waiter)
      setTimeout(() => {
        if (this.waiters.includes(waiter)) {
          this.waiters.splice(this.waiters.indexOf(waiter), 1)
          reject(new Error(`${this.name} waited ${timeout}ms for "${type}" and got nothing`))
        }
      }, timeout)
    })
  }

  // A roster is a snapshot, not an event: several pile up over a race and only
  // the last one is the truth. Reading the queue front-to-back would test the
  // lobby's state long after it changed.
  latest(type) {
    const hits = this.seen.filter((m) => m.t === type)
    this.seen = this.seen.filter((m) => m.t !== type)
    return hits[hits.length - 1]
  }

  forget(type) {
    this.seen = this.seen.filter((m) => m.t !== type)
  }
}

console.log(`\n== Room server at ${BASE} ==`)

const health = await get('/health').catch(() => null)
if (!health?.ok) {
  console.error(`\nNo room server answering at ${BASE}. Start it with: npm run dev\n`)
  process.exit(1)
}
check('health responds', (await health.json()).ok === true)

const { code } = await (await get('/new')).json()
check('allocates a room code', /^[A-Z2-9]{4}$/.test(code ?? ''), code)

console.log('\n== Lobby ==')
const host = await new Peer('Jay').connect(code)
const guest = await new Peer('Rival').connect(code)

const hostWelcome = await host.next('welcome')
const guestWelcome = await guest.next('welcome')
check('host is flagged as host', hostWelcome.you.host === true)
check('second joiner is not', guestWelcome.you.host === false)
check('room code echoed back', hostWelcome.room.code === code, hostWelcome.room.code)

const roster = await guest.next('roster')
check('roster carries both racers', roster.racers.length === 2, `${roster.racers.length}`)
check('room starts in the lobby', roster.phase === 'lobby', roster.phase)

// Clock sync: the client needs the server's idea of now to hit goAt together.
const sentAt = Date.now()
host.send({ t: 'ping', c: 'x1' })
const pong = await host.next('pong')
const rtt = Date.now() - sentAt
const offset = pong.now - (sentAt + rtt / 2)
check('pong echoes the token', pong.c === 'x1')
check('clock offset is sane', Math.abs(offset) < 5000, `${Math.round(offset)}ms, rtt ${rtt}ms`)

host.send({ t: 'config', raceMeters: RACE_METERS, gridSize: 6, difficultyId: 'hard' })
const cfg = await guest.next('config')
check('host can set the race length', cfg.config.raceMeters === RACE_METERS, `${cfg.config.raceMeters}`)
check('host can set the text tier', cfg.config.difficultyId === 'hard')

guest.send({ t: 'config', raceMeters: 4000 })
await sleep(150)
check('a guest cannot', guest.seen.every((m) => m.t !== 'config'))

console.log('\n== Start ==')
host.send({ t: 'ready', ready: true })
guest.send({ t: 'ready', ready: true })

const startA = await host.next('start')
const startB = await guest.next('start')
check('both get the same seed', startA.seed === startB.seed && startA.seed > 0, `${startA.seed}`)
check('both get the same GO time', startA.goAt === startB.goAt)
check('the countdown is in the future', startA.goAt - Date.now() > 1000)
check('the grid is agreed', JSON.stringify(startA.grid) === JSON.stringify(startB.grid))
check('the grid is full', startA.grid.length === 6, `${startA.grid.length}`)
check(
  'both humans are on it',
  startA.grid.includes(hostWelcome.you.id) && startA.grid.includes(guestWelcome.you.id),
)
check('bots fill the rest', startA.grid.filter((id) => id.startsWith('bot:')).length === 4)

await sleep(Math.max(0, startA.goAt - Date.now()))

console.log('\n== Racing ==')
guest.send({ t: 'progress', c: 5000, m: 500 })
const rejected = await guest.next('error')
check('an impossible pace is rejected', rejected.msg.includes('rejected'), rejected.msg)

guest.send({ t: 'progress', c: 60, m: 50 })
await sleep(150)
check('so is beating the clock', guest.seen.some((m) => m.t === 'error'))
guest.forget('error')

// Both type to the line; the host is a shade quicker and should win.
const drive = async (peer, finishAt) => {
  for (;;) {
    const elapsed = Date.now() - startA.goAt
    const chars = Math.min(CHARS_TO_WIN, Math.floor((elapsed / finishAt) * CHARS_TO_WIN))
    if (chars >= CHARS_TO_WIN) {
      peer.send({ t: 'finish', m: elapsed })
      return
    }
    peer.send({ t: 'progress', c: chars, m: elapsed })
    await sleep(100)
  }
}

await Promise.all([drive(host, PACE_MS), drive(guest, PACE_MS + 900)])

check('progress is relayed to the other car', guest.seen.some((m) => m.t === 'p'))
const relayed = guest.seen.filter((m) => m.t === 'p')
check('relayed progress is the host', relayed.every((m) => m.i === hostWelcome.you.id))

console.log('\n== Results ==')
const results = await guest.next('results', 15000)
check('everyone is in the standings', results.standings.length === 2, `${results.standings.length}`)
check('the quicker racer wins', results.standings[0].name === 'Jay', results.standings[0].name)
check('places are ordered', results.standings.map((s) => s.place).join() === '1,2')
check('the winner has a time', typeof results.standings[0].ms === 'number')

await sleep(200)
const backToLobby = guest.latest('roster')
check('the room reopens as a lobby', backToLobby?.phase === 'lobby', backToLobby?.phase)
check('and everyone is un-readied', !!backToLobby?.racers.every((r) => !r.ready))

host.ws.close()
await sleep(400)
const afterLeave = guest.latest('roster')
check('leaving removes you', afterLeave?.racers.length === 1, `${afterLeave?.racers.length}`)
check('and hands over the room', afterLeave?.racers[0].host === true)

guest.ws.close()
console.log(failures ? `\n${failures} CHECK(S) FAILED\n` : '\nALL CHECKS PASSED\n')
process.exit(failures ? 1 : 0)
