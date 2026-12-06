import TrainerSprite from '../components/TrainerSprite'

interface Props {
  onStart: () => void
}

// Page 1: what this game is. Copy and artwork here are placeholders for you to rewrite.
export default function Intro({ onStart }: Props) {
  return (
    <section className="page intro">
      <div className="intro-copy">
        <h1 className="hero">PK Co-Op</h1>
        <p className="tagline">A two-player Pokémon adventure you play with a friend, right in the browser.</p>

        <ul className="facts">
          <li>
            <strong>Explore together</strong>
            <span>See your friend walking around the same world as you, live.</span>
          </li>
          <li>
            <strong>Battle and trade</strong>
            <span>Team up in 2v2 battles and swap Pokémon whenever you like.</span>
          </li>
          <li>
            <strong>Nothing to install</strong>
            <span>Open the link, load your game file, share a room code.</span>
          </li>
        </ul>

        <div className="cta-row">
          <button type="button" className="btn primary big" onClick={onStart}>
            Start playing
          </button>
          <span className="muted-note">Free. Works on laptop and phone.</span>
        </div>
      </div>

      <div className="intro-art" aria-hidden="true">
        <div className="art-shell">
          <div className="art-screen">
            <div className="art-sky" />
            <div className="art-ground" />
            <div className="art-sprites">
              <TrainerSprite character={0} height={96} />
              <TrainerSprite character={1} height={96} />
            </div>
            <span className="art-note">Game artwork goes here</span>
          </div>
        </div>
      </div>
    </section>
  )
}
