import { formatTime, ordinal } from '../engine/stats.js'
import WpmChart from './WpmChart.jsx'
import MistakeList from './MistakeList.jsx'
import '../styles/results.css'

export default function Results({
  results,
  onReplay,
  onMenu,
  replayLabel = 'Race again',
  menuLabel = 'Change settings',
}) {
  if (!results) return null
  const { standings, stats, difficulty, topSpeedKmh } = results
  const me = standings.find((r) => r.isPlayer)
  const won = me.place === 1

  return (
    <div className="results">
      <header className={`verdict ${won ? 'verdict--win' : ''}`}>
        <span className="verdict__place">{ordinal(me.place)}</span>
        <span className="verdict__of">
          of {standings.length} on {difficulty.label}
        </span>
        <p className="verdict__line">
          {won
            ? 'You out-typed the whole field.'
            : `${standings[0].name} crossed first — ${formatTime(Math.abs(me.gapMs ?? 0))} ahead of you.`}
        </p>
      </header>

      <div className="results__actions">
        <button className="btn btn--play" onClick={onReplay}>
          {replayLabel}
        </button>
        <button className="btn btn--ghost" onClick={onMenu}>
          {menuLabel}
        </button>
      </div>

      <section className="statgrid">
        <Stat value={stats.netWpm} label="net wpm" hero />
        <Stat value={`${stats.accuracy}%`} label="accuracy" />
        <Stat value={stats.grossWpm} label="gross wpm" />
        <Stat value={`${topSpeedKmh}`} label="top speed km/h" />
        <Stat value={formatTime(stats.elapsedMs)} label="typing time" />
        <Stat value={stats.correctCount} label="correct chars" />
        <Stat value={stats.errorCount} label="wrong keys" />
        {stats.consistency != null && (
          <Stat value={`${stats.consistency}%`} label="consistency" />
        )}
      </section>

      <section className="standings">
        <h3 className="standings__title">Final standings</h3>
        <ol className="standings__list">
          {standings.map((r) => (
            <li
              key={r.id}
              className={`standing ${r.isPlayer ? 'standing--you' : ''}`}
              style={{ '--accent': r.accent }}
            >
              <span className="standing__place">{ordinal(r.place)}</span>
              <span className="standing__dot" aria-hidden="true" />
              <span className="standing__name">{r.name}</span>
              <span className="standing__meta">
                {r.finishedAt != null
                  ? formatTime(r.finishedAt)
                  : `${Math.round(r.progress * 100)}% — did not finish`}
                {r.targetWpm != null && (
                  <span className="standing__wpm"> · {r.targetWpm} wpm</span>
                )}
              </span>
              <span className="standing__gap">
                {r.gapMs ? `+${formatTime(r.gapMs)}` : r.finishedAt != null ? 'winner' : ''}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <WpmChart samples={stats.samples} errorEvents={stats.errorEvents} />

      <MistakeList
        mistakes={stats.mistakes}
        missedKeys={stats.missedKeys}
        errorCount={stats.errorCount}
      />

    </div>
  )
}

const Stat = ({ value, label, hero }) => (
  <div className={`stat ${hero ? 'stat--hero' : ''}`}>
    <span className="stat__value">{value}</span>
    <span className="stat__label">{label}</span>
  </div>
)
