import { useCallback, useEffect, useState } from 'react'
import { useRaceEngine } from './engine/useRaceEngine.js'
import { useRoom } from './net/useRoom.js'
import Menu from './components/Menu.jsx'
import Online from './components/Online.jsx'
import Garage from './components/Garage.jsx'
import Backdrop from './components/Backdrop.jsx'
import { DEFAULT_CAR, isCarId } from './three/carKit.js'
import { DEFAULT_TIME, timeOrDefault } from './three/env.js'
import { useMusic } from './audio/useMusic.js'
import { useEngineSound } from './audio/useEngineSound.js'
import { DEFAULT_PLAYLIST, DEFAULT_ROTATE_SECONDS, isTrackId } from './data/music.js'
import {
  DEFAULT_CUSTOM_SETTINGS,
  DEFAULT_FOV,
  cleanFov,
  qualityOrDefault,
} from './data/graphics.js'
import { getMode, modeOrDefault } from './data/modes.js'
import { loadPrefs, savePrefs } from './prefs.js'
import ModeTabs from './components/ModeTabs.jsx'
import ClickPad from './components/ClickPad.jsx'
import Countdown from './components/Countdown.jsx'
import RaceView3D from './components/RaceView3D.jsx'
import RaceHud from './components/RaceHud.jsx'
import TypingBox from './components/TypingBox.jsx'
import LoadingOverlay from './components/LoadingOverlay.jsx'
import StartGate from './components/StartGate.jsx'
import PauseMenu from './components/PauseMenu.jsx'
import Results from './components/Results.jsx'
import SiteFooter, { suggestionLink } from './components/SiteFooter.jsx'
import ConsentBanner from './components/ConsentBanner.jsx'
import { GRANTED, DENIED, clearConsent, loadAds, readConsent, saveConsent } from './consent.js'
import PrivacyPolicy from './components/PrivacyPolicy.jsx'
import Terms from './components/Terms.jsx'
import Credits from './components/Credits.jsx'
import './styles/app.css'

const ON_TRACK = ['loading', 'ready', 'countdown', 'racing']

