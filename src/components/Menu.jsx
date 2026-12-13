import { useRef, useState } from 'react'
import {
  DEFAULT_BOTS,
  DIFFICULTIES,
  MAX_BOTS,
  MIN_BOTS,
} from '../data/difficulty.js'
import '../styles/menu.css'

export default function Menu({ onPlay, initial }) {
  const [difficultyId, setDifficultyId] = useState(
    initial?.difficultyId ?? 'medium',
  )
  const [botCount, setBotCount] = useState(initial?.botCount ?? DEFAULT_BOTS)
  const cardRefs = useRef([])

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

  const play = () => onPlay({ difficultyId, botCount })

  return (
    <div className="menu">
      <p className="menu__tagline">
        Pick your opponents, pick your poison, and out-type them to the line.
      </p>

      <section className="menu__section">
        <h2 className="menu__heading">Difficulty</h2>
        <div className="menu__grid" role="radiogroup" aria-label="Difficulty">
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
                <span className="tier__speed">
                  bots {d.botWpm[0]}&ndash;{d.botWpm[1]} wpm
                </span>
              </button>
            )
          })}
        </div>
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

      <button type="button" className="btn btn--play" onClick={play}>
        Play
      </button>
    </div>
  )
}
