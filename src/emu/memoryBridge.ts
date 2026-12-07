import { getCapturedMemory } from './captureMemory'

// ---------------------------------------------------------------------------------------------
// What this file does, in plain words:
//
// The GBA has two work areas the game uses while running: "EWRAM" (256 KB, addresses starting
// 0x02000000) and "IWRAM" (32 KB, addresses starting 0x03000000). Your Pokémon game keeps the
// player's position there. The emulator hides these areas inside one big block of browser memory,
// so we have to find where they sit inside that block.
//
// How we find them: we ask the emulator for a "snapshot" (a save state), which contains an exact
// copy of both areas. Then we search the big block for that same data. Once we know where each
// area starts, reading a game address is just a quick lookup.
// ---------------------------------------------------------------------------------------------

export const EWRAM_BASE = 0x02000000
export const EWRAM_SIZE = 0x40000
export const IWRAM_BASE = 0x03000000
export const IWRAM_SIZE = 0x8000

/** The few emulator functions the memory reader needs. */
export interface StateEmu {
  pauseGame(): void
  resumeGame(): void
  saveState(slot: number): boolean
  filePaths(): { saveStatePath: string }
  FS: {
    readdir(path: string): string[]
    readFile(path: string): Uint8Array
    unlink(path: string): void
  }
}

export interface LocateResult {
  ok: boolean
  message: string
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

async function inflate(data: Uint8Array, format: 'deflate' | 'deflate-raw'): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream(format))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

const isPng = (b: Uint8Array) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47

function pngChunk(png: Uint8Array, type: string): Uint8Array | null {
  const dv = new DataView(png.buffer, png.byteOffset, png.byteLength)
  let p = 8
  while (p + 12 <= png.length) {
    const len = dv.getUint32(p)
    const t = String.fromCharCode(png[p + 4], png[p + 5], png[p + 6], png[p + 7])
    if (t === type) return png.subarray(p + 8, p + 8 + len)
    p += 12 + len
  }
  return null
}

/** Ask the emulator for a snapshot and return its raw bytes. */
async function dumpState(emu: StateEmu, slot: number): Promise<Uint8Array> {
  const dir = emu.filePaths().saveStatePath
  const suffix = `.ss${slot}`
  for (const f of emu.FS.readdir(dir)) if (f.endsWith(suffix)) emu.FS.unlink(`${dir}/${f}`)

  if (!emu.saveState(slot)) throw new Error('The emulator would not make a snapshot.')

  // The file may take a moment to appear and finish writing.
  let file: Uint8Array | null = null
  let lastSize = -1
  for (let i = 0; i < 60; i++) {
    const name = emu.FS.readdir(dir).find((f) => f.endsWith(suffix))
    if (name) {
      const bytes = emu.FS.readFile(`${dir}/${name}`)
      if (bytes.length > 0 && bytes.length === lastSize) {
        file = bytes
        break
      }
      lastSize = bytes.length
    }
    await sleep(25)
  }
  if (!file) throw new Error('The snapshot file never appeared.')

  if (!isPng(file)) return file
  const chunk = pngChunk(file, 'gbAs')
  if (!chunk) throw new Error('The snapshot had no game data inside.')
  try {
    return await inflate(chunk, 'deflate')
  } catch {
    return await inflate(chunk, 'deflate-raw')
  }
}

/** Copy into a fresh buffer so 4-byte reads line up. */
function aligned32(bytes: Uint8Array): Uint32Array {
  const copy = new Uint8Array(bytes.length & ~3)
  copy.set(bytes.subarray(0, copy.length))
  return new Uint32Array(copy.buffer)
}

export class MemoryBridge {
  private ewram = -1
  private iwram = -1
  private buf: ArrayBufferLike | null = null
  private heap8: Uint8Array | null = null

  get ready(): boolean {
    return this.ewram >= 0 && this.iwram >= 0
  }

  reset() {
    this.ewram = -1
    this.iwram = -1
  }

  private heap(): Uint8Array | null {
    const mem = getCapturedMemory()
    if (!mem) return null
    const b = mem.buffer
    if (b !== this.buf) {
      this.buf = b
      this.heap8 = new Uint8Array(b)
    }
    return this.heap8
  }

