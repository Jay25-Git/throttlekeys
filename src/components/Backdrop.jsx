import { useEffect, useRef } from 'react'
import '../styles/backdrop.css'

// The grid behind the menus, bent around the cursor.
//
// The pointer acts like a mass sitting on the grid: lines near it are pulled
// inwards and curve, lines far from it stay straight, and a soft orange glow
// sits in the well. Move away and the grid relaxes back.
//
// This is drawn on a canvas rather than built from elements. A grid of divs
// can only be translated as rigid rectangles - the lines would step towards
// the cursor rather than curve into it - and bending is the whole point.
//
// The pointer is tracked on the window rather than on the canvas. The menu
// column sits over the middle of the screen, and a canvas underneath it never
// sees the pointer at all.

// Spacing of the grid, and how far its influence reaches, as a fraction of
// the smaller side of the window.
const CELL_DIVISOR = 11
const MIN_CELL = 64
const REACH = 0.3

// How hard the well pulls, as a fraction of a cell, and how finely the lines
// are sampled. Eight pixels is enough to read as a curve rather than a kink.
const PULL = 1.25
const STEP = 8

export default function Backdrop() {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const quiet = matchMedia?.('(prefers-reduced-motion: reduce)')
    let w = 0
    let h = 0
    let cell = 0
    let dpr = 1

    // Where the pointer is, and where the grid currently believes it is. The
    // second chases the first, which is what stops the well snapping about.
    const pointer = { x: -9999, y: -9999, strength: 0 }
    const well = { x: -9999, y: -9999, strength: 0 }
    let frame = 0

    const resize = () => {
      dpr = Math.min(devicePixelRatio || 1, 2)
      w = innerWidth
      h = innerHeight
      cell = Math.max(MIN_CELL, Math.round(Math.min(w, h) / CELL_DIVISOR))
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      canvas.style.width = `${w}px`
      canvas.style.height = `${h}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    // Pull a point towards the well, falling off with distance. The shift is
    // capped below the distance itself so nothing can cross over the centre
    // and turn the grid inside out.
    const reach = () => Math.min(w, h) * REACH
    const warp = (x, y, out) => {
      const dx = well.x - x
      const dy = well.y - y
      const d = Math.hypot(dx, dy)
      if (d < 0.01 || well.strength < 0.001) {
        out[0] = x
        out[1] = y
        return
      }
      const r = reach()
      const falloff = Math.exp(-(d * d) / (2 * (r * 0.45) ** 2))
      const shift = Math.min(cell * PULL * falloff * well.strength, d * 0.82)
      out[0] = x + (dx / d) * shift
      out[1] = y + (dy / d) * shift
    }

    const point = [0, 0]

    const strokeLines = () => {
      // Verticals, then horizontals, both sampled finely enough to curve.
      for (let x = 0; x <= w + cell; x += cell) {
        ctx.beginPath()
        for (let y = -STEP; y <= h + STEP; y += STEP) {
          warp(x, y, point)
          if (y <= -STEP) ctx.moveTo(point[0], point[1])
          else ctx.lineTo(point[0], point[1])
        }
        ctx.stroke()
      }
      for (let y = 0; y <= h + cell; y += cell) {
        ctx.beginPath()
        for (let x = -STEP; x <= w + STEP; x += STEP) {
          warp(x, y, point)
          if (x <= -STEP) ctx.moveTo(point[0], point[1])
          else ctx.lineTo(point[0], point[1])
        }
        ctx.stroke()
      }
    }

    const draw = () => {
      ctx.clearRect(0, 0, w, h)

      // The grid itself, faint.
      ctx.lineWidth = 1
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.055)'
      strokeLines()

      if (well.strength > 0.004) {
        const r = reach()
        // The same lines again in orange, through a gradient centred on the
        // well, so only the bent part of the grid glows.
        const line = ctx.createRadialGradient(well.x, well.y, 0, well.x, well.y, r)
        const a = well.strength
        line.addColorStop(0, `rgba(255, 90, 31, ${0.95 * a})`)
        line.addColorStop(0.45, `rgba(255, 90, 31, ${0.4 * a})`)
        line.addColorStop(1, 'rgba(255, 90, 31, 0)')
        ctx.strokeStyle = line
        ctx.lineWidth = 1.6
        strokeLines()

        // And the light in the bottom of the well.
        const glow = ctx.createRadialGradient(well.x, well.y, 0, well.x, well.y, r * 0.8)
        glow.addColorStop(0, `rgba(255, 90, 31, ${0.22 * a})`)
        glow.addColorStop(0.5, `rgba(255, 90, 31, ${0.07 * a})`)
        glow.addColorStop(1, 'rgba(255, 90, 31, 0)')
        ctx.fillStyle = glow
        ctx.fillRect(0, 0, w, h)
      }
    }

    const tick = () => {
      // Chase the pointer. The well eases in and out rather than teleporting,
      // which is what makes it feel like weight rather than a cursor sprite.
      const ease = 0.18
      if (well.x < -9000) {
        well.x = pointer.x
        well.y = pointer.y
      }
      well.x += (pointer.x - well.x) * ease
      well.y += (pointer.y - well.y) * ease
      well.strength += (pointer.strength - well.strength) * 0.12

      draw()

      const moving =
        Math.abs(pointer.x - well.x) > 0.4 ||
        Math.abs(pointer.y - well.y) > 0.4 ||
        Math.abs(pointer.strength - well.strength) > 0.004
      // Stop the loop once everything has settled: a still grid costs nothing.
      frame = moving ? requestAnimationFrame(tick) : 0
    }

    const wake = () => {
      if (!frame) frame = requestAnimationFrame(tick)
    }

    const onMove = (e) => {
      pointer.x = e.clientX
      pointer.y = e.clientY
      pointer.strength = 1
      wake()
    }
    const onLeave = () => {
      pointer.strength = 0
      wake()
    }

    resize()
    if (quiet?.matches) {
      draw() // a still grid, no well
    } else {
      addEventListener('pointermove', onMove, { passive: true })
      addEventListener('pointerdown', onMove, { passive: true })
      document.addEventListener('pointerleave', onLeave)
      addEventListener('blur', onLeave)
      draw()
    }
    const onResize = () => {
      resize()
      wake()
      draw()
    }
    addEventListener('resize', onResize)

    return () => {
      cancelAnimationFrame(frame)
      removeEventListener('pointermove', onMove)
      removeEventListener('pointerdown', onMove)
      document.removeEventListener('pointerleave', onLeave)
      removeEventListener('blur', onLeave)
      removeEventListener('resize', onResize)
    }
  }, [])

  return <canvas ref={canvasRef} className="tilegrid" aria-hidden="true" />
}
