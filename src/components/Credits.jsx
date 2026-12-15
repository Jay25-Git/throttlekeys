import LegalPage from './LegalPage.jsx'
import { CARS, CAR_IDS } from '../three/carKit.js'
import { TRACKS } from '../data/music.js'
import { STUDIO } from './SiteFooter.jsx'

// Who made what.
//
// Everything in the game is either written for it or borrowed. The borrowed
// things are named where the author is known, and pointed at their source
// where it is not - rather than guessing at a name.

const BLENDSWAP = 'https://www.blendswap.com'

// The one model whose origin is documented: it arrived with its licence file.
const KNOWN = {
  veneno: {
    what: 'Lamborghini Veneno model',
    who: 'drummyfish',
    where: 'Blend Swap #87988',
    url: 'https://www.blendswap.com/blend/87988',
    licence: 'Creative Commons Zero, marked Fan Art — not for commercial use',
  },
}

export default function Credits() {
  return (
    <LegalPage title="Credits" updated="15 December 2026">
      <p className="legal__lede">
        ThrottleKeys is built by {STUDIO.name}. The driving, the typing, the
        track, the city and the interface are ours. The car models are not, and
        they are listed here.
      </p>

      <h3>Car models</h3>
      <ul>
        {CAR_IDS.map((id) => {
          const credit = KNOWN[id]
          return (
            <li key={id}>
              <strong>{CARS[id].label}</strong> —{' '}
              {credit ? (
                <>
                  {credit.what} by {credit.who},{' '}
                  <a href={credit.url} target="_blank" rel="noreferrer noopener">
                    {credit.where}
                  </a>
                  . {credit.licence}.
                </>
              ) : (
                <>
                  reference taken from{' '}
                  <a href={BLENDSWAP} target="_blank" rel="noreferrer noopener">
                    Blend Swap
                  </a>
                  .
                </>
              )}
            </li>
          )
        })}
      </ul>

      <h3>Music</h3>
      <p>
        None of the music is ours. Each track is listed with where it was
        taken from.
      </p>
      <ul>
        {TRACKS.map((track) => (
          <li key={track.id}>
            <strong>{track.title}</strong> — {track.artist},{' '}
            <a href={track.source} target="_blank" rel="noreferrer noopener">
              source
            </a>
          </li>
        ))}
      </ul>

      <h3>Everything else in the world</h3>
      <ul>
        <li>
          <strong>Buildings, trees and paving</strong> — generated in code from
          kits written for this project. No downloaded meshes or textures.
        </li>
        <li>
          <strong>The road, the sky, the cities on the horizon</strong> — built
          procedurally in <code>src/three/</code>.
        </li>
        <li>
          <strong>The passages you type</strong> — 1,030 sentences written for
          the game.
        </li>
        <li>
          <strong>The trees at God level</strong> — the <em>Twenty Trees</em>
          kit for three.js, used unchanged and loaded only when that setting
          is on. It grows each tree branch by branch and animates the crown in
          the shader; nothing else on this page comes close to it. Its own
          licence travels with the file in{' '}
          <code>src/three/god/twentyTrees.js</code>.
        </li>
        <li>
          <strong>The grass at God level</strong> — blade shape and wind from
          a grass kit supplied for the game, re-laid along the road.
        </li>
      </ul>

      <h3>Built with</h3>
      <ul>
        <li>
          <a href="https://threejs.org" target="_blank" rel="noreferrer noopener">
            three.js
          </a>{' '}
          for the 3D, and{' '}
          <a href="https://react.dev" target="_blank" rel="noreferrer noopener">
            React
          </a>{' '}
          for the interface.
        </li>
        <li>
          <a href="https://workers.cloudflare.com" target="_blank" rel="noreferrer noopener">
            Cloudflare Workers
          </a>{' '}
          and Durable Objects run the race rooms.
        </li>
      </ul>

      <h3>If something here is wrong</h3>
      <p>
        If you made one of these models or own one of these recordings and
        this page does not say so, or you would rather it was not here at all,
        tell us and it will be corrected or removed.
      </p>
    </LegalPage>
  )
}