  /** Turn a game address (like 0x03005D8C) into a position inside the big block. -1 = not available. */
  private at(addr: number, len: number): number {
    if (!this.ready) return -1
    if (addr >= EWRAM_BASE && addr + len <= EWRAM_BASE + EWRAM_SIZE) return this.ewram + (addr - EWRAM_BASE)
    if (addr >= IWRAM_BASE && addr + len <= IWRAM_BASE + IWRAM_SIZE) return this.iwram + (addr - IWRAM_BASE)
    return -1
  }

  u8(addr: number): number | null {
    const h = this.heap()
    const p = this.at(addr, 1)
    return h && p >= 0 ? h[p] : null
  }

  u16(addr: number): number | null {
    const h = this.heap()
    const p = this.at(addr, 2)
    return h && p >= 0 ? h[p] | (h[p + 1] << 8) : null
  }

  s16(addr: number): number | null {
    const v = this.u16(addr)
    return v === null ? null : (v << 16) >> 16
  }

  u32(addr: number): number | null {
    const h = this.heap()
    const p = this.at(addr, 4)
    return h && p >= 0 ? (h[p] | (h[p + 1] << 8) | (h[p + 2] << 16) | (h[p + 3] << 24)) >>> 0 : null
  }

  /** Write one byte into the game's memory. Returns false if that spot is not available. */
  w8(addr: number, value: number): boolean {
    const h = this.heap()
    const p = this.at(addr, 1)
    if (!h || p < 0) return false
    h[p] = value & 0xff
    return true
  }

  /** Write two bytes (little-endian, like the GBA). */
  w16(addr: number, value: number): boolean {
    const h = this.heap()
    const p = this.at(addr, 2)
    if (!h || p < 0) return false
    h[p] = value & 0xff
    h[p + 1] = (value >> 8) & 0xff
    return true
  }

  /** Find where each work area sits inside the big block. Pauses the game for about half a second. */
  async locate(emu: StateEmu): Promise<LocateResult> {
    this.reset()
    const mem = getCapturedMemory()
    if (!mem) return { ok: false, message: 'Could not reach the emulator memory block.' }

    emu.pauseGame()
    await sleep(60)
    try {
      const s1 = await dumpState(emu, 8)
      const heap8 = new Uint8Array(mem.buffer)
      const heap32 = new Uint32Array(mem.buffer)

      const found = this.search(heap8, heap32, s1)
      if (typeof found === 'string') return { ok: false, message: found }

      const { ewram: eC, iwram: iC } = found.candidates

      // The emulator also leaves copies of its whole snapshot in memory. In those copies the two work
      // areas sit exactly side by side (IWRAM, then EWRAM). The live game memory is allocated
      // separately, so its two areas are not side by side. Keep the pairs that are not side by side.
      const sideBySide = (e: number, i: number) => e - i === IWRAM_SIZE
      const eLive = eC.filter((e) => !iC.some((i) => sideBySide(e, i)))
      const iLive = iC.filter((i) => !eC.some((e) => sideBySide(e, i)))
      let pairs: Array<[number, number]> = []
      for (const e of eLive.length && iLive.length ? eLive : eC)
        for (const i of eLive.length && iLive.length ? iLive : iC) pairs.push([e, i])

      if (pairs.length !== 1) {
        // Still more than one: let the game run a moment, and keep the pairs whose game memory changed.
        const sum = (base: number, size: number) => {
          let t = 0
          for (let k = base >> 2, end = (base + size) >> 2; k < end; k++) t = (Math.imul(t, 31) + heap32[k]) | 0
          return t
        }
        const before = pairs.map(([e]) => sum(e, EWRAM_SIZE))
        emu.resumeGame()
        await sleep(350)
        emu.pauseGame()
        await sleep(60)
        pairs = pairs.filter(([e], k) => sum(e, EWRAM_SIZE) !== before[k])
        if (pairs.length !== 1) {
          return { ok: false, message: `Could not tell which copy of the game memory is live (${pairs.length} candidates).` }
        }
      }
      const ewram = [pairs[0][0]]
      const iwram = [pairs[0][1]]

      this.ewram = ewram[0]
      this.iwram = iwram[0]
      return { ok: true, message: 'Connected to the game memory.' }
    } catch (e) {
      return { ok: false, message: e instanceof Error ? e.message : 'The memory search failed.' }
    } finally {
      emu.resumeGame()
    }
  }

