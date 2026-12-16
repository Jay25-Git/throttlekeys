import { CLICK_BAN_MS } from './protocol.js'

// A single Durable Object remembering which IPs were just caught running an
// autoclicker, the same way LobbyIndex is one object remembering which rooms
// are open - a room is in no position to enforce a ban against its own next
// race, let alone someone else's, so it has to live somewhere every room (and
// the Worker's own connection check) can reach.

export class BanList {
  constructor(ctx) {
    this.ctx = ctx
  }

  async bans() {
    const bans = (await this.ctx.storage.get('bans')) ?? {}
    const now = Date.now()
    let dropped = false
    for (const [ip, until] of Object.entries(bans)) {
      if (until <= now) {
        delete bans[ip]
        dropped = true
      }
    }
    if (dropped) await this.ctx.storage.put('bans', bans)
    return bans
  }

  async fetch(request) {
    const url = new URL(request.url)

    if (url.pathname === '/check') {
      const ip = url.searchParams.get('ip') ?? ''
      const bans = await this.bans()
      const until = bans[ip] ?? 0
      return Response.json({ banned: until > Date.now(), until })
    }

    if (url.pathname === '/ban' && request.method === 'POST') {
      const body = await request.json().catch(() => null)
      const ip = String(body?.ip ?? '')
      if (!ip) return new Response('bad ban', { status: 400 })
      const bans = await this.bans()
      bans[ip] = Date.now() + CLICK_BAN_MS
      await this.ctx.storage.put('bans', bans)
      return new Response(null, { status: 204 })
    }

    return new Response('not found', { status: 404 })
  }
}
