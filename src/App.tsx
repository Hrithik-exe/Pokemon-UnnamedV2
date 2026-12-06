import { useCallback, useEffect, useRef, useState } from 'react'
import { useEmulator } from './hooks/useEmulator'
import { useRoom } from './net/useRoom'
import { characterById } from './characters'
import { loadProfile, saveProfile } from './state/profile'
import type { Profile } from './state/profile'
import TrainerSprite from './components/TrainerSprite'
import Intro from './pages/Intro'
import SignIn from './pages/SignIn'
import Lobby from './pages/Lobby'
import Game from './pages/Game'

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
    character: profile?.character ?? 0,
  })

  // The game only runs (and makes sound) while the game page is showing.
  useEffect(() => {
    if (romName) setPaused(step !== 'game')
  }, [step, romName, setPaused])

  const signIn = (name: string) => {
    const p: Profile = { name, character: profile?.character ?? 0 }
    saveProfile(p)
    setProfile(p)
    go('lobby')
  }

  const pickCharacter = (id: number) => {
    if (!profile) return
    const p = { ...profile, character: id }
    saveProfile(p)
    setProfile(p)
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
              <TrainerSprite character={profile.character} height={26} />
              {profile.name}
              <span className="chip-sub">{characterById(profile.character).name}</span>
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
          onPickCharacter={pickCharacter}
          onStart={() => go('game')}
        />
      )}

      <Game hidden={step !== 'game'} canvasRef={canvasRef} emu={emu} room={room} onBackToLobby={() => go('lobby')} />
    </div>
  )
}
