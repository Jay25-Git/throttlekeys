import { MAX_PLAYERS } from './protocol.js'

// A single Durable Object listing the rooms that are open to join.
//
// Rooms are their own objects and know nothing about each other, so something
// has to hold the index. One named object does it: every room announces
// itself when its roster or phase changes, and the lobby screen reads the
// list. No database, and nothing here outlives the rooms it points at.

// A room that has not spoken for this long is assumed gone. Rooms announce on
// every roster change, and a Durable Object that is evicted mid-race never
// gets to say goodbye, so the list has to heal on its own.
const STALE_MS = 3 * 60 * 1000

// Enough to fill a screen; nobody scrolls a lobby list.
const MAX_LISTED = 24

export class LobbyIndex {
  constructor(ctx) {
    this.ctx = ctx
  }

  async rooms() {
    const rooms = (await this.ctx.storage.get('rooms')) ?? {}
    const now = Date.now()
    let dropped = false
    for (const [code, room] of Object.entries(rooms)) {
      if (now - room.at > STALE_MS) {
        delete rooms[code]
        dropped = true
      }
    }
    if (dropped) await this.ctx.storage.put('rooms', rooms)
    return rooms
  }

  async fetch(request) {
    const url = new URL(request.url)

    if (url.pathname === '/announce') {
      const body = await request.json().catch(() => null)
      if (!body?.code) return new Response('bad announce', { status: 400 })
      const rooms = await this.rooms()
      // A room with nobody in it is not a room.
      if (body.players > 0) rooms[body.code] = { ...body, at: Date.now() }
      else delete rooms[body.code]
      await this.ctx.storage.put('rooms', rooms)
      return new Response(null, { status: 204 })
    }

    if (url.pathname === '/list') {
      const rooms = await this.rooms()
      const open = Object.values(rooms)
        .filter((r) => r.phase === 'lobby' && r.players < MAX_PLAYERS)
        // Fullest first: joining a room with three people in it beats
        // joining three rooms with one person each.
        .sort((a, b) => b.players - a.players || b.at - a.at)
        .slice(0, MAX_LISTED)
      return Response.json({ rooms: open })
    }

    return new Response('not found', { status: 404 })
  }
}
