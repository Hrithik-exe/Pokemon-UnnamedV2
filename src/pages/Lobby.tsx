import RoomPanel from '../components/RoomPanel'
import type { useRoom } from '../net/useRoom'
import type { Profile } from '../state/profile'

interface Props {
  profile: Profile
  myRom: string | null
  room: ReturnType<typeof useRoom>
  onStart: () => void
}

// Page 3: make or join a room, then head to the game.
export default function Lobby({ profile, myRom, room, onStart }: Props) {
  const connected = room.status === 'connected'
  const partner = room.partner

  return (
    <section className="page lobby">
      <div className="panel lobby-left">
        <div className="sec">
          <div className="sec-head">
            <h2>How to play together</h2>
          </div>
          <ol className="howto">
            <li>One of you makes a room and shares the code.</li>
            <li>The other types the code to join.</li>
            <li>Both of you press Start game and load the same game file.</li>
          </ol>
          <p className="lede">Your game file stays on your device. It is never uploaded.</p>
        </div>
      </div>

      <div className="panel lobby-right">
        <div className="sec">
          <div className="sec-head">
            <h2>Your team</h2>
          </div>
          <div className="party">
            <div className="slot filled">
              <span className="empty-mark" aria-hidden="true">
                {profile.name.slice(0, 1).toUpperCase()}
              </span>
              <strong>{profile.name}</strong>
              <span className="state">You</span>
            </div>
            {partner ? (
              <div className="slot filled friend">
                <span className="empty-mark" aria-hidden="true">
                  {partner.name.slice(0, 1).toUpperCase()}
                </span>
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
