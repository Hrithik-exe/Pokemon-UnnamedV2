// Who is playing. For now this lives only on this device (no accounts, no server, no cost).
// Real sign-in can be added later without changing the pages that use this.
export interface Profile {
  name: string
  character: number
}

const KEY = 'pk-profile'

export function loadProfile(): Profile | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const p = JSON.parse(raw) as Partial<Profile>
    if (typeof p.name === 'string' && p.name.trim()) {
      return { name: p.name.trim().slice(0, 12), character: Number.isInteger(p.character) ? (p.character as number) : 0 }
    }
  } catch {
    /* ignore a broken or blocked save */
  }
  return null
}

export function saveProfile(p: Profile | null) {
  try {
    if (p) localStorage.setItem(KEY, JSON.stringify(p))
    else localStorage.removeItem(KEY)
  } catch {
    /* storage can be blocked in private tabs - that is fine */
  }
}
