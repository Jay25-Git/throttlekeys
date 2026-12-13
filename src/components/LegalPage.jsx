import { useEffect } from 'react'
import '../styles/legal.css'

// Shared shell for the privacy and terms pages.
export default function LegalPage({ title, updated, children }) {
  // Arriving via a footer link should put you at the top of the page, not
  // wherever the menu happened to be scrolled to.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [title])

  return (
    <article className="legal">
      <a className="legal__back" href="#/">
        &larr; Back to the game
      </a>
      <h2 className="legal__title">{title}</h2>
      <p className="legal__updated">Last updated {updated}</p>
      <div className="legal__body">{children}</div>
    </article>
  )
}
