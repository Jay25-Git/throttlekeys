import LegalPage from './LegalPage.jsx'
import { CONTACT_EMAIL, STUDIO } from './SiteFooter.jsx'

export default function Terms() {
  return (
    <LegalPage title="Terms & conditions" updated="13 December 2026">
      <p className="legal__lede">
        ThrottleKeys is a free browser game made by {STUDIO.name}. By playing
        it you accept the terms below.
      </p>

      <h3>The game</h3>
      <p>
        ThrottleKeys is provided free of charge and as it is. There is no
        account to create, nothing to buy and nothing to subscribe to. We may
        change, update or withdraw the game at any time without notice.
      </p>

      <h3>Vehicles and trademarks</h3>
      <p>
        Every vehicle, livery and environment in the game is an original design
        drawn in code for ThrottleKeys. The game is not affiliated with,
        endorsed by, sponsored by or connected to any vehicle manufacturer,
        racing series or motorsport organisation. Any resemblance to a real
        vehicle is stylistic only, and no manufacturer name, badge or model
        designation is used.
      </p>

      <h3>Acceptable use</h3>
      <ul>
        <li>Play it as a game. Do not use it to harass anyone.</li>
        <li>
          Do not use scripts, macros or automated input to produce results you
          did not type yourself.
        </li>
        <li>
          Do not attempt to disrupt, overload or interfere with the site or
          whoever hosts it.
        </li>
        <li>
          Do not republish the game or its assets as your own work, or pass it
          off as made by someone else.
        </li>
      </ul>

      <h3>Intellectual property</h3>
      <p>
        The game&rsquo;s code, text, artwork and design belong to {STUDIO.name}.
        The game is built on open-source components, including React and
        three.js, each used under its own licence. Those licences continue to
        govern those components.
      </p>

      <h3>No warranty</h3>
      <p>
        The game is supplied without warranty of any kind, express or implied.
        We do not promise that it will be available, uninterrupted, error free,
        or that it will run correctly on every device or browser. It needs
        WebGL, and some hardware will not run it well.
      </p>

      <h3>Limitation of liability</h3>
      <p>
        To the fullest extent the law allows, {STUDIO.name} is not liable for
        any loss or damage arising from your use of, or inability to use, the
        game. Nothing here limits liability that cannot be limited by law.
      </p>

      <h3>Advertising</h3>
      <p>
        The site is funded by adverts served through Google AdSense. We do not
        choose, write or endorse the adverts that appear, and we are not
        responsible for the goods, services or claims of the advertisers. Do
        not attempt to click adverts artificially, script clicks, or otherwise
        interfere with how they are served.
      </p>

      <h3>Links</h3>
      <p>
        Where the site links elsewhere, we are not responsible for the content
        of those other sites.
      </p>

      <h3>Changes</h3>
      <p>
        We may revise these terms. The date at the top of this page shows when
        they last changed, and continuing to play after a change means you
        accept the revised terms.
      </p>

      <h3>Governing law</h3>
      <p>
        These terms are governed by the laws of India, and the courts of India
        have jurisdiction over any dispute arising from them.
      </p>

      <h3>Contact</h3>
      <p>
        Questions about these terms go to{' '}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </LegalPage>
  )
}
