// The handful of room limits the lobby needs to draw its controls.
//
// These mirror `server/src/protocol.js`, which is the authority: the room
// clamps whatever it is sent, so a mismatch here is a cosmetic bug rather than
// a hole. They are copied rather than imported because the game is built on
// its own and does not take the Worker as a dependency.

export const GRID_MIN = 2
export const GRID_MAX = 11
export const MAX_PLAYERS = 8
export const NAME_MAX = 14
