import { useState } from 'react'
import {
  DEFAULT_FOV,
  MAX_FOV,
  MIN_FOV,
  QUALITY,
  QUALITY_IDS,
  isHeavy,
} from '../data/graphics.js'
import '../styles/graphics.css'

// How much of the world to draw, and how much of it to fit on screen.
//
// Both settings are yours alone. They describe the machine the game is being
// played on, not the race everyone is in, so in a room nobody else is
// affected by them and the host does not get to decide them for you.
export default function GraphicsPicker({ quality, fov, onQuality, onFov, compact = false }) {
  // God level is asked about rather than simply applied. It is the one
  // setting that can turn a playable race into a slideshow, and the only
  // one that makes the player wait at the loading bar for a download.
  const [asking, setAsking] = useState(null)

  const choose = (id) => {
    if (isHeavy(id) && id !== quality) setAsking(id)
    else onQuality(id)
  }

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
              className={`gfxopt ${quality === id ? 'gfxopt--on' : ''} ${
                tier.heavy ? 'gfxopt--heavy' : ''
              }`}
              onClick={() => choose(id)}
            >
              <span className="gfxopt__label">{tier.label}</span>
              {!compact && <span className="gfxopt__hint">{tier.hint}</span>}
            </button>
          )
        })}
      </div>

      {quality === 'god' && (
        <p className="gfx__warned" role="status">
          God level is on. The track takes longer to build, and the frame rate
          is the price of it.
        </p>
      )}

      <label className="gfx__fov" style={{ '--fill': `${fill.toFixed(1)}%` }}>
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

      {asking && (
        <HeavyWarning
          tier={QUALITY[asking]}
          onConfirm={() => {
            onQuality(asking)
            setAsking(null)
          }}
          onCancel={() => setAsking(null)}
        />
      )}
    </div>
  )
}

// Said plainly and once. Somebody who turns this on and finds the game
// unplayable should not be able to say they were not told.
function HeavyWarning({ tier, onConfirm, onCancel }) {
  return (
    <div className="warnbox" role="alertdialog" aria-modal="true" aria-label={`${tier.label} warning`}>
      <div className="warnbox__card">
        <h3 className="warnbox__title">{tier.label} needs a serious machine</h3>
        <p className="warnbox__line">
          This is not the same world drawn harder. Every tree is grown branch
          by branch and bends in the wind, the verge is a field of real grass
          blades, the city is laid out street by street, every car casts a
          shadow, and the road throws grit up behind you.
        </p>
        <p className="warnbox__line">
          On a laptop with integrated graphics it will not hold a frame rate.
          It also downloads extra and takes several seconds longer to build
          the track once you press Play, every time.
        </p>
        <div className="warnbox__actions">
          <button type="button" className="btn btn--play" onClick={onConfirm}>
            I understand, turn it on
          </button>
          <button type="button" className="btn btn--ghost" onClick={onCancel}>
            Leave it alone
          </button>
        </div>
      </div>
    </div>
  )
}
