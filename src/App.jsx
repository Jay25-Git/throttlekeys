import { useCallback, useEffect, useState } from 'react'
import { useRaceEngine } from './engine/useRaceEngine.js'
import { useRoom } from './net/useRoom.js'
import Menu from './components/Menu.jsx'
import Online from './components/Online.jsx'
import Countdown from './components/Countdown.jsx'
import RaceView3D from './components/RaceView3D.jsx'
import RaceHud from './components/RaceHud.jsx'
import TypingBox from './components/TypingBox.jsx'
import LoadingOverlay from './components/LoadingOverlay.jsx'
import StartGate from './components/StartGate.jsx'
import Results from './components/Results.jsx'
import SiteFooter from './components/SiteFooter.jsx'
import ConsentBanner from './components/ConsentBanner.jsx'
import { GRANTED, DENIED, clearConsent, loadAds, readConsent, saveConsent } from './consent.js'
import PrivacyPolicy from './components/PrivacyPolicy.jsx'
import Terms from './components/Terms.jsx'
import './styles/app.css'

const ON_TRACK = ['loading', 'ready', 'countdown', 'racing']

export default function App() {
  const race = useRaceEngine()
  const { phase, reset } = race
  const onTrack = ON_TRACK.includes(phase)
  const fullscreen = useFullscreen()

  const [cameraMode, setCameraMode] = useState('chase')
  const [mirror, setMirror] = useState(false)
  const route = useHashRoute()
  const [consent, setConsent] = useState(readConsent)

  // The socket lives here rather than in the lobby screen, which unmounts the
  // moment the race starts.
  const room = useRoom({
    onStart: race.startOnline,
    onProgress: race.onRemoteProgress,
    onFinished: race.onRemoteFinish,
    onResults: race.applyServerStandings,
  })

  // Adverts are injected only once, and only after an explicit yes.
  useEffect(() => {
    if (consent === GRANTED) loadAds()
  }, [consent])

  const decideConsent = useCallback((value) => {
    saveConsent(value)
    setConsent(value)
  }, [])

  const manageCookies = useCallback(() => {
    clearConsent()
    setConsent(null)
  }, [])

  // F5 and F2 are browser shortcuts, so they have to be claimed explicitly.
  useEffect(() => {
    if (!onTrack) return
    const onKey = (e) => {
      if (e.key === 'F5') {
        e.preventDefault()
        setCameraMode((m) => (m === 'chase' ? 'cockpit' : 'chase'))
      } else if (e.key === 'F2') {
        e.preventDefault()
        setMirror((m) => !m)
      } else if (e.key === 'Escape') {
        if (window.confirm('Leave this race and return to the menu?')) reset()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onTrack, reset])

  const online = parsePlayRoute(route)
  const backToRoom = useCallback(() => {
    reset()
    window.location.hash = '#/play'
  }, [reset])
  const leaveOnline = useCallback(() => {
    room.leave()
    reset()
    window.location.hash = '#/'
  }, [reset, room])

  const isOnlineResult = phase === 'results' && race.results?.online

  return (
    <div
      className={`app ${onTrack ? 'app--racing' : ''} ${
        consent === null && !onTrack ? 'app--consent' : ''
      }`}
    >
      {onTrack && (
        <>
          <RaceView3D
            stateRef={race.stateRef}
            rendererRef={race.rendererRef}
            phase={phase}
            cameraMode={cameraMode}
            mirror={mirror}
            onProgress={race.reportProgress}
            onReady={race.onSceneReady}
          />

          {phase === 'loading' && (
            <LoadingOverlay progress={race.load.progress} label={race.load.label} />
          )}

          {phase === 'ready' && (
            <StartGate
              cameraMode={cameraMode}
              onCamera={setCameraMode}
              mirror={mirror}
              onMirror={setMirror}
              onStart={race.beginCountdown}
            />
          )}

          {(phase === 'countdown' || phase === 'racing') && (
            <>
              <RaceHud hud={race.hud} cameraMode={cameraMode} mirror={mirror} />
              <TypingBox
                target={race.target}
                typed={race.typed}
                onType={race.onType}
                active={phase === 'racing'}
              />
              <button className="forfeit" onClick={reset}>
                Forfeit <kbd>Esc</kbd>
              </button>
            </>
          )}

          {/* GO lands exactly on the server's clock, so it is shown for a beat
              after racing has already begun rather than before it. */}
          {race.countdown != null && <Countdown value={race.countdown} />}
        </>
      )}

      {consent === null && !onTrack && (
        <ConsentBanner
          onAccept={() => decideConsent(GRANTED)}
          onReject={() => decideConsent(DENIED)}
        />
      )}

      {!onTrack && (
        <div className="shell">
          <header className="shell__header">
            <a className="shell__logo" href="#/">
              Throttle<span>Keys</span>
            </a>
            <button className="btn btn--ghost" onClick={fullscreen.toggle}>
              {fullscreen.active ? 'Exit fullscreen' : 'Fullscreen'}
            </button>
          </header>

          <main className="shell__main">
            {route === '/privacy' ? (
              <PrivacyPolicy />
            ) : route === '/terms' ? (
              <Terms />
            ) : (
              <>
                {phase === 'menu' &&
                  (online.active ? (
                    <Online
                      room={room}
                      initialCode={online.code}
                      onExit={() => {
                        room.leave()
                        window.location.hash = '#/'
                      }}
                    />
                  ) : (
                    <Menu
                      onPlay={race.start}
                      initial={race.config}
                      onOnline={() => {
                        window.location.hash = '#/play'
                      }}
                    />
                  ))}
                {phase === 'results' && (
                  <Results
                    results={race.results}
                    onReplay={isOnlineResult ? backToRoom : race.replay}
                    onMenu={isOnlineResult ? leaveOnline : reset}
                    replayLabel={isOnlineResult ? 'Back to the room' : 'Race again'}
                    menuLabel={isOnlineResult ? 'Leave room' : 'Change settings'}
                  />
                )}
              </>
            )}
          </main>

          <SiteFooter onManageCookies={manageCookies} />
        </div>
      )}
    </div>
  )
}

// #/play, or #/play/XKCD when someone has followed an invite link.
function parsePlayRoute(route) {
  const match = /^\/play(?:\/([A-Za-z0-9]{4}))?$/.exec(route)
  if (!match) return { active: false, code: null }
  return { active: true, code: match[1] ? match[1].toUpperCase() : null }
}

// A two-line router. The legal pages are real URLs so they can be linked and
// bookmarked, and the browser back button works, without pulling in a routing
// library for two static pages.
function useHashRoute() {
  const read = () => window.location.hash.replace(/^#/, '') || '/'
  const [route, setRoute] = useState(read)

  useEffect(() => {
    const onChange = () => setRoute(read())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  return route
}

function useFullscreen() {
  const [active, setActive] = useState(false)

  useEffect(() => {
    const onChange = () => setActive(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  const toggle = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen()
    else document.documentElement.requestFullscreen?.().catch(() => {})
  }, [])

  return { active, toggle }
}
