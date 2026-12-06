import { useEffect, useState } from 'react'
import { formatCode } from '../net/useRoom'
import type { Partner, RoomStatus } from '../net/useRoom'

interface Props {
  status: RoomStatus
  code: string | null
  partner: Partner | null
  latency: number | null
  wavedAt: number | null
  myRom: string | null
  name: string
  onCreate: () => void
  onJoin: (code: string) => void
  onLeave: () => void
  onWave: () => void
}

const TITLE: Record<RoomStatus, string> = {
  idle: 'Play together',
  starting: 'Opening your room',
  waiting: 'Share this code',
  joining: 'Joining',
  connected: 'You are linked',
}

export default function RoomPanel(p: Props) {
  const [joinText, setJoinText] = useState('')
  const [copied, setCopied] = useState(false)
  const [showWave, setShowWave] = useState(false)

  // Show the "waved at you" note for a few seconds each time a wave arrives.
  useEffect(() => {
    if (!p.wavedAt) return
    setShowWave(true)
    const t = window.setTimeout(() => setShowWave(false), 4000)
    return () => window.clearTimeout(t)
  }, [p.wavedAt])

  const inRoom = p.status !== 'idle'
  const connected = p.status === 'connected'
  const romsMatch = p.partner && p.myRom && p.partner.rom ? p.partner.rom === p.myRom : null

  const copy = async () => {
    if (!p.code) return
    try {
      await navigator.clipboard.writeText(formatCode(p.code))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      /* clipboard can be blocked - the code is on screen anyway */
    }
  }

  return (
    <section className="sec" aria-label="Room">
      <div className="sec-head">
        <h2>{TITLE[p.status]}</h2>
      </div>

      {!inRoom && (
        <>
          <p className="lede">Make a room and send your friend the code, or type the code they sent you.</p>
          <button type="button" className="btn primary wide" onClick={p.onCreate}>
            Create room
          </button>
          <form
            className="join-form"
            onSubmit={(e) => {
              e.preventDefault()
              p.onJoin(joinText)
            }}
          >
            <input
              value={joinText}
              onChange={(e) => setJoinText(e.target.value)}
              placeholder="PK-1234"
              inputMode="numeric"
              maxLength={7}
              aria-label="Room code"
            />
            <button type="submit" className="btn">
              Join room
            </button>
          </form>
        </>
      )}

      {inRoom && (
        <>
          {p.code && (
            <div className="code-row">
              <span className="code">{formatCode(p.code)}</span>
              <button type="button" className="btn small" onClick={copy}>
                {copied ? 'Copied' : 'Copy code'}
              </button>
            </div>
          )}

          <div className={`cable ${connected ? 'on' : ''}`} aria-hidden="true">
            <span className="node">{p.name || 'You'}</span>
            <span className="wire" />
            <span className="node">{connected && p.partner ? p.partner.name : '...'}</span>
          </div>

          {p.status === 'waiting' && <p className="lede">Your friend types this code under “Join room”.</p>}
          {connected && (
            <p className="lede">
              {p.latency !== null ? `${p.latency} ms delay. ` : ''}
              {romsMatch === true && <span className="ok">Same game file on both sides.</span>}
              {romsMatch === false && <span className="warn">You have different game files.</span>}
              {romsMatch === null && 'Load your game to compare game files.'}
            </p>
          )}
          {showWave && p.partner && <div className="wave">👋 {p.partner.name} waved at you</div>}

          <div className="row">
            {connected && (
              <button type="button" className="btn" onClick={p.onWave}>
                Wave
              </button>
            )}
            <button type="button" className="btn danger" onClick={p.onLeave}>
              Leave room
            </button>
          </div>
        </>
      )}
    </section>
  )
}
