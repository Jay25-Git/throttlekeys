import {
  DEFAULT_FOV,
  MAX_FOV,
  MIN_FOV,
  QUALITY,
  QUALITY_IDS,
} from '../data/graphics.js'
import '../styles/graphics.css'

// How much of the world to draw, and how much of it to fit on screen.
//
// Both settings are yours alone. They describe the machine the game is being
// played on, not the race everyone is in, so in a room nobody else is
// affected by them and the host does not get to decide them for you.
export default function GraphicsPicker({ quality, fov, onQuality, onFov, compact = false }) {
  // The track fills itself up to the thumb; the slider reads the proportion
  // off a custom property, same as the ones on the menu.
  const fill = ((fov - MIN_FOV) / (MAX_FOV - MIN_FOV)) * 100
  return (
    <div className={`gfx ${compact ? 'gfx--compact' : ''}`}>
      <div className="gfx__tiers" role="radiogroup" aria-label="Graphics quality">
        {QUALITY_IDS.map((id) => {
          const tier = QUALITY[id]
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={quality === id}
              className={`gfxopt ${quality === id ? 'gfxopt--on' : ''}`}
              onClick={() => onQuality(id)}
            >
              <span className="gfxopt__label">{tier.label}</span>
              {!compact && <span className="gfxopt__hint">{tier.hint}</span>}
            </button>
          )
        })}
      </div>

      <label className="gfx__fov" style={{ '--fill': fill.toFixed(1) + '%' }}>
        <span className="gfx__fovhead">
          Field of view <strong>{fov}&deg;</strong>
        </span>
        <input
          className="slider__input"
          type="range"
          min={MIN_FOV}
          max={MAX_FOV}
          step={1}
          value={fov}
          aria-label="Field of view"
          aria-valuetext={`${fov} degrees`}
          onChange={(e) => onFov(Number(e.target.value))}
        />
        <span className="gfx__fovnote">
          {fov === DEFAULT_FOV
            ? 'The default. Wider shows more road and more of what you are passing.'
            : fov > DEFAULT_FOV
              ? 'Wide. More of the street in frame, and it all goes past faster.'
              : 'Narrow. Tighter on the car, and the road ahead reads longer.'}
        </span>
      </label>
    </div>
  )
}
