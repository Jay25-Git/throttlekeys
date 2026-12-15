import '../styles/legal.css'

export const STUDIO = { name: 'Nokto', url: 'https://www.nokto.in' }
export const CONTACT_EMAIL = 'throttlekeysgame@gmail.com'

// Opens Gmail's compose window with the message already addressed. Gmail
// rather than a mailto: because that is what was asked for - note it needs
// the player to be signed in, where mailto: would hand off to whatever mail
// client they actually use.
export const suggestionLink = () => {
  const params = new URLSearchParams({
    view: 'cm',
    fs: '1',
    to: CONTACT_EMAIL,
    su: 'ThrottleKeys — a suggestion',
    body: ['What would you change?', '', ''].join(String.fromCharCode(10)),
  })
  return `https://mail.google.com/mail/?${params}`
}

export default function SiteFooter({ onManageCookies }) {
  return (
    <footer className="site-footer">
      <p className="site-footer__made">
        Made by{' '}
        <a href={STUDIO.url} target="_blank" rel="noreferrer noopener">
          {STUDIO.name}
        </a>
      </p>

      <nav className="site-footer__links" aria-label="Site">
        <a href="#/privacy">Privacy policy</a>
        <a href="#/terms">Terms &amp; conditions</a>
        <a href="#/credits">Credits</a>
        <a href={`mailto:${CONTACT_EMAIL}`}>Contact us</a>
        <button type="button" className="site-footer__linkbtn" onClick={onManageCookies}>
          Cookie choices
        </button>
      </nav>

      <p className="site-footer__copy">
        &copy; {new Date().getFullYear()} {STUDIO.name}
      </p>
    </footer>
  )
}
