# ThrottleKeys

A 3D typing race. Pick a difficulty and up to ten opponents, then drive a wedge
supercar down a highway from the chase camera — your typing is the throttle.

![Racing](docs/screenshot-race.png)

```bash
npm install
npm run dev      # http://localhost:5173
```

`npm run build` produces a static `dist/` you can host anywhere.

## How it drives

**Your typing is the accelerator, and the car has weight.** How fast you have
been typing over the last second sets a *target* speed; the car eases toward it
rather than snapping to it. Ease off and the target falls to zero, so the car
coasts — roughly five seconds of roll-down from full pace before it comes to a
complete stop. It never freezes in place the way a progress bar would.

Correct characters are the only thing that buys track: one character is worth
five metres. A wrong keystroke earns nothing, so hammering the wrong key bleeds
speed exactly as if you had stopped. A weak spring keeps the car honest about
how much road it has actually paid for, without cancelling the momentum.

**The race ends the moment your car touches the line** — same rule as the bots.
Typing stops there and the results come up. Momentum means you can occasionally
cross with a character or two still untyped; the sync spring bounds how far
ahead of your typing the car can ever get, so it stays within a character or so
of the full passage.

Speeds come straight out of the typing maths: 60 wpm is about 90 km/h, 100 wpm
about 150, and god-tier bots run near 255.

## What you type

Races are built from **1,030 premade sentences** (`src/data/sentences/`), not
sampled words. Real prose has rhythm - your hands learn the shape of a phrase
and can run at it - whereas a bag of unrelated words makes you read every token
cold.

**The passage is a stream, not a block.** It opens with enough to fill the
panel, then tops itself up with another sentence whenever the caret gets within
110 characters of the end, so the words never run out before the finish line
does. Whole sentences only - it never stops mid-clause.

Race length is set in **characters** up front (`raceChars` per tier) and the
text simply keeps coming until the car crosses the line. WPM is defined as
characters over five, and a line of code packs far more characters into a
"word" than prose does; budgeting by word count made the code tiers run nearly
twice as long as the others. Every tier is plain ASCII - nothing needs AltGr or
a particular keyboard layout.

## Difficulty

Two dials move together (`src/data/difficulty.js`):

| Tier | Bot speed | Text |
|---|---|---|
| Easy | 28–40 wpm | short common words |
| Medium | 45–60 wpm | everyday vocabulary |
| Hard | 65–85 wpm | punctuation |
| Extreme | 90–110 wpm | numbers, brackets, percents |
| Hacker | 115–135 wpm | source code |
| God | 145–170 wpm | symbol soup |

Pick **2 to 10 opponents**; the carriageway widens to fit the grid, up to eleven
cars abreast.

**Bots type like people.** Nobody launches at top speed: a bot leaves the line
at roughly half pace and takes about seven seconds to find its rhythm, so the
field settles in rather than boosting away at GO. From there each one drifts
between fluent and sticky stretches — a bounded random walk, so it gets *on a
roll* for a while instead of twitching around par — with brief fumbles and the
occasional longer pause on a word it has to think about.

All of that costs time, so each bot measures its own average over a simulated
race (easing included, since a third-of-a-second fumble barely dents a car's
momentum) and scales its base speed to cancel it out. Every tier finishes within
0.05% of its advertised WPM. Nothing in `src/engine/bots.js` can see where you
are — there is no rubber-banding.

## Starting a race

Pressing Play builds the track across several frames, reporting real progress
behind a blurred backdrop — road, skyline, then one car at a time, then shader
compilation. (On a quick machine with a small grid that finishes in a blink, so
the bar is held briefly to stay readable.) Nothing moves until you press
**Start race** on the grid, where you can also pick a camera and turn the mirror
on.

## Music

Eleven tracks in `public/music/`, off by default. Queue the ones you want in
the order you want them, and optionally set **change song every N seconds**;
leave that blank and each track plays to the end. The running order and the
timer are both available on the menu and inside a room.

