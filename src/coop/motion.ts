import { AVATAR_FLAG } from '../config/romMemoryMap'
import type { RawPlayer } from './readPlayer'
import type { Facing, MoveState } from './types'

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

// How long one tile step takes on screen, per movement style (milliseconds). Used for smooth drawing.
export const STEP_MS: Record<MoveState, number> = {
  IDLE: 267,
  WALKING: 267,
  RUNNING: 133,
  BIKING: 100,
  SURFING: 133,
}

/**
 * Works out "which way am I facing" and "am I walking, running..." from what we read.
 * When the build tells us the facing and movement flags directly, we use those.
 * Otherwise we work it out from how the position changes between reads.
 */
export class MotionTracker {
  private last: { bank: number; num: number; x: number; y: number } | null = null
  private lastChange = 0
  private stepMs = 270
  private facing: Facing = 'DOWN'

  update(p: RawPlayer, now: number): { facing: Facing; state: MoveState } {
    const l = this.last
    if (l && (l.bank !== p.mapBank || l.num !== p.mapNum)) {
      this.lastChange = 0 // changing map is a jump, not a step
    } else if (l && (l.x !== p.x || l.y !== p.y)) {
      const dx = p.x - l.x
      const dy = p.y - l.y
      if (Math.abs(dx) + Math.abs(dy) === 1) {
        if (p.facing === null) this.facing = dx > 0 ? 'RIGHT' : dx < 0 ? 'LEFT' : dy > 0 ? 'DOWN' : 'UP'
        if (this.lastChange) this.stepMs = clamp(now - this.lastChange, 100, 400)
        this.lastChange = now
      } else {
        this.lastChange = 0 // teleport (door, warp)
      }
    }
    this.last = { bank: p.mapBank, num: p.mapNum, x: p.x, y: p.y }
    if (p.facing) this.facing = p.facing

    const moving = this.lastChange > 0 && now - this.lastChange < Math.max(this.stepMs * 1.3, 320)
    const f = p.flags
    let state: MoveState = 'IDLE'
    if (f !== null && f & AVATAR_FLAG.surfing) state = 'SURFING'
    else if (f !== null && f & (AVATAR_FLAG.machBike | AVATAR_FLAG.acroBike)) state = 'BIKING'
    else if (moving) state = (f !== null ? f & AVATAR_FLAG.dash : this.stepMs < 190) ? 'RUNNING' : 'WALKING'
    return { facing: this.facing, state }
  }
}

/** Slides a position smoothly from one tile to the next. */
export class Mover {
  private fx = 0
  private fy = 0
  private tx = 0
  private ty = 0
  private start = 0
  private dur = 1
  private has = false
  private key = ''

  set(x: number, y: number, now: number, durMs: number, mapKey: string) {
    if (!this.has || mapKey !== this.key || Math.abs(x - this.tx) + Math.abs(y - this.ty) > 2) {
      this.fx = this.tx = x
      this.fy = this.ty = y
      this.start = now
      this.dur = 1
      this.has = true
      this.key = mapKey
      return
    }
    if (x !== this.tx || y !== this.ty) {
      const cur = this.at(now)
      this.fx = cur.x
      this.fy = cur.y
      this.tx = x
      this.ty = y
      this.start = now
      this.dur = durMs
    }
  }

  at(now: number): { x: number; y: number; moving: boolean; t: number } {
    const t = clamp((now - this.start) / this.dur, 0, 1)
    return { x: this.fx + (this.tx - this.fx) * t, y: this.fy + (this.ty - this.fy) * t, moving: t < 1, t }
  }
}
