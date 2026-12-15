const CAMERAS = [
  { id: 'chase', label: 'Chase', hint: 'Behind the car' },
  { id: 'cockpit', label: 'Cockpit', hint: 'Over the bonnet' },
]

// Shown on the grid once the track is built: pick a camera, look around, then
// start when you are ready.
export default function StartGate({ cameraMode, onCamera, mirror, onMirror, onStart, prompt }) {
  return (
    <div className="gate">
      <div className="gate__panel">
        <p className="gate__eyebrow">On the grid</p>

        <div className="gate__cameras" role="radiogroup" aria-label="Camera">
          {CAMERAS.map((c) => (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={cameraMode === c.id}
              className={`camopt ${cameraMode === c.id ? 'camopt--on' : ''}`}
              onClick={() => onCamera(c.id)}
            >
              <span className="camopt__label">{c.label}</span>
              <span className="camopt__hint">{c.hint}</span>
            </button>
          ))}
        </div>

        <label className="gate__toggle">
          <input type="checkbox" checked={mirror} onChange={(e) => onMirror(e.target.checked)} />
          <span>Rear-view mirror</span>
        </label>

        {prompt && <p className="gate__prompt">{prompt}</p>}

        <button type="button" className="btn btn--play gate__start" onClick={onStart} autoFocus>
          Start race
        </button>

        <p className="gate__keys">
          <kbd>F5</kbd> switch camera · <kbd>F2</kbd> mirror · <kbd>Esc</kbd> quit
        </p>
      </div>
    </div>
  )
}
