import { useState, type FormEvent } from 'react'
import { useRoom } from '../App'
import { ANTE, MIN_SEATS, type Phase } from '../game/rules'
import type { SeatView } from '../game/view'
import { Card, valueLabel } from './Card'
import { RoomBar } from './Lobby'

const phases = [
  ['reveal', 'Reveal'], ['firstBet', 'First bet'], ['draw', 'Draw'], ['finalBet', 'Final bet'], ['result', 'Result'],
] as const

function Wager({ min, max, raise, disabled }: { min: number; max: number; raise: boolean; disabled: boolean }) {
  const { move } = useRoom()
  const [amount, setAmount] = useState(String(min))
  function submit(event: FormEvent) {
    event.preventDefault()
    move({ type: 'wager', amount: Number(amount) })
  }
  return (
    <form className="wager-form" onSubmit={submit}>
      <label>{raise ? 'Raise to' : 'Bet amount'}
        <input type="number" min={min} max={max} step={1} value={amount} onChange={(event) => setAmount(event.target.value)} required disabled={disabled} />
      </label>
      <button type="submit" className="button secondary" disabled={disabled}>{raise ? 'Raise' : 'Bet'}</button>
    </form>
  )
}

function Opponent({ player, isTurn, isDealer, ceiling, phase }: { player: SeatView; isTurn: boolean; isDealer: boolean; ceiling: number; phase: Phase }) {
  const label = !player.connected ? 'Left'
    : !player.inHand ? 'Sitting out'
      : player.folded ? 'Folded'
        : player.total !== null ? `${valueLabel(player.total)} total${player.total > ceiling ? ' · Bust' : ''}`
          : phase === 'reveal' ? player.revealed ? 'Revealed' : 'Choosing'
            : player.stayed ? 'Stayed' : player.bet > 0 && phase !== 'draw' ? `${player.bet} in` : null

  return (
    <article className={`opponent ${isTurn ? 'active-seat' : ''}`}>
      <header className="opponent-header">
        <span className="avatar">{Array.from(player.name)[0].toUpperCase()}</span>
        <div className="min-w-0">
          <h3>{player.name} {isDealer && <span className="dealer-badge" title="Dealer" aria-label="Dealer">D</span>}</h3>
          <p>{player.chips} tokens</p>
        </div>
      </header>
      <div className="opponent-cards">
        {player.cards.map(({ card, exposed }, index) => <Card key={index} card={card} exposed={exposed} />)}
      </div>
      <p className="seat-status">{isTurn ? <span className="turn-label">Acting</span> : label}</p>
    </article>
  )
}

