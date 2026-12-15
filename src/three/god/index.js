// God level, loaded on demand.
//
// This module and everything it imports is split into its own bundle. A
// player on any other setting never downloads the tree library, never
// compiles the grass shader and never pays for a line of it; a player on
// this one waits a few seconds at the loading bar while it arrives and the
// trees are grown, which is what the warning is for.

let loaded = null

export function loadGodLevel() {
  // Cached, so switching between God level and anything else from the pause
  // menu downloads it once per session rather than once per race.
  if (!loaded) {
    loaded = Promise.all([
      import('./livingTrees.js'),
      import('./grassVerge.js'),
      import('./roadDust.js'),
      import('./cityKit.js'),
    ]).then(([trees, grass, dust, city]) => ({
      plantLivingTrees: trees.plantLivingTrees,
      buildGrassVerge: grass.buildGrassVerge,
      RoadDust: dust.RoadDust,
      loadCity: city.loadCity,
      buildCity: city.buildCity,
    }))
  }
  return loaded
}
