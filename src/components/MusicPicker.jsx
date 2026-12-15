import {
  MAX_ROTATE_SECONDS,
  MAX_START_SECONDS,
  MIN_ROTATE_SECONDS,
  TRACKS,
  cleanStart,
  formatSeconds,
  trackById,
} from '../data/music.js'
import '../styles/music.css'

// Pick the tracks, the order they play in, and where each one starts.
//
// The start time is per track and is the second playback begins at, so a song
// with a long intro can be cued straight to the part worth driving to. It is
// kept with the track rather than applied globally - the running order is a
// list of `{ id, start }`.
//
// Everyone sets their own: in a room this edits your soundtrack only, not the
// host's, which is why there is nothing here to send anywhere.
export default function MusicPicker({ playlist, rotate, onPlaylist, onRotate, readOnly = false }) {
  const chosen = playlist.filter((entry) => trackById(entry.id))
  const rest = TRACKS.filter((t) => !chosen.some((entry) => entry.id === t.id))

  const move = (from, to) => {
    if (to < 0 || to >= chosen.length) return
    const next = chosen.slice()
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    onPlaylist(next)
  }

  const setStart = (index, value) => {
    onPlaylist(
      chosen.map((entry, i) =>
        i === index ? { ...entry, start: value === '' ? 0 : cleanStart(value) } : entry,
      ),
    )
  }

  if (readOnly) {
    return (
      <div className="music">
        {chosen.length === 0 ? (
          <p className="music__empty">No music picked.</p>
        ) : (
          <ol className="music__order">
            {chosen.map(({ id, start }, i) => {
              const track = trackById(id)
              return (
                <li key={id} className="music__row">
                  <span className="music__n">{i + 1}</span>
                  <span className="music__title">
                    {track.title} <span className="music__artist">{track.artist}</span>
                  </span>
                  {start > 0 && <span className="music__artist">from {formatSeconds(start)}</span>}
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
          {chosen.map(({ id, start }, i) => {
            const track = trackById(id)
            return (
              <li key={id} className="music__row">
                <span className="music__n">{i + 1}</span>
                <span className="music__title">
                  {track.title} <span className="music__artist">{track.artist}</span>
                </span>
                <label className="music__start">
                  <span>from</span>
                  <input
                    type="number"
                    className="field__input music__from"
                    min={0}
                    max={MAX_START_SECONDS}
                    step={5}
                    // Blank rather than 0, so an untouched track reads as
                    // "from the beginning" instead of a setting someone made.
                    value={start > 0 ? start : ''}
                    placeholder="0"
                    aria-label={`Start ${track.title} at, in seconds`}
                    onChange={(e) => setStart(i, e.target.value)}
                  />
                  <span>{start > 0 ? `s · ${formatSeconds(start)}` : 's'}</span>
                </label>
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
                    onClick={() => onPlaylist(chosen.filter((entry) => entry.id !== id))}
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
              onClick={() => onPlaylist([...chosen, { id: track.id, start: 0 }])}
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
