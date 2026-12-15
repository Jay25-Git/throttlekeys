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

// A press held this long stops being a click and starts being the clicker's
// own way of reversing - Ctrl+Shift for the rest of the game, a long press
// here, since there is no keyboard this test asks anyone to touch.
const REVERSE_HOLD_MS = 220

export default function ClickPad({ onClick, onReverse, clicks, active, prompt }) {
  const [ripples, setRipples] = useState([])
  const nextId = useRef(0)
  const holdTimer = useRef(null)
  const reversingRef = useRef(false)

  const endHold = useCallback(() => {
    clearTimeout(holdTimer.current)
    if (reversingRef.current) {
      reversingRef.current = false
      onReverse?.(false)
    }
  }, [onReverse])

  const press = useCallback(
    (e) => {
      if (!active) return
      // Middle and right buttons are for the browser, not the throttle.
      if (e.button !== undefined && e.button !== 0) return

      const id = nextId.current++
      const rect = e.currentTarget.getBoundingClientRect()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top

      // The click itself is charged immediately, same as ever - a press
      // that turns into a hold only starts reversing after it, so letting
      // go early still banked the one click it always would have.
      onClick()
      setRipples((list) => [...list.slice(-11), { id, x, y }])
      setTimeout(() => setRipples((list) => list.filter((r) => r.id !== id)), RIPPLE_MS)

      clearTimeout(holdTimer.current)
      holdTimer.current = setTimeout(() => {
        reversingRef.current = true
        onReverse?.(true)
      }, REVERSE_HOLD_MS)
    },
    [active, onClick, onReverse],
  )

  return (
    <div
      className="clickpad"
      onPointerDown={press}
      onPointerUp={endHold}
      onPointerLeave={endHold}
      onPointerCancel={endHold}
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