  /** Try the two possible snapshot layouts, and return every place in the big block that matches. */
  private search(
    heap8: Uint8Array,
    heap32: Uint32Array,
    state: Uint8Array,
  ): { rE: number; rI: number; candidates: { ewram: number[]; iwram: number[] } } | string {
    const total = state.length
    if (total < EWRAM_SIZE + IWRAM_SIZE + 0x1000) return `The snapshot looked too small (${total} bytes).`
    const s32 = aligned32(state)

    // In the snapshot, the two work areas are the last two things, in one of two orders.
    const layouts = [
      { rI: total - EWRAM_SIZE - IWRAM_SIZE, rE: total - EWRAM_SIZE }, // IWRAM then EWRAM
      { rE: total - EWRAM_SIZE - IWRAM_SIZE, rI: total - IWRAM_SIZE }, // EWRAM then IWRAM
    ]
    let sawNoData = false
    const notes: string[] = []
    for (const [n, L] of layouts.entries()) {
      const ewram = this.matches(heap8, heap32, state, s32, L.rE, EWRAM_SIZE)
      if (ewram === 'nodata') {
        sawNoData = true
        notes.push(`layout${n}: EWRAM has no data`)
        continue
      }
      if (!ewram.length) {
        notes.push(`layout${n}: EWRAM not found`)
        continue
      }
      const iwram = this.matches(heap8, heap32, state, s32, L.rI, IWRAM_SIZE)
      if (iwram === 'nodata') {
        sawNoData = true
        notes.push(`layout${n}: IWRAM has no data (EWRAM ok x${ewram.length})`)
        continue
      }
      if (!iwram.length) {
        notes.push(`layout${n}: IWRAM not found (EWRAM ok x${ewram.length})`)
        continue
      }
      return { ...L, candidates: { ewram, iwram } }
    }
    const detail = ` [snapshot ${total} bytes; ${notes.join('; ')}]`
    return (
      (sawNoData
        ? 'The game has not put enough data in memory yet. Wait a moment after the game starts.'
        : 'Could not match the emulator snapshot to its memory (unknown snapshot layout).') + detail
    )
  }

  /** Every place in the big block that holds an exact copy of state[r .. r+size). */
  private matches(
    heap8: Uint8Array,
    heap32: Uint32Array,
    state: Uint8Array,
    s32: Uint32Array,
    r: number,
    size: number,
  ): number[] | 'nodata' {
    const words = size >> 2
    const r32 = r >> 2
    // Pick a distinctive 16-byte chunk to search for. First choice: four different non-zero words.
    // Fallback (a nearly empty area): any chunk that is not all zeros. Every hit is fully checked
    // below, so a weak chunk only costs a little time, never a wrong answer.
    let anchor = -1
    for (const strict of [true, false]) {
      for (let k = 0; k < (strict ? 400 : words); k++) {
        const w = strict ? (k * 7919 + 13) % (words - 4) : k % (words - 4)
        const a = s32[r32 + w]
        const b = s32[r32 + w + 1]
        const c = s32[r32 + w + 2]
        const d = s32[r32 + w + 3]
        const good = strict
          ? a && b && c && d && a !== b && b !== c && c !== d && a !== 0xffffffff
          : (a | b | c | d) !== 0 && !(a === b && b === c && c === d)
        if (good) {
          anchor = w
          break
        }
      }
      if (anchor >= 0) break
    }
    if (anchor < 0) return 'nodata'

    const n0 = s32[r32 + anchor]
    const n1 = s32[r32 + anchor + 1]
    const n2 = s32[r32 + anchor + 2]
    const n3 = s32[r32 + anchor + 3]
    const out: number[] = []
    const last = heap32.length - 4
    for (let i = 0; i < last; i++) {
      if (heap32[i] !== n0 || heap32[i + 1] !== n1 || heap32[i + 2] !== n2 || heap32[i + 3] !== n3) continue
      const base = (i - anchor) * 4
      if (base < 0 || base + size > heap8.length) continue
      let ok = true
      for (let j = 0; j < size; j++) {
        if (heap8[base + j] !== state[r + j]) {
          ok = false
          break
        }
      }
      if (ok) out.push(base)
    }
    return out
  }
}

// One emulator per page, so one memory reader.
export const memoryBridge = new MemoryBridge()
