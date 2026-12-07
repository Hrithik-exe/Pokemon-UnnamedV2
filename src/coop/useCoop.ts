import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { useEmulator } from '../hooks/useEmulator'
import type { useRoom } from '../net/useRoom'
import { memoryBridge } from '../emu/memoryBridge'
import type { StateEmu } from '../emu/memoryBridge'
import { loadCustomMap, parseMapFile, resolveMemoryMap, saveCustomMap } from '../config/romMemoryMap'
import type { BaseChoice, MemoryMap } from '../config/romMemoryMap'
import { readPlayer } from './readPlayer'
import { MotionTracker, Mover, STEP_MS } from './motion'
import { GbapkInjector } from '../utils/gbapkBridge'
import type { OwnPresence } from './types'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export type LinkStatus = 'off' | 'searching' | 'ok' | 'failed'

export interface CoopStats {
  own: OwnPresence | null
  partnerMap: string | null
  partnerXY: string | null
  partnerFacing: string | null
  partnerState: string | null
  packetsPerSec: number
}

const readBase = (): BaseChoice => {
  try {
    const v = localStorage.getItem('pk-base')
    return v === 'emerald' || v === 'firered' ? v : 'auto'
  } catch {
    return 'auto'
  }
}

interface Args {
  emu: ReturnType<typeof useEmulator>
  room: ReturnType<typeof useRoom>
  active: boolean // true while the game page is on screen
  name: string
}

/**
 * The co-op brain:
 *  1. finds the game's memory once a game is loaded,
 *  2. reads where YOU are every 50 ms and tells your friend,
 *  3. keeps your friend's latest position ready for the overlay to draw.
 */
