import { useEffect, useRef, useState } from 'react'
import Showroom from '../three/showroom.js'
import { CARS, CAR_IDS, PAINTS, paintHex } from '../three/carKit.js'
import '../styles/garage.css'

// Pick your car. One turntable, five cars, drag to turn.
//
// The heavy models are only fetched when they are actually put on the
// turntable, so opening the garage costs one car, not six megabytes.
export default function Garage({ selected, selectedPaint, onSelect, onClose }) {
  const canvasRef = useRef(null)
  const showroomRef = useRef(null)
  const [viewing, setViewing] = useState(selected)
  const [paint, setPaint] = useState(selectedPaint ?? 'factory')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const showroom = new Showroom(canvasRef.current)
    showroomRef.current = showroom

    const onResize = () => showroom.onResize()
    window.addEventListener('resize', onResize)
    const observer = new ResizeObserver(onResize)
    observer.observe(canvasRef.current)

    return () => {
      window.removeEventListener('resize', onResize)
      observer.disconnect()
      showroom.dispose()
      showroomRef.current = null
    }
  }, [])

  useEffect(() => {
    const showroom = showroomRef.current
    if (!showroom) return
    let cancelled = false
    setLoading(true)
    showroom.show(viewing, paintHex(paint, viewing)).then(() => {
      if (!cancelled) setLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [viewing])

  useEffect(() => {
    showroomRef.current?.setPaint(paintHex(paint, viewing))
  }, [paint, viewing])

  // Wheel to zoom. Registered by hand because preventDefault needs a
  // non-passive listener, and without it the page scrolls instead.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const onWheel = (e) => {
      e.preventDefault()
      showroomRef.current?.setZoom(e.deltaY > 0 ? 1.1 : 0.9)
    }
    canvas.addEventListener('wheel', onWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', onWheel)
  }, [])

  // Drag to turn the car; it idles back into its own slow spin on release.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let last = null
    const down = (e) => {
      last = { x: e.clientX, y: e.clientY }
      showroomRef.current && (showroomRef.current.dragging = true)
      canvas.setPointerCapture?.(e.pointerId)
    }
    const move = (e) => {
      if (last == null) return
      showroomRef.current?.drag(e.clientX - last.x, e.clientY - last.y)
      last = { x: e.clientX, y: e.clientY }
    }
    const up = () => {
      last = null
      showroomRef.current && (showroomRef.current.dragging = false)
    }
    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [])

  const car = CARS[viewing]

  return (
    <div className="garage">
      <header className="garage__head">
        <h2 className="garage__title">Your car</h2>
        <p className="garage__lede">
          Drag to turn it and to look over the roof, scroll to zoom, and paint
          it how you like.
        </p>
      </header>

      <div className="garage__stage">
        <canvas ref={canvasRef} className="garage__canvas" aria-label={`${car.label}, turning`} />
        {loading && <p className="garage__loading">Rolling it out…</p>}
        <div className="garage__zoom">
          <button
            type="button"
            className="zoombtn"
            aria-label="Zoom in"
            onClick={() => showroomRef.current?.setZoom(0.85)}
          >
            +
          </button>
          <button
            type="button"
            className="zoombtn"
            aria-label="Zoom out"
            onClick={() => showroomRef.current?.setZoom(1.18)}
          >
            &minus;
          </button>
        </div>
      </div>

      <p className="garage__spec">
        <strong>{car.label}</strong> — {car.blurb}
        <span className="garage__tris">{car.triangles.toLocaleString()} triangles</span>
      </p>

      <div className="garage__paints" role="radiogroup" aria-label="Paint">
        {PAINTS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={p.id === paint}
            aria-label={p.label}
            title={p.label}
            className={`paint ${p.id === paint ? 'paint--on' : ''} ${
              p.id === 'factory' ? 'paint--factory' : ''
            }`}
            style={{
              '--swatch': `#${paintHex(p.id, viewing).toString(16).padStart(6, '0')}`,
            }}
            onClick={() => setPaint(p.id)}
          />
        ))}
      </div>

      <div className="garage__picker" role="radiogroup" aria-label="Car">
        {CAR_IDS.map((id) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={id === viewing}
            className={`carchip ${id === viewing ? 'carchip--on' : ''} ${
              id === selected ? 'carchip--yours' : ''
            }`}
            style={{ '--swatch': `#${CARS[id].paint.toString(16).padStart(6, '0')}` }}
            onClick={() => setViewing(id)}
          >
            <span className="carchip__dot" aria-hidden="true" />
            {CARS[id].label}
          </button>
        ))}
      </div>

      <div className="garage__actions">
        <button
          type="button"
          className="btn btn--play"
          disabled={loading}
          onClick={() => {
            onSelect(viewing, paint)
            onClose()
          }}
        >
          {viewing === selected ? 'Keep this one' : `Drive the ${car.label}`}
        </button>
        <button type="button" className="btn btn--ghost" onClick={onClose}>
          Back
        </button>
      </div>
    </div>
  )
}
