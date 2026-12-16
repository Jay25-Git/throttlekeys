// Drives a click-mode race against a local `wrangler dev` and checks the
// click-pattern detector: a perfectly uniform (even "randomised" in a tight
// band) click stream gets caught and removed, while a human-like jittery one
// races through untouched.
//
// Start the room server first:  npm run dev
// Then in another terminal:     npm run smoke:anticheat

const BASE = process.env.ROOMS ?? 'http://127.0.0.1:8787'
const WS = BASE.replace(/^http/, 'ws')
const ORIGIN = process.env.ORIGIN
const headers = ORIGIN ? { Origin: ORIGIN } : undefined
const get = (path) => fetch(`${BASE}${path}`, { headers })

let failures = 0
const check = (name, ok, detail = '') => {
  console.log(`${ok ? '  PASS' : '  FAIL'}  ${name}${detail ? ' - ' + detail : ''}`)
  if (!ok) failures++
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

class Peer {
  constructor(name, ip) {
    this.name = name
    this.ip = ip
    this.seen = []
    this.waiters = []
  }

  async connect(code) {
    // A real client never sets CF-Connecting-IP itself - Cloudflare's edge
    // does, and strips any client-supplied copy. Locally, this is the only
    // way to hand the room two sockets with two different "IPs" to prove
    // the ban targets one of them and not the other.
    const h = { ...headers, 'CF-Connecting-IP': this.ip }
    this.ws = new WebSocket(`${WS}/ws?code=${code}&name=${encodeURIComponent(this.name)}`, { headers: h })
    this.ws.addEventListener('message', (e) => {
      const msg = JSON.parse(e.data)
      const hit = this.waiters.findIndex((w) => w.type === msg.t)
      if (hit >= 0) this.waiters.splice(hit, 1)[0].resolve(msg)
      else this.seen.push(msg)
    })
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true })
      this.ws.addEventListener('error', () => reject(new Error(`${this.name} could not connect`)), {
        once: true,
      })
      this.ws.addEventListener('close', (e) => this._closeEvent ??= e)
    })
    return this
  }

  send(msg) {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg))
  }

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
}

console.log(`\n== Anti-autoclicker, click mode, against ${BASE} ==`)

const health = await get('/health').catch(() => null)
if (!health?.ok) {
  console.error(`\nNo room server answering at ${BASE}. Start it with: npm run dev\n`)
  process.exit(1)
}

const { code } = await (await get('/new')).json()
check('allocates a room code', /^[A-Z2-9]{4}$/.test(code ?? ''), code)

// Randomised per run: a confirmed ban lasts an hour server-side, so reusing
// a fixed fake IP would have every run after the first refused at connect
// time by the previous run's own ban, rather than exercising the detector.
const randomIp = () => `203.0.113.${Math.floor(Math.random() * 254) + 1}`
const bot = await new Peer('Autoclicker', randomIp()).connect(code)
const human = await new Peer('Steady', randomIp()).connect(code)
await bot.next('welcome')
await human.next('welcome')

bot.send({ t: 'config', mode: 'click', raceMeters: 4000, gridSize: 2 })
await human.next('config')

bot.send({ t: 'ready', ready: true })
human.send({ t: 'ready', ready: true })
const start = await bot.next('start')
await human.next('start')
check('race config carried click mode', start.config.mode === 'click', start.config.mode)

await sleep(Math.max(0, start.goAt - Date.now()))

console.log('\n== Racing ==')

// The "autoclicker": a fixed base interval with a small uniform random
// jitter, drawn fresh and independently every click - exactly how an
// autoclicker's own "randomise" option works, and exactly the pattern a real
// hand does not produce.
let botChars = 0
let botGap = undefined
const botRace = (async () => {
  for (let i = 0; i < 80; i++) {
    const elapsed = Date.now() - start.goAt
    botChars++
    bot.send({ t: 'progress', c: botChars, m: elapsed, k: botGap != null ? [botGap] : undefined })
    const delay = 95 + Math.random() * 10 // 95-105ms: tight, uniform, independent
    botGap = Math.round(delay)
    await sleep(delay)
    if (bot.ws.readyState !== WebSocket.OPEN) return i
  }
  return -1
})()

