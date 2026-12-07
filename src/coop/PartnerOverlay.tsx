import { useEffect, useRef } from 'react'
import type { MutableRefObject } from 'react'
import { drawText, textWidth } from './pixelFont'
import { Mover, STEP_MS } from './motion'
import type { OwnPresence, ReceivedPresence } from './types'

// The GBA screen is 240x160 pixels = 15x10 tiles of 16 pixels. In the overworld the player
// stands at tile column 7, row 4, and the camera follows them.
const W = 240
const H = 160
const CENTER_COL = 7
const CENTER_ROW = 4
const FRESH_MS = 1500

interface Props {
  hidden: boolean
  enabled: boolean // false when there is no memory link or the game files differ
  own: MutableRefObject<OwnPresence | null>
  ownMover: MutableRefObject<Mover>
  partner: MutableRefObject<ReceivedPresence | null>
}

// Marks your friend's tile: a thin box around it with a small pointer. We do not draw a character
// here, because the game's own characters are used (see the experimental option in the Co-op panel).
function drawMarker(ctx: CanvasRenderingContext2D, x: number, y: number) {
  const px = Math.round(x)
  const py = Math.round(y)
  ctx.strokeStyle = 'rgba(255,210,74,0.9)'
  ctx.lineWidth = 1
  ctx.strokeRect(px + 0.5, py + 16.5, 15, 15)
  ctx.fillStyle = 'rgba(255,210,74,0.95)'
  ctx.fillRect(px + 6, py + 12, 4, 1)
  ctx.fillRect(px + 7, py + 13, 2, 1)
  ctx.fillRect(px + 7, py + 14, 2, 2)
}

/**
 * A see-through 240x160 canvas laid exactly over the game screen. It draws your friend's trainer
 * (and a name tag) at the right spot whenever they are on the same map as you.
 */
export default function PartnerOverlay({ hidden, enabled, own, ownMover, partner }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || hidden) return
    const mover = new Mover()
    let lastSeen: ReceivedPresence | null = null
    let raf = 0

    const frame = () => {
      raf = requestAnimationFrame(frame)
      ctx.clearRect(0, 0, W, H)
      const now = performance.now()
      const pp = partner.current
      const me = own.current
      if (!enabled || !pp || !me) return
      if (now - pp.receivedAt > FRESH_MS) return
      if (pp.mapBank !== me.mapBank || pp.mapNum !== me.mapNum) return
      if (pp.romSignature && me.romSignature && pp.romSignature !== me.romSignature) return

      if (pp !== lastSeen) {
        lastSeen = pp
        mover.set(pp.x, pp.y, now, STEP_MS[pp.state], `${pp.mapBank}:${pp.mapNum}`)
      }
      const a = mover.at(now)
      const b = ownMover.current.at(now)
      const sx = (CENTER_COL + (a.x - b.x)) * 16
      const sy = (CENTER_ROW + (a.y - b.y)) * 16 - 16 // the sprite is 32 tall, feet on the tile
      if (sx < -16 || sx > W || sy < -32 || sy > H) return

      drawMarker(ctx, sx, sy)

      const label = pp.playerName.slice(0, 12)
      const w = textWidth(label) + 4
      const lx = Math.round(Math.min(Math.max(sx + 8 - w / 2, 1), W - w - 1))
      const ly = Math.max(sy + 2, 1)
      ctx.fillStyle = 'rgba(8,10,18,0.78)'
      ctx.fillRect(lx, ly, w, 9)
      drawText(ctx, label, lx + 2, ly + 2, '#ffffff')
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [hidden, enabled, own, ownMover, partner])

  return <canvas ref={ref} className="partner-canvas" width={W} height={H} aria-hidden="true" />
}
