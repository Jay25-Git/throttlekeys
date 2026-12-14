import LegalPage from './LegalPage.jsx'
import { CONTACT_EMAIL, STUDIO } from './SiteFooter.jsx'

// Keep this honest and keep it matched to the code. Two claims here are
// load-bearing and verifiable: nothing from Google loads before consent
// (see src/consent.js), and the only thing ever written to storage is the
// consent choice itself.
export default function PrivacyPolicy() {
  return (
    <LegalPage title="Privacy policy" updated="14 December 2026">
      <p className="legal__lede">
        ThrottleKeys has no account and no database. Racing on your own,
        nothing you type leaves your browser at all. Racing online, the only
        things sent are the name you pick and how far down the track your car
        is. The page shows adverts from Google, which use cookies &mdash; but
        nothing from Google loads until you agree, and you can change your mind
        at any time.
      </p>

      <h3>Who we are</h3>
      <p>
        ThrottleKeys is made by {STUDIO.name} (
        <a href={STUDIO.url} target="_blank" rel="noreferrer noopener">
          www.nokto.in
        </a>
        ), the controller of any personal data described here. For anything in
        this policy, email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>

      <h3>What the game does not collect</h3>
      <ul>
        <li>No account, username, email address or password is needed to play.</li>
        <li>We set no cookies of our own and run no analytics of our own.</li>
        <li>
          No scores, no leaderboard, no history: nothing about a race outlives
          it, online or off.
        </li>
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
      <p>
        Your actual keystrokes &mdash; which keys, in which order, with which
        mistakes &mdash; never leave the page, in any mode. In an online race
        the one thing that does is a running count of how many characters you
        have got right, because that is what moves your car on everyone
        else&rsquo;s screen.
      </p>

      <h3>Racing online</h3>
      <p>
        Racing other people is optional, and nothing below applies if you only
        ever race the bots. When you open or join a room, your browser keeps a
        connection to our room server, which runs on Cloudflare. For as long as
        you are in that room it holds the display name you typed and your
        position on the track, in memory, and forgets both when you close the
        tab. There is no account, no sign-up and no database behind it.
      </p>
      <p>
        That name is yours to choose for a single race and is shown to the
        others in the room, so please do not make it your real one.
      </p>
      <p>
        As with any server, it necessarily sees your IP address in order to
        answer you at all, and Cloudflare keeps short-lived connection logs for
        running and protecting the service under{' '}
        <a
          href="https://www.cloudflare.com/privacypolicy/"
          target="_blank"
          rel="noreferrer noopener"
        >
          their own privacy policy
        </a>
        . We do not store those logs, build profiles from them or look at who
        played.
      </p>

      <h3>Your cookie choice</h3>
      <p>
        On your first visit you are asked whether to allow advertising cookies.
        Until you choose <strong>Accept</strong>, no advertising script is
        fetched and no advertising cookie can be set. Choosing{' '}
        <strong>Reject</strong> keeps it that way, and the game plays exactly
        the same.
      </p>
      <p>
        We remember that single choice in your browser&rsquo;s local storage
        under <code>throttlekeys.consent</code>, purely so you are not asked on
        every visit. It holds one word &mdash; granted or denied &mdash; and
        nothing else. It never leaves your browser. You can change or withdraw
        your choice at any time with <strong>Cookie choices</strong> in the
        footer, or by clearing site data in your browser.
      </p>

      <h3>Advertising</h3>
      <p>
        If you accept, the site shows adverts through Google AdSense. Google, as
        a third-party vendor, uses cookies to serve and measure adverts, and
        Google and its partners may use them to show adverts based on your
        previous visits to this and other websites.
      </p>
      <p>
        You can additionally opt out of personalised advertising in{' '}
        <a href="https://adssettings.google.com" target="_blank" rel="noreferrer noopener">
          Google Ads Settings
        </a>
        , and read how Google uses information from sites that use its services
        at{' '}
        <a
          href="https://policies.google.com/technologies/partner-sites"
          target="_blank"
          rel="noreferrer noopener"
        >
          policies.google.com/technologies/partner-sites
        </a>
        . We never send your keystrokes, scores or any identifier to the advert
        script.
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
        use it only to reply, and we do not add you to any mailing list.
      </p>

      <h3>How long anything is kept</h3>
      <ul>
        <li>Race data: the length of the race, then discarded.</li>
        <li>Your cookie choice: until you clear it or your browser does.</li>
        <li>
          Your name and position in an online race: the length of that race,
          then forgotten.
        </li>
        <li>Emails: kept while the conversation is useful, then deleted on request.</li>
        <li>
          Advertising cookies and server logs: for the periods set by Google and
          by our host respectively, which are outside our control.
        </li>
      </ul>

      <h3>International transfers</h3>
      <p>
        We run no database, and the room server that carries online races keeps
        nothing beyond the race in progress. Where Google, Cloudflare or our
        host process data
        &mdash; which may be outside your country, including in the United
        States &mdash; they do so under their own safeguards and standard
        contractual clauses, described in their policies.
      </p>

      <h3>If you are in the UK or the EEA</h3>
      <p>
        Advertising cookies are used only on the basis of your consent (UK GDPR
        and GDPR Article 6(1)(a)), which is why nothing loads until you agree
        and why you can withdraw it from the footer at any time. Server logs
        kept by our host rest on legitimate interests in serving and securing
        the site.
      </p>
      <p>
        You have the right to access, correct, erase, restrict or object to the
        processing of your personal data, and to data portability. Because we
        store nothing about you ourselves, in practice these apply to emails you
        have sent us and to data held by Google. You may also complain to your
        national data protection authority.
      </p>

      <h3>If you are in California</h3>
      <p>
        We do not sell personal information and never have. Allowing advertising
        cookies may count as &ldquo;sharing&rdquo; for cross-context behavioural
        advertising under the CPRA; rejecting them, or choosing{' '}
        <strong>Cookie choices</strong> in the footer and switching to Reject,
        opts you out. We do not knowingly collect information from anyone under
        16.
      </p>

      <h3>Children</h3>
      <p>
        The game is not directed at children under 13 and asks nobody, of any
        age, for personal information. Because the page can carry third-party
        adverts, we would rather younger children played with an adult&rsquo;s
        knowledge.
      </p>

      <h3>Changes</h3>
      <p>
        If this policy changes we will update the date at the top of this page.
      </p>
    </LegalPage>
  )
}
