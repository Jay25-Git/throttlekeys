import { useEffect, useState } from 'react'
import {
  DIFFICULTIES,
  MAX_LEVEL,
  MAX_RACE_M,
  MIN_LEVEL,
  MIN_RACE_M,
  RACE_STEP_M,
  describeRace,
} from '../data/difficulty.js'
import { GRID_MAX, GRID_MIN } from '../net/limits.js'
import { TIMES, TIME_IDS } from '../three/env.js'
import { MODES, MODE_IDS, describePace, describeRate, getMode } from '../data/modes.js'
import MusicPicker from './MusicPicker.jsx'
import GraphicsPicker from './GraphicsPicker.jsx'
import { Slider } from './Menu.jsx'
import '../styles/modetabs.css'
import '../styles/online.css'

// The online flow, start to grid: pick a name, open or join a room, wait for
// the others, tick ready. The socket itself lives above this in useRoom, so
// this component can unmount at the green light without hanging up.
export default function Online({
  room,
  initialCode,
  music,
  onMusic,
  musicRotate,
  onMusicRotate,
  quality,
  onQuality,
  customSettings,
  onCustomSettings,
  fov,
  onFov,
  onExit,
}) {
  const [name, setName] = useState('')
  const [code, setCode] = useState(initialCode ?? '')
  const { status, you, racers, config, error } = room

  // Arriving on a shared link: the code is already in the URL, so all that is
  // left to ask for is a name.
  useEffect(() => {
    if (initialCode) setCode(initialCode.toUpperCase())
  }, [initialCode])

  // Fetch the open rooms once on arrival, so the first thing a player without
  // a code sees is somewhere to go.
  const { refreshRooms } = room
  useEffect(() => {
    refreshRooms()
  }, [refreshRooms])

  if (status === 'lobby' || status === 'racing') {
    return (
      <Lobby
        room={room}
        music={music}
        onMusic={onMusic}
        musicRotate={musicRotate}
        onMusicRotate={onMusicRotate}
        quality={quality}
        onQuality={onQuality}
        customSettings={customSettings}
        onCustomSettings={onCustomSettings}
        fov={fov}
        onFov={onFov}
        onExit={onExit}
      />
    )
  }

  const trimmed = name.trim()
  const tidyCode = code.trim().toUpperCase()

  return (
    <div className="online">
      <header className="online__head">
        <h2 className="online__title">Race other people</h2>
        <p className="online__lede">
          No account, nothing saved. Pick a name, open a room and send the link
          to whoever you want on the grid. Bots fill any empty lanes.
        </p>
      </header>

      {error && <p className="online__error">{error}</p>}

      <label className="field">
        <span className="field__label">Your name on the grid</span>
        <input
          className="field__input"
          value={name}
          maxLength={14}
          placeholder="Racer"
          autoFocus
          onChange={(e) => setName(e.target.value)}
        />
        <span className="field__hint">
          Shown to the others for this race only. Don&rsquo;t use your real name.
        </span>
      </label>

      <section className="online__section">
        <h3 className="online__heading">
          Open rooms
          <button type="button" className="online__refresh" onClick={() => room.refreshRooms()}>
            Refresh
          </button>
        </h3>

        {room.rooms == null ? (
          <p className="online__note">Looking…</p>
        ) : room.rooms.length === 0 ? (
          <p className="online__note">
            Nobody is waiting right now. Open a room and send the link to someone.
          </p>
        ) : (
          <ul className="roomlist">
            {room.rooms.map((r) => (
              <li key={r.code} className="roomlist__row">
                <span className="roomlist__code">{r.code}</span>
                <span className="roomlist__who">
                  {r.host ? `${r.host}'s room` : 'Open room'}
                  <span className="roomlist__meta">
                    {MODES[r.mode]?.label ?? MODES.type.label} ·{' '}
                    {MODES[r.mode]?.hasText === false
                      ? `${r.raceMeters} m`
                      : `${DIFFICULTIES.find((d) => d.id === r.difficultyId)?.label ?? r.difficultyId} · ${r.raceMeters} m`}
                  </span>
                </span>
                <span className="roomlist__count">{r.players} in</span>
                <button
                  type="button"
                  className="btn"
                  disabled={status === 'connecting'}
                  onClick={() => room.join(r.code, trimmed || 'Racer')}
                >
                  Join
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="online__actions">
        <button
          type="button"
          className="btn btn--play"
          disabled={status === 'connecting'}
          onClick={() => room.create(trimmed || 'Racer')}
        >
          {status === 'connecting' ? 'Opening…' : 'Open a room'}
        </button>

        <div className="online__join">
          <input
            className="field__input field__input--code"
            value={code}
            maxLength={4}
            placeholder="CODE"
            aria-label="Room code"
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && tidyCode.length === 4) room.join(tidyCode, trimmed || 'Racer')
            }}
          />
          <button
            type="button"
            className="btn"
            disabled={tidyCode.length !== 4 || status === 'connecting'}
            onClick={() => room.join(tidyCode, trimmed || 'Racer')}
          >
            Join
          </button>
        </div>
      </div>

      <button type="button" className="btn btn--ghost online__back" onClick={onExit}>
        Race bots instead
      </button>
    </div>
  )
}

function Lobby({
  room,
  music,
  onMusic,
  musicRotate,
  onMusicRotate,
  quality,
  onQuality,
  customSettings,
  onCustomSettings,
  fov,
  onFov,
  onExit,
}) {
  const { code, you, racers, config } = room
  const [copied, setCopied] = useState(false)
  const me = racers.find((r) => r.id === you?.id)
  const isHost = !!me?.host
  const waiting = racers.filter((r) => !r.ready && !r.waiting).length

  const link = `${window.location.origin}${window.location.pathname}#/play/${code}`
  const share = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* clipboard blocked - the code is on screen to read out instead */
    }
  }

  const leave = () => {
    room.leave()
    onExit()
  }

  return (
    <div className="online">
      <header className="online__head">
        <p className="online__eyebrow">Room</p>
        <p className="roomcode">{code}</p>
        <button type="button" className="btn btn--ghost" onClick={share}>
          {copied ? 'Link copied' : 'Copy invite link'}
        </button>
      </header>

      {room.error && <p className="online__error">{room.error}</p>}

      <section className="online__section">
        <h3 className="online__heading">
          On the grid <span className="online__count">{racers.length}</span>
        </h3>
        <ul className="grid-list">
          {racers.map((r) => (
            <li key={r.id} className={`grid-list__row ${r.id === you?.id ? 'is-you' : ''}`}>
              <span className="grid-list__name">
                {r.name}
                {r.id === you?.id && <span className="grid-list__tag">you</span>}
                {r.host && <span className="grid-list__tag">host</span>}
              </span>
              <span className={`grid-list__state ${r.ready ? 'is-ready' : ''}`}>
                {r.waiting ? 'next race' : r.ready ? 'ready' : 'waiting'}
              </span>
            </li>
          ))}
        </ul>
        <p className="online__note">
          {me?.waiting
            ? 'A race is already running. You are on the grid for the next one.'
            : waiting > 0
              ? `Everyone has to be ready. Waiting on ${waiting}.`
              : 'Here we go.'}
        </p>
      </section>

      {config && (
        <section className="online__section">
          <h3 className="online__heading">Race settings</h3>
          {isHost ? (
            <HostSettings config={config} onChange={room.updateConfig} />
          ) : (
            <p className="online__note">
              {getMode(config.mode).label}
              {getMode(config.mode).hasText &&
                ` · ${DIFFICULTIES.find((d) => d.id === config.difficultyId)?.label}`}{' '}
              · {config.raceMeters} m · {config.gridSize} cars · opponent level{' '}
              {config.botLevel} ·{' '}
              {TIMES[config.timeOfDay]?.label.toLowerCase() ?? config.timeOfDay}
              <br />
              The host sets these.
            </p>
          )}
        </section>
      )}

      <section className="online__section">
        <h3 className="online__heading">Your music</h3>
        <p className="online__note">
          Yours alone - everyone in the room picks their own, and nobody else
          hears it.
        </p>
        <MusicPicker
          playlist={music}
          rotate={musicRotate}
          onPlaylist={onMusic}
          onRotate={onMusicRotate}
        />
      </section>

      <section className="online__section">
        <h3 className="online__heading">Your graphics</h3>
        <p className="online__note">
          How much your machine draws, set before the lights. A race cannot be
          paused with other people in it, so this is the moment to choose.
        </p>
        <GraphicsPicker
          quality={quality}
          onQuality={onQuality}
          customSettings={customSettings}
          onCustomSettings={onCustomSettings}
          fov={fov}
          onFov={onFov}
          compact
        />
      </section>

      <div className="online__actions">
        <button
          type="button"
          className={`btn ${me?.ready ? '' : 'btn--play'}`}
          disabled={me?.waiting || room.status === 'racing'}
          onClick={() => room.setReady(!me?.ready)}
        >
          {me?.ready ? 'Not ready' : 'Ready'}
        </button>
        <button type="button" className="btn btn--ghost" onClick={leave}>
          Leave room
        </button>
      </div>
    </div>
  )
}

