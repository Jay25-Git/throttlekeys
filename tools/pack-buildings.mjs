// Packs the thirty building models down to something a browser can fetch.
//
//   node tools/pack-buildings.mjs
//
// Source is `assets/src/buildings/` (the kit's own `light/` models, which are
// already the low-triangle versions); output is `public/models/buildings/`.
// Raw they are 42MB and well over a gigabyte of texture memory, which is not
// a city, it is a download. Four things bring that down:
//
//   palette  - a building has twenty-odd materials, most of them a flat
//              colour. Those collapse into one small palette texture, which
//              is the difference between twenty draw calls and three.
//   resize   - 512 and 1024px maps become 256. At the distance a building is
//              ever seen from in this game, nothing is lost.
//   webp     - roughly a third of the bytes of the equivalent JPEG.
//   meshopt  - quantised and compressed geometry, decoded by the same
//              MeshoptDecoder the cars already use.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readdirSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'

// The CLI's own entry point. Spawning `npx` needs a shell on Windows, and
// a shell is one more thing to quote paths for.
const CLI = join(
  createRequire(import.meta.url).resolve('@gltf-transform/cli'),
  '..',
  '..',
  'bin',
  'cli.js',
)

const SRC = 'assets/src/buildings'
const OUT = 'public/models/buildings'
mkdirSync(OUT, { recursive: true })

const files = readdirSync(SRC).filter((f) => f.endsWith('.glb')).sort()
let before = 0
let after = 0

for (const file of files) {
  const from = join(SRC, file)
  const to = join(OUT, file)
  execFileSync(
    process.execPath,
    [
      CLI, 'optimize', from, to,
      '--texture-size', '256',
      '--texture-compress', 'webp',
      '--compress', 'meshopt',
      // These are already the kit's light models; simplifying them again
      // costs corners and gains very little.
      '--simplify', 'false',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  )
  const a = statSync(from).size
  const b = statSync(to).size
  before += a
  after += b
  console.log(`${file.padEnd(22)} ${(a / 1e6).toFixed(2)}MB -> ${(b / 1e6).toFixed(2)}MB`)
}

console.log(`\n${files.length} buildings: ${(before / 1e6).toFixed(1)}MB -> ${(after / 1e6).toFixed(1)}MB`)
