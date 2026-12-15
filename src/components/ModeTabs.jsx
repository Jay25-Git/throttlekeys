import { MODES, MODE_IDS } from '../data/modes.js'
import '../styles/modetabs.css'

// Which test you are here for, directly under the header.
//
// A tab rather than a setting buried in the menu: it is the first decision,
// it changes what the rest of the page is for, and it should be switchable
// without scrolling past everything else.
export default function ModeTabs({ mode, onMode }) {
  return (
    <nav className="modetabs" aria-label="Game mode">
      <div className="modetabs__row" role="tablist">
        {MODE_IDS.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={mode === id}
            className={`modetab ${mode === id ? 'modetab--on' : ''}`}
            onClick={() => onMode(id)}
          >
            {MODES[id].label}
          </button>
        ))}
      </div>
      <p className="modetabs__blurb">{MODES[mode]?.blurb}</p>
    </nav>
  )
}
