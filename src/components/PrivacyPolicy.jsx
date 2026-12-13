import LegalPage from './LegalPage.jsx'
import { CONTACT_EMAIL, STUDIO } from './SiteFooter.jsx'

// Keep this honest. The game itself still stores nothing and sends nothing,
// but the page now loads Google AdSense, which does use cookies - so the
// advertising and cookie sections below are not optional boilerplate.
export default function PrivacyPolicy() {
  return (
    <LegalPage title="Privacy policy" updated="13 December 2026">
      <p className="legal__lede">
        ThrottleKeys has no account and never sends your typing anywhere. The
        page does show adverts supplied by Google, and those use cookies. The
        details are below.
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

      <h3>What the game does not collect</h3>
      <ul>
        <li>No account, username, email address or password is needed to play.</li>
        <li>We set no cookies of our own and run no analytics of our own.</li>
        <li>Your scores are not uploaded, stored or shared.</li>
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

      <h3>Advertising</h3>
      <p>
        This site shows adverts through Google AdSense. To do that, the page
        loads a script from Google, and Google &mdash; as a third-party vendor
        &mdash; uses cookies to serve adverts. Google and its partners may use
        cookies to show you adverts based on your previous visits to this and
        other websites.
      </p>
      <p>
        You can opt out of personalised advertising in{' '}
        <a
          href="https://adssettings.google.com"
          target="_blank"
          rel="noreferrer noopener"
        >
          Google Ads Settings
        </a>
        , and you can read how Google uses information from sites that use its
        services at{' '}
        <a
          href="https://policies.google.com/technologies/partner-sites"
          target="_blank"
          rel="noreferrer noopener"
        >
          policies.google.com/technologies/partner-sites
        </a>
        . Opting out of personalised ads does not remove the adverts; it only
        stops them being tailored to you.
      </p>
      <p>
        We do not pass anything to Google ourselves. We never send your
        keystrokes, scores or any identifier to the advert script.
      </p>

      <h3>Cookies</h3>
      <p>
        The game sets no cookies. Any cookie you find on this site is placed by
        Google&rsquo;s advertising script, and is governed by Google&rsquo;s own
        policies linked above. Your browser settings can block these if you
        prefer, and the game will still work.
      </p>

      <h3>Hosting</h3>
      <p>
        The game is a static page. Whoever serves it &mdash; the web host or CDN
        &mdash; may keep ordinary server access logs such as your IP address,
        the time of the request and your browser&rsquo;s user-agent string.
        That is the host&rsquo;s standard operation rather than something the
        game does.
      </p>

      <h3>If you email us</h3>
      <p>
        When you write to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>{' '}
        we will have your email address and whatever you put in the message. We
        use it only to reply to you, and we do not add you to any mailing list.
      </p>

      <h3>Children</h3>
      <p>
        The game is not directed at children under 13 and asks nobody, of any
        age, for personal information. Because the page carries third-party
        adverts, we would rather younger children played with an adult&rsquo;s
        knowledge.
      </p>

      <h3>Your rights</h3>
      <p>
        We hold no data about you, so there is nothing of ours to request a copy
        of or to delete, apart from an email you have sent us, which you can ask
        us to delete at any time. For data held by Google through its
        advertising cookies, use the Google links above.
      </p>

      <h3>Changes</h3>
      <p>
        If this policy changes we will update the date at the top of this page.
      </p>
    </LegalPage>
  )
}
