import { useCallback, useEffect, useRef, useState } from 'react'
import { useEmulator } from './hooks/useEmulator'
import { useRoom } from './net/useRoom'
import { loadProfile, saveProfile } from './state/profile'
import type { Profile } from './state/profile'
import Intro from './pages/Intro'
import SignIn from './pages/SignIn'
import Lobby from './pages/Lobby'
import Game from './pages/Game'
import { useCoop } from './coop/useCoop'

type Step = 'intro' | 'signin' | 'lobby' | 'game'
const STEPS: Step[] = ['intro', 'signin', 'lobby', 'game']

const readStep = (): Step => {
  const h = window.location.hash.replace('#/', '') as Step
  return STEPS.includes(h) ? h : 'intro'
}

// The page is kept in the address (#/lobby etc.) so the browser's Back button works.
function useStep(signedIn: boolean) {
  const [raw, setRaw] = useState<Step>(readStep)
  useEffect(() => {
    const onChange = () => setRaw(readStep())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  // Lobby and game need a name first.
  const step: Step = !signedIn && (raw === 'lobby' || raw === 'game') ? 'signin' : raw
  const go = useCallback((s: Step) => {
    window.location.hash = `#/${s}`
  }, [])
  return [step, go] as const
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const emu = useEmulator(canvasRef)
  const { setPaused, romName } = emu

  const [profile, setProfile] = useState<Profile | null>(loadProfile)
  const [step, go] = useStep(profile !== null)

  const room = useRoom({
    name: profile?.name ?? 'Player',
    rom: emu.romFingerprint,
  })

  const coop = useCoop({
    emu,
    room,
    active: step === 'game',
    name: profile?.name ?? 'Player',
  })

  // The game only runs (and makes sound) while the game page is showing.
  useEffect(() => {
    if (romName) setPaused(step !== 'game')
  }, [step, romName, setPaused])

  const signIn = (name: string) => {
    const p: Profile = { name }
    saveProfile(p)
    setProfile(p)
    go('lobby')
  }

  const signOut = () => {
    room.leaveRoom()
    saveProfile(null)
    setProfile(null)
    go('signin')
  }

  const back: Partial<Record<Step, Step>> = { signin: 'intro', lobby: 'intro', game: 'lobby' }
  const backTo = back[step]

  return (
    <div className="root">
      <header className="bar">
        <div className="bar-left">
          <div className="brand">
            <span className="ball" aria-hidden="true" />
            <span className="brand-name">PK Co-Op</span>
          </div>
          {backTo && (
            <button type="button" className="linkbtn" onClick={() => go(backTo)}>
              Back
            </button>
          )}
        </div>

        {profile && step !== 'intro' && step !== 'signin' && (
          <div className="bar-right">
            <span className="chip">
              {profile.name}
            </span>
            <button type="button" className="linkbtn" onClick={signOut}>
              Sign out
            </button>
          </div>
        )}
      </header>

      {step === 'intro' && <Intro onStart={() => go(profile ? 'lobby' : 'signin')} />}
      {step === 'signin' && <SignIn initialName={profile?.name ?? ''} onSubmit={signIn} />}
      {step === 'lobby' && profile && (
        <Lobby
          profile={profile}
          myRom={emu.romFingerprint}
          room={room}
          onStart={() => go('game')}
        />
      )}

      <Game hidden={step !== 'game'} canvasRef={canvasRef} emu={emu} room={room} coop={coop} onBackToLobby={() => go('lobby')} />
    </div>
  )
}
