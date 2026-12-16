# ThrottleKeys race rooms

The multiplayer half of ThrottleKeys: a Cloudflare Worker that hands sockets to
**one Durable Object per race room**.

Deployed at **https://throttlekeys-rooms-production.niharkarthik7.workers.dev**,
accepting `https://throttlekeys.nokto.in` and localhost.

```bash
npm install
npm run dev        # http://127.0.0.1:8787
npm run smoke      # drives two sockets through a whole race

# the same test against the deployed server
ROOMS=https://throttlekeys-rooms-production.niharkarthik7.workers.dev ORIGIN=https://throttlekeys.nokto.in npm run smoke
```

The game itself stays where it is, on static hosting. Only `wss://` comes from
here, which means that if this server is down, misconfigured or over quota,
ThrottleKeys still loads and still plays perfectly against bots - it just
cannot find a room.

## Why a Durable Object

A race room is a single piece of state that exactly one authority must own: who
is on the grid, which seed everyone's passage comes from, and the one instant
the lights go out. `env.ROOM.idFromName("XKCD")` returns the same object from
anywhere on earth, so there is no lock, no Redis and no sticky sessions. An
idle room between races hibernates and costs nothing, and each room is created
near whoever opened it.

What the room deliberately does **not** do is simulate the race. Every client
runs the physics it always ran and reports how far it has got; the room relays
those reports and times the start.

## Protocol

JSON over one WebSocket, tagged with `t`. Full list in `src/protocol.js`.

| Client sends | Meaning |
| --- | --- |
| `ping` | clock sync; answered with the server's `now` |
| `ready` | toggle ready. When everyone is ready, the race starts |
| `config` | host only: text tier, race length, bot level, grid size |
| `progress` | `{c: correct chars, m: ms since GO, k?: recent click gaps in ms}`, about six times a second |
| `finish` | `{m: ms since GO}` |

| Server sends | Meaning |
| --- | --- |
| `welcome` | your id, name and the room as it stands |
| `roster` | who is in the room, who is ready, who is host |
| `start` | `seed`, `botSeed`, `goAt`, `grid`, `config` |
| `p` | another racer's progress, relayed |
| `fin` | somebody crossed the line |
| `results` | final standings, then the room reopens as a lobby |

`goAt` is a server timestamp a few seconds in the future. Clients sync their
clock with `ping`/`pong` and run their own countdown against it, so nobody's
lights go out early because their connection was slow.

**Use the synced clock, not `Date.now()`.** Elapsed time must be reported as
`Date.now() + offset - goAt`, where `offset` comes from `ping`/`pong`. This is
not theoretical: the machine this was first tested on runs 1.9 seconds fast.
A client whose clock is slow would report times shorter than real and have its
progress rejected as impossible.

`seed` is the important one: both clients generate the **same passage** from it
rather than the server shipping text, and `grid` fixes the lane order so every
screen shows the same cars in the same places.

## Trust

The socket is not trusted, but a typing race does not justify server-side
simulation either. Three cheap checks, all in `room.js`:

- progress must move forwards, and no faster than ten reports a second (the
  game sends six, leaving headroom);
- sustained rates above 300 wpm are rejected once there are enough characters
  for the rate to mean anything;
- a reported race clock is checked against the room's own - you cannot report
  four seconds of racing one second after GO.

That stops the console one-liner.

### Autoclickers, online click-mode races only

A speed cap says nothing about a patient autoclicker running at an entirely
ordinary rate. What it cannot hide as easily is how it spaces its clicks: the
client reports a few of its own recent click-to-click gaps (`k`) alongside
`progress`, click mode only, and the room reads them for two things:

- **coefficient of variation** (stdev / mean) - a real hand's gaps are never
  this close to the same length as each other, autoclicker's own "random
  jitter" included, since that jitter is usually a narrow range;
- **lag-1 autocorrelation**, much more loosely - mostly there to rule out an
  unmistakably rhythmic/drifting stream rather than to require independence,
  since a short sample of genuinely independent gaps is noisy around zero on
  its own.

Three separate confirmations, spaced out in time rather than counted off one
burst of messages, gets a racer removed from the room, told why, and their
connecting IP refused a new room for an hour (`BanList`, one more Durable
Object alongside `LobbyIndex`). This has a real ceiling: an autoclicker set to
a *wide* random range produces timing statistically close to a genuinely
jittery human, and no statistic computed from timing alone can then tell the
two apart. What it catches is the default, narrow jitter most autoclicker
tools ship with - the overwhelming majority of real use - not a bespoke,
heavily randomised one. A determined cheat with a typing bot in the *type*
test is a different, harder problem (keystroke-level analysis, not click
timing) and is not covered here.

Offline races never touch this server at all, so there is nothing to detect
and nothing to turn off - it only ever runs for an online, click-mode race.

## Deploying

1. `npx wrangler login` - this opens a browser for Cloudflare's OAuth, so run
   it yourself in a terminal rather than from a script.
2. Set the real origin in `wrangler.toml` under `[env.production.vars]`.
   `ALLOWED_ORIGINS` is what stops other sites using this server as free
   infrastructure, so it must match where the game is actually served from.
3. `npm run deploy` - from this directory. The root `package.json` also has
   a `deploy` script that delegates here, because running it from the project
   root is the obvious thing to try and used to fail with "Missing script".
4. Point the game at the deployed URL (`wss://throttlekeys-rooms.<account>.workers.dev`
   or a custom domain), and `npm run tail` to watch it live.

Durable Objects here use the SQLite backend (`new_sqlite_classes` in
`wrangler.toml`), which is what keeps them on the free plan. Do not switch that
to `new_classes`.

## The client half

The game talks to this server from `src/net/` - `roomClient.js` holds the
socket and the clock sync, `useRoom.js` owns it across screens - and from
`src/engine/useRaceEngine.js`, which runs one race whether the opponents are
local bots or people. `node verify-online.mjs` in the project root drives two real browsers
through a race against this server and checks both screens agreed.

## Finding a room

`GET /rooms` lists the rooms anyone can walk into, so a player without a code
is not stuck waiting for someone to send them one.

Rooms are Durable Objects and know nothing about each other, so one more
object - `LobbyIndex`, addressed by the fixed name `global` - holds the index.
Every room announces itself when its roster or phase changes, and drops out
when the last person leaves. Entries also expire after three minutes: a room
evicted mid-race never gets to say goodbye, so the list has to heal on its own.

The announce is fire-and-forget. If the index is unreachable the race still
runs; you just cannot browse to it.

## Still worth doing

- **Reconnect.** A dropped socket currently ends the race for that player
  rather than resuming it.
- **A public queue.** Rooms are private and code-shared; there is no "race a
  stranger" button.
- **Request volume.** Progress goes up at roughly six reports a second per
  player, and inbound WebSocket messages count against the Workers free tier.
  Confirm the current limits before launch; `PROGRESS_INTERVAL_MS` in
  `src/net/roomClient.js` is the dial if they bite.
