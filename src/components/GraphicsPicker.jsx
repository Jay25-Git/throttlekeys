import { useState } from 'react'
import {
  CAR_GRAPHICS_OPTIONS,
  DEFAULT_CUSTOM_SETTINGS,
  DEFAULT_FOV,
  DENSITY_OPTIONS,
  LIGHTING_OPTIONS,
  MAX_FOV,
  MAX_RENDER_DISTANCE,
  MIN_FOV,
  MIN_RENDER_DISTANCE,
  QUALITY,
  QUALITY_IDS,
  RESOLUTION_OPTIONS,
  STYLE_OPTIONS,
  isHeavy,
} from '../data/graphics.js'
import '../styles/graphics.css'

// How much of the world to draw, and how much of it to fit on screen.
//
// Both settings are yours alone. They describe the machine the game is being
// played on, not the race everyone is in, so in a room nobody else is
// affected by them and the host does not get to decide them for you.
export default function GraphicsPicker({
  quality,
  onQuality,
  customSettings,
  onCustomSettings,
  fov,
  onFov,
  compact = false,
}) {
  // God level is asked about rather than simply applied. It is the one
  // setting that can turn a playable race into a slideshow, and the only
  // one that makes the player wait at the loading bar for a download.
  const [asking, setAsking] = useState(null)
  // Custom has eleven controls in it - too many to drop inline into a page
  // that already has a difficulty card and a slider on it, so it gets its
  // own dialog instead, the same way the heavy warning does.
  const [customOpen, setCustomOpen] = useState(false)

  const choose = (id) => {
    if (id === 'custom') {
      onQuality(id)
      setCustomOpen(true)
      return
    }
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

      {quality === 'custom' && (
        <button type="button" className="gfx__editcustom" onClick={() => setCustomOpen(true)}>
          Edit your custom settings
        </button>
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

      {customOpen && (
        <CustomDialog
          settings={customSettings ?? DEFAULT_CUSTOM_SETTINGS}
          onChange={onCustomSettings}
          onClose={() => setCustomOpen(false)}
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

// Twelve dials rather than four fixed mixes. A dropdown where there are three
// or more named choices, a toggle where the only question is on or off, and
// one slider for the one setting that is already a number.
const TOGGLES = [
  { key: 'wind', label: 'Wind animation', hint: 'Trees and grass swaying.' },
  { key: 'dust', label: 'Road dust', hint: 'Grit lifted off the road at speed.' },
  { key: 'exhaust', label: 'Exhaust', hint: 'Flame out of the pipes under power.' },
  { key: 'shadows', label: 'Shadows', hint: 'Cast by the car and the scenery.' },
  { key: 'birds', label: 'Birds', hint: 'A flock over the city.' },
  { key: 'ramps', label: 'Ramps', hint: 'Jumps on the straights. Takes effect next race.' },
  {
    key: 'nitro',
    label: 'Nitro boost',
    hint: 'A clean, brisk streak earns three seconds of boost.',
  },
  { key: 'names', label: 'Display names', hint: 'Show each racer’s name over their car.' },
]

// Its own dialog, not a panel that unfolds in the page: eleven controls is
// enough that it wants a page of its own, and closing it is an action you
// take on purpose rather than a side effect of scrolling past it.
function CustomDialog({ settings, onChange, onClose }) {
  return (
    <div
      className="customdialog"
      role="dialog"
      aria-modal="true"
      aria-label="Custom graphics settings"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="customdialog__card">
        <header className="customdialog__head">
          <h3 className="customdialog__title">Custom graphics</h3>
          <button
            type="button"
            className="customdialog__close"
            aria-label="Close"
            onClick={onClose}
          >
            &times;
          </button>
        </header>
        <CustomSettings settings={settings} onChange={onChange} />
        <div className="customdialog__actions">
          <button type="button" className="btn btn--play" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  )
}

function CustomSettings({ settings, onChange }) {
  const s = { ...DEFAULT_CUSTOM_SETTINGS, ...settings }
  const set = (patch) => onChange?.({ ...s, ...patch })
  const distFill =
    ((s.distance - MIN_RENDER_DISTANCE) / (MAX_RENDER_DISTANCE - MIN_RENDER_DISTANCE)) * 100

  return (
    <div className="gfx__custom">
      <div className="gfx__customrow">
        <Field
          label="Buildings"
          value={s.buildings}
          options={DENSITY_OPTIONS}
          onChange={(v) => set({ buildings: v })}
        />
        <Field
          label="Trees"
          value={s.trees}
          options={DENSITY_OPTIONS}
          onChange={(v) => set({ trees: v })}
        />
      </div>

      <div className="gfx__customrow">
        <Field
          label="Building type"
          value={s.buildingType}
          options={STYLE_OPTIONS}
          onChange={(v) => set({ buildingType: v })}
        />
        <Field
          label="Tree type"
          value={s.treeType}
          options={STYLE_OPTIONS}
          onChange={(v) => set({ treeType: v })}
        />
      </div>
      {(s.buildingType === 'realistic' || s.treeType === 'realistic') && (
        <p className="gfx__custominfo">
          {s.buildingType === 'realistic'
            ? 'Realistic buildings download thirty modelled buildings the first time they’re picked, the same as God level.'
            : 'Realistic trees take longer to build the track - they are grown, not repeated - but nothing is downloaded for them.'}
        </p>
      )}

      <div className="gfx__customrow">
        <Field
          label="Lighting"
          value={s.lighting}
          options={LIGHTING_OPTIONS}
          onChange={(v) => set({ lighting: v })}
        />
        <Field
          label="Render resolution"
          value={s.resolution}
          options={RESOLUTION_OPTIONS}
          onChange={(v) => set({ resolution: v })}
        />
      </div>

      <Field
        label="Car graphics"
        value={s.carGraphics}
        options={CAR_GRAPHICS_OPTIONS}
        onChange={(v) => set({ carGraphics: v })}
      />

      <div className="gfx__toggles">
        {TOGGLES.map((t) => (
          <button
            key={t.key}
            type="button"
            className={`gfxtoggle ${s[t.key] ? 'gfxtoggle--on' : ''}`}
            role="switch"
            aria-checked={!!s[t.key]}
            title={t.hint}
            onClick={() => set({ [t.key]: !s[t.key] })}
          >
            <span className="gfxtoggle__label">{t.label}</span>
            <span className="gfxtoggle__state">{s[t.key] ? 'On' : 'Off'}</span>
          </button>
        ))}
      </div>

      <label className="gfx__fov" style={{ '--fill': `${distFill.toFixed(1)}%` }}>
        <span className="gfx__fovhead">
          Render distance <strong>{s.distance.toFixed(2)}&times;</strong>
        </span>
        <input
          className="slider__input"
          type="range"
          min={MIN_RENDER_DISTANCE}
          max={MAX_RENDER_DISTANCE}
          step={0.05}
          value={s.distance}
          aria-label="Render distance"
          onChange={(e) => set({ distance: Number(e.target.value) })}
        />
      </label>
    </div>
  )
}

// A labelled dropdown. `options` is `{ id, label }[]`; three or more choices
// is a `<select>`, not a row of buttons fighting each other for width.
function Field({ label, value, options, onChange }) {
  return (
    <label className="gfxfield">
      <span className="gfxfield__label">{label}</span>
      <select
        className="gfxfield__select"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}
