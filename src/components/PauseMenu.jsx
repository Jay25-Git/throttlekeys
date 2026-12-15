import GraphicsPicker from './GraphicsPicker.jsx'
import '../styles/graphics.css'

// A stopped race, with the settings worth changing once you can see what
// they do to the road in front of you.
//
// Only offline. The clock, the bots and the typing all stop together, and
// every timestamp the result is built from is moved forward when it starts
// again, so a pause costs nothing and gains nothing.
export default function PauseMenu({
  quality,
  onQuality,
  customSettings,
  onCustomSettings,
  fov,
  onFov,
  onResume,
  onQuit,
}) {
  return (
    <div className="pause" role="dialog" aria-modal="true" aria-label="Paused">
      <div className="pause__card">
        <header className="pause__head">
          <h2 className="pause__title">Paused</h2>
          <p className="pause__note">
            The clock has stopped. Nothing you do here counts against your time.
          </p>
        </header>

        <section className="pause__section">
          <h3 className="pause__heading">Graphics</h3>
          <GraphicsPicker
            quality={quality}
            onQuality={onQuality}
            customSettings={customSettings}
            onCustomSettings={onCustomSettings}
            fov={fov}
            onFov={onFov}
          />
        </section>

        <div className="pause__actions">
          <button type="button" className="btn btn--play" onClick={onResume}>
            Resume <kbd>Esc</kbd>
          </button>
          <button type="button" className="btn btn--ghost" onClick={onQuit}>
            Forfeit the race
          </button>
        </div>
      </div>
    </div>
  )
}
