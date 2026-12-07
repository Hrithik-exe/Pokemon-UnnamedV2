// =====================================================================================
// Where things live in your game's memory. This is the ONE file to edit when you change
// your ROM or add your own memory spots.
//
// Background in plain words:
// - The game keeps the player's position in a block of memory called "SaveBlock1".
// - Because that block can move around, the game keeps a small "pointer" (a note saying where
//   it is right now) at a fixed spot in the fast work memory (IWRAM). We read the note first,
//   then read the position from where the note points.
// - Vanilla Emerald and FireRed have well-known fixed spots for these notes. A game you BUILD
//   yourself (like with pokeemerald-expansion) moves them. Your build makes a ".map" file that
//   lists the real spots; the website can read it (the "Load .map file" button).
// =====================================================================================

import type { Facing } from '../coop/types'

export interface MemoryMap {
  /** IWRAM spot holding the pointer to SaveBlock1 (player position, current map, story flags). */
  saveBlock1Ptr: number
  /** IWRAM spot holding the pointer to SaveBlock2 (player name, trainer ID). Not used yet. */
  saveBlock2Ptr: number
  /** EWRAM spot of gPlayerAvatar (walking / biking / surfing). Optional, only found via a .map file. */
  playerAvatar: number | null
  /** EWRAM spot of gObjectEvents (everyone on the map, including you; gives facing direction). Optional. */
  objectEvents: number | null
}

export type BaseChoice = 'auto' | 'emerald' | 'firered'

// Vanilla (unmodified) English versions. If your ROM is built from source, use a .map file instead.
export const BASE_MAPS: Record<'emerald' | 'firered', { label: string; map: MemoryMap }> = {
  emerald: {
    label: 'Emerald',
    // gPlayerAvatar / gObjectEvents are from memory of the decomp symbol lists and NOT yet confirmed
    // on a real ROM. The site double-checks them while running (see readPlayer.ts).
    map: { saveBlock1Ptr: 0x03005d8c, saveBlock2Ptr: 0x03005d90, playerAvatar: 0x02037590, objectEvents: 0x02037350 },
  },
  firered: {
    label: 'FireRed / LeafGreen',
    map: { saveBlock1Ptr: 0x03005008, saveBlock2Ptr: 0x0300500c, playerAvatar: 0x02037078, objectEvents: 0x02036e38 },
  },
}

// Layout of SaveBlock1 (same in Emerald and FireRed): where each value sits, in bytes from its start.
export const SAVEBLOCK1 = {
  x: 0x00, // 2 bytes, tile column
  y: 0x02, // 2 bytes, tile row
  mapGroup: 0x04, // 1 byte, "map bank"
  mapNum: 0x05, // 1 byte, map number inside the group
} as const

// One entry in the list of "objects on the map" (the player is one of them).
export const OBJECT_EVENT = {
  size: 0x24,
  count: 16,
  flags: 0x00, // bit 0 = "this slot is in use"
  mapNum: 0x08,
  mapGroup: 0x09,
  currentCoords: 0x10, // 2 bytes x, 2 bytes y. The game adds 7 to every coordinate.
  previousCoords: 0x14,
  coordOffset: 7,
  facing: 0x18, // low 4 bits: 1 = down, 2 = up, 3 = left, 4 = right
} as const

// gPlayerAvatar
export const PLAYER_AVATAR = {
  flags: 0x00,
  objectEventId: 0x05, // which entry in gObjectEvents is the player
} as const

export const AVATAR_FLAG = {
  onFoot: 0x01,
  machBike: 0x02,
  acroBike: 0x04,
  surfing: 0x08,
  dash: 0x80, // running shoes active
} as const

export const FACING_FROM_GAME: Record<number, Facing> = { 1: 'DOWN', 2: 'UP', 3: 'LEFT', 4: 'RIGHT' }

// The 4 letters stored in the game file at 0xAC tell us which Pokemon game it was built from.
export function detectBase(gameCode: string | null): 'emerald' | 'firered' | null {
  if (!gameCode) return null
  if (gameCode.startsWith('BPE')) return 'emerald'
  if (gameCode.startsWith('BPR') || gameCode.startsWith('BPG')) return 'firered'
  return null
}

export interface ResolvedMap {
  map: MemoryMap
  label: string
}

export function resolveMemoryMap(
  choice: BaseChoice,
  gameCode: string | null,
  custom: Partial<MemoryMap> | null,
): ResolvedMap {
  const detected = detectBase(gameCode)
  const base: 'emerald' | 'firered' = choice === 'auto' ? (detected ?? 'emerald') : choice
  const b = BASE_MAPS[base]
  const map: MemoryMap = { ...b.map, ...(custom ?? {}) }
  const hasCustom = custom && Object.keys(custom).length > 0
  const label = hasCustom
    ? `Addresses from your .map file (base: ${b.label})`
    : choice === 'auto' && !detected
      ? `${b.label} (assumed${gameCode ? `, game code ${gameCode}` : ''})`
      : b.label
  return { map, label }
}

// ---------- Reading addresses from the .map file your build produces ----------

const SYMBOLS: Array<[keyof MemoryMap, string]> = [
  ['saveBlock1Ptr', 'gSaveBlock1Ptr'],
  ['saveBlock2Ptr', 'gSaveBlock2Ptr'],
  ['playerAvatar', 'gPlayerAvatar'],
  ['objectEvents', 'gObjectEvents'],
]

export function parseMapFile(text: string): Partial<MemoryMap> {
  const found: Partial<MemoryMap> = {}
  for (const [key, symbol] of SYMBOLS) {
    // A line looks like:   0x0000000003005d8c                gSaveBlock1Ptr
    const re = new RegExp(`^\\s*0x0*([0-9a-fA-F]{6,8})\\s+${symbol}\\s*$`, 'm')
    const m = re.exec(text)
    if (m) found[key] = parseInt(m[1], 16)
  }
  return found
}

const KEY = (rom: string) => `pk-map-${rom}`

export function loadCustomMap(rom: string | null): Partial<MemoryMap> | null {
  if (!rom) return null
  try {
    const raw = localStorage.getItem(KEY(rom))
    return raw ? (JSON.parse(raw) as Partial<MemoryMap>) : null
  } catch {
    return null
  }
}

export function saveCustomMap(rom: string, map: Partial<MemoryMap>) {
  try {
    localStorage.setItem(KEY(rom), JSON.stringify(map))
  } catch {
    /* storage can be blocked - the addresses just will not be remembered */
  }
}
