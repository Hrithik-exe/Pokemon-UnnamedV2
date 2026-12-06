import type { GbaButton } from '../hooks/useEmulator'

interface Props {
  press: (b: GbaButton) => void
  release: (b: GbaButton) => void
  down: ReadonlySet<GbaButton>
  wasd: boolean
}

interface BtnProps {
  id: GbaButton
  label: string
  hint?: string
  className: string
  press: (b: GbaButton) => void
  release: (b: GbaButton) => void
  isDown: boolean
}

// One button on the console. Works with a mouse, a finger, or the matching keyboard key.
function Btn({ id, label, hint, className, press, release, isDown }: BtnProps) {
  return (
    <button
      type="button"
      className={`pad-btn ${className} ${isDown ? 'is-down' : ''}`}
      aria-label={id}
      onPointerDown={(e) => {
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        press(id)
      }}
      onPointerUp={() => release(id)}
      onPointerCancel={() => release(id)}
      onLostPointerCapture={() => release(id)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="lbl">{label}</span>
      {hint && <span className="hint">{hint}</span>}
    </button>
  )
}

// These are placed straight into the console's grid (see .shell-in in index.css).
export default function ShellControls({ press, release, down, wasd }: Props) {
  const b = (id: GbaButton) => ({ id, press, release, isDown: down.has(id) })
  return (
    <>
      <div className="g-l">
        <Btn {...b('L')} label="L" hint={wasd ? 'Q' : 'A'} className="shoulder" />
      </div>
      <div className="g-r">
        <Btn {...b('R')} label="R" hint={wasd ? 'E' : 'S'} className="shoulder" />
      </div>

      <div className="dpad g-dpad">
        <Btn {...b('Up')} label="▲" className="d-up" />
        <Btn {...b('Left')} label="◀" className="d-left" />
        <span className="d-mid" aria-hidden="true" />
        <Btn {...b('Right')} label="▶" className="d-right" />
        <Btn {...b('Down')} label="▼" className="d-down" />
      </div>

      <div className="face g-face">
        <Btn {...b('B')} label="B" hint="X" className="round b" />
        <Btn {...b('A')} label="A" hint="Z" className="round a" />
      </div>

      <div className="pills g-pills">
        <Btn {...b('Select')} label="Select" hint="⇧" className="pill" />
        <Btn {...b('Start')} label="Start" hint="↵" className="pill" />
      </div>
    </>
  )
}
