import '../styles/mistakes.css'

export default function MistakeList({ mistakes, missedKeys, errorCount }) {
  if (!mistakes.length) {
    return (
      <section className="mistakes">
        <h3 className="mistakes__title">Mistakes</h3>
        <p className="mistakes__clean">
          Flawless — not a single wrong keystroke.
        </p>
      </section>
    )
  }

  return (
    <section className="mistakes">
      <h3 className="mistakes__title">
        Mistakes <span className="mistakes__count">{errorCount} wrong {errorCount === 1 ? 'keystroke' : 'keystrokes'}</span>
      </h3>

      <ul className="mistakes__list">
        {mistakes.map((m, i) => (
          <li className="miss" key={`${m.word}-${i}`}>
            <span className="miss__label">you typed</span>
            <span className="miss__typed">
              {m.typedAs.map((c, j) => (
                <span key={j} className={c.wrong ? 'miss__ch miss__ch--bad' : 'miss__ch'}>
                  {c.char}
                </span>
              ))}
            </span>
            <span className="miss__arrow" aria-hidden="true">
              &rarr;
            </span>
            <span className="miss__label">expected</span>
            <span className="miss__want">{m.word}</span>
          </li>
        ))}
      </ul>

      {missedKeys.length > 0 && (
        <div className="keys">
          <h4 className="keys__title">Keys you miss most</h4>
          <ul className="keys__list">
            {missedKeys.map((k) => (
              <li className="keys__item" key={k.char}>
                <kbd>{k.char}</kbd>
                <span>
                  &times;{k.count}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
