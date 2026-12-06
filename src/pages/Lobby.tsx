import { CHARACTERS } from '../characters'
import TrainerSprite from '../components/TrainerSprite'
import RoomPanel from '../components/RoomPanel'
import type { useRoom } from '../net/useRoom'
import type { Profile } from '../state/profile'

interface Props {
  profile: Profile
  myRom: string | null
  room: ReturnType<typeof useRoom>
  onPickCharacter: (id: number) => void
  onStart: () => void
}

// Page 3: choose your trainer, make or join a room, then head to the game.
export default function Lobby({ profile, myRom, room, onPickCharacter, onStart }: Props) {
  const connected = room.status === 'connected'
  const partner = room.partner

  return (
    <section className="page lobby">
      <div className="panel lobby-left">
        <div className="sec">
          <div className="sec-head">
            <h2>Choose your trainer</h2>
          </div>
          <p className="lede">Your friend sees this character walking next to them.</p>
          <div className="chars" role="group" aria-label="Trainers">
            {CHARACTERS.map((c) => (
              <button
                key={c.id}
                type="button"
                className="char"
                aria-pressed={profile.character === c.id}
                onClick={() => onPickCharacter(c.id)}
              >
                <TrainerSprite character={c.id} height={88} />
                <span className="char-name">{c.name}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="panel lobby-right">
        <div className="sec">
          <div className="sec-head">
            <h2>Your team</h2>
          </div>
          <div className="party">
            <div className="slot filled">
              <TrainerSprite character={profile.character} height={64} />
              <strong>{profile.name}</strong>
              <span className="state">You</span>
            </div>
            {partner ? (
              <div className="slot filled friend">
                <TrainerSprite character={partner.character} height={64} />
                <strong>{partner.name}</strong>
                <span className="state ok">Ready to play</span>
              </div>
            ) : (
              <div className="slot">
                <span className="empty-mark" aria-hidden="true">
                  ?
                </span>
                <strong>Friend</strong>
                <span className="state">{room.status === 'idle' ? 'Not invited yet' : 'Waiting to join...'}</span>
              </div>
            )}
          </div>
        </div>

        <RoomPanel
          status={room.status}
          code={room.code}
          partner={room.partner}
          latency={room.latency}
          wavedAt={room.wavedAt}
          myRom={myRom}
          name={profile.name}
          onCreate={room.createRoom}
          onJoin={room.joinRoom}
          onLeave={room.leaveRoom}
          onWave={room.sendWave}
        />

        {room.error && <div className="error">{room.error}</div>}

        <div className="sec lobby-actions">
          <button type="button" className="btn primary wide big" disabled={!connected} onClick={onStart}>
            Start game
          </button>
          <button type="button" className="linkbtn" onClick={onStart}>
            Play solo for now
          </button>
        </div>
      </div>
    </section>
  )
}
