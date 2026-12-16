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
    wind: false,
    air: false,
    exhaust: false,
    heavy: false,
    livingTrees: false,
    grass: false,
    cityGrid: false,
    dust: false,
    // Ramps and nitro are gameplay, not rendering, so every tier gets them -
    // Custom is the only place either can be turned off.
    ramps: true,
    nitro: true,
    names: true,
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
    wind: false,
    air: false,
    exhaust: false,
    heavy: false,
    livingTrees: false,
    grass: false,
    cityGrid: false,
    dust: false,
    // Ramps and nitro are gameplay, not rendering, so every tier gets them -
    // Custom is the only place either can be turned off.
    ramps: true,
    nitro: true,
    names: true,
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
    // The roadside wood sways now too, not just God level's grown trees.
    // It costs a few lines in a vertex shader already compiled for every
    // leaf on the verge, so there was no reason to keep it locked away.
    wind: true,
    air: false,
    exhaust: false,
    heavy: false,
    livingTrees: false,
    grass: false,
    cityGrid: false,
    dust: false,
    // Ramps and nitro are gameplay, not rendering, so every tier gets them -
    // Custom is the only place either can be turned off.
    ramps: true,
    nitro: true,
    names: true,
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
    wind: true,
    // Streaking air at speed, and flame out of the pipes on the overrun.
    air: true,
    exhaust: true,
    heavy: false,
    livingTrees: false,
    grass: false,
    cityGrid: false,
    dust: false,
    // Ramps and nitro are gameplay, not rendering, so every tier gets them -
    // Custom is the only place either can be turned off.
    ramps: true,
    nitro: true,
    names: true,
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
    wind: true,
    air: true,
    exhaust: true,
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
    ramps: true,
    nitro: true,
    names: true,
  },
}

// --- Custom: every one of the above is a fixed mix: a player who wants more
// trees than Medium but none of God level's download picks between presets
// that were never built for that. Custom replaces the mix with eleven
// separate dials, each one answering a single question rather than a vague
// "how much".
//
// It is resolved into the same shape as every other tier - `resolveCustom`
// below - so the renderer never has to know a setting came from a dropdown
// rather than a preset. `QUALITY.custom` is kept up to date in place by
// `setCustomQuality`, which is the one exception to this file being static
// data: everything that reads `QUALITY[id]` still just reads it.

export const DENSITY_LEVELS = ['none', 'some', 'many']
const DENSITY_LABEL = { none: 'None', some: 'Some', many: 'Many' }
// Matched to the numbers low/medium/high/extreme already use for the same
// knobs, so "many" is not a fourth, more extreme tier of its own.
const DENSITY_VALUE = { none: 0, some: 0.7, many: 1.35 }

// How much of a building or a tree is real: the four procedural blocks and
// fifteen low-poly prototypes every other setting draws, versus the thirty
// modelled buildings and twenty grown trees God level introduced. Basic is
// everything this game has always drawn; Realistic is what used to cost a
// separate "God level" to see at all - and still costs what it always did,
// here as there. Buildings at Realistic download thirty models the first
// time they're picked, same as God level; trees at Realistic do not, since
// growing them is computed, not fetched.
export const STYLE_LEVELS = ['basic', 'realistic']
const STYLE_LABEL = { basic: 'Basic', realistic: 'Realistic' }
export const STYLE_OPTIONS = STYLE_LEVELS.map((id) => ({ id, label: STYLE_LABEL[id] }))

export const LIGHTING_LEVELS = ['high', 'medium', 'none']
const LIGHTING_LABEL = { high: 'High', medium: 'Medium', none: 'None' }
// Shadow resolution and whether the scenery itself casts. The master on/off
// switch is the separate Shadows toggle; this only picks how good the
// shadows are once that toggle is on.
const LIGHTING_PROFILE = {
  high: { shadowMap: 4096, softShadows: true, sceneryShadows: true },
  medium: { shadowMap: 1536, softShadows: true, sceneryShadows: false },
  none: { shadowMap: 512, softShadows: false, sceneryShadows: false },
}

export const RESOLUTION_LEVELS = ['high', 'medium', 'low']
const RESOLUTION_LABEL = { high: 'High', medium: 'Medium', low: 'Low' }
const RESOLUTION_PROFILE = {
  high: { pixelRatio: 2, anisotropy: 16, roadPixels: 2048, roadGrain: true, groundBump: true },
  medium: { pixelRatio: 1, anisotropy: 4, roadPixels: 1024, roadGrain: false, groundBump: true },
  low: { pixelRatio: 0.8, anisotropy: 1, roadPixels: 512, roadGrain: false, groundBump: false },
}

