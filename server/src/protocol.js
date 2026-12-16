// The wire protocol, in one file so the client can import the same constants
// rather than keeping a second copy in sync by hand.
//
// Messages are JSON with a one-letter `t` tag. They are small and frequent -
// a progress update is sent ten times a second per racer - so the field names
// are terse on purpose. Everything else is spelled out.

// --- Client -> server -----------------------------------------------------
export const C_READY = 'ready' // { ready: boolean }
export const C_CONFIG = 'config' // host only: { mode, difficultyId, raceMeters, botLevel, gridSize }
export const C_PROGRESS = 'progress' // { c: correct chars, m: ms since GO, k?: recent click gaps in ms, click mode only }
export const C_FINISH = 'finish' // { m: ms since GO }
export const C_PING = 'ping' // { c: any echo token }

// --- Server -> client -----------------------------------------------------
export const S_WELCOME = 'welcome' // { you, room }
export const S_ROSTER = 'roster' // { racers, hostId, phase }
export const S_CONFIG = 'config' // { config }
export const S_START = 'start' // { seed, goAt, grid, config, botSeed }
export const S_PROGRESS = 'p' // { i: racer id, c: chars, m: ms }
export const S_FINISHED = 'fin' // { i: racer id, m: ms, place }
export const S_RESULTS = 'results' // { standings }
export const S_PONG = 'pong' // { c: echo token, now: server epoch ms }
export const S_ERROR = 'error' // { msg }

// --- Limits ---------------------------------------------------------------

// Eleven cars is what the single-player grid tops out at, and the track is
// built for that width. Humans take precedence; bots fill what is left.
export const MAX_PLAYERS = 8
export const GRID_MIN = 2
export const GRID_MAX = 11

export const NAME_MAX = 14

// Long enough for everyone to read "GO" off the same clock even with a slow
// connection, short enough that nobody taps out of the lobby waiting. It also
// has to cover building the 3D track, which clients only begin once the race
// is called - a slow machine that misses the lights joins late rather than
// being left behind, but the wait is sized so that rarely happens.
export const COUNTDOWN_MS = 6500

// A racer reports ten times a second. Anything faster is either a bug or
// someone poking the socket, and is dropped rather than relayed.
export const MIN_PROGRESS_GAP_MS = 80

// Nobody types this fast. Sustained claims above it are rejected outright:
// the socket is not trusted, it is just the cheapest input to validate.
export const MAX_PLAUSIBLE_WPM = 300

// Judgement is only passed once a racer has typed enough for the rate to mean
// anything - two characters in 50ms is a plausible burst, not a cheat.
export const PLAUSIBILITY_MIN_CHARS = 40

// A racer reports their own race clock, so the room checks it against the
// wall clock since GO. Without this, a client can simply claim a four-second
// race it spent a minute on. The slack covers a late start and clock drift.
export const CLOCK_SLACK_MS = 2500

// A race nobody finishes still has to end. The alarm closes it out and
// returns the room to the lobby.
export const RACE_TIMEOUT_MS = 12 * 60 * 1000

// Lobbies are not chat rooms; a message this large is not one of ours.
export const MAX_MESSAGE_BYTES = 512

// --- Click-pattern detection (online click-mode races only) ---------------
//
// MAX_PLAUSIBLE_WPM already catches someone absurdly fast, but a patient
// autoclicker running at an entirely ordinary rate sails straight under it.
// What it cannot hide nearly as easily is how EVENLY it spaces its clicks:
// even one set to its own "random" jitter draws every gap independently from
// some fixed range, and a real hand's gaps are never this close to the same
// length as each other - not even a deliberately rhythmic one, which still
// carries real motor noise click to click.
//
// Coefficient of variation (stdev / mean) is the main gate, and it is a
// meaningfully low bar: CLICK_PATTERN_CV_LIMIT is well under what ordinary,
// unpractised clicking produces. Lag-1 autocorrelation is a second, much
// weaker check - a true autoclicker's gaps are drawn independently of each
// other, so its sample autocorrelation is noisy around zero at these sample
// sizes, which is exactly why its own limit is loose: tight enough to rule
// out someone who is unmistakably drifting in a rhythm, loose enough that
// ordinary sampling noise around zero never clears a strike that CV alone
// already earned.
//
// This has a real ceiling. An autoclicker deliberately set to a WIDE random
// range (say +-40% rather than +-5%) produces a coefficient of variation
// close to a genuinely jittery human's, and no statistic computed from
// timing alone can then tell the two apart - that is not a tuning problem,
// it is what "indistinguishable" means. What this catches is the default,
// narrow "humanize" jitter most autoclicker tools ship with, which is the
// overwhelming majority of real use.
export const CLICK_PATTERN_MIN_SAMPLES = 30
export const CLICK_PATTERN_BUFFER = 60
export const CLICK_PATTERN_CV_LIMIT = 0.1
export const CLICK_PATTERN_AUTOCORR_LIMIT = 0.4
// A single suspicious stretch is not a verdict - it takes this many,
// separated in time so the same few clicks cannot be re-counted over and
// over, and it clears only on a clearly human stretch rather than decaying
// back down on its own.
export const CLICK_PATTERN_STRIKES_TO_ACT = 3
export const CLICK_PATTERN_STRIKE_COOLDOWN_MS = 2000
export const CLICK_PATTERN_CLEAR_CV = 0.22
// How long a confirmed autoclicker's IP is refused a new room, after being
// removed from this one. Not forever - a shared or reassigned IP should not
// carry someone else's sentence past the hour.
export const CLICK_BAN_MS = 60 * 60 * 1000

export const DEFAULT_CONFIG = {
  // Which test the room is racing: 'type' or 'click'. The host's call, like
  // the time of day - a grid where half the field is typing and half is
  // clicking is two races, not one.
  mode: 'type',
  timeOfDay: 'evening',
  difficultyId: 'medium',
  raceMeters: 1200,
  botLevel: 30,
  gridSize: 6,
}
