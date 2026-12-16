import { formatTime, ordinal } from '../engine/stats.js'

const MAX_DIAL_KMH = 320
const DIAL_SWEEP = 240 // degrees of travel on the speedometer

export default function RaceHud({ hud, cameraMode, mirror }) {
  if (!hud) return null
  const dial = Math.min(hud.kmh / MAX_DIAL_KMH, 1)

  return (
    <>
      {hud.lowMomentum && (
        <p className="lowmomentum" role="alert">
          LOW MOMENTUM!! Hold <kbd>Ctrl</kbd>+<kbd>Shift</kbd>
          {hud.mode === 'click' ? ' (or press and hold)' : ''} to reverse and build momentum
        </p>
      )}

      <div className="hud hud--left">
        <Speedo
          kmh={hud.kmh}
          dial={dial}
          stalled={hud.stalled}
          reversing={hud.reversing}
          hint={hud.mode === 'click' ? 'Click to accelerate' : 'Type to accelerate'}
        />
        <div className="hud__pills">
          <Pill label={hud.rateLabel} value={hud.rate} />
          {/* A click cannot be wrong, so there is no accuracy to report -
              the count of them is the number worth watching instead. */}
          {hud.mode === 'click' ? (
            <Pill label={hud.unitLabel} value={hud.units} />
          ) : (
            <Pill label="accuracy" value={`${hud.accuracy}%`} />
          )}
          <Pill label="time" value={formatTime(hud.elapsedMs)} />
          {hud.fps > 0 && <Pill label="fps" value={hud.fps} />}
        </div>
        {hud.nitroUsesLeft > 0 && !hud.nitro && (
          <div
            className="nitrobar"
            role="progressbar"
            aria-label="Nitro charging"
            aria-valuenow={Math.round(hud.nitroCharge * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <i style={{ width: `${hud.nitroCharge * 100}%` }} />
          </div>
        )}
        {hud.nitro && (
          <div className="nitrotank" role="status" aria-label="Nitro boost active">
            <NitroIcon />
            <span>NITRO</span>
          </div>
        )}
      </div>

      <div className="hud hud--right">
        <div className="position">
          <span className="position__place">{ordinal(hud.place)}</span>
          <span className="position__of">of {hud.fieldSize}</span>
        </div>

        <p className="viewkeys">
          <kbd>F5</kbd> {cameraMode === 'cockpit' ? 'cockpit' : 'chase'} &middot;{' '}
          <kbd>F2</kbd> mirror {mirror ? 'on' : 'off'}
        </p>

        <ol className="board">
          {hud.board.map((r) => (
            <li
              key={r.id}
              className={`board__row ${r.isPlayer ? 'board__row--you' : ''}`}
              style={{ '--accent': r.accent }}
            >
              <span className="board__place">{r.place}</span>
              <span className="board__dot" aria-hidden="true" />
              <span className="board__name">{r.name}</span>
              <span className="board__bar" aria-hidden="true">
                <i style={{ width: `${r.progress * 100}%` }} />
              </span>
              <span className="board__pct">{Math.round(r.progress * 100)}%</span>
            </li>
          ))}
        </ol>
      </div>
    </>
  )
}

function Speedo({ kmh, dial, stalled, reversing, hint }) {
  // 2px stroke on a 100-unit arc; the sweep is drawn with a dash offset.
  const R = 42
  const circumference = 2 * Math.PI * R
  const visible = (DIAL_SWEEP / 360) * circumference

  return (
    <div className={`speedo ${stalled ? 'speedo--stalled' : ''} ${reversing ? 'speedo--reversing' : ''}`}>
      <svg viewBox="0 0 110 110" className="speedo__svg" aria-hidden="true">
        <g transform="rotate(150 55 55)">
          <circle
            className="speedo__track"
            cx="55"
            cy="55"
            r={R}
            strokeDasharray={`${visible} ${circumference}`}
          />
          <circle
            className="speedo__fill"
            cx="55"
            cy="55"
            r={R}
            strokeDasharray={`${visible * dial} ${circumference}`}
          />
        </g>
      </svg>
      <div className="speedo__read">
        <strong>{kmh}</strong>
        <span>km/h</span>
      </div>
      {stalled && <p className="speedo__hint">{hint}</p>}
    </div>
  )
}

const Pill = ({ label, value }) => (
  <div className="pill">
    <span className="pill__value">{value}</span>
    <span className="pill__label">{label}</span>
  </div>
)

// A tank, not a flame - the flame is already out the back of the car, and
// something the HUD can blink in one corner is the thing that actually
// gets noticed over a shoulder.
const NitroIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <rect x="7" y="2" width="10" height="4" rx="1.4" fill="currentColor" />
    <rect x="5" y="6" width="14" height="16" rx="3" fill="currentColor" />
    <path d="M9 10 L15 10 L11.5 15 L14 15 L9.5 20 L10.8 15.2 L8.2 15.2 Z" fill="#0e0e11" />
  </svg>
)
