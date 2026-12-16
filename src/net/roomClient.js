// The browser half of the room protocol.
//
// One socket per player, kept deliberately thin: it syncs a clock, relays
// messages to callbacks, and knows nothing about cars or typing. Everything
// about how a race behaves stays in the engine, exactly as it is offline.

export const ROOMS_URL =
  import.meta.env?.VITE_ROOMS_URL ??
  'https://throttlekeys-rooms-production.niharkarthik7.workers.dev'

// How often progress goes up the wire. Every inbound message is billed as a
// request, and the cars are interpolated between reports anyway, so this is
// deliberately slower than the ten a second the server will tolerate.
export const PROGRESS_INTERVAL_MS = 150

const PING_INTERVAL_MS = 15000

// How many banked click gaps ride along on one progress report. Generous
// next to how few actually pile up between reports at PROGRESS_INTERVAL_MS -
// this is just a ceiling against a slow connection letting several reports'
// worth build up at once.
const MAX_PENDING_CLICK_GAPS = 12

export async function createRoom() {
  const res = await fetch(`${ROOMS_URL}/new`)
  if (!res.ok) throw new Error(`the room server said ${res.status}`)
  const { code } = await res.json()
  if (!code) throw new Error('the room server gave no code')
  return code
}

// The rooms anyone can walk into. Returns [] rather than throwing: a lobby
// list that cannot be fetched is a worse screen, not a broken one.
export async function listRooms() {
  try {
    const res = await fetch(`${ROOMS_URL}/rooms`)
    if (!res.ok) return []
    const { rooms } = await res.json()
    return Array.isArray(rooms) ? rooms : []
  } catch {
    return []
  }
}

export function joinRoom({ code, name, car = '', on = {} }) {
  const url = `${ROOMS_URL.replace(/^http/, 'ws')}/ws?code=${encodeURIComponent(
    code,
  )}&name=${encodeURIComponent(name)}&car=${encodeURIComponent(car)}`
  const ws = new WebSocket(url)

  // Clock offset, measured rather than assumed. The countdown is a server
  // timestamp, so a player whose machine is two seconds fast - which is not
  // unusual at all - would otherwise start two seconds early and have their
  // own progress rejected as impossible.
  let offset = 0
  let bestRtt = Infinity
  let pingTimer = null
  let lastProgressAt = 0
  // Click-to-click gaps banked since the last progress report actually went
  // out, so a throttled call to progress() never silently drops the timing
  // data it was handed - it just rides along on whichever report does send.
  let pendingClickGaps = []

  const ping = () => {
    if (ws.readyState !== WebSocket.OPEN) return
    send({ t: 'ping', c: Date.now() })
  }

  const send = (msg) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg))
  }

  ws.addEventListener('open', () => {
    ping()
    pingTimer = setInterval(ping, PING_INTERVAL_MS)
  })

  ws.addEventListener('message', (event) => {
    let msg
    try {
      msg = JSON.parse(event.data)
    } catch {
      return
    }

    if (msg.t === 'pong') {
      // Keep the reading from the quickest round trip: the midpoint estimate
      // is only as good as the trip was symmetric, and a fast trip has less
      // room to be lopsided.
      const sentAt = Number(msg.c)
      const rtt = Date.now() - sentAt
      if (rtt < bestRtt) {
        bestRtt = rtt
        offset = msg.now - (sentAt + rtt / 2)
      }
      return
    }

    const handler = {
      welcome: on.welcome,
      roster: on.roster,
      config: on.config,
      start: on.start,
      p: on.progress,
      fin: on.finished,
      results: on.results,
      error: on.error,
    }[msg.t]
    handler?.(msg)
  })

  ws.addEventListener('close', () => {
    clearInterval(pingTimer)
    on.closed?.()
  })
  ws.addEventListener('error', () => on.failed?.())

  return {
    code,
    // Server time, as best we can tell. Every race clock is measured against
    // this rather than Date.now().
    now: () => Date.now() + offset,
    get latencyMs() {
      return bestRtt === Infinity ? null : Math.round(bestRtt / 2)
    },
    ready: (value) => send({ t: 'ready', ready: value }),
    setConfig: (config) => send({ t: 'config', ...config }),
    finish: (ms) => send({ t: 'finish', m: Math.round(ms) }),
    // `clickGap` is the ms since the previous click, click mode only - how
    // the room tells a human hand from an autoclicker. Banked here rather
    // than requiring every call to land on a report that actually goes out,
    // since the throttle below drops most calls silently.
    progress(chars, ms, clickGap) {
      if (clickGap != null) pendingClickGaps.push(clickGap)
      const now = Date.now()
      if (now - lastProgressAt < PROGRESS_INTERVAL_MS) return
      lastProgressAt = now
      const msg = { t: 'progress', c: chars, m: Math.round(ms) }
      if (pendingClickGaps.length) {
        msg.k = pendingClickGaps.slice(-MAX_PENDING_CLICK_GAPS)
        pendingClickGaps = []
      }
      send(msg)
    },
    close() {
      clearInterval(pingTimer)
      try {
        ws.close(1000, 'leaving')
      } catch {
        /* already gone */
      }
    },
  }
}
