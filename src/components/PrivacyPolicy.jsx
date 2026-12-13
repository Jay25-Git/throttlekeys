import LegalPage from './LegalPage.jsx'
import { CONTACT_EMAIL, STUDIO } from './SiteFooter.jsx'

// Everything stated here is checkable against the source: the game has no
// storage calls, no network calls and no third-party scripts.
export default function PrivacyPolicy() {
  return (
    <LegalPage title="Privacy policy" updated="13 December 2026">
      <p className="legal__lede">
        ThrottleKeys does not collect your data. There is no account, no sign-up
        and no tracking. Everything you type stays in your browser and is gone
        the moment you close the tab.
      </p>

      <h3>Who we are</h3>
      <p>
        ThrottleKeys is made by {STUDIO.name} (
        <a href={STUDIO.url} target="_blank" rel="noreferrer noopener">
          www.nokto.in
        </a>
        ). If you have a question about this policy, email{' '}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>

      <h3>What we do not collect</h3>
      <ul>
        <li>No account, username, email address or password is needed to play.</li>
        <li>No cookies are set by the game.</li>
        <li>No analytics, advertising or tracking scripts are loaded.</li>
        <li>No third-party fonts, scripts or assets are fetched while you play.</li>
      </ul>

      <h3>What happens to your typing</h3>
      <p>
        Your keystrokes, speed, accuracy and mistakes are measured so the game
        can move your car and show you a results screen. All of it is held in
        your browser&rsquo;s memory for the length of the race. It is never sent
        anywhere, never written to disk, and is discarded when you reload or
        close the page. Nothing is saved between races &mdash; the game keeps no
        history or personal bests.
      </p>

      <h3>Hosting</h3>
      <p>
        The game is a static page. Whoever serves it &mdash; the web host or CDN
        &mdash; may keep ordinary server access logs such as your IP address,
        the time of the request and your browser&rsquo;s user-agent string.
        That is the host&rsquo;s standard operation rather than something the
        game does, and we do not have access to those logs unless the host
        chooses to show them to us.
      </p>

      <h3>If you email us</h3>
      <p>
        When you write to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>{' '}
        we will have your email address and whatever you put in the message. We
        use it only to reply to you, and we do not add you to any mailing list.
      </p>

      <h3>Children</h3>
      <p>
        The game asks for no personal information from anyone, of any age, so
        there is nothing for us to knowingly collect from a child.
      </p>

      <h3>Your rights</h3>
      <p>
        Because we hold no data about you, there is nothing to request a copy of
        or to delete. The one exception is an email you have sent us, which you
        can ask us to delete at any time.
      </p>

      <h3>Changes</h3>
      <p>
        If this policy changes we will update the date at the top of this page.
      </p>
    </LegalPage>
  )
}
