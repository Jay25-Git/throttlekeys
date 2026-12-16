import { useCallback, useEffect, useRef, useState } from 'react'
import { createRoom, joinRoom, listRooms } from './roomClient.js'

// Owns the socket for as long as the player is in a room.
//
// This lives above the screens rather than inside the lobby component, because
// the lobby unmounts the moment the race starts - and a socket that closes at
// the green light is not much use.

export function useRoom(handlers) {
  const [status, setStatus] = useState('idle') // idle | connecting | lobby | racing
  const [code, setCode] = useState(null)
  const [you, setYou] = useState(null)
  const [racers, setRacers] = useState([])
  const [config, setConfig] = useState(null)
  const [error, setError] = useState(null)
  const [rooms, setRooms] = useState(null) // null = not fetched yet

  const net = useRef(null)
  const roster = useRef([])
  const identity = useRef(null)
  // Handlers change every render; the socket must not.
  const live = useRef(handlers)
  live.current = handlers
  // Set the instant a server `error` message arrives, so the socket's own
  // `close` just after - which a kick for autoclicking always triggers -
  // reports the reason it actually closed for rather than overwriting it
  // with the generic "connection lost".
  const sawServerError = useRef(false)

  const leave = useCallback(() => {
    net.current?.close()
    net.current = null
    roster.current = []
    identity.current = null
    setStatus('idle')
    setCode(null)
    setYou(null)
    setRacers([])
    setConfig(null)
  }, [])

  useEffect(() => () => net.current?.close(), [])

  const join = useCallback(
    (roomCode, name) => {
      net.current?.close()
      setError(null)
      setStatus('connecting')
      setCode(roomCode)

      net.current = joinRoom({
        code: roomCode,
        name,
        car: live.current.carId,
        on: {
          welcome: (msg) => {
            identity.current = msg.you
            roster.current = msg.room.racers
            setYou(msg.you)
            setRacers(msg.room.racers)
            setConfig(msg.room.config)
            setStatus('lobby')
            // Somebody who opens a room from the Click test tab meant to
            // race a click test. A new room starts on the server's default,
            // so the host's own choice is pushed up the moment they land.
            const mine = msg.room.racers.find((r) => r.id === msg.you.id)
            if (mine?.host && live.current.mode && live.current.mode !== msg.room.config.mode) {
              net.current?.setConfig({ mode: live.current.mode })
              setConfig((current) => ({ ...current, mode: live.current.mode }))
            }
          },
          roster: (msg) => {
            roster.current = msg.racers
            setRacers(msg.racers)
            // Whoever is left may have inherited the room.
            const mine = msg.racers.find((r) => r.id === identity.current?.id)
            if (mine) setYou((prev) => ({ ...prev, ...mine }))
          },
          config: (msg) => setConfig(msg.config),
          start: (msg) => {
            setStatus('racing')
            // Who is driving what, so every screen draws the right cars.
            const cars = Object.fromEntries(roster.current.map((r) => [r.id, r.car]))
            live.current.onStart?.({
              cars,
              carId: live.current.carId,
              carPaint: live.current.carPaint,
              // Music never goes through the room: each player hears their
              // own, so it rides along from here rather than from the config.
              music: live.current.music,
              musicRotate: live.current.musicRotate,
              seed: msg.seed,
              botSeed: msg.botSeed,
              goAt: msg.goAt,
              grid: msg.grid,
              config: msg.config,
              you: identity.current,
              racers: roster.current,
              net: net.current,
            })
          },
          progress: (msg) => live.current.onProgress?.(msg.i, msg.c, msg.m),
          finished: (msg) => live.current.onFinished?.(msg.i, msg.m, msg.place),
          results: (msg) => {
            setStatus('lobby')
            live.current.onResults?.(msg.standings)
          },
          error: (msg) => {
            sawServerError.current = true
            setError(msg.msg)
          },
          closed: () => {
            net.current = null
            const hadError = sawServerError.current
            sawServerError.current = false
            setStatus((prev) => {
              if (prev === 'idle') return prev
              if (!hadError) setError('The connection to the room was lost.')
              return 'idle'
            })
          },
          failed: () => setError('Could not reach the room server.'),
        },
      })
    },
    [],
  )

  const create = useCallback(
    async (name) => {
      setError(null)
      setStatus('connecting')
      try {
        join(await createRoom(), name)
      } catch (err) {
        setStatus('idle')
        setError(err.message ?? 'Could not open a room.')
      }
    },
    [join],
  )

  const refreshRooms = useCallback(async () => {
    setRooms(await listRooms())
  }, [])

  return {
    rooms,
    refreshRooms,
    status,
    code,
    you,
    racers,
    config,
    error,
    clearError: useCallback(() => setError(null), []),
    create,
    join,
    leave,
    setReady: useCallback((value) => net.current?.ready(value), []),
    // Applied locally at once as well as sent.
    //
    // The room echoes the merged config back, but that is a round trip away -
    // and a control that builds on the previous value, like adding a second
    // track to a running order, would read the stale one and send a list with
    // the first track missing. The echo still arrives and still wins.
    updateConfig: useCallback((changes) => {
      setConfig((current) => ({ ...current, ...changes }))
      net.current?.setConfig(changes)
    }, []),
  }
}