export function Table() {
  const { code, view, move, deal, leave, pending, status, error } = useRoom()
  if (!view?.hand) return null
  const hand = view.hand
  const me = view.players.find((player) => player.id === view.self)!
  const opponents = view.players.filter((player) => player.id !== view.self)
  const options = view.options
  const disabled = pending || status !== 'connected'
  const actor = view.players.find((player) => player.id === hand.turn)
  const isMyTurn = hand.turn === me.id
  const isHost = view.self === view.host
  const result = hand.result
  const enoughPlayers = view.players.filter((entry) => entry.connected && entry.chips >= ANTE).length >= MIN_SEATS
  const currentPhase = phases.findIndex(([key]) => key === view.phase)
  const nameFor = (id: string) => id === me.id ? 'You' : view.players.find((player) => player.id === id)?.name ?? 'Player'
  const yourTotal = me.total === null ? null : valueLabel(me.total)

  let instruction = ''
  if (view.phase === 'reveal') instruction = options.reveal ? 'Choose one card to show the table.' : 'Waiting for the other players to reveal.'
  else if (view.phase === 'draw' && isMyTurn) instruction = 'Hit to draw a face-up card, or stay to lock your hand.'
  else if (isMyTurn) instruction = options.call === null ? 'Check, bet, or fold.' : `${options.call} to call${options.call === me.chips ? ' all-in' : ''}.`
  else if (actor) instruction = `Waiting for ${actor.name}.`
  if (me.folded && view.phase !== 'result') instruction = 'You folded this hand.'
  if (!me.inHand && view.phase !== 'result') instruction = 'You are sitting out this hand.'

  return (
    <div className="site-shell">
      <RoomBar />
      <main className="table-main">
        <header className="table-heading">
          <div>
            <p className="eyebrow">ROOM {code}</p>
            <h1>Hand {hand.number}</h1>
          </div>
          <ol className="phase-track" aria-label="Hand progress">
            {phases.map(([key, label], index) => (
              <li key={key} aria-current={index === currentPhase ? 'step' : undefined}
                className={index === currentPhase ? 'current' : index < currentPhase ? 'completed' : ''}>{label}</li>
            ))}
          </ol>
        </header>
        <section className="table-board" aria-label="Game table">
          <div className="opponents">
            {opponents.map((player) => <Opponent key={player.id} player={player} ceiling={hand.ceiling} isTurn={player.id === hand.turn} isDealer={player.id === hand.dealer} phase={view.phase} />)}
          </div>
          <div className="table-stats">
            <div><span>Ceiling</span><strong className="dice-number">{hand.ceiling}</strong></div>
            <div><span>Pot</span><strong>{hand.pot}<small> tokens</small></strong></div>
            <div><span>Deck</span><strong>{hand.remaining}<small> cards</small></strong></div>
          </div>
          <section className={`your-hand ${isMyTurn || options.reveal ? 'active-hand' : ''}`} aria-labelledby="your-hand-title">
            <div className="your-hand-heading">
              <div>
                <h2 id="your-hand-title">Your hand {me.id === hand.dealer && <span className="dealer-badge" title="Dealer" aria-label="Dealer">D</span>}</h2>
                <p>{me.chips} tokens{me.inHand && me.chips === 0 && ' · All-in'}</p>
              </div>
              {yourTotal !== null && <span className={`hand-total ${me.total! > hand.ceiling ? 'bust' : ''}`}>
                {yourTotal} total{me.total! > hand.ceiling ? ' · Bust' : ''}
              </span>}
            </div>
            <div className="hand-cards">
              {me.cards.map(({ card, exposed }, index) => <Card key={card?.id ?? index} card={card} exposed={exposed}
                onReveal={options.reveal && card ? () => move({ type: 'reveal', cardId: card.id }) : undefined}
                disabled={disabled} />)}
            </div>
            <div className="action-area">
              <p className="instruction" aria-live="polite">{instruction}</p>
              <div className="move-buttons">
                {options.hit && <button className="button primary" disabled={disabled} onClick={() => move({ type: 'hit' })}>Hit</button>}
                {options.stay && <button className="button secondary" disabled={disabled} onClick={() => move({ type: 'stay' })}>Stay</button>}
                {options.check && <button className="button primary" disabled={disabled} onClick={() => move({ type: 'check' })}>Check</button>}
                {options.call !== null && <button className="button primary" disabled={disabled} onClick={() => move({ type: 'call' })}>Call {options.call}</button>}
                {options.fold && <button className="button ghost" disabled={disabled} onClick={() => move({ type: 'fold' })}>Fold</button>}
                {options.wager && <Wager key={view.revision} min={options.wager.min} max={options.wager.max} raise={hand.price > 0} disabled={disabled} />}
              </div>
            </div>
          </section>
        </section>
        {error && <p className="error room-feedback" role="alert">{error}</p>}
        {status === 'host left' && <section className="panel result-panel"><div><h2>Host left</h2><p>The room has ended.</p></div><button className="button primary" onClick={leave}>Back home</button></section>}
        {result && (
          <section className="panel result-panel" aria-live="polite">
            <div>
              <h2>{result.reason === 'allBust' ? 'Everyone busted' : result.reason === 'folds' ? 'Won by folds' : 'Showdown'}</h2>
              {result.payouts.length > 0 && <ul>{result.payouts.map(({ id, amount }) => <li key={id}>{nameFor(id)} <strong>+{amount}</strong></li>)}</ul>}
              {result.refunds.length > 0 && <p>Returned {result.refunds.map(({ id, amount }) => `${amount} to ${nameFor(id)}`).join(', ')}.</p>}
              {status === 'connected' && !enoughPlayers && <p>The match is over.</p>}
            </div>
            {status === 'connected' && enoughPlayers && (
              isHost
                ? <button className="button primary" onClick={deal} disabled={!view.canDeal || pending}>Deal next hand <span aria-hidden="true">↗</span></button>
                : <p>Waiting for the next deal.</p>
            )}
          </section>
        )}
      </main>
    </div>
  )
}