**In a room, music is per player.** Everyone picks their own and nobody else
hears it, so it never goes near the server - which means no running order to
keep in sync, no host authority to arbitrate, and one less thing that can
disagree between two screens.

Tracks are fetched only when one is about to play. They are several megabytes
each and loading eleven up front would cost more than the rest of the game
put together, so a race with no music queued downloads nothing.

> **Licence.** These are commercial recordings taken from YouTube. The credits
> page lists each source, but a credit is not a licence: a build that serves
> ads alongside them is infringing.

## Racing other people

**Play** races the bots. **Race other people** opens a room with a four-letter
code - share the link, and whoever follows it lands in the same lobby. Everyone
ticks ready, the lights go out on a shared clock, and bots fill any empty
lanes, so a two-player race still looks like a grid.

The server is a Cloudflare Worker in [`server/`](server/README.md), one Durable
Object per room. It times the start and relays progress; it does not simulate
the race. Two things make that work:

- **The passage is a seed, not a stream.** The room sends one 32-bit number and
  every client derives the identical text from it (`src/data/rng.js` through
  `pickSentence`). The filler bots come from a second seed, so everyone meets
  the same opponents.
- **Remote cars run the local physics.** A rival's progress arrives six times a
  second and is pushed into the same rate history the player's own car uses, so
  their car accelerates and coasts with the same weight - and a dropped packet
  reads as a lift off the throttle rather than a freeze.

Your clock is synced to the server's by ping/pong, because the start is a
server timestamp and plenty of machines are a second or two out. Nothing is
stored: no account, no leaderboard, no history. The name you type is held for
the length of the race and forgotten.

Point the game at a different room server with `VITE_ROOMS_URL`.

## The world

**The city is four buildings, repeated.** `src/three/buildings.js` builds one
short, medium, tall and skyscraper; `skyline.js` flattens each into one
geometry per material and draws them as instanced meshes. Repeating is not a
shortcut, it is the only way to afford them: cloning a dozen-mesh group a
hundred and fifty times is north of a thousand draw calls. Small and medium
blocks are weighted far above the towers, because a street of skyscrapers
reads as a wall.

**Trees fill the verge** (`foliage.js`), from the barrier out to about seventy
metres, drawn the same way.

**The ground is flat paving** — one of five patterns in `paving.js`, picked at
random when the race is built. It replaced a noise-displaced grass field that
looked good and cost fifteen thousand vertices rebuilt every race. The apron
is swept in two halves, one either side of the road, because running it
underneath the tarmac two centimetres down made the two surfaces flicker
against each other at distance.

**Four times of day** — morning, midday, evening, night — chosen in the menu
or by the host in a room. Each is a whole look in `env.js`: sky gradient, fog
colour and distance, all four lights, the exposure, whether the sun disc is in
the sky and whether the city has its windows on. Changing only some of those
reads as a bug rather than as a time of day.

Morning is fogged in at 200m; **midday is the look the game shipped with** —
a deep blue dome with the sun low and warm down the road, which a literally
white midday washed out; evening is a red sky
over a city that keeps its own colours (a more saturated haze washed every
building the same orange and the frame lost its depth); night collapses the
dome to one deep blue so lit windows are the brightest thing in frame.

Fog distance has a hard ceiling: it must stay under the camera's 520m far
plane, or scenery pops in at the edge of the frustum instead of fading out of
the haze.

The garage is lit by midday's sky whatever time the player last raced at: a
red evening sky turns every car orange, which is no use when you are choosing
a colour. The camera there orbits horizontally and vertically, clamped just
above the floor so it can look over the roof but never from underneath.

**The menus sit on a circuit wall** (`Backdrop.jsx`). One tile is lit at a
time - the one under the cursor - and the tile you leave fades down over
200ms, so the pointer pulls a short trail behind it and the rest of the wall
stays dark. Lighting is immediate and only the fade eases: a tile that eased
in would always be a frame behind the pointer.