export default function App() {
  const race = useRaceEngine()
  const { phase, reset, pause, resume, setReversing } = race
  const onTrack = ON_TRACK.includes(phase)
  const fullscreen = useFullscreen()

  // Ctrl+Shift, held: reverse, to get a run-up at a ramp that was too slow
  // to climb. A global listener rather than something wired through the
  // typing input, because it has to work in the click test too, and
  // because letting go of a modifier key while the window has lost focus
  // should not leave the car stuck in reverse forever.
  useEffect(() => {
    if (phase !== 'racing') return
    const chord = (e) => e.ctrlKey && e.shiftKey
    const onKeyDown = (e) => {
      if (chord(e)) setReversing(true)
    }
    const onKeyUp = (e) => {
      if (!chord(e)) setReversing(false)
    }
    const onBlur = () => setReversing(false)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
      setReversing(false)
    }
  }, [phase, setReversing])

  // Read once, at mount: everything below is remembered from your last visit
  // on this machine (see prefs.js), one state hook per preference so each
  // still acts exactly like it always has.
  const [initialPrefs] = useState(loadPrefs)

  // Type test or click test. The race underneath is the same; this decides
  // what the throttle is.
  const [mode, setMode] = useState(modeOrDefault(initialPrefs.mode))
  const [cameraMode, setCameraMode] = useState('chase')
  // The car the player drives.
  const [carId, setCarId] = useState(isCarId(initialPrefs.carId) ? initialPrefs.carId : DEFAULT_CAR)
  const [carPaint, setCarPaint] = useState(initialPrefs.carPaint ?? 'factory')
  const [timeOfDay, setTimeOfDay] = useState(timeOrDefault(initialPrefs.timeOfDay ?? DEFAULT_TIME))
  const [music, setMusic] = useState(
    Array.isArray(initialPrefs.music) ? initialPrefs.music.filter(isTrackId) : DEFAULT_PLAYLIST,
  )
  const [musicRotate, setMusicRotate] = useState(
    Number.isFinite(initialPrefs.musicRotate) ? initialPrefs.musicRotate : DEFAULT_ROTATE_SECONDS,
  )
  // How much to draw, and how wide. These describe the machine rather than
  // the race, so they stay here even in a room: the host picks the weather,
  // you pick what your own graphics card has to do about it.
  const [quality, setQuality] = useState(qualityOrDefault(initialPrefs.quality))
  // Custom's own dials, kept alongside the tier itself for the same reason:
  // yours alone.
  const [customSettings, setCustomSettings] = useState(
    initialPrefs.customSettings ?? DEFAULT_CUSTOM_SETTINGS,
  )
  const [fov, setFov] = useState(cleanFov(initialPrefs.fov ?? DEFAULT_FOV))
  const soundtrack = useMusic()
  const engine = useEngineSound()
  const [mirror, setMirror] = useState(!!initialPrefs.mirror)
  const route = useHashRoute()
  const [consent, setConsent] = useState(readConsent)

  // Written back on every change. Not a cookie - see prefs.js - and nothing
  // the race itself reads: a room's config comes from the host, same as
  // today, this only decides what you see the next time you open the game.
  useEffect(() => {
    savePrefs({
      mode,
      carId,
      carPaint,
      timeOfDay,
      music,
      musicRotate,
      quality,
      customSettings,
      fov,
      mirror,
    })
  }, [mode, carId, carPaint, timeOfDay, music, musicRotate, quality, customSettings, fov, mirror])

  // The socket lives here rather than in the lobby screen, which unmounts the
  // moment the race starts.
  const room = useRoom({
    carId,
    carPaint,
    mode,
    music,
    musicRotate,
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

  // The soundtrack belongs to the race, not to the site: it starts when the
  // lights go out and stops at the results. The race's own config is used
  // rather than the menu state, because in a room the host chose it.
  const racing = phase === 'racing'
  const paused = race.paused
  const raceMusic = race.config?.music
  const raceRotate = race.config?.musicRotate
  const { start: startMusic, stop: stopMusic } = soundtrack
  useEffect(() => {
    if (racing) startMusic(raceMusic, raceRotate)
    else stopMusic()
  }, [racing, raceMusic, raceRotate, startMusic, stopMusic])

  // The engine runs for exactly as long as the race does.
  const { start: startEngine, stop: stopEngine, update: updateEngine } = engine
  useEffect(() => {
    if (racing) startEngine()
    else stopEngine()
  }, [racing, startEngine, stopEngine])

  // Feed it the car. The HUD already carries speed, and knows whether the
  // player is still earning road - which is the throttle.
  const kmh = race.hud?.kmh ?? 0
  const onThrottle = !race.hud?.stalled && kmh > 0
  useEffect(() => {
    // A paused car is a stopped car as far as the ear is concerned.
    updateEngine(paused ? 0 : kmh, !paused && onThrottle)
  }, [kmh, onThrottle, paused, updateEngine])

  // Only a race with nobody else waiting on it can be stopped.
  const canPause = phase === 'racing' && !race.config?.online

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
        e.preventDefault()
        // Offline, Escape stops the race rather than ending it - the
        // settings worth changing are the ones you can see. Online there is
        // nothing to pause, so it still asks whether to leave.
        if (canPause) {
          if (paused) resume()
          else pause()
        } else if (window.confirm('Leave this race and return to the menu?')) {
          reset()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onTrack, reset, canPause, paused, pause, resume])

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

  // During a race the mode is whatever the race was started with, which in a
  // room is the host's choice rather than this player's tab.
  const raceMode = getMode(race.config?.mode ?? mode)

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
            timeOfDay={race.config?.timeOfDay ?? timeOfDay}
            quality={quality}
            customSettings={customSettings}
            fov={fov}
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
              prompt={raceMode.prompt}
            />
          )}

          {(phase === 'countdown' || phase === 'racing') && (
            <>
              <RaceHud hud={race.hud} cameraMode={cameraMode} mirror={mirror} />
              {raceMode.hasText ? (
                <TypingBox
                  target={race.target}
                  typed={race.typed}
                  onType={race.onType}
                  active={phase === 'racing'}
                />
              ) : (
                <ClickPad
                  onClick={race.onClick}
                  onReverse={setReversing}
                  clicks={race.clicks}
                  active={phase === 'racing' && !paused}
                  prompt={raceMode.prompt}
                />
              )}
              <button className="forfeit" onClick={canPause ? pause : reset}>
                {canPause ? 'Pause' : 'Forfeit'} <kbd>Esc</kbd>
              </button>
              {soundtrack.nowPlaying && (
                <p className="nowplaying">
                  <span className="nowplaying__dot" aria-hidden="true" />
                  {soundtrack.nowPlaying.title}
                  <span className="music__artist">{soundtrack.nowPlaying.artist}</span>
                </p>
              )}
            </>
          )}

          {paused && (
            <PauseMenu
              quality={quality}
              customSettings={customSettings}
              onCustomSettings={setCustomSettings}
              fov={fov}
              onQuality={setQuality}
              onFov={setFov}
              onResume={resume}
              onQuit={reset}
            />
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

      {/* Only on the menus: during a race the canvas covers the window and a
          video nobody can see is a core the race wants back. */}
      {!onTrack && <Backdrop />}

      {!onTrack && (
        <div className="shell">
          <header className="shell__header">
            <a className="shell__logo" href="#/">
              <img className="shell__mark" src="/brand/mark.svg" alt="" height="28" />
              Throttle<span>Keys</span>
            </a>
            <div className="shell__tools">
              <a
                className="btn btn--ghost"
                href={suggestionLink()}
                target="_blank"
                rel="noreferrer noopener"
              >
                Suggest improvements
              </a>
              <a className="btn btn--ghost" href="#/credits">
                Credits
              </a>
              <button className="btn btn--ghost" onClick={fullscreen.toggle}>
                {fullscreen.active ? 'Exit fullscreen' : 'Fullscreen'}
              </button>
            </div>
          </header>

          {/* Directly under the header, and only where it can be acted on:
              the legal pages and the garage are the same whichever test you
              came for. */}
          {phase === 'menu' && route === '/' && <ModeTabs mode={mode} onMode={setMode} />}

          <main className="shell__main">
            {route === '/privacy' ? (
              <PrivacyPolicy />
            ) : route === '/terms' ? (
              <Terms />
            ) : route === '/credits' ? (
              <Credits />
            ) : (
              <>
                {phase === 'menu' && route === '/garage' && (
                  <Garage
                    selected={carId}
                    selectedPaint={carPaint}
                    onSelect={(id, paint) => {
                      if (isCarId(id)) setCarId(id)
                      setCarPaint(paint)
                    }}
                    onClose={() => {
                      window.location.hash = '#/'
                    }}
                  />
                )}
                {phase === 'menu' &&
                  route !== '/garage' &&
                  (online.active ? (
                    <Online
                      room={room}
                      initialCode={online.code}
                      music={music}
                      onMusic={setMusic}
                      musicRotate={musicRotate}
                      onMusicRotate={setMusicRotate}
                      quality={quality}
                      onQuality={setQuality}
                      customSettings={customSettings}
                      onCustomSettings={setCustomSettings}
                      fov={fov}
                      onFov={setFov}
                      onExit={() => {
                        room.leave()
                        window.location.hash = '#/'
                      }}
                    />
                  ) : (
                    <Menu
                      onPlay={race.start}
                      initial={race.config}
                      carId={carId}
                      carPaint={carPaint}
                      timeOfDay={timeOfDay}
                      onTimeOfDay={setTimeOfDay}
                      mode={mode}
                      music={music}
                      onMusic={setMusic}
                      musicRotate={musicRotate}
                      onMusicRotate={setMusicRotate}
                      quality={quality}
                      onQuality={setQuality}
                      customSettings={customSettings}
                      onCustomSettings={setCustomSettings}
                      fov={fov}
                      onFov={setFov}
                      onGarage={() => {
                        window.location.hash = '#/garage'
                      }}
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
