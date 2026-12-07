import type { MemoryBridge } from '../emu/memoryBridge'
import { EWRAM_BASE, EWRAM_SIZE } from '../emu/memoryBridge'
import { AVATAR_FLAG, FACING_FROM_GAME, OBJECT_EVENT, PLAYER_AVATAR, SAVEBLOCK1 } from '../config/romMemoryMap'
import type { MemoryMap } from '../config/romMemoryMap'
import type { Facing } from './types'

export interface RawPlayer {
  mapBank: number
  mapNum: number
  x: number
  y: number
  facing: Facing | null // null when the build did not give us the object list
  flags: number | null // walking / biking / surfing flags, null when not available
  verified: boolean | null // did the game's object list agree with the position? null = not checked
}

/** Read the player's position and map from the game's memory. Returns null if the game is not ready. */
export function readPlayer(bridge: MemoryBridge, map: MemoryMap): RawPlayer | null {
  const sb1 = bridge.u32(map.saveBlock1Ptr)
  // Before the game has set itself up, the pointer is empty or nonsense.
  if (sb1 === null || sb1 < EWRAM_BASE || sb1 + 8 > EWRAM_BASE + EWRAM_SIZE) return null

  const x = bridge.s16(sb1 + SAVEBLOCK1.x)
  const y = bridge.s16(sb1 + SAVEBLOCK1.y)
  const mapBank = bridge.u8(sb1 + SAVEBLOCK1.mapGroup)
  const mapNum = bridge.u8(sb1 + SAVEBLOCK1.mapNum)
  if (x === null || y === null || mapBank === null || mapNum === null) return null

  let facing: Facing | null = null
  let flags: number | null = null
  let verified: boolean | null = null
  if (map.playerAvatar !== null && map.objectEvents !== null) {
    flags = bridge.u8(map.playerAvatar + PLAYER_AVATAR.flags)
    const id = bridge.u8(map.playerAvatar + PLAYER_AVATAR.objectEventId)
    if (id !== null && id < OBJECT_EVENT.count) {
      const slot = map.objectEvents + id * OBJECT_EVENT.size
      // Safety check: the player's entry in the object list must agree with the position we read.
      const cx = bridge.s16(slot + OBJECT_EVENT.currentCoords)
      const cy = bridge.s16(slot + OBJECT_EVENT.currentCoords + 2)
      const agrees = cx !== null && cy !== null && Math.abs(cx - OBJECT_EVENT.coordOffset - x) <= 1 && Math.abs(cy - OBJECT_EVENT.coordOffset - y) <= 1
      verified = agrees
      if (agrees) {
        const f = bridge.u8(slot + OBJECT_EVENT.facing)
        if (f !== null) facing = FACING_FROM_GAME[f & 0x0f] ?? null
      } else {
        flags = null // the addresses do not match this game, so do not trust them
      }
    } else {
      verified = false
      flags = null
    }
  }
  return { mapBank, mapNum, x, y, facing, flags, verified }
}

export { AVATAR_FLAG }
