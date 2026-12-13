import '../styles/legal.css'

export const STUDIO = { name: 'Nokto', url: 'https://www.nokto.in' }
export const CONTACT_EMAIL = 'throttlekeysgame@gmail.com'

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