Only one element changes per tile crossed and the fade is a CSS transition,
so nothing runs while the mouse is still.

The pointer is tracked on the window rather than with `:hover`. The menu
column sits over the middle of the screen and a tile cannot be hovered through
it, so hover would light the margins only.

### Three things measured, not guessed

Scenery is where the frame budget goes, and every number below is from this
machine's Intel integrated graphics at 1280×720.

| Change | Before | After |
| --- | --- | --- |
| Chunking scenery for frustum culling | 27fps | **45fps** |
| Merging prototype meshes by material | 45fps, 814 calls | **60fps, 569 calls** |
| Individual grass blades on the verge | 60fps | 36fps — **removed** |

The first is the one worth remembering: the camera's far plane was 2400m while
fog hid everything past 460m, so two kilometres of city sat inside the frustum
being drawn and then fogged to invisible. Chunking the scenery does nothing
until the far plane comes in to meet the fog.

## Cameras

| Key | What it does |
|---|---|
| `F5` | Toggle chase camera ↔ cockpit |
| `F2` | Toggle the rear-view mirror |
| `Esc` | Leave the race |

**Cockpit** mounts the camera just outside the windscreen, level with the
scuttle, so you look out along your own bonnet rather than from behind the
glass. The whole car stays visible in both views.

**The mirror** renders the scene a second time from a camera facing back down
the road, into an offscreen target, then composites it as a rounded panel at the
top of the screen. The corners are a signed-distance box in the shader rather
than a mask texture, so they stay crisp at any size, and the image is flipped in
x because that is what a mirror does.

## The world

Dusk on a city motorway, driving into the sun. The skyline is assembled from
four block types — slim towers, mid-rise slabs, wide low blocks and the odd
spire — each given its own height, footprint, rotation and colour from a
twelve-tone palette of blues, purples, teals, ochres and terracottas, with warm
and cool lit windows scattered through them. It sits on its own render layer lit
only by the sky, so each facade keeps its colour and no near rooftop flares white
under the key light. Streetlights reach over the carriageway on proper arms, and
flocks of birds cross overhead now and then.

## The cars

Five of them, in `public/models/cars/` as meshopt-compressed glTF: **Veneno,
M4, Chiron, Challenger, Jesko**. `src/three/carKit.js` loads them; the garage
(`#/garage`) puts one on a turntable where you can drag to turn it, scroll or
tap +/- to zoom, and paint it from eleven colours. Whatever you pick is the
car you drive, in the colour you picked — the paint is the player's accent
everywhere, on the car, the leaderboard dot and the standings.

Repainting does not reload the model: only the paint material is touched, and
the choice follows you when you switch cars, with the **Factory** swatch
always showing that particular car's own colour.

> **Licence.** These are fan-made models of real cars. ThrottleKeys serves
> AdSense, so a build that ships them must not also serve ads unless the
> models are licensed for it.

**Materials are rebuilt from the role, not the file.** Each material is named
`role|rrggbb` — paint, glass, chrome, rim, rubber, carbon, interior,
headlight, taillight — and `makeMaterial()` turns the role into a real
material. Exporters write a placeholder base colour where a material had none,
so those values are ignored in favour of the role's own.

### The frame rate is a material problem, not a triangle problem

The four detailed cars are 220k–340k triangles each, against the Veneno's
12k, so the obvious worry is geometry. It isn't. Measured on Intel integrated
graphics at 1280×720:

| Grid | Triangles | Result |
| --- | --- | --- |
| 11 detailed cars, everything casting shadows | ~2.5M | 42fps, 237ms p95 |
| Budgeted grid, everything casting shadows | 662k | 8fps |
| Budgeted grid, **player casts, bots don't** | 746k | **60fps, 20ms worst** |

The middle row is the point: *fewer* triangles ran *slower*. The cost is
re-rendering every mesh into the shadow map each frame, not drawing it once.
So the player's car casts a real shadow and the rest of the field keeps the
blurred contact shadow underneath it, which is what reads as weight anyway.

