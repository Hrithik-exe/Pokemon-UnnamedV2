import type { Presence } from '../coop/types'

// Every kind of message the two players can send each other.
// Milestone 2+ will add more (position updates, trade offers, ...) to this list.
export type NetMessage =
  | { type: 'hello'; name: string; rom: string | null } // "Hi, here is my name and my game-file fingerprint"
  | { type: 'ping'; t: number } // "Are you there?" (used to measure delay)
  | { type: 'pong'; t: number } // "Yes, I am" (reply to a ping)
  | ({ type: 'presence' } & Presence) // "Here is where I am in the game right now" (sent many times a second)
  | { type: 'wave' } // a test message you can send with the Wave button

export function isNetMessage(data: unknown): data is NetMessage {
  return typeof data === 'object' && data !== null && typeof (data as { type?: unknown }).type === 'string'
}