// Car graphics upgrades one car, not the grid: it is always the player's
// own, built to Garage-showroom quality - clearcoat paint and, at God level,
// real glass - while every bot keeps the cheap material the race has always
// used. Eleven cars built that way measured 5fps on integrated graphics once
// already (see carKit.js); one car built that way is what the showroom does
// on every preview, which is fine. God and Extreme also let every car on
// the grid cast a shadow rather than just yours - the other expensive thing
// this slider can ask for.
export const CAR_GRAPHICS_LEVELS = ['god', 'extreme', 'high', 'medium', 'low']
const CAR_GRAPHICS_LABEL = {
  god: 'God', extreme: 'Extreme', high: 'High', medium: 'Medium', low: 'Low',
}

export const MIN_RENDER_DISTANCE = 0.6
export const MAX_RENDER_DISTANCE = 1.6

export const DEFAULT_CUSTOM_SETTINGS = {
  buildings: 'some',
  buildingType: 'basic',
  trees: 'some',
  treeType: 'basic',
  wind: true,
  dust: true,
  exhaust: true,
  shadows: true,
  lighting: 'high',
  birds: true,
  carGraphics: 'high',
  resolution: 'high',
  distance: 1,
  ramps: true,
  nitro: true,
  names: true,
}

// The one place a settings object turns into a tier. Everything downstream
// of `QUALITY[id]` is unchanged by that - it is just another tier once this
// has run.
export function resolveCustomQuality(settings = {}) {
  const s = { ...DEFAULT_CUSTOM_SETTINGS, ...settings }
  const light = LIGHTING_PROFILE[s.lighting] ?? LIGHTING_PROFILE.high
  const res = RESOLUTION_PROFILE[s.resolution] ?? RESOLUTION_PROFILE.high
  // Every car casting is the same cost whether God or Extreme asked for it;
  // only the player's own material changes between those two.
  const allCast = s.carGraphics === 'god' || s.carGraphics === 'extreme'
  const realBuildings = s.buildingType === 'realistic'
  const realTrees = s.treeType === 'realistic'
  return {
    id: 'custom',
    label: 'Custom',
    hint: 'Your own mix of everything below.',
    pixelRatio: res.pixelRatio,
    shadows: !s.shadows ? 'off' : allCast ? 'all' : 'player',
    shadowMap: light.shadowMap,
    softShadows: light.softShadows,
    sceneryShadows: light.sceneryShadows,
    trees: DENSITY_VALUE[s.trees] ?? DENSITY_VALUE.some,
    buildings: DENSITY_VALUE[s.buildings] ?? DENSITY_VALUE.some,
    birds: !!s.birds,
    distance: Math.min(MAX_RENDER_DISTANCE, Math.max(MIN_RENDER_DISTANCE, Number(s.distance) || 1)),
    anisotropy: res.anisotropy,
    roadPixels: res.roadPixels,
    roadGrain: res.roadGrain,
    groundBump: res.groundBump,
    wind: !!s.wind,
    air: !!s.wind,
    exhaust: !!s.exhaust,
    // Realistic buildings are the thirty modelled ones, laid out street by
    // street - God level's own `cityGrid` flag, reused rather than
    // reinvented. Realistic trees are God level's grown ones the same way.
    // Only the buildings side is a download, so only it asks for the
    // warning; growing trees costs time, not bytes.
    heavy: realBuildings,
    livingTrees: realTrees,
    grass: false,
    cityGrid: realBuildings,
    dust: !!s.dust,
    carGraphics: s.carGraphics,
    ramps: !!s.ramps,
    nitro: !!s.nitro,
    names: !!s.names,
  }
}

// `QUALITY.custom` is mutated in place rather than replaced, so anything
// that already holds a reference to it - a running race's `this.quality`
// lookup included - sees the new numbers on its very next read.
export function setCustomQuality(settings) {
  Object.assign(QUALITY.custom, resolveCustomQuality(settings))
  return QUALITY.custom
}

QUALITY.custom = resolveCustomQuality(DEFAULT_CUSTOM_SETTINGS)

export const QUALITY_IDS = ['low', 'medium', 'high', 'extreme', 'god', 'custom']
export const DEFAULT_QUALITY = 'high'

export const DENSITY_OPTIONS = DENSITY_LEVELS.map((id) => ({ id, label: DENSITY_LABEL[id] }))
export const LIGHTING_OPTIONS = LIGHTING_LEVELS.map((id) => ({ id, label: LIGHTING_LABEL[id] }))
export const RESOLUTION_OPTIONS = RESOLUTION_LEVELS.map((id) => ({ id, label: RESOLUTION_LABEL[id] }))
export const CAR_GRAPHICS_OPTIONS = CAR_GRAPHICS_LEVELS.map((id) => ({
  id,
  label: CAR_GRAPHICS_LABEL[id],
}))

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
export const BUILD_KEYS = [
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

// Whether a setting needs its own download, its own loading time and its own
// warning. Asked before a race starts, and long before the module it stands
// for is anywhere near the page.
export const isHeavy = (id) => !!QUALITY[qualityOrDefault(id)].heavy
