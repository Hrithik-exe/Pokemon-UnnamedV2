import { useEffect } from 'react'
import type { GbaButton } from './useEmulator'

// Which computer key presses which GBA button.
// Note: your plan lists both "WASD to walk" and "A = L, S = R". Those two clash,
// so by default the arrow keys walk (A / S are L / R). Turn on "WASD mode" to walk with W A S D
// (L / R then move to Q / E).
function buttonFor(code: string, wasd: boolean): GbaButton | null {
  switch (code) {
    case 'ArrowUp':
      return 'Up'
    case 'ArrowDown':
      return 'Down'
    case 'ArrowLeft':
      return 'Left'
    case 'ArrowRight':
      return 'Right'
    case 'KeyZ':
      return 'A'
    case 'KeyX':
      return 'B'
    case 'Enter':
      return 'Start'
    case 'ShiftLeft':
    case 'ShiftRight':
      return 'Select'
  }
  if (wasd) {
    if (code === 'KeyW') return 'Up'
    if (code === 'KeyS') return 'Down'
    if (code === 'KeyA') return 'Left'
    if (code === 'KeyD') return 'Right'
    if (code === 'KeyQ') return 'L'
    if (code === 'KeyE') return 'R'
  } else {
    if (code === 'KeyA') return 'L'
    if (code === 'KeyS') return 'R'
  }
  return null
}

export function useKeyboard(opts: {
  wasd: boolean
  press: (b: GbaButton) => void
  release: (b: GbaButton) => void
  toggleFast: () => void
  enabled: boolean
}) {
  const { wasd, press, release, toggleFast, enabled } = opts

  useEffect(() => {
    if (!enabled) return
    const held = new Map<string, GbaButton>()

    const typingInField = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')
    }

    const down = (e: KeyboardEvent) => {
      if (typingInField(e) || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.code === 'KeyF') {
        if (!e.repeat) toggleFast()
        e.preventDefault()
        return
      }
      const b = buttonFor(e.code, wasd)
      if (!b) return
      e.preventDefault()
      if (held.has(e.code)) return
      held.set(e.code, b)
      press(b)
    }

    const up = (e: KeyboardEvent) => {
      const b = held.get(e.code)
      if (!b) return
      held.delete(e.code)
      release(b)
    }

    // If the tab loses focus, let go of everything so the character does not keep walking.
    const releaseAll = () => {
      held.forEach((b) => release(b))
      held.clear()
    }

    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', releaseAll)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', releaseAll)
      releaseAll()
    }
  }, [wasd, press, release, toggleFast, enabled])
}
