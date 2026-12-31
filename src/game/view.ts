import { total, type Card } from './cards'
import { canDeal, optionsFor, STARTING_HAND_SIZE, type Game, type Options, type Phase, type Result } from './rules'

export interface VisibleCard {
  card: Card | null
  exposed: boolean
}

export interface SeatView {
  id: string
  name: string
  chips: number
  connected: boolean
  ready: boolean
  inHand: boolean
  folded: boolean
  stayed: boolean
  revealed: boolean
  bet: number
  cards: VisibleCard[]
  total: number | null
}

export interface GameView {
  phase: Phase
  revision: number
  self: string
  host: string
  players: SeatView[]
  canDeal: boolean
  options: Options
  hand: {
    number: number
    dealer: string
    ceiling: number
    turn: string | null
    pot: number
    price: number
    remaining: number
    result: Result | null
  } | null
}

export function viewFor(game: Game, id: string): GameView {
  const hand = game.hand
  return {
    phase: game.phase, revision: game.revision, self: id, host: game.hostId,
    canDeal: id === game.hostId && canDeal(game),
    options: optionsFor(game, id),
    hand: hand && {
      number: hand.number, dealer: hand.dealer, ceiling: hand.ceiling, turn: hand.turn,
      pot: hand.seats.reduce((sum, entry) => sum + entry.paid, 0),
      price: hand.price, remaining: hand.deck.length, result: hand.result,
    },
    players: game.players.map((player): SeatView => {
      const entry = hand?.seats.find((item) => item.id === player.id)
      const canSee = player.id === id || (
        game.phase === 'result' && hand?.result?.reason !== 'folds' && !entry?.folded
      )
      return {
        ...player,
        inHand: Boolean(entry), folded: entry?.folded ?? false,
        stayed: entry?.stayed ?? false, revealed: entry != null && entry.exposed !== null,
        bet: entry?.bet ?? 0, total: entry && canSee ? total(entry.cards) : null,
        cards: entry?.cards.map((card, index) => {
          const exposed = card.id === entry.exposed || index >= STARTING_HAND_SIZE
          return { card: exposed || canSee ? card : null, exposed }
        }) ?? [],
      }
    }),
  }
}