// A human-like stream: wanders around a pace with real drift (a slow
// random walk in the underlying rate, not a fresh independent draw every
// click) and occasional longer pauses - correlated from one gap to the
// next, the way a real hand's pace actually moves.
let humanChars = 0
let humanPace = 110
const humanRace = (async () => {
  for (let i = 0; i < 80; i++) {
    const elapsed = Date.now() - start.goAt
    humanChars++
    human.send({ t: 'progress', c: humanChars, m: elapsed })
    humanPace += (Math.random() - 0.5) * 18
    humanPace = Math.max(70, Math.min(170, humanPace))
    let delay = humanPace
    if (Math.random() < 0.08) delay += 150 + Math.random() * 200 // a hesitation now and then
    await sleep(delay)
  }
})()

const botStoppedAt = await botRace
await humanRace

check('the autoclicker was removed before finishing its run', botStoppedAt >= 0 && botStoppedAt < 79, String(botStoppedAt))

const kicked = await Promise.race([bot.next('error', 4000).catch(() => null)])
check(
  'it was told why',
  !!kicked && /automated pattern/i.test(kicked.msg ?? ''),
  kicked?.msg ?? '(no error message seen)',
)

const humanFlagged = human.seen.some((m) => m.t === 'error' && /automated pattern/i.test(m.msg ?? ''))
check('the human-like stream was never flagged', !humanFlagged, humanFlagged ? 'false positive!' : 'clean')
check('the human-like stream is still connected', human.ws.readyState === WebSocket.OPEN)

await sleep(300)
console.log('\n== Ban persists for that IP, not the other one ==')
const bannedCheck = await get(`/new`) // just confirms the server is still alive
check('server still answers after the kick', bannedCheck.ok)

const reconnectAttempt = new WebSocket(`${WS}/ws?code=${code}&name=Retry`, {
  headers: { ...headers, 'CF-Connecting-IP': bot.ip },
})
const reconnectResult = await new Promise((resolve) => {
  reconnectAttempt.addEventListener('open', () => resolve('open'))
  reconnectAttempt.addEventListener('close', (e) => resolve(`closed:${e.code}`))
  reconnectAttempt.addEventListener('error', () => resolve('error'))
  setTimeout(() => resolve('timeout'), 4000)
})
check('the banned IP cannot open a new socket', reconnectResult !== 'open', reconnectResult)
try { reconnectAttempt.close() } catch { /* already refused */ }

const otherStillWorks = new WebSocket(`${WS}/ws?code=${code}&name=AnyoneElse`, {
  headers: { ...headers, 'CF-Connecting-IP': '198.51.100.' + (Math.floor(Math.random() * 254) + 1) },
})
const otherResult = await new Promise((resolve) => {
  otherStillWorks.addEventListener('open', () => resolve('open'))
  otherStillWorks.addEventListener('close', (e) => resolve(`closed:${e.code}`))
  otherStillWorks.addEventListener('error', () => resolve('error'))
  setTimeout(() => resolve('timeout'), 4000)
})
check('an unrelated IP still connects fine', otherResult === 'open', otherResult)
// Closed one at a time with a breath between each: Node's WebSocket
// implementation has a rare native race on closing several handles back to
// back, unrelated to anything this test is actually checking.
try { otherStillWorks.close() } catch { /* fine either way */ }
await sleep(100)
try { human.ws.close() } catch { /* already gone */ }
await sleep(100)

console.log(failures ? `\n${failures} CHECK(S) FAILED\n` : '\nALL CHECKS PASSED\n')
process.exit(failures ? 1 : 0)
