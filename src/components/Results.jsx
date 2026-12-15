import { formatTime, ordinal } from '../engine/stats.js'
import { MODES } from '../data/modes.js'
import PaceChart from './PaceChart.jsx'
import MistakeList from './MistakeList.jsx'
import '../styles/results.css'

// The scoreboard, which has two stories to tell.
//
// The type test is about accuracy as much as speed, so it gets the mistake
// breakdown and the missed-key strip. A click cannot be wrong, so the click
// test drops all of that and says the three things that are left: how fast,
// how many, and how evenly.
export default function Results({
  results,
  onReplay,
  onMenu,
  replayLabel = 'Race again',
  menuLabel = 'Change settings',
}) {
  if (!results) return null
  const { standings, stats, difficulty, topSpeedKmh } = results
  const mode = results.mode ?? MODES.type
  const me = standings.find((r) => r.isPlayer)
  const won = me.place === 1

  return (
    <div className="results">
      <header className={`verdict ${won ? 'verdict--win' : ''}`}>
        <span className="verdict__place">{ordinal(me.place)}</span>
        <span className="verdict__of">
          of {standings.length} on {mode.hasText ? difficulty.label : mode.label}
        </span>
        <p className="verdict__line">
          {won
            ? mode.hasText
              ? 'You out-typed the whole field.'
              : 'You out-clicked the whole field.'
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
        {mode.hasText ? (
          <>
            <Stat value={stats.netWpm} label="net wpm" hero />
            <Stat value={`${stats.accuracy}%`} label="accuracy" />
            <Stat value={stats.grossWpm} label="gross wpm" />
            <Stat value={`${topSpeedKmh}`} label="top speed km/h" />
            <Stat value={formatTime(stats.elapsedMs)} label="typing time" />
            <Stat value={stats.correctCount} label="correct chars" />
            <Stat value={stats.errorCount} label="wrong keys" />
          </>
        ) : (
          <>
            <Stat value={stats.cps} label="clicks per second" hero />
            <Stat value={stats.peakCps} label="best second" />
            <Stat value={stats.clickCount} label="clicks" />
            <Stat value={`${topSpeedKmh}`} label="top speed km/h" />
            <Stat value={formatTime(stats.elapsedMs)} label="clicking time" />
          </>
        )}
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
                {r.pace != null && (
                  <span className="standing__wpm">
                    {' '}
                    · {r.pace} {r.paceLabel}
                  </span>
                )}
              </span>
              <span className="standing__gap">
                {r.gapMs ? `+${formatTime(r.gapMs)}` : r.finishedAt != null ? 'winner' : ''}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <PaceChart
        samples={stats.samples}
        errorEvents={stats.errorEvents}
        unit={mode.rate}
        unitLong={mode.rateLong}
      />

      {mode.hasText && (
        <MistakeList
          mistakes={stats.mistakes}
          missedKeys={stats.missedKeys}
          errorCount={stats.errorCount}
        />
      )}
    </div>
  )
}

const Stat = ({ value, label, hero }) => (
  <div className={`stat ${hero ? 'stat--hero' : ''}`}>
    <span className="stat__value">{value}</span>
    <span className="stat__label">{label}</span>
  </div>
)