function HostSettings({ config, onChange }) {
  // Only the field that moved is sent. Spreading the whole config means two
  // quick edits race each other: the second one carries the first one's
  // pre-edit values and quietly undoes it. The room merges partial updates.
  const mode = getMode(config.mode)
  return (
    <div className="hostset">
      <div className="hostset__modes" role="radiogroup" aria-label="Game mode">
        {MODE_IDS.map((id) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={mode.id === id}
            className={`modetab modetab--small ${mode.id === id ? 'modetab--on' : ''}`}
            onClick={() => onChange({ mode: id })}
          >
            {MODES[id].label}
          </button>
        ))}
      </div>

      <div className="whenrow whenrow--compact" role="radiogroup" aria-label="Time of day">
        {TIME_IDS.map((id) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={config.timeOfDay === id}
            className={`whenopt ${config.timeOfDay === id ? 'whenopt--on' : ''}`}
            onClick={() => onChange({ timeOfDay: id })}
          >
            <span className="whenopt__label">{TIMES[id].label}</span>
          </button>
        ))}
      </div>

      {/* Nothing to read in the click test, so nothing to pick. */}
      {mode.hasText && (
      <div className="hostset__tiers" role="radiogroup" aria-label="Text difficulty">
        {DIFFICULTIES.map((d) => (
          <button
            key={d.id}
            type="button"
            role="radio"
            aria-checked={d.id === config.difficultyId}
            className={`minitier ${d.id === config.difficultyId ? 'minitier--on' : ''}`}
            style={{ '--accent': d.accent }}
            onClick={() => onChange({ difficultyId: d.id })}
          >
            {d.label}
          </button>
        ))}
      </div>
      )}

      <Slider
        label="Race length"
        min={MIN_RACE_M}
        max={MAX_RACE_M}
        step={RACE_STEP_M}
        value={config.raceMeters}
        onChange={(v) => onChange({ raceMeters: v })}
        readout={`${(config.raceMeters / 1000).toFixed(1)} km`}
        caption={`${describeRace(config.raceMeters)} — roughly ${Math.round(
          config.raceMeters / mode.metresPerUnit,
        )} ${mode.unit}`}
        format={(v) => `${v} m`}
      />

      <Slider
        label="Cars on the grid"
        min={GRID_MIN}
        max={GRID_MAX}
        step={1}
        value={config.gridSize}
        onChange={(v) => onChange({ gridSize: v })}
        readout={`${config.gridSize} cars`}
        caption="Bots fill whatever the humans have not taken."
        format={(v) => `${v} cars`}
      />

      <Slider
        label="Opponent level"
        min={MIN_LEVEL}
        max={MAX_LEVEL}
        step={1}
        value={config.botLevel}
        onChange={(v) => onChange({ botLevel: v })}
        readout={`Level ${config.botLevel}`}
        caption={`${describePace(mode.id, config.botLevel)} — about ${describeRate(
          mode.id,
          config.botLevel,
        )}. Only affects the bots.`}
        format={(v) => `Level ${v}`}
      />
    </div>
  )
}
