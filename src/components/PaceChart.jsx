import { useMemo, useRef, useState } from 'react'
import '../styles/chart.css'

// Pace over the course of a run: words a minute in the type test, clicks a
// second in the click test. Same chart either way - only the unit on the
// axis and the markers change, since a click cannot be wrong.

// Geometry in viewBox units; the SVG scales to its container.
const W = 720
const H = 260
const PAD = { top: 24, right: 18, bottom: 34, left: 46 }
const PLOT_W = W - PAD.left - PAD.right
const PLOT_H = H - PAD.top - PAD.bottom

export default function PaceChart({ samples, errorEvents, unit = 'wpm', unitLong = 'words per minute' }) {
  const [hover, setHover] = useState(null)
  const svgRef = useRef(null)

  const model = useMemo(() => buildModel(samples, errorEvents), [samples, errorEvents])

  if (!model) {
    return (
      <section className="chart">
        <h3 className="chart__title">Speed over time</h3>
        <p className="chart__empty">Race was too short to chart.</p>
      </section>
    )
  }

  const { points, errors, yMax, xMaxSec, peak, last } = model

  const onMove = (e) => {
    const rect = svgRef.current.getBoundingClientRect()
    const xUnits = ((e.clientX - rect.left) / rect.width) * W
    const frac = (xUnits - PAD.left) / PLOT_W
    if (frac < -0.05 || frac > 1.05) return setHover(null)
    const targetSec = Math.min(Math.max(frac, 0), 1) * xMaxSec
    let best = points[0]
    for (const p of points) {
      if (Math.abs(p.sec - targetSec) < Math.abs(best.sec - targetSec)) best = p
    }
    setHover(best)
  }

  return (
    <section className="chart">
      <div className="chart__head">
        <h3 className="chart__title">Your speed over the race</h3>
        <p className="chart__note">
          <span className="chart__swatch chart__swatch--err" aria-hidden="true" />
          mistake
        </p>
      </div>

      <svg
        ref={svgRef}
        className="chart__svg"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Line chart of pace. Peak ${peak.rate} ${unitLong} at ${peak.sec.toFixed(1)} seconds, finishing at ${last.rate}.${errors.length ? ` ${errors.length} mistakes marked.` : ''}`}
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
      >
        {yTicks(yMax).map((t) => (
          <g key={t}>
            <line
              className="chart__grid"
              x1={PAD.left}
              x2={W - PAD.right}
              y1={yOf(t, yMax)}
              y2={yOf(t, yMax)}
            />
            <text className="chart__tick" x={PAD.left - 10} y={yOf(t, yMax) + 4} textAnchor="end">
              {t}
            </text>
          </g>
        ))}

        <line
          className="chart__axis"
          x1={PAD.left}
          x2={W - PAD.right}
          y1={PAD.top + PLOT_H}
          y2={PAD.top + PLOT_H}
        />

        {xTicks(xMaxSec).map((sec) => (
          <text
            key={sec}
            className="chart__tick"
            x={xOf(sec, xMaxSec)}
            y={H - 10}
            textAnchor="middle"
          >
            {sec}s
          </text>
        ))}

        <path className="chart__area" d={areaPath(points, yMax, xMaxSec)} />
        <path className="chart__line" d={linePath(points, yMax, xMaxSec)} />

        {errors.map((err, i) => (
          <circle
            key={i}
            className="chart__err"
            cx={xOf(err.sec, xMaxSec)}
            cy={yOf(err.rate, yMax)}
            r="4.5"
          >
            <title>{`Typed ${err.actual} instead of ${err.expected}`}</title>
          </circle>
        ))}

        <g className="chart__peak">
          <circle cx={xOf(peak.sec, xMaxSec)} cy={yOf(peak.rate, yMax)} r="4" />
          <text
            x={clamp(xOf(peak.sec, xMaxSec), PAD.left + 28, W - PAD.right - 28)}
            y={yOf(peak.rate, yMax) - 12}
            textAnchor="middle"
          >
            peak {peak.rate}
          </text>
        </g>

        {hover && (
          <g>
            <line
              className="chart__crosshair"
              x1={xOf(hover.sec, xMaxSec)}
              x2={xOf(hover.sec, xMaxSec)}
              y1={PAD.top}
              y2={PAD.top + PLOT_H}
            />
            <circle
              className="chart__dot"
              cx={xOf(hover.sec, xMaxSec)}
              cy={yOf(hover.rate, yMax)}
              r="5"
            />
          </g>
        )}
      </svg>

      {hover && (
        <div
          className="chart__tooltip"
          style={{ left: `${((xOf(hover.sec, xMaxSec) / W) * 100).toFixed(2)}%` }}
        >
          <strong>{hover.rate} {unit}</strong>
          <span>at {hover.sec.toFixed(1)}s</span>
        </div>
      )}

      <details className="chart__table">
        <summary>View as table</summary>
        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>Speed ({unit})</th>
            </tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.sec}>
                <td>{p.sec.toFixed(1)}s</td>
                <td>{p.rate}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  )
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const xOf = (sec, xMaxSec) => PAD.left + (xMaxSec ? sec / xMaxSec : 0) * PLOT_W
const yOf = (rate, yMax) => PAD.top + PLOT_H - (yMax ? rate / yMax : 0) * PLOT_H

function buildModel(samples, errorEvents) {
  // The first second is noise while the rolling window fills up.
  const usable = (samples ?? []).filter((s) => s.t >= 1000)
  if (usable.length < 3) return null

  // Anchor at a standing start: the line then spans the whole race, so a
  // mistake made in the first second still lands somewhere real on it.
  const points = [
    { sec: 0, rate: 0 },
    ...usable.map((s) => ({ sec: s.t / 1000, rate: Math.max(0, s.rate) })),
  ]
  const xMaxSec = points[points.length - 1].sec
  const rawMax = Math.max(...points.map((p) => p.rate), 10)
  const yMax = niceCeil(rawMax)

  const rateAt = (sec) => {
    let best = points[0]
    for (const p of points) if (Math.abs(p.sec - sec) < Math.abs(best.sec - sec)) best = p
    return best.rate
  }

  const errors = (errorEvents ?? []).map((e) => ({
    ...e,
    sec: e.t / 1000,
    rate: rateAt(e.t / 1000),
  }))

  const peak = points.reduce((a, c) => (c.rate > a.rate ? c : a), points[0])
  return { points, errors, yMax, xMaxSec, peak, last: points[points.length - 1] }
}

const linePath = (points, yMax, xMaxSec) =>
  points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(p.sec, xMaxSec).toFixed(1)} ${yOf(p.rate, yMax).toFixed(1)}`)
    .join(' ')

const areaPath = (points, yMax, xMaxSec) => {
  const base = PAD.top + PLOT_H
  const first = xOf(points[0].sec, xMaxSec).toFixed(1)
  const lastX = xOf(points[points.length - 1].sec, xMaxSec).toFixed(1)
  return `${linePath(points, yMax, xMaxSec)} L${lastX} ${base} L${first} ${base} Z`
}

// Round the axis top up to four whole, readable divisions - so ticks read
// 0/25/50/75/100, never 0/163/325/488.
const Y_STEPS = [2, 5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 80, 100, 125, 150, 200, 250, 500, 1000]

function niceCeil(rawMax) {
  const needed = (rawMax * 1.05) / 4
  const step = Y_STEPS.find((s) => s >= needed) ?? Math.ceil(needed / 1000) * 1000
  return step * 4
}

function yTicks(yMax) {
  const step = yMax / 4
  return [0, step, step * 2, step * 3, yMax]
}

function xTicks(xMaxSec) {
  const step = niceStep(xMaxSec / 5)
  const out = []
  for (let s = 0; s <= xMaxSec + 0.001; s += step) out.push(Math.round(s * 10) / 10)
  return out
}

const niceStep = (raw) => [1, 2, 5, 10, 15, 30, 60].find((s) => s >= raw) ?? 60
