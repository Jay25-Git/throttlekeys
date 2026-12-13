import '../styles/legal.css'

// Reject is given the same visual weight as Accept on purpose: a consent
// prompt where refusing is harder to find than agreeing is not consent.
export default function ConsentBanner({ onAccept, onReject }) {
  return (
    <div className="consent" role="dialog" aria-live="polite" aria-label="Cookie choices">
      <div className="consent__panel">
        <p className="consent__text">
          ThrottleKeys is free because of adverts. With your agreement, Google
          sets cookies to show them and to measure them. The game itself stores
          nothing and your typing never leaves your browser either way.{' '}
          <a href="#/privacy">Read the privacy policy</a>.
        </p>
        <div className="consent__actions">
          <button type="button" className="consent__btn" onClick={onReject}>
            Reject
          </button>
          <button type="button" className="consent__btn consent__btn--accept" onClick={onAccept}>
            Accept
          </button>
        </div>
      </div>
    </div>
  )
}
