import {
  MAX_ROTATE_SECONDS,
  MIN_ROTATE_SECONDS,
  TRACKS,
  trackById,
} from '../data/music.js'
import '../styles/music.css'

// Pick the tracks and the order they play in.
//
// Used twice: on the menu, where it edits your own race, and in a room, where
// only the host can change it and everyone else sees what was chosen. The
// read-only form is the same list, which matters - a guest should be able to
// see the running order, not just a count.
export default function MusicPicker({ playlist, rotate, onPlaylist, onRotate, readOnly = false }) {
  const chosen = playlist.filter((id) => trackById(id))
  const rest = TRACKS.filter((t) => !chosen.includes(t.id))

  const move = (from, to) => {
    if (to < 0 || to >= chosen.length) return
    const next = chosen.slice()
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    onPlaylist(next)
  }

  if (readOnly) {
    return (
      <div className="music">
        {chosen.length === 0 ? (
          <p className="music__empty">The host has not picked any music.</p>
        ) : (
          <ol className="music__order">
            {chosen.map((id, i) => {
              const track = trackById(id)
              return (
                <li key={id} className="music__row">
                  <span className="music__n">{i + 1}</span>
                  <span className="music__title">
                    {track.title} <span className="music__artist">{track.artist}</span>
                  </span>
                </li>
              )
            })}
          </ol>
        )}
        <p className="music__note">
          {rotate > 0
            ? `Changing song every ${rotate} seconds.`
            : 'Each song plays to the end.'}
        </p>
      </div>
    )
  }

  return (
    <div className="music">
      {chosen.length > 0 && (
        <ol className="music__order">
          {chosen.map((id, i) => {
            const track = trackById(id)
            return (
              <li key={id} className="music__row">
                <span className="music__n">{i + 1}</span>
                <span className="music__title">
                  {track.title} <span className="music__artist">{track.artist}</span>
                </span>
                <span className="music__controls">
                  <button
                    type="button"
                    className="music__btn"
                    aria-label={`Move ${track.title} earlier`}
                    disabled={i === 0}
                    onClick={() => move(i, i - 1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="music__btn"
                    aria-label={`Move ${track.title} later`}
                    disabled={i === chosen.length - 1}
                    onClick={() => move(i, i + 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="music__btn music__btn--drop"
                    aria-label={`Remove ${track.title}`}
                    onClick={() => onPlaylist(chosen.filter((x) => x !== id))}
                  >
                    ×
                  </button>
                </span>
              </li>
            )
          })}
        </ol>
      )}

      {rest.length > 0 && (
        <div className="music__pool">
          {rest.map((track) => (
            <button
              key={track.id}
              type="button"
              className="music__add"
              onClick={() => onPlaylist([...chosen, track.id])}
            >
              + {track.title}
            </button>
          ))}
        </div>
      )}

      <label className="music__rotate">
        <span>Change song every</span>
        <input
          type="number"
          className="field__input music__secs"
          min={MIN_ROTATE_SECONDS}
          max={MAX_ROTATE_SECONDS}
          step={5}
          // Empty rather than 0, so the box does not read as "every 0 seconds".
          value={rotate > 0 ? rotate : ''}
          placeholder="—"
          onChange={(e) => onRotate(e.target.value === '' ? 0 : Number(e.target.value))}
        />
        <span>seconds</span>
        {rotate > 0 && (
          <button type="button" className="music__btn" onClick={() => onRotate(0)}>
            Play each to the end
          </button>
        )}
      </label>
    </div>
  )
}
