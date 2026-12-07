// =====================================================================================
// GBA-PK style "put your friend inside the game" helper (EXPERIMENTAL, off by default).
//
// In plain words: the game keeps a list of 16 "things standing on the map" (you, townspeople,
// items...). Each entry has a spot on the map and a facing direction. When this is switched on,
// we borrow ONE townsperson's entry and move it to where your friend is standing, so the game's
// own engine draws a real character there. When your friend leaves the map (or you switch this
// off) we put the townsperson back where they were.
//
// IMPORTANT: this has NOT been tested on a real ROM yet, and the borrowed character will look like
// that townsperson, not like your friend's trainer. That is why the picture overlay stays the
// default. Use the checkbox in the Co-op panel to try it.
// =====================================================================================
import type { MemoryBridge } from '../emu/memoryBridge'
import { OBJECT_EVENT, PLAYER_AVATAR } from '../config/romMemoryMap'
import type { MemoryMap } from '../config/romMemoryMap'
import type { Facing } from '../coop/types'

const FACING_TO_GAME: Record<Facing, number> = { DOWN: 1, UP: 2, LEFT: 3, RIGHT: 4 }

interface Borrowed {
  slot: number // address of the borrowed list entry
  mapKey: string
  cx: number
  cy: number
  px: number
  py: number
  facingByte: number
}

export class GbapkInjector {
  private borrowed: Borrowed | null = null

  /** Find a townsperson on the current map we can borrow. Never picks the player. */
  private pick(bridge: MemoryBridge, map: MemoryMap, bank: number, num: number): number | null {
    if (map.objectEvents === null || map.playerAvatar === null) return null
    const playerId = bridge.u8(map.playerAvatar + PLAYER_AVATAR.objectEventId)
    for (let i = 0; i < OBJECT_EVENT.count; i++) {
      if (i === playerId) continue
      const a = map.objectEvents + i * OBJECT_EVENT.size
      const f = bridge.u8(a + OBJECT_EVENT.flags)
      if (f === null || !(f & 1)) continue // slot not in use
      if (bridge.u8(a + OBJECT_EVENT.mapNum) !== num || bridge.u8(a + OBJECT_EVENT.mapGroup) !== bank) continue
      return a
    }
    return null
  }

  /** Put the borrowed townsperson back. */
  restore(bridge: MemoryBridge) {
    const b = this.borrowed
    if (!b) return
    this.borrowed = null
    const c = b.slot + OBJECT_EVENT.currentCoords
    const p = b.slot + OBJECT_EVENT.previousCoords
    bridge.w16(c, b.cx)
    bridge.w16(c + 2, b.cy)
    bridge.w16(p, b.px)
    bridge.w16(p + 2, b.py)
    bridge.w8(b.slot + OBJECT_EVENT.facing, b.facingByte)
  }

  /** Call every 50 ms. `friend` is null when your friend should not be shown. Returns what happened. */
  step(
    bridge: MemoryBridge,
    map: MemoryMap,
    me: { bank: number; num: number },
    friend: { x: number; y: number; facing: Facing } | null,
  ): 'off' | 'no-slot' | 'active' {
    const mapKey = `${me.bank}:${me.num}`
    if (this.borrowed && this.borrowed.mapKey !== mapKey) this.borrowed = null // map was reloaded
    if (!friend) {
      this.restore(bridge)
      return 'off'
    }
    if (!this.borrowed) {
      const slot = this.pick(bridge, map, me.bank, me.num)
      if (slot === null) return 'no-slot'
      this.borrowed = {
        slot,
        mapKey,
        cx: bridge.s16(slot + OBJECT_EVENT.currentCoords) ?? 0,
        cy: bridge.s16(slot + OBJECT_EVENT.currentCoords + 2) ?? 0,
        px: bridge.s16(slot + OBJECT_EVENT.previousCoords) ?? 0,
        py: bridge.s16(slot + OBJECT_EVENT.previousCoords + 2) ?? 0,
        facingByte: bridge.u8(slot + OBJECT_EVENT.facing) ?? 0,
      }
    }
    const { slot } = this.borrowed
    const x = friend.x + OBJECT_EVENT.coordOffset
    const y = friend.y + OBJECT_EVENT.coordOffset
    bridge.w16(slot + OBJECT_EVENT.currentCoords, x)
    bridge.w16(slot + OBJECT_EVENT.currentCoords + 2, y)
    bridge.w16(slot + OBJECT_EVENT.previousCoords, x)
    bridge.w16(slot + OBJECT_EVENT.previousCoords + 2, y)
    const old = bridge.u8(slot + OBJECT_EVENT.facing) ?? 0
    bridge.w8(slot + OBJECT_EVENT.facing, (old & 0xf0) | FACING_TO_GAME[friend.facing])
    return 'active'
  }
}
