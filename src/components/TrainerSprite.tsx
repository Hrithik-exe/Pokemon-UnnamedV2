import { characterById } from '../characters'

interface Props {
  character: number
  height?: number
}

// A tiny pixel trainer drawn from squares. Placeholder art until you have real sprites.
export default function TrainerSprite({ character, height = 72 }: Props) {
  const c = characterById(character)
  return (
    <svg
      viewBox="0 0 16 24"
      height={height}
      width={(height * 16) / 24}
      shapeRendering="crispEdges"
      role="img"
      aria-label={`${c.name} trainer`}
    >
      {/* cap */}
      <rect x="4" y="1" width="8" height="3" fill={c.cap} />
      <rect x="3" y="3" width="10" height="1" fill={c.cap} />
      {/* face */}
      <rect x="4" y="4" width="8" height="5" fill="#f2c9a0" />
      <rect x="6" y="6" width="1" height="1" fill="#1b1e2b" />
      <rect x="9" y="6" width="1" height="1" fill="#1b1e2b" />
      {/* body and arms */}
      <rect x="3" y="9" width="10" height="8" fill={c.shirt} />
      <rect x="1" y="10" width="2" height="6" fill={c.shirt} />
      <rect x="13" y="10" width="2" height="6" fill={c.shirt} />
      <rect x="3" y="14" width="10" height="1" fill={c.cap} />
      {/* legs and shoes */}
      <rect x="4" y="17" width="3" height="5" fill="#2b3a67" />
      <rect x="9" y="17" width="3" height="5" fill="#2b3a67" />
      <rect x="4" y="22" width="3" height="2" fill="#10131c" />
      <rect x="9" y="22" width="3" height="2" fill="#10131c" />
    </svg>
  )
}
