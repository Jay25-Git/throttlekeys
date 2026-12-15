import { useCallback, useEffect, useRef } from 'react'

// The car's engine, synthesised rather than sampled.
//
// A recording would mean another few megabytes and a loop that never quite
// matches the speed you are doing. Two detuned oscillators through a filter
// cost nothing to download and can follow the car exactly: pitch rises with
// revs, the filter opens under power and closes when you lift, and the revs
// drop each time it changes gear - which is the part that actually sounds
// like a car rather than a vacuum cleaner.

// Engine note at idle and at the redline, in Hz. These are the fundamental;
// a sawtooth puts the harmonics on top, which is where the character is.
const IDLE_HZ = 46
const REDLINE_HZ = 190

// The speed each gear covers, in km/h. They overlap on purpose: a gearbox
// that shifts at exactly the same speed every time hunts back and forth when
// the car sits at the boundary.
const GEARS = [
  [0, 48],
  [38, 86],
  [74, 128],
  [116, 172],
  [160, 220],
  [208, 300],
]

// How much the revs fall when it shifts up, and how long the power is cut.
const SHIFT_DROP_MS = 190
const SHIFT_DUCK = 0.35

const MAX_GAIN = 0.16 // well under the music, which is the point
const ROAD_GAIN = 0.05

export function useEngineSound() {
  const ref = useRef(null)
  // Written by the race loop, read by the audio loop. A ref rather than
  // state: this changes ten times a second and must not re-render anything.
  const input = useRef({ kmh: 0, accelerating: false, on: false })

  const stop = useCallback(() => {
    const rig = ref.current
    input.current.on = false
    if (!rig) return
    cancelAnimationFrame(rig.frame)
    try {
      rig.master.gain.cancelScheduledValues(rig.ctx.currentTime)
      rig.master.gain.setTargetAtTime(0, rig.ctx.currentTime, 0.08)
      // Let the fade finish before tearing the graph down, or the stop is a
      // click of its own.
      setTimeout(() => {
        rig.osc1.stop()
        rig.osc2.stop()
        rig.road.stop()
        rig.ctx.close()
      }, 300)
    } catch {
      /* already closed */
    }
    ref.current = null
  }, [])

  const start = useCallback(() => {
    if (ref.current) return
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()

    // Two saws a few cents apart beat against each other, which is what stops
    // a synthesised engine sounding like a single held note.
    const osc1 = ctx.createOscillator()
    osc1.type = 'sawtooth'
    // Start at idle rather than the 440Hz an oscillator defaults to, so the
    // first frame of the race is not a tuning note.
    osc1.frequency.value = IDLE_HZ
    const osc2 = ctx.createOscillator()
    osc2.type = 'square'
    osc2.frequency.value = IDLE_HZ * 0.5
    osc2.detune.value = -8

    const mix = ctx.createGain()
    mix.gain.value = 0.5
    const sub = ctx.createGain()
    sub.gain.value = 0.35

    // The filter is the throttle: open under power, closed on the overrun.
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 700
    filter.Q.value = 6

    // Road and wind noise, so a moving car is not silent between engine notes.
    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const noise = noiseBuffer.getChannelData(0)
    for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 2 - 1
    const road = ctx.createBufferSource()
    road.buffer = noiseBuffer
    road.loop = true
    const roadFilter = ctx.createBiquadFilter()
    roadFilter.type = 'bandpass'
    roadFilter.frequency.value = 420
    roadFilter.Q.value = 0.7
    const roadGain = ctx.createGain()
    roadGain.gain.value = 0

    const master = ctx.createGain()
    master.gain.value = 0

    osc1.connect(mix)
    osc2.connect(sub)
    mix.connect(filter)
    sub.connect(filter)
    filter.connect(master)
    road.connect(roadFilter)
    roadFilter.connect(roadGain)
    roadGain.connect(master)
    master.connect(ctx.destination)

    osc1.start()
    osc2.start()
    road.start()

    const rig = {
      ctx,
      osc1,
      osc2,
      road,
      filter,
      roadFilter,
      roadGain,
      master,
      gear: 0,
      shiftUntil: 0,
      revs: 0,
      frame: 0,
    }
    ref.current = rig
    // Exposed so tests can confirm the engine is following the car rather
    // than just holding a note.
    if (typeof window !== 'undefined') window.__engineProbe = rig
    input.current.on = true

    // A short burst of filtered noise: the mechanical part of a gear change.
    const clunk = () => {
      const src = ctx.createBufferSource()
      src.buffer = noiseBuffer
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 180
      bp.Q.value = 1.4
      const g = ctx.createGain()
      const t = ctx.currentTime
      g.gain.setValueAtTime(0.14, t)
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.1)
      src.connect(bp)
      bp.connect(g)
      g.connect(ctx.destination)
      src.start()
      src.stop(t + 0.12)
    }

    const tick = () => {
      const r = ref.current
      if (!r) return
      const { kmh, accelerating, on } = input.current
      const now = r.ctx.currentTime

      // Pick a gear for this speed, keeping the current one while it still
      // covers the speed - that is what the overlap is for.
      const [lo, hi] = GEARS[r.gear]
      if (kmh > hi && r.gear < GEARS.length - 1) {
        r.gear++
        r.shiftUntil = performance.now() + SHIFT_DROP_MS
        clunk()
      } else if (kmh < lo && r.gear > 0) {
        r.gear--
      }

      const [glo, ghi] = GEARS[r.gear]
      const through = Math.max(0, Math.min(1, (kmh - glo) / Math.max(1, ghi - glo)))
      const shifting = performance.now() < r.shiftUntil
      // Revs fall away through the shift and pick back up after it.
      const target = shifting ? through * 0.45 : through
      r.revs += (target - r.revs) * 0.18

      const hz = IDLE_HZ + (REDLINE_HZ - IDLE_HZ) * r.revs
      r.osc1.frequency.setTargetAtTime(hz, now, 0.04)
      r.osc2.frequency.setTargetAtTime(hz * 0.5, now, 0.04)

      // Under power the filter opens and it gets loud; lift off and it dulls.
      const open = accelerating ? 1 : 0.42
      r.filter.frequency.setTargetAtTime(420 + r.revs * 2600 * open, now, 0.06)

      const moving = Math.min(1, kmh / 60)
      const loudness = on ? (0.28 + 0.72 * r.revs) * (shifting ? SHIFT_DUCK : 1) * (accelerating ? 1 : 0.7) : 0
      r.master.gain.setTargetAtTime(on ? MAX_GAIN * loudness : 0, now, 0.07)
      r.roadGain.gain.setTargetAtTime(on ? ROAD_GAIN * moving : 0, now, 0.1)
      // Road noise brightens with speed as well as getting louder.
      r.roadFilter.frequency.setTargetAtTime(320 + moving * 700, now, 0.15)

      r.frame = requestAnimationFrame(tick)
    }
    rig.frame = requestAnimationFrame(tick)
  }, [])

  // Called from the race loop with the car's current state.
  const update = useCallback((kmh, accelerating) => {
    input.current.kmh = Number.isFinite(kmh) ? kmh : 0
    input.current.accelerating = !!accelerating
  }, [])

  useEffect(() => stop, [stop])

  return { start, stop, update }
}
