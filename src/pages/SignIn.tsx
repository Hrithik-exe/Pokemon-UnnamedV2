import { useState } from 'react'

interface Props {
  initialName: string
  onSubmit: (name: string) => void
}

// Page 2: sign in. For now this only asks for a trainer name and keeps it on this device.
// Real accounts (with email or Google) would need a login service - decide that later.
export default function SignIn({ initialName, onSubmit }: Props) {
  const [name, setName] = useState(initialName)
  const clean = name.trim()

  return (
    <section className="page center-page">
      <form
        className="auth panel"
        onSubmit={(e) => {
          e.preventDefault()
          if (clean) onSubmit(clean)
        }}
      >
        <h2>Sign in</h2>
        <p className="lede">Pick the name your friend will see above your character.</p>

        <label className="field">
          <span>Trainer name</span>
          <input
            autoFocus
            value={name}
            maxLength={12}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            autoComplete="nickname"
          />
        </label>

        <button type="submit" className="btn primary wide big" disabled={!clean}>
          Continue
        </button>
        <p className="muted-note">No account needed for now. Your name is saved on this device only.</p>
      </form>
    </section>
  )
}
