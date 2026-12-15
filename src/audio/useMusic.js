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

  const playAt = useCallback((position) => {
    const audio = audioRef.current
    const { playlist, rotate } = settings.current
    if (!audio || !playlist.length) return

    indexRef.current = ((position % playlist.length) + playlist.length) % playlist.length
    const id = playlist[indexRef.current]
    audio.src = fileFor(id)
    audio.currentTime = 0
    // A refused play is not an error worth shouting about: the player simply
    // gets a quiet race.
    audio.play?.().catch(() => {})
    setNowPlaying(trackById(id) ?? null)

    stopTimer()
    if (rotate > 0) {
      timerRef.current = setTimeout(() => playAt(indexRef.current + 1), rotate * 1000)
    }
  }, [])

  // When a track runs out on its own, move on. Only relevant when there is no
  // rotation timer; with one, the timer gets there first.
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    const onEnded = () => playAt(indexRef.current + 1)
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
      playAt(0)
    },
    [configure, playAt],
  )

  const stop = useCallback(() => {
    stopTimer()
    const audio = audioRef.current
    if (audio) {
      audio.pause()
      // Let go of the file as well as the sound.
      audio.removeAttribute('src')
      audio.load()
    }
    setNowPlaying(null)
  }, [])

  const skip = useCallback(() => playAt(indexRef.current + 1), [playAt])

  return { nowPlaying, start, stop, skip }
}
