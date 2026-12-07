export type Facing = 'DOWN' | 'UP' | 'LEFT' | 'RIGHT'
export type MoveState = 'IDLE' | 'WALKING' | 'RUNNING' | 'BIKING' | 'SURFING'

/** What each player tells the other about themselves, about 20 times a second. */
export interface Presence {
  romSignature: string | null // fingerprint of the game file, so both sides can check they match
  mapBank: number // which map group (town, route, building) the player is in...
  mapNum: number // ...and which map inside that group
  x: number // tile column
  y: number // tile row
  facing: Facing
  state: MoveState
  playerName: string // shown above the trainer
}

/** Your own latest presence, with the time it was read. */
export interface OwnPresence extends Presence {
  at: number
}

/** Your friend's latest presence, with the time it arrived. */
export interface ReceivedPresence extends Presence {
  receivedAt: number
}
