// The emulator keeps the whole game's memory inside one big block, but it does not offer a way to
// look inside. This file quietly remembers which block it is, the moment the emulator creates it,
// so the memory reader (memoryBridge.ts) can look at the game's memory later.
// It must be imported before the emulator starts (main.tsx does this first).

let captured: WebAssembly.Memory | null = null

export function getCapturedMemory(): WebAssembly.Memory | null {
  return captured
}

const w = WebAssembly as unknown as { Memory: typeof WebAssembly.Memory; __pkPatched?: boolean }

if (!w.__pkPatched) {
  w.__pkPatched = true
  w.Memory = new Proxy(w.Memory, {
    construct(target, args, newTarget) {
      const mem = Reflect.construct(target, args, newTarget) as WebAssembly.Memory
      // The emulator's own block is by far the biggest one, so keep the biggest.
      if (!captured || mem.buffer.byteLength >= captured.buffer.byteLength) captured = mem
      return mem
    },
  })
}
