import { useCallback, useRef, useState } from 'react'
import '../styles/clickpad.css'

// The click test's throttle: the whole road is the pedal.
//
// It sits under the HUD and over the canvas, so anywhere that is not a
// control counts. `pointerdown` rather than `click`, for two reasons - a
// click only lands when the button comes back up, which costs a clicker real
// pace, and pointer events cover a finger on a phone without a second path.
//
// Repeat keyboard presses are not an accepted input: this is a click test.

// Ripples are removed on their own timer rather than on animation end, which
// does not fire reliably when a hundred of them are being spawned a minute.
const RIPPLE_MS = 420

export default function ClickPad({ onClick, clicks, active, prompt }) {
  const [ripples, setRipples] = useState([])
  const nextId = useRef(0)

  const press = useCallback(
    (e) => {
      if (!active) return
      // Middle and right buttons are for the browser, not the throttle.
      if (e.button !== undefined && e.button !== 0) return
      onClick()

      const id = nextId.current++
      const rect = e.currentTarget.getBoundingClientRect()
      setRipples((list) => [
        ...list.slice(-11),
        { id, x: e.clientX - rect.left, y: e.clientY - rect.top },
      ])
      setTimeout(() => setRipples((list) => list.filter((r) => r.id !== id)), RIPPLE_MS)
    },
    [active, onClick],
  )

  return (
    <div
      className="clickpad"
      onPointerDown={press}
      role="button"
      tabIndex={-1}
      aria-label={prompt}
    >
      {ripples.map((r) => (
        <span
          key={r.id}
          className="clickpad__ripple"
          style={{ left: `${r.x}px`, top: `${r.y}px` }}
          aria-hidden="true"
        />
      ))}

      <div className={`clickpad__panel ${clicks > 0 ? 'clickpad__panel--going' : ''}`}>
        {clicks > 0 ? (
          <>
            <strong className="clickpad__count">{clicks}</strong>
            <span className="clickpad__unit">clicks</span>
          </>
        ) : (
          <span className="clickpad__prompt">{prompt}</span>
        )}
      </div>
    </div>
  )
}
