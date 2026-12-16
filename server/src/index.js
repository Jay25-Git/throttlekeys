import { RaceRoom } from './room.js'
import { LobbyIndex } from './lobby.js'
import { BanList } from './banlist.js'

export { RaceRoom, LobbyIndex, BanList }

// The Worker is only a doorman. It checks where the request came from, turns a
// room code into a Durable Object, and hands the socket over. All the state
// lives in the room itself.

// No I, O, 0 or 1: codes get read out loud and typed in by hand.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const CODE_LENGTH = 4

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const origin = request.headers.get('Origin')

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors(origin, env) })
    }

    if (url.pathname === '/health') {
      return json({ ok: true }, origin, env)
    }

    // Anyone may open a socket to a room they know the code for, but only the
    // sites we list may use this server at all. Without this, the room server
    // is free infrastructure for whoever copies the URL out of devtools.
    if (!originAllowed(origin, env)) {
      return new Response('origin not allowed', { status: 403 })
    }

    // The open rooms anyone may walk into, so a player without a code is not
    // stuck waiting for someone to send them one.
    if (url.pathname === '/rooms') {
      const id = env.LOBBY.idFromName('global')
      const res = await env.LOBBY.get(id).fetch('https://lobby/list')
      const body = await res.json()
      return json(body, origin, env)
    }

    if (url.pathname === '/new') {
      const code = await freeCode(env)
      return code
        ? json({ code }, origin, env)
        : json({ error: 'could not allocate a room' }, origin, env, 503)
    }

    if (url.pathname === '/ws') {
      const code = normaliseCode(url.searchParams.get('code'))
      if (!code) return new Response('bad room code', { status: 400 })
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
        return new Response('expected a websocket upgrade', { status: 426 })
      }
      // Checked before a room is even woken: an IP just caught running an
      // autoclicker does not get to make a fresh Durable Object do the work
      // of refusing it again.
      const ip = request.headers.get('CF-Connecting-IP') ?? ''
      if (ip && (await isBanned(env, ip))) {
        return new Response('temporarily banned for automated clicking', { status: 403 })
      }
      return roomFor(env, code).fetch(roomUrl(code, url.searchParams.get('name')), request)
    }

    return new Response('not found', { status: 404 })
  },
}

const roomFor = (env, code) => env.ROOM.get(env.ROOM.idFromName(code))

async function isBanned(env, ip) {
  if (!env.BANLIST) return false
  try {
    const id = env.BANLIST.idFromName('global')
    const res = await env.BANLIST.get(id).fetch(`https://banlist/check?ip=${encodeURIComponent(ip)}`)
    const { banned } = await res.json()
    return !!banned
  } catch {
    // The ban list is a defence, not a dependency: unreachable means
    // everyone plays, the same way an unreachable lobby index just means
    // nobody can browse to a room they already have the code for.
    return false
  }
}

// The DO only ever sees a tidy internal URL, never whatever the client sent.
function roomUrl(code, name) {
  const inner = new URL('https://room/ws')
  inner.searchParams.set('code', code)
  if (name) inner.searchParams.set('name', name)
  return new Request(inner, { headers: { Upgrade: 'websocket' } })
}

function normaliseCode(raw) {
  const code = String(raw ?? '')
    .toUpperCase()
    .trim()
  if (code.length !== CODE_LENGTH) return null
  for (const ch of code) if (!CODE_ALPHABET.includes(ch)) return null
  return code
}

function randomCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH))
  let out = ''
  for (const b of bytes) out += CODE_ALPHABET[b % CODE_ALPHABET.length]
  return out
}

// A million codes and a handful of rooms means collisions are vanishingly
// rare - but "vanishingly rare" is how two groups of friends end up in one
// race, so ask the room whether anyone is already sitting in it.
async function freeCode(env) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = randomCode()
    const res = await roomFor(env, code).fetch('https://room/probe')
    const { players } = await res.json()
    if (!players) return code
  }
  return null
}

function allowedOrigins(env) {
  return String(env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)
}

function originAllowed(origin, env) {
  const list = allowedOrigins(env)
  if (list.includes('*')) return true
  // A missing Origin is a non-browser client - curl, or the smoke test.
  if (!origin) return list.includes('null')
  return list.includes(origin)
}

function cors(origin, env) {
  const list = allowedOrigins(env)
  const allow = list.includes('*') ? '*' : list.includes(origin) ? origin : list[0] ?? ''
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
  }
}

function json(body, origin, env, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...cors(origin, env) },
  })
}
