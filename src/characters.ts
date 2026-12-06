// Placeholder trainers. Swap these for your game's real co-op characters later.
// `id` is the number sent to your friend so both screens show the same character.
export interface Character {
  id: number
  name: string
  cap: string
  shirt: string
}

export const CHARACTERS: Character[] = [
  { id: 0, name: 'Ember', cap: '#ff4d57', shirt: '#f5f6fa' },
  { id: 1, name: 'Tide', cap: '#4da3ff', shirt: '#e9f1f4' },
  { id: 2, name: 'Leaf', cap: '#46e6a0', shirt: '#2c5a46' },
  { id: 3, name: 'Volt', cap: '#ffd24a', shirt: '#3b3550' },
]

export const characterById = (id: number): Character => CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0]
