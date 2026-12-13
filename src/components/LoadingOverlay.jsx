export default function LoadingOverlay({ progress, label }) {
  const pct = Math.round(Math.min(1, Math.max(0, progress)) * 100)
  return (
    <div className="loader" role="status" aria-live="polite">
      <div className="loader__panel">
        <p className="loader__pct">{pct}%</p>
        <div
          className="loader__track"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Building the track"
        >
          <div className="loader__fill" style={{ width: `${pct}%` }} />
        </div>
        <p className="loader__label">{label ?? 'Loading'}</p>
      </div>
    </div>
  )
}
