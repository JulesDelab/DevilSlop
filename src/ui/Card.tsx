import type { Card as PlayingCard } from '../game/cards'

interface CardProps {
  card: PlayingCard | null
  exposed?: boolean
  onReveal?: () => void
  disabled?: boolean
}

export function valueLabel(value: number): string {
  return value < 0 ? '−' + Math.abs(value) : String(value)
}

export function Card({ card, exposed = false, onReveal, disabled }: CardProps) {
  const label = card ? valueLabel(card.value) : 'Face-down card'
  const className = [
    'playing-card', !card ? 'card-back' : card.value < 0 ? 'card-negative' : 'card-face',
    exposed ? 'card-exposed' : '',
  ].filter(Boolean).join(' ')
  const face = card ? (
    <>
      <span aria-hidden="true" className="card-corner">{label}</span>
      <span aria-hidden="true" className="card-number">{label}</span>
      <span aria-hidden="true" className="card-corner corner-end">{label}</span>
    </>
  ) : <span aria-hidden="true" className="card-back-symbol">✦</span>

  if (onReveal) {
    return <button type="button" className={className} onClick={onReveal} disabled={disabled} aria-label={`Reveal ${label}`}>{face}</button>
  }
  return <span className={className} role="img" aria-label={exposed ? `${label}, shown to table` : label}>{face}</span>
}
