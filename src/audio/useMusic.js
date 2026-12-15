import { useCallback, useEffect, useRef, useState } from 'react'
import { cleanPlaylist, cleanRotate, fileFor, trackById } from '../data/music.js'

// The soundtrack, played off a single <audio> element.
//
// One element, not one per track: the files are several megabytes each and
// are only fetched when they are about to be heard. Switching tracks sets
// `src`, which is also what starts the download.
//
// Nothing plays until a race starts. Browsers will not autoplay audio before
// the player has interacted with the page anyway, and pressing Play is that
// interaction - so by the time this is asked to make a sound, it is allowed to.

const VOLUME = 0.55

// How long a track takes to fade out before the next one starts, and to fade
// up once it has. Short enough not to feel like a pause, long enough that the
// cut is never heard.
const FADE_OUT_MS = 700
const FADE_IN_MS = 900

// A track whose own timer is about to swap it also fades, so the rotation has
// to begin its fade before the interval is up rather than at it.
const fadeLead = (ms) => Math.max(0, ms - FADE_OUT_MS)

export function useMusic() {
  const audioRef = useRef(null)
  const timerRef = useRef(null)
  // The playlist and the rotation live in a ref as well as in state: the
  // timer callback needs the current value without being torn down and
  // rebuilt every time the player edits the list.
  const settings = useRef({ playlist: [], rotate: 0 })
  const indexRef = useRef(0)
  const [nowPlaying, setNowPlaying] = useState(null)

  if (!audioRef.current && typeof Audio !== 'undefined') {
    const audio = new Audio()
    audio.volume = VOLUME
    audio.preload = 'none'
    audioRef.current = audio
    // Exposed so the test runner can check that a sound is actually playing
    // rather than just that the label changed.
    if (typeof window !== 'undefined') window.__audioProbe = audio
  }

  const stopTimer = () => {
    clearTimeout(timerRef.current)
    timerRef.current = null
  }

  // Ramp the volume over `ms` and resolve when it gets there. Each ramp
  // cancels the one before it, so a track skipped mid-fade does not end up
  // with two of these fighting over the same element.
  const fadeRef = useRef(0)
  const fade = useCallback((to, ms) => {
    const audio = audioRef.current
    if (!audio) return Promise.resolve()
    const token = ++fadeRef.current
    const from = audio.volume
    const started = performance.now()
    if (ms <= 0 || from === to) {
      audio.volume = to
      return Promise.resolve()
    }
    return new Promise((resolve) => {
      const step = () => {
        if (fadeRef.current !== token) return resolve() // superseded
        const t = Math.min(1, (performance.now() - started) / ms)
        // Ease out: the last of a fade is the part you would otherwise hear.
        audio.volume = Math.max(0, Math.min(1, from + (to - from) * (1 - (1 - t) ** 2)))
        if (t < 1) requestAnimationFrame(step)
        else resolve()
      }
      requestAnimationFrame(step)
    })
  }, [])

  const playAt = useCallback(
    async (position, { fadeOutFirst = true } = {}) => {
      const audio = audioRef.current
      const { playlist, rotate } = settings.current
      if (!audio || !playlist.length) return

      stopTimer()
      if (fadeOutFirst && !audio.paused) await fade(0, FADE_OUT_MS)

      indexRef.current = ((position % playlist.length) + playlist.length) % playlist.length
      const { id, start } = playlist[indexRef.current]
      audio.src = fileFor(id)
      // Nothing has loaded yet, so this is not a seek: it sets the position
      // playback will begin from once the file arrives.
      audio.currentTime = start
      if (start > 0) {
        // A start time past the end of the track would finish it the instant
        // it began, and the running order would spin through itself.
        audio.addEventListener(
          'loadedmetadata',
          () => {
            if (audio.duration && start >= audio.duration - 1) audio.currentTime = 0
          },
          { once: true },
        )
      }
      audio.volume = 0
      // A refused play is not an error worth shouting about: the player simply
      // gets a quiet race.
      audio.play?.().catch(() => {})
      setNowPlaying(trackById(id) ?? null)
      fade(VOLUME, FADE_IN_MS)

      if (rotate > 0) {
        // Start the handover early so the fade finishes on the interval
        // rather than beginning on it.
        timerRef.current = setTimeout(() => playAt(indexRef.current + 1), fadeLead(rotate * 1000))
      }
    },
    [fade],
  )

  // When a track runs out on its own, move on. Only relevant when there is no
  // rotation timer; with one, the timer gets there first.
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    // Already silent, so there is nothing left to fade out of.
    const onEnded = () => playAt(indexRef.current + 1, { fadeOutFirst: false })
    audio.addEventListener('ended', onEnded)
    return () => audio.removeEventListener('ended', onEnded)
  }, [playAt])

  useEffect(
    () => () => {
      stopTimer()
      audioRef.current?.pause()
    },
    [],
  )

  const configure = useCallback((playlist, rotateSeconds) => {
    settings.current = {
      playlist: cleanPlaylist(playlist),
      rotate: cleanRotate(rotateSeconds),
    }
  }, [])

  const start = useCallback(
    (playlist, rotateSeconds) => {
      configure(playlist, rotateSeconds)
      if (!settings.current.playlist.length) return
      playAt(0, { fadeOutFirst: false })
    },
    [configure, playAt],
  )

  const stop = useCallback(async () => {
    stopTimer()
    const audio = audioRef.current
    if (!audio) return
    if (!audio.paused) await fade(0, FADE_OUT_MS)
    audio.pause()
    // Let go of the file as well as the sound.
    audio.removeAttribute('src')
    audio.load()
    audio.volume = VOLUME
    setNowPlaying(null)
  }, [fade])

  const skip = useCallback(() => playAt(indexRef.current + 1), [playAt])

  return { nowPlaying, start, stop, skip }
}