export function useCoop({ emu, room, active, name }: Args) {
  const { romName, epoch, romFingerprint, gameCode, getModule } = emu
  const { send, partnerPresence, presenceCount } = room
  const connected = room.status === 'connected'

  const [base, setBaseState] = useState<BaseChoice>(readBase)
  const [mapTick, setMapTick] = useState(0) // bumps when a .map file is loaded
  const [mapNote, setMapNote] = useState<string | null>(null)
  const [tries, setTries] = useState(0)
  const [inject, setInjectState] = useState(false) // experimental: use the game's own engine for your friend
  const [injectNote, setInjectNote] = useState('')
  const [stats, setStats] = useState<CoopStats>({
    own: null,
    partnerMap: null,
    partnerXY: null,
    partnerFacing: null,
    partnerState: null,
    packetsPerSec: 0,
  })

  const resolved = useMemo(
    // mapTick is listed so this recomputes right after a new .map file is saved
    () => (mapTick >= 0 ? resolveMemoryMap(base, gameCode, loadCustomMap(romFingerprint)) : null)!,
    [base, gameCode, romFingerprint, mapTick],
  )
  const memMap: MemoryMap = resolved.map

  // ---------- 1. find the game's memory ----------
  const key = `${romName}|${epoch}|${tries}`
  const [link, setLink] = useState<{ key: string; status: LinkStatus; message: string }>({
    key: '',
    status: 'off',
    message: '',
  })
  const current: { status: LinkStatus; message: string } = !romName
    ? { status: 'off', message: 'Load a game to start.' }
    : link.key === key
      ? link
      : { status: 'searching', message: 'Waiting for the game to start...' }
  const linkOk = current.status === 'ok'

  useEffect(() => {
    if (!romName || !active) return
    if (link.key === key && (link.status === 'ok' || link.status === 'failed')) return
    let dead = false
    void (async () => {
      await sleep(2000) // let the game boot a little first
      for (let i = 0; i < 6 && !dead; i++) {
        const m = getModule()
        if (!m) break
        const r = await memoryBridge.locate(m as unknown as StateEmu)
        if (dead) return
        if (r.ok) {
          setLink({ key, status: 'ok', message: r.message })
          return
        }
        setLink({ key, status: 'searching', message: `${r.message} Trying again...` })
        await sleep(3000)
      }
      if (!dead) {
        setLink({
          key,
          status: 'failed',
          message: 'Could not connect to the game memory. Press "Try again" once the game is running.',
        })
      }
    })()
    return () => {
      dead = true
    }
    // link is read only to avoid repeating work that already finished
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [romName, epoch, tries, active, key, getModule])

  const retry = useCallback(() => setTries((t) => t + 1), [])

  // ---------- 2. read yourself, tell your friend ----------
  const ownPresence = useRef<OwnPresence | null>(null)
  const ownMover = useRef(new Mover())
  const tracker = useRef(new MotionTracker())
  const mapRef = useRef(memMap)
  const infoRef = useRef({ name, rom: romFingerprint, connected })
  const injectRef = useRef(false)
  const injector = useRef(new GbapkInjector())
  const verifiedRef = useRef<boolean | null>(null)
  const injectNoteRef = useRef('')

  useEffect(() => {
    mapRef.current = memMap
    infoRef.current = { name, rom: romFingerprint, connected }
    injectRef.current = inject
  }, [memMap, name, romFingerprint, connected, inject])

  useEffect(() => {
    if (!linkOk) {
      ownPresence.current = null
      return
    }
    tracker.current = new MotionTracker()
    ownMover.current = new Mover()
    const inj = injector.current
    let lastSent = 0
    let lastSig = ''
    const id = window.setInterval(() => {
      const raw = readPlayer(memoryBridge, mapRef.current)
      if (!raw) return
      const now = performance.now()
      const { facing, state } = tracker.current.update(raw, now)
      const info = infoRef.current
      const p: OwnPresence = {
        romSignature: info.rom,
        mapBank: raw.mapBank,
        mapNum: raw.mapNum,
        x: raw.x,
        y: raw.y,
        facing,
        state,
        playerName: info.name,
        at: now,
      }
      ownPresence.current = p
      ownMover.current.set(p.x, p.y, now, STEP_MS[state], `${p.mapBank}:${p.mapNum}`)
      verifiedRef.current = raw.verified

      // Experimental: let the game itself show your friend (only if the addresses checked out).
      const pp = partnerPresence.current
      const friendHere =
        injectRef.current &&
        raw.verified === true &&
        !!pp &&
        now - pp.receivedAt < 1500 &&
        pp.mapBank === p.mapBank &&
        pp.mapNum === p.mapNum &&
        pp.romSignature === p.romSignature
      const res = injector.current.step(
        memoryBridge,
        mapRef.current,
        { bank: p.mapBank, num: p.mapNum },
        friendHere && pp ? { x: pp.x, y: pp.y, facing: pp.facing } : null,
      )
      injectNoteRef.current = !injectRef.current
        ? ''
        : raw.verified !== true
          ? 'Not possible yet: this game does not match the built-in addresses. Load your .map file.'
          : res === 'no-slot'
            ? 'No one on this map to borrow.'
            : res === 'active'
              ? 'Your friend is shown by the game itself.'
              : 'Waiting for your friend to be on the same map.'

      if (info.connected) {
        const sig = `${p.mapBank}:${p.mapNum}:${p.x}:${p.y}:${p.facing}:${p.state}`
        // Send when something changed, plus a small heartbeat so your friend knows you are still there.
        if (sig !== lastSig || now - lastSent > 250) {
          lastSig = sig
          lastSent = now
          const { at: _at, ...pkt } = p
          void _at
          send({ type: 'presence', ...pkt })
        }
      }
    }, 50)
    return () => {
      window.clearInterval(id)
      inj.restore(memoryBridge)
    }
  }, [linkOk, send, partnerPresence])

  // ---------- 3. numbers for the little status panel (4 times a second) ----------
  useEffect(() => {
    let lastCount = presenceCount.current
    let lastT = performance.now()
    const id = window.setInterval(() => {
      const now = performance.now()
      const c = presenceCount.current
      const pps = Math.round(((c - lastCount) / (now - lastT)) * 1000)
      lastCount = c
      lastT = now
      const pp = partnerPresence.current
      setInjectNote(injectNoteRef.current)
      setStats({
        own: ownPresence.current,
        partnerMap: pp ? `${pp.mapBank}:${pp.mapNum}` : null,
        partnerXY: pp ? `${pp.x}, ${pp.y}` : null,
        partnerFacing: pp ? pp.facing : null,
        partnerState: pp ? pp.state : null,
        packetsPerSec: pps,
      })
    }, 250)
    return () => window.clearInterval(id)
  }, [partnerPresence, presenceCount])

  // ---------- settings ----------
  const setBase = useCallback((b: BaseChoice) => {
    setBaseState(b)
    try {
      localStorage.setItem('pk-base', b)
    } catch {
      /* fine */
    }
  }, [])

  const setInject = useCallback((on: boolean) => setInjectState(on), [])

  const loadMapFile = useCallback(
    async (file: File) => {
      if (!romFingerprint) {
        setMapNote('Load your game first, then choose its .map file.')
        return
      }
      const found = parseMapFile(await file.text())
      const n = Object.keys(found).length
      if (!found.saveBlock1Ptr) {
        setMapNote('That file does not list gSaveBlock1Ptr. Is it the .map file from your build?')
        return
      }
      saveCustomMap(romFingerprint, found)
      setMapTick((t) => t + 1)
      setMapNote(`Read ${n} address${n === 1 ? '' : 'es'} from the file.`)
      setTries((t) => t + 1)
    },
    [romFingerprint],
  )

  const own = stats.own
  const partnerStatus = !connected
    ? 'Partner: not connected'
    : !stats.partnerMap
      ? 'Partner: connected, waiting for their game'
      : own && stats.partnerMap === `${own.mapBank}:${own.mapNum}`
        ? 'Partner: connected, same map'
        : `Partner: connected, on map ${stats.partnerMap}`

  const sameGame = !!romFingerprint && !!room.partner?.rom && room.partner.rom === romFingerprint

  return {
    link: current,
    retry,
    base,
    setBase,
    mapLabel: resolved.label,
    memMap,
    mapNote,
    loadMapFile,
    ownPresence,
    ownMover,
    stats,
    sameGame,
    inject,
    setInject,
    injectNote,
    partnerStatus,
  }
}