Two more consequences of measuring rather than guessing:

- **Two material profiles.** `MeshPhysicalMaterial` with clearcoat on eleven
  cars cost 5fps at 137k triangles — barely more geometry than the car this
  game shipped with. The track gets `MeshStandardMaterial` and no clearcoat;
  the garage, which draws exactly one car, gets clearcoat and real
  transmission glass.
- **A triangle budget.** `GRID_TRIANGLE_BUDGET` fills the grid under 700k:
  the player always gets the car they chose, and bots take a varied car only
  while there is room, falling back to the featherweight Veneno. A grid now
  builds in about three seconds instead of fourteen.

Only the Veneno keeps its wheels as separate objects, so it is the only car
whose wheels turn; the rest have them welded into the body.

## Results

![Results](docs/screenshot-results.png)

Placement and full standings, net/gross WPM, accuracy (counting mistakes you
later corrected), top speed, consistency, a speed-over-time chart with every
mistake marked, each word you fumbled shown against what you meant, and the keys
you miss most.

## Layout

```
src/
  data/       difficulty table, bot roster
  data/sentences/   the six sentence banks, one file per tier
  engine/     race loop, driving physics, bot pacing, stats
  three/      car, interior, loft, world, skyline, birds, mirror, scene
  components/ menu, 3D view, HUD, typing panel, results, chart
  styles/     one stylesheet per component + global tokens
```

Dependencies: React and three.js. The scene builds before the countdown starts,
so the lights never go out on a frozen frame.

## Pages and credits

The footer carries **Privacy policy**, **Terms & conditions** and **Contact
us**. The two legal pages are hash routes (`#/privacy`, `#/terms`) so they are
linkable and bookmarkable and the browser back button works, without pulling in
a routing library for two static pages.

### Consent gate

The AdSense tag is **not** in `index.html`. `src/consent.js` injects it only
after an explicit Accept, so no Google script is fetched and no advertising
cookie can be set until the visitor agrees. Reject keeps it that way, and the
choice is remembered in `localStorage` under `throttlekeys.consent` - the only
thing this site ever writes to storage. **Cookie choices** in the footer clears
it and re-asks.

> **Before serving ads in the EEA or UK:** Google requires a *certified*
> Consent Management Platform. This banner gates the script correctly, but it
> is not itself certified. Turn on Google's own consent message in AdSense
> under **Privacy & messaging -> GDPR**, which is free and does qualify.

The **game** stores nothing and sends nothing: no `localStorage`, no cookie and
no `fetch` anywhere in `src/`, and the only runtime dependencies are React and
three.js, both bundled. The **page** does load Google AdSense from
`index.html`, which sets its own cookies, so the privacy policy discloses that
separately rather than claiming the site is tracker-free. If you ever remove
the AdSense tag, the advertising and cookies sections of the policy should go
with it.

Made by [Nokto](https://www.nokto.in) · <throttlekeysgame@gmail.com>

## Tests

`verify.mjs` drives a real browser through two full races — grid, countdown,
acceleration, mistyping, lift-off and roll-down, the finish line ending the
race, results, chart, and an eleven-car god-tier grid a 70 wpm typist must lose:

```bash
npm run dev            # in one terminal
node verify.mjs        # in another
```

`legal.mjs` checks the footer, both legal pages, deep links and the back
button:

```bash
node legal.mjs
```

`shoot.mjs` grabs frames of the 3D view (`TIER=Hard BOTS=10 node shoot.mjs`).

`inspect.html` is a turntable for the car on its own — far easier to judge
bodywork on than a hundred-pixel car in a race:

```bash
node inspect.mjs                      # rear, three-quarter, side, front-quarter
ANGLES=cockpit node inspect.mjs       # the driver's seat
# or open /inspect.html?angle=side&color=%23199e70
```

All three write screenshots to `shots/`. Set `CHROME=/path/to/chrome` if Chrome
is not at the default Windows location.
