import { useCallback, useEffect, useState } from 'react'
import { useRaceEngine } from './engine/useRaceEngine.js'
import Menu from './components/Menu.jsx'
import Countdown from './components/Countdown.jsx'
import RaceView3D from './components/RaceView3D.jsx'
import RaceHud from './components/RaceHud.jsx'
import TypingBox from './components/TypingBox.jsx'
import LoadingOverlay from './components/LoadingOverlay.jsx'
import StartGate from './components/StartGate.jsx'
import Results from './components/Results.jsx'
import './styles/app.css'

const ON_TRACK = ['loading', 'ready', 'countdown', 'racing']

export default function App() {
  const race = useRaceEngine()
  const { phase, reset } = race
  const onTrack = ON_TRACK.includes(phase)
  const fullscreen = useFullscreen()

  const [cameraMode, setCameraMode] = useState('chase')
  const [mirror, setMirror] = useState(false)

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

  return (
    <div className={`app ${onTrack ? 'app--racing' : ''}`}>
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

          {phase === 'countdown' && <Countdown value={race.countdown} />}
        </>
      )}

      {!onTrack && (
        <div className="shell">
          <header className="shell__header">
            <h1 className="shell__logo">
              Throttle<span>Keys</span>
            </h1>
            <button className="btn btn--ghost" onClick={fullscreen.toggle}>
              {fullscreen.active ? 'Exit fullscreen' : 'Fullscreen'}
            </button>
          </header>

          <main className="shell__main">
            {phase === 'menu' && <Menu onPlay={race.start} initial={race.config} />}
            {phase === 'results' && (
              <Results results={race.results} onReplay={race.replay} onMenu={reset} />
            )}
          </main>
        </div>
      )}
    </div>
  )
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
