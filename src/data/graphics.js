// How much of the world to draw.
//
// Four settings, and the honest version of what each one trades. The numbers
// here were picked against Intel integrated graphics, which is where this
// game is slow: the costs that matter are the shadow pass, the pixel count
// and how much scenery is submitted, roughly in that order. Triangles barely
// register next to any of them.
//
// `high` is deliberately the look the game has always had, so nobody who
// liked it has to go hunting for it.

export const QUALITY = {
  low: {
    id: 'low',
    label: 'Low',
    hint: 'Bare road. For laptops that need the frames.',
    // Render below the display's own resolution and let it scale up. This is
    // the single biggest lever there is and costs no geometry at all.
    pixelRatio: 0.8,
    shadows: 'off',
    shadowMap: 1024,
    softShadows: false,
    sceneryShadows: false,
    trees: 0.4,
    buildings: 0.45,
    birds: false,
    distance: 0.78,
    anisotropy: 1,
    roadPixels: 512,
    roadGrain: false,
    groundBump: false,
    effects: false,
    heavy: false,
    livingTrees: false,
    grass: false,
    cityGrid: false,
    dust: false,
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    hint: 'Most of the city, and a shadow under your own car.',
    pixelRatio: 1,
    shadows: 'player',
    shadowMap: 1024,
    softShadows: false,
    sceneryShadows: false,
    trees: 0.7,
    buildings: 0.75,
    birds: true,
    distance: 0.9,
    anisotropy: 4,
    roadPixels: 1024,
    roadGrain: false,
    groundBump: true,
    effects: false,
    heavy: false,
    livingTrees: false,
    grass: false,
    cityGrid: false,
    dust: false,
  },
  high: {
    id: 'high',
    label: 'High',
    hint: 'The full street, lit and shadowed.',
    pixelRatio: 2,
    shadows: 'player',
    shadowMap: 2048,
    softShadows: true,
    sceneryShadows: true,
    trees: 1,
    buildings: 1,
    birds: true,
    distance: 1,
    anisotropy: 8,
    roadPixels: 1024,
    roadGrain: false,
    groundBump: true,
    effects: false,
    heavy: false,
    livingTrees: false,
    grass: false,
    cityGrid: false,
    dust: false,
  },
  // Everything above is the same world drawn harder. Everything in `god` is
  // a different one: trees grown branch by branch instead of repeated, grass
  // instead of paving, a laid-out city instead of a scattered one. None of
  // it is downloaded unless it is picked.
  extreme: {
    id: 'extreme',
    label: 'Extreme',
    hint: 'Everything, every car casting, and the air going past.',
    pixelRatio: 2,
    // Every car on the grid casts, not just yours. This is the expensive one.
    shadows: 'all',
    shadowMap: 4096,
    softShadows: true,
    sceneryShadows: true,
    trees: 1.35,
    buildings: 1.3,
    birds: true,
    distance: 1.25,
    anisotropy: 16,
    roadPixels: 2048,
    roadGrain: true,
    groundBump: true,
    // Streaking air at speed, and flame out of the pipes on the overrun.
    effects: true,
    heavy: false,
    livingTrees: false,
    grass: false,
    cityGrid: false,
    dust: false,
  },
  god: {
    id: 'god',
    label: 'God level',
    hint: 'A different world. Grown trees, grass, grit off the road.',
    pixelRatio: 2,
    shadows: 'all',
    shadowMap: 4096,
    softShadows: true,
    sceneryShadows: true,
    trees: 1.5,
    buildings: 1.6,
    birds: true,
    distance: 1.4,
    anisotropy: 16,
    roadPixels: 2048,
    roadGrain: true,
    groundBump: true,
    effects: true,
    // Warn before it is used, and say why. This is the one setting that can
    // turn a playable race into a slideshow, and the only one whose track
    // takes noticeably longer to build.
    heavy: true,
    // Trees grown branch by branch and bent by the wind in the vertex
    // shader, rather than four low-poly prototypes repeated down the verge.
    livingTrees: true,
    // Grass, with blades in it, instead of paving.
    grass: true,
    // Streets rather than scattered blocks.
    cityGrid: true,
    // Grit lifted off the road by a car going past.
    dust: true,
  },
}

export const QUALITY_IDS = ['low', 'medium', 'high', 'extreme', 'god']
export const DEFAULT_QUALITY = 'high'

export const isQualityId = (id) => QUALITY_IDS.includes(id)
export const qualityOrDefault = (id) => (isQualityId(id) ? id : DEFAULT_QUALITY)

// Field of view, in degrees. 62 is what the chase camera has always used; the
// top of the range is wide enough to see the barriers go past, which is the
// point of asking for it.
export const MIN_FOV = 55
export const MAX_FOV = 100
export const DEFAULT_FOV = 62

export const cleanFov = (value) => {
  const n = Math.round(Number(value) || DEFAULT_FOV)
  return Math.min(MAX_FOV, Math.max(MIN_FOV, n))
}

// Which settings are baked into the world when it is built, rather than being
// flipped on the renderer. Changing one of these means the track has to be
// laid again - which is why the pause menu does it while the race is stopped.
const BUILD_KEYS = [
  'trees',
  'buildings',
  'anisotropy',
  'roadPixels',
  'roadGrain',
  'groundBump',
  'livingTrees',
  'grass',
  'cityGrid',
]

export function needsRebuild(fromId, toId) {
  const a = QUALITY[qualityOrDefault(fromId)]
  const b = QUALITY[qualityOrDefault(toId)]
  return BUILD_KEYS.some((key) => a[key] !== b[key])
}

// Whether a setting needs its own download, its own loading time and its own
// warning. Asked before a race starts, and long before the module it stands
// for is anywhere near the page.
export const isHeavy = (id) => !!QUALITY[qualityOrDefault(id)].heavy
