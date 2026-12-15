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
          error: (msg) => setError(msg.msg),
          closed: () => {
            net.current = null
            setStatus((prev) => {
              if (prev === 'idle') return prev
              setError('The connection to the room was lost.')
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
    updateConfig: useCallback((changes) => net.current?.setConfig(changes), []),
  }
}
