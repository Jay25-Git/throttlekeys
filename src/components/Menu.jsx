import { useRef, useState } from 'react'
import {
  DEFAULT_BOTS,
  DEFAULT_LEVEL,
  DEFAULT_RACE_M,
  DIFFICULTIES,
  MAX_BOTS,
  MAX_LEVEL,
  MAX_RACE_M,
  MIN_BOTS,
  MIN_LEVEL,
  MIN_RACE_M,
  RACE_STEP_M,
  describeRace,
} from '../data/difficulty.js'
import { describePace, describeRate, getMode } from '../data/modes.js'
import { CARS, paintHex } from '../three/carKit.js'
import { TIMES, TIME_IDS } from '../three/env.js'
import MusicPicker from './MusicPicker.jsx'
import GraphicsPicker from './GraphicsPicker.jsx'
import PlayButton from './PlayButton.jsx'
import '../styles/menu.css'

export default function Menu({
  onPlay,
  initial,
  mode,
  onOnline,
  carId,
  carPaint,
  timeOfDay,
  onTimeOfDay,
  music,
  onMusic,
  musicRotate,
  onMusicRotate,
  quality,
  onQuality,
  customSettings,
  onCustomSettings,
  fov,
  onFov,
  onGarage,
}) {
  const [difficultyId, setDifficultyId] = useState(initial?.difficultyId ?? 'medium')
  const [botCount, setBotCount] = useState(initial?.botCount ?? DEFAULT_BOTS)
  const [botLevel, setBotLevel] = useState(initial?.botLevel ?? DEFAULT_LEVEL)
  const [raceMeters, setRaceMeters] = useState(initial?.raceMeters ?? DEFAULT_RACE_M)
  const cardRefs = useRef([])
  const test = getMode(mode)

  // Arrow keys walk the difficulty row; Enter plays straight from a card.
  const onCardKeyDown = (e, index) => {
    const delta = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (delta) {
      e.preventDefault()
      const next = (index + delta + DIFFICULTIES.length) % DIFFICULTIES.length
      setDifficultyId(DIFFICULTIES[next].id)
      cardRefs.current[next]?.focus()
    } else if (e.key === 'Enter') {
      e.preventDefault()
      play()
    }
  }

  const play = () =>
    onPlay({
      mode,
      difficultyId,
      botCount,
      botLevel,
      raceMeters,
      carId,
      carPaint,
      timeOfDay,
      music,
      musicRotate,
    })

  return (
    <div className="menu">
      <p className="menu__tagline">
        {test.hasText
          ? 'Pick your words, set the pace, and out-type the grid to the line.'
          : 'Set the pace, and out-click the grid to the line.'}
      </p>

      <div className="menu__play">
        <PlayButton label="Play" onPlay={play} />
        <button type="button" className="btn" onClick={onOnline}>
          Race other people
        </button>
      </div>

      <section className="menu__section">
        <h2 className="menu__heading">Your car</h2>
        <button type="button" className="carpick" onClick={onGarage}>
          <span
            className="carpick__dot"
            style={{
              '--swatch': `#${paintHex(carPaint, carId).toString(16).padStart(6, '0')}`,
            }}
            aria-hidden="true"
          />
          <span className="carpick__name">{CARS[carId].label}</span>
          <span className="carpick__go">Change</span>
        </button>
      </section>

      <section className="menu__section">
        <h2 className="menu__heading">Music</h2>
        <MusicPicker
          playlist={music}
          rotate={musicRotate}
          onPlaylist={onMusic}
          onRotate={onMusicRotate}
        />
      </section>

      <section className="menu__section">
        <h2 className="menu__heading">Time of day</h2>
        <div className="whenrow" role="radiogroup" aria-label="Time of day">
          {TIME_IDS.map((id) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={timeOfDay === id}
              className={`whenopt ${timeOfDay === id ? 'whenopt--on' : ''}`}
              onClick={() => onTimeOfDay(id)}
            >
              <span className="whenopt__label">{TIMES[id].label}</span>
              <span className="whenopt__hint">{TIMES[id].hint}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Nothing to read in the click test, so nothing to choose. */}
      {test.hasText && (
      <section className="menu__section">
        <h2 className="menu__heading">What you type</h2>
        <div className="menu__grid" role="radiogroup" aria-label="Text difficulty">
          {DIFFICULTIES.map((d, i) => {
            const selected = d.id === difficultyId
            return (
              <button
                key={d.id}
                ref={(el) => (cardRefs.current[i] = el)}
                type="button"
                role="radio"
                aria-checked={selected}
                tabIndex={selected ? 0 : -1}
                className={`tier ${selected ? 'tier--on' : ''}`}
                style={{ '--accent': d.accent }}
                onClick={() => setDifficultyId(d.id)}
                onKeyDown={(e) => onCardKeyDown(e, i)}
              >
                <span className="tier__name">{d.label}</span>
                <span className="tier__blurb">{d.blurb}</span>
              </button>
            )
          })}
        </div>
      </section>
      )}

      <section className="menu__section">
        <h2 className="menu__heading">Opponent level</h2>
        <Slider
          label="Opponent level"
          min={MIN_LEVEL}
          max={MAX_LEVEL}
          step={1}
          value={botLevel}
          onChange={setBotLevel}
          readout={`Level ${botLevel}`}
          caption={`${describePace(mode, botLevel)} — about ${describeRate(mode, botLevel)}`}
          format={(v) => `Level ${v}`}
        />
      </section>

      <section className="menu__section">
        <h2 className="menu__heading">Race length</h2>
        <Slider
          label="Race length"
          min={MIN_RACE_M}
          max={MAX_RACE_M}
          step={RACE_STEP_M}
          value={raceMeters}
          onChange={setRaceMeters}
          readout={`${(raceMeters / 1000).toFixed(1)} km`}
          caption={`${describeRace(raceMeters)} — ${raceMeters} m, roughly ${Math.round(
            raceMeters / test.metresPerUnit,
          )} ${test.unit}`}
          format={(v) => `${v} metres`}
        />
      </section>

      <section className="menu__section">
        <h2 className="menu__heading">Opponents</h2>
        <div className="stepper">
          <button
            type="button"
            className="stepper__btn"
            onClick={() => setBotCount((n) => Math.max(MIN_BOTS, n - 1))}
            disabled={botCount <= MIN_BOTS}
            aria-label="Fewer opponents"
          >
            &minus;
          </button>
          <div className="stepper__value">
            <strong>{botCount}</strong>
            <span>bots</span>
          </div>
          <button
            type="button"
            className="stepper__btn"
            onClick={() => setBotCount((n) => Math.min(MAX_BOTS, n + 1))}
            disabled={botCount >= MAX_BOTS}
            aria-label="More opponents"
          >
            +
          </button>
          <p className="stepper__hint">
            {botCount + 1} cars on the grid &mdash; {MIN_BOTS} to {MAX_BOTS} opponents.
          </p>
        </div>
      </section>

      <section className="menu__section">
        <h2 className="menu__heading">Graphics</h2>
        <p className="menu__note">
          Yours, not the race&rsquo;s. You can change both of these mid-race
          from the pause menu.
        </p>
        <GraphicsPicker
          quality={quality}
          onQuality={onQuality}
          customSettings={customSettings}
          onCustomSettings={onCustomSettings}
          fov={fov}
          onFov={onFov}
        />
      </section>
    </div>
  )
}

// A native range input, restyled. Keeping the real control means drag, click,
// arrow keys, Home/End and screen readers all work without reimplementing them.
export function Slider({ label, min, max, step, value, onChange, readout, caption, format }) {
  const pct = ((value - min) / (max - min)) * 100
  return (
    <div className="slider" style={{ '--fill': `${pct}%` }}>
      <div className="slider__head">
        <strong className="slider__readout">{readout}</strong>
        <span className="slider__bounds">
          {format(min)} &ndash; {format(max)}
        </span>
      </div>
      <input
        className="slider__input"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        aria-valuetext={format(value)}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <p className="slider__caption">{caption}</p>
    </div>
  )
}
