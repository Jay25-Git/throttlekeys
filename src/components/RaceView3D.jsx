import { useEffect, useRef } from 'react'
import RaceScene from '../three/RaceScene.js'
import '../styles/race3d.css'

// Owns the WebGL canvas. The race loop lives in useRaceEngine and calls into
// here once per frame via `rendererRef`, so there is only one animation loop.
export default function RaceView3D({
  stateRef,
  rendererRef,
  phase,
  cameraMode,
  mirror,
  timeOfDay,
  quality,
  customSettings,
  fov,
  onProgress,
  onReady,
}) {
  const canvasRef = useRef(null)
  const sceneRef = useRef(null)
  const phaseRef = useRef(phase)
  phaseRef.current = phase

  // Latest callbacks, so the build effect never needs to re-run.
  const progressRef = useRef(onProgress)
  const readyRef = useRef(onReady)
  progressRef.current = onProgress
  readyRef.current = onReady

  // The quality the scene is built with. Read once, because the city's
  // density is decided while the track is being laid; changing it afterwards
  // goes through setQuality, which knows what has to be rebuilt.
  const openedWith = useRef({ quality, fov, customSettings })

  useEffect(() => {
    const scene = new RaceScene(canvasRef.current, openedWith.current)
    sceneRef.current = scene
    let cancelled = false

    const onResize = () => scene.resize()
    window.addEventListener('resize', onResize)
    const observer = new ResizeObserver(onResize)
    observer.observe(canvasRef.current)

    rendererRef.current = (state) => scene.update(state, phaseRef.current)

    // Build the track in steps, reporting progress, then hand control back.
    // The countdown only starts once this resolves.
    if (stateRef.current) {
      scene
        .setupRace(stateRef.current, (value, label) => {
          if (!cancelled) progressRef.current?.(value, label)
        })
        .then(() => {
          if (!cancelled) readyRef.current?.()
        })
    }

    return () => {
      cancelled = true
      rendererRef.current = null
      window.removeEventListener('resize', onResize)
      observer.disconnect()
      scene.dispose()
      sceneRef.current = null
    }
  }, [rendererRef, stateRef])

  useEffect(() => {
    sceneRef.current?.setCameraMode(cameraMode)
  }, [cameraMode])

  useEffect(() => {
    sceneRef.current?.setMirror(mirror)
  }, [mirror])

  useEffect(() => {
    sceneRef.current?.setTimeOfDay(timeOfDay)
  }, [timeOfDay])

  useEffect(() => {
    // A Custom dropdown or toggle changes `customSettings` without changing
    // `quality` itself, so both have to be watched for this to re-run.
    sceneRef.current?.setQuality(quality, customSettings)
  }, [quality, customSettings])

  useEffect(() => {
    sceneRef.current?.setFov(fov)
  }, [fov])

  return <canvas ref={canvasRef} className="race3d" aria-hidden="true" />
}
