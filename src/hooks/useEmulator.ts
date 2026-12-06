import { useCallback, useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import mGBA from '@thenick775/mgba-wasm'

// "Emu" is simply the emulator object we get back from the package.
type Emu = Awaited<ReturnType<typeof mGBA>>

export type GbaButton =
  | 'A'
  | 'B'
  | 'L'
  | 'R'
  | 'Start'
  | 'Select'
  | 'Up'
  | 'Down'
  | 'Left'
  | 'Right'

// The emulator must only be created once per page, so we keep it here.
let modulePromise: Promise<Emu> | null = null

function getEmulator(canvas: HTMLCanvasElement): Promise<Emu> {
  if (!modulePromise) {
    modulePromise = mGBA({ canvas }).then(async (m) => {
      // Sets up the emulator's private storage inside the browser (IndexedDB),
      // which is where in-game saves are kept between visits.
      await m.FSInit()
      return m
    })
  }
  return modulePromise
}

/** A short "fingerprint" of the game file, so two players can tell if they have the same version. */
async function fingerprintOf(file: File): Promise<string> {
  const bytes = await file.arrayBuffer()
  if (globalThis.crypto?.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', bytes)
    return Array.from(new Uint8Array(digest))
      .slice(0, 4)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  }
  // Fallback for pages that are not on https (simple FNV-1a hash).
  let h = 0x811c9dc5
  const view = new Uint8Array(bytes)
  for (let i = 0; i < view.length; i++) {
    h ^= view[i]
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0').toUpperCase()
}

function uploadWithTimeout(start: (done: () => void) => void, label: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} took too long.`)), 15000)
    start(() => {
      clearTimeout(timer)
      resolve()
    })
  })
}

const baseName = (name: string) => name.replace(/\.[^.]+$/, '')

export function useEmulator(canvasRef: RefObject<HTMLCanvasElement | null>) {
  const emuRef = useRef<Emu | null>(null)
  const syncTimer = useRef<number | undefined>(undefined)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [romName, setRomName] = useState<string | null>(null)
  const [romFingerprint, setRomFingerprint] = useState<string | null>(null)
  const [fast, setFast] = useState(false)

  // Start the emulator once the screen (canvas) exists.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let cancelled = false

    getEmulator(canvas)
      .then((m) => {
        if (cancelled) return
        emuRef.current = m
        // We handle the keyboard ourselves (so the keys match your layout), so switch off the built-in keys.
        m.toggleInput(false)
        // Whenever the game saves, copy the save into browser storage a moment later.
        m.addCoreCallbacks({
          saveDataUpdatedCallback: () => {
            window.clearTimeout(syncTimer.current)
            syncTimer.current = window.setTimeout(() => void m.FSSync(), 1500)
          },
        })
        setReady(true)
      })
      .catch((e: unknown) => {
        modulePromise = null
        setError(
          `The emulator could not start. ${e instanceof Error ? e.message : ''} ` +
            `(If you opened this over plain http on another device, the browser blocks it - use https or localhost.)`,
        )
      })

    // Make sure the latest save is stored if the tab is closed or hidden.
    const flush = () => {
      if (document.visibilityState === 'hidden') void emuRef.current?.FSSync()
    }
    document.addEventListener('visibilitychange', flush)
    window.addEventListener('pagehide', flush)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', flush)
      window.removeEventListener('pagehide', flush)
    }
  }, [canvasRef])

  const press = useCallback((b: GbaButton) => emuRef.current?.buttonPress(b), [])
  const release = useCallback((b: GbaButton) => emuRef.current?.buttonUnpress(b), [])

  const loadRom = useCallback(async (file: File) => {
    const m = emuRef.current
    if (!m) return
    setBusy(true)
    setError(null)
    try {
      const fp = await fingerprintOf(file)
      await uploadWithTimeout((done) => m.uploadRom(file, done), 'Loading the game file')
      const ok = m.loadGame(`${m.filePaths().gamePath}/${file.name}`)
      if (!ok) throw new Error('The emulator did not accept that file. Is it a .gba game?')
      m.toggleInput(false)
      m.setFastForwardMultiplier(1)
      setFast(false)
      setRomName(file.name)
      setRomFingerprint(fp)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load that game file.')
    } finally {
      setBusy(false)
    }
  }, [])

  const downloadSave = useCallback(() => {
    const m = emuRef.current
    if (!m || !romName) return
    const data = m.getSave()
    if (!data || data.length === 0) {
      setError('There is no save yet. Save inside the game first (Start menu > Save), then try again.')
      return
    }
    setError(null)
    const blob = new Blob([new Uint8Array(data)], { type: 'application/octet-stream' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${baseName(romName)}.sav`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }, [romName])

  const loadSave = useCallback(
    async (file: File) => {
      const m = emuRef.current
      if (!m || !romName) return
      setBusy(true)
      setError(null)
      try {
        // The save must be named after the game file, so we rename it to match.
        const renamed = new File([file], `${baseName(romName)}.sav`)
        // Stop the game first so it cannot overwrite the save we are about to put in.
        m.quitGame()
        await uploadWithTimeout((done) => m.uploadSaveOrSaveState(renamed, done), 'Loading the save file')
        const ok = m.loadGame(`${m.filePaths().gamePath}/${romName}`)
        if (!ok) throw new Error('The game would not restart after loading the save.')
        m.toggleInput(false)
        await m.FSSync()
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not load that save file.')
      } finally {
        setBusy(false)
      }
    },
    [romName],
  )

  const setFastForward = useCallback((on: boolean) => {
    emuRef.current?.setFastForwardMultiplier(on ? 4 : 1)
    setFast(on)
  }, [])

  const setPaused = useCallback((paused: boolean) => {
    const m = emuRef.current
    if (!m) return
    if (paused) m.pauseGame()
    else m.resumeGame()
  }, [])

  const toggleFast = useCallback(() => {
    setFast((prev) => {
      const next = !prev
      emuRef.current?.setFastForwardMultiplier(next ? 4 : 1)
      return next
    })
  }, [])

  return {
    ready,
    busy,
    error,
    romName,
    romFingerprint,
    fast,
    press,
    release,
    loadRom,
    downloadSave,
    loadSave,
    setFastForward,
    setPaused,
    toggleFast,
  }
}
