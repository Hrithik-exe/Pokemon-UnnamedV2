import { useCallback, useEffect, useRef, useState } from 'react'
import Peer from 'peerjs'
import type { DataConnection } from 'peerjs'
import { isNetMessage } from './messages'
import type { NetMessage } from './messages'
import type { ReceivedPresence } from '../coop/types'

// Room codes look like PK-7429. Under the hood the room's address is "pkcoop-7429".
// PeerJS's free public "matchmaker" is only used for the first hello; after that,
// everything travels directly between the two browsers.
const PREFIX = 'pkcoop-'

export type RoomStatus = 'idle' | 'starting' | 'waiting' | 'joining' | 'connected'

export interface Partner {
  name: string
  rom: string | null
}

const randomDigits = () => String(Math.floor(1000 + Math.random() * 9000))

/** Accepts "7429", "pk-7429", "PK 7429" ... and returns "7429" (or null if it is not 4 digits). */
export function parseCode(input: string): string | null {
  const digits = input.replace(/\D/g, '')
  return digits.length === 4 ? digits : null
}

export const formatCode = (digits: string) => `PK-${digits}`

export function useRoom(info: { name: string; rom: string | null }) {
  const [status, setStatus] = useState<RoomStatus>('idle')
  const [code, setCode] = useState<string | null>(null)
  const [role, setRole] = useState<'host' | 'guest' | null>(null)
  const [partner, setPartner] = useState<Partner | null>(null)
  const [latency, setLatency] = useState<number | null>(null)
  const [wavedAt, setWavedAt] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  const peerRef = useRef<Peer | null>(null)
  const connRef = useRef<DataConnection | null>(null)
  const pingTimer = useRef<number | undefined>(undefined)
  const joinTimer = useRef<number | undefined>(undefined)
  const roleRef = useRef<'host' | 'guest' | null>(null)
  const infoRef = useRef(info)
  // Where your friend is in the game. A ref (not state) because it changes ~20 times a second
  // and we do not want the whole page to redraw each time.
  const partnerPresence = useRef<ReceivedPresence | null>(null)
  const presenceCount = useRef(0)

  useEffect(() => {
    infoRef.current = info
  }, [info])

  const send = useCallback((msg: NetMessage) => {
    const c = connRef.current
    if (c && c.open) c.send(msg)
  }, [])

  const sendHello = useCallback(() => {
    send({
      type: 'hello',
      name: infoRef.current.name,
      rom: infoRef.current.rom,
    })
  }, [send])

  // If you change your name or load a game after connecting, tell your partner.
  useEffect(() => {
    if (status === 'connected') sendHello()
  }, [info.name, info.rom, status, sendHello])

  const stopTimers = () => {
    window.clearInterval(pingTimer.current)
    window.clearTimeout(joinTimer.current)
  }

  const teardown = useCallback(() => {
    stopTimers()
    connRef.current?.close()
    connRef.current = null
    peerRef.current?.destroy()
    peerRef.current = null
    roleRef.current = null
    setStatus('idle')
    setCode(null)
    setRole(null)
    setPartner(null)
    setLatency(null)
    partnerPresence.current = null
  }, [])

  const wireConnection = useCallback(
    (conn: DataConnection) => {
      conn.on('open', () => {
        window.clearTimeout(joinTimer.current)
        connRef.current = conn
        setStatus('connected')
        setError(null)
        sendHello()
        window.clearInterval(pingTimer.current)
        pingTimer.current = window.setInterval(() => send({ type: 'ping', t: performance.now() }), 2000)
      })

      conn.on('data', (data) => {
        if (!isNetMessage(data)) return
        switch (data.type) {
          case 'hello':
            setPartner({ name: data.name, rom: data.rom })
            break
          case 'ping':
            send({ type: 'pong', t: data.t })
            break
          case 'pong':
            setLatency(Math.round(performance.now() - data.t))
            break
          case 'presence': {
            const { type: _t, ...p } = data
            void _t
            partnerPresence.current = { ...p, receivedAt: performance.now() }
            presenceCount.current++
            break
          }
          case 'wave':
            setWavedAt(Date.now())
            break
        }
      })

      conn.on('close', () => {
        window.clearInterval(pingTimer.current)
        connRef.current = null
        partnerPresence.current = null
        setPartner(null)
        setLatency(null)
        if (roleRef.current === 'host') {
          setStatus('waiting') // keep the room open for someone to join again
        } else {
          setError('The host closed the room.')
          teardown()
        }
      })

      conn.on('error', () => setError('The connection hit a problem.'))
    },
    [send, sendHello, teardown],
  )

  /** Open a new room and show its code. */
  const createRoom = useCallback(() => {
    teardown()
    setError(null)
    setStatus('starting')
    roleRef.current = 'host'
    setRole('host')

    const attempt = (triesLeft: number) => {
      const digits = randomDigits()
      const peer = new Peer(PREFIX + digits)
      peerRef.current = peer

      peer.on('open', () => {
        setCode(digits)
        setStatus('waiting')
      })
      peer.on('connection', (conn) => {
        // Only one friend can be in the room (this is a 2-player game).
        if (connRef.current?.open) {
          conn.on('open', () => conn.close())
          return
        }
        wireConnection(conn)
      })
      peer.on('error', (err) => {
        if (err.type === 'unavailable-id' && triesLeft > 0) {
          peer.destroy()
          attempt(triesLeft - 1) // someone already uses that code - try another
          return
        }
        setError(`Could not open a room (${err.type}). Check your internet and try again.`)
        teardown()
      })
    }
    attempt(5)
  }, [teardown, wireConnection])

  /** Join a friend's room using their code. */
  const joinRoom = useCallback(
    (input: string) => {
      const digits = parseCode(input)
      if (!digits) {
        setError('A room code has 4 numbers, like PK-7429.')
        return
      }
      teardown()
      setError(null)
      setStatus('joining')
      roleRef.current = 'guest'
      setRole('guest')
      setCode(digits)

      const peer = new Peer()
      peerRef.current = peer

      peer.on('open', () => {
        const conn = peer.connect(PREFIX + digits, { reliable: true })
        wireConnection(conn)
        joinTimer.current = window.setTimeout(() => {
          setError('Could not reach that room. Check the code, and that your friend is still waiting.')
          teardown()
        }, 15000)
      })
      peer.on('error', (err) => {
        setError(
          err.type === 'peer-unavailable'
            ? `No room found with code ${formatCode(digits)}.`
            : `Could not join (${err.type}). Check your internet and try again.`,
        )
        teardown()
      })
    },
    [teardown, wireConnection],
  )

  const sendWave = useCallback(() => send({ type: 'wave' }), [send])

  // Close everything if the page is closed.
  useEffect(() => teardown, [teardown])

  return { status, code, role, partner, latency, wavedAt, error, createRoom, joinRoom, leaveRoom: teardown, sendWave, send, partnerPresence, presenceCount }
}
