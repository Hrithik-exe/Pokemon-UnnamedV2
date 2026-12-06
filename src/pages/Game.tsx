import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChangeEvent, DragEvent, RefObject } from 'react'
import type { GbaButton, useEmulator } from '../hooks/useEmulator'
import { useKeyboard } from '../hooks/useKeyboard'
import type { useRoom } from '../net/useRoom'
import { formatCode } from '../net/useRoom'
import ShellControls from '../components/ShellControls'

interface Props {
  hidden: boolean
  canvasRef: RefObject<HTMLCanvasElement | null>
  emu: ReturnType<typeof useEmulator>
  room: ReturnType<typeof useRoom>
  onBackToLobby: () => void
}

const readWasd = () => {
  try {
    return localStorage.getItem('pk-wasd') === '1'
  } catch {
    return false
  }
}

// Page 4: the console. This page stays mounted (just hidden) so the game keeps its place
// and the room connection is never interrupted when you move between pages.
export default function Game({ hidden, canvasRef, emu, room, onBackToLobby }: Props) {
  const romInput = useRef<HTMLInputElement>(null)
  const savInput = useRef<HTMLInputElement>(null)
  const [wasd, setWasd] = useState(readWasd)
  const [dragging, setDragging] = useState(false)

  const { press: emuPress, release: emuRelease } = emu

  // Which buttons are held right now, so the console buttons light up when you press a key.
  const [down, setDown] = useState<ReadonlySet<GbaButton>>(new Set())
  const press = useCallback(
    (b: GbaButton) => {
      emuPress(b)
      setDown((s) => new Set(s).add(b))
    },
    [emuPress],
  )
  const release = useCallback(
    (b: GbaButton) => {
      emuRelease(b)
      setDown((s) => {
        const n = new Set(s)
        n.delete(b)
        return n
      })
    },
    [emuRelease],
  )

  useEffect(() => {
    try {
      localStorage.setItem('pk-wasd', wasd ? '1' : '0')
    } catch {
      /* fine */
    }
  }, [wasd])

  useKeyboard({ wasd, press, release, toggleFast: emu.toggleFast, enabled: !hidden })

  const onRomPicked = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (f) void emu.loadRom(f)
    e.target.value = '' // allows picking the same file again later
  }
  const onSavPicked = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (f) void emu.loadSave(f)
    e.target.value = ''
  }
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    const f = e.dataTransfer.files?.[0]
    if (!f || !emu.ready) return
    if (/\.sav$/i.test(f.name)) {
      if (emu.romName) void emu.loadSave(f)
    } else {
      void emu.loadRom(f)
    }
  }

  const linkState = room.status === 'connected' ? 'linked' : room.status === 'idle' ? 'off' : 'waiting'
  const connected = room.status === 'connected'

  return (
    <section className="page game-page" hidden={hidden}>
      <main className="stage">
        <div className="shell">
          <div className="shell-in">
            <ShellControls press={press} release={release} down={down} wasd={wasd} />

            <div className="bezel g-screen">
              <span
                className={`led ${linkState}`}
                title={
                  linkState === 'linked'
                    ? 'Linked with your friend'
                    : linkState === 'waiting'
                      ? 'Waiting for the link'
                      : 'Not in a room'
                }
              />
              <div
                className={`screen-wrap ${dragging ? 'drag' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragging(true)
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
              >
                <canvas ref={canvasRef} className="gba-canvas" />
                {!emu.romName && (
                  <div className="screen-overlay">
                    {emu.ready ? (
                      <>
                        <p className="big">Load your game</p>
                        <p className="sub">Drop your .gba file here, or choose it from your device.</p>
                        <button
                          type="button"
                          className="btn primary"
                          disabled={emu.busy}
                          onClick={() => romInput.current?.click()}
                        >
                          {emu.busy ? 'Loading...' : 'Choose .gba file'}
                        </button>
                      </>
                    ) : (
                      <p className="sub">{emu.error ? 'The emulator did not start.' : 'Starting the emulator...'}</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>

      <aside className="side">
        {emu.error && <div className="error">{emu.error}</div>}

        <section className="sec" aria-label="Room">
          <div className="sec-head">
            <h2>{connected ? 'Playing together' : room.status === 'idle' ? 'Playing solo' : 'Waiting for your friend'}</h2>
          </div>
          {room.code && (
            <div className="code-row">
              <span className="code small">{formatCode(room.code)}</span>
              {connected && room.latency !== null && <span className="lede">{room.latency} ms</span>}
            </div>
          )}
          {connected && room.partner && (
            <p className="lede">
              With <strong className="ink">{room.partner.name}</strong>.{' '}
              {room.partner.rom && emu.romFingerprint ? (
                room.partner.rom === emu.romFingerprint ? (
                  <span className="ok">Same game file.</span>
                ) : (
                  <span className="warn">Different game files!</span>
                )
              ) : null}
            </p>
          )}
          <div className="row">
            {connected && (
              <button type="button" className="btn" onClick={room.sendWave}>
                Wave
              </button>
            )}
            <button type="button" className="btn" onClick={onBackToLobby}>
              {room.status === 'idle' ? 'Make a room' : 'Back to lobby'}
            </button>
          </div>
        </section>

        <section className="sec" aria-label="Game">
          <div className="sec-head">
            <h2>Game</h2>
          </div>
          <p className="lede file">
            {emu.romName ? (
              <>
                <strong title={emu.romName}>{emu.romName}</strong>
                <code>{emu.romFingerprint}</code>
              </>
            ) : (
              'No game loaded yet.'
            )}
          </p>
          <div className="grid2">
            <button type="button" className="btn" disabled={!emu.ready || emu.busy} onClick={() => romInput.current?.click()}>
              {emu.romName ? 'Change game' : 'Load game'}
            </button>
            <button
              type="button"
              className={`btn ${emu.fast ? 'on' : ''}`}
              disabled={!emu.romName}
              onClick={emu.toggleFast}
              title="Keyboard: F"
            >
              Fast-forward {emu.fast ? 'on' : 'off'}
            </button>
            <button type="button" className="btn" disabled={!emu.romName || emu.busy} onClick={emu.downloadSave}>
              Download save
            </button>
            <button type="button" className="btn" disabled={!emu.romName || emu.busy} onClick={() => savInput.current?.click()}>
              Load save
            </button>
          </div>
          <label className="check">
            <input type="checkbox" checked={wasd} onChange={(e) => setWasd(e.target.checked)} />
            Walk with W A S D (L and R move to Q and E)
          </label>
        </section>
      </aside>

      <input ref={romInput} type="file" accept=".gba,.agb,.bin" hidden onChange={onRomPicked} />
      <input ref={savInput} type="file" accept=".sav" hidden onChange={onSavPicked} />
    </section>
  )
}
