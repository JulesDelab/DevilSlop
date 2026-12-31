import { makeDeck, total, type Card } from './cards'

export const MIN_SEATS = 2
export const MAX_SEATS = 5
export const STARTING_STACK = 40
export const ANTE = 1
export const STARTING_HAND_SIZE = 3
export const CEILING_MIN = 5
export const CEILING_MAX = 12

export type Phase = 'lobby' | 'reveal' | 'firstBet' | 'draw' | 'finalBet' | 'result'

export type Move =
  | { type: 'reveal'; cardId: number }
  | { type: 'check' | 'call' | 'fold' | 'hit' | 'stay' }
  | { type: 'wager'; amount: number }

export interface Player {
  id: string
  name: string
  chips: number
  connected: boolean
  ready: boolean
}

interface HandSeat {
  id: string
  cards: Card[]
  exposed: number | null
  folded: boolean
  stayed: boolean
  paid: number
  bet: number
}

export interface Result {
  reason: 'folds' | 'showdown' | 'allBust'
  payouts: { id: string; amount: number }[]
  refunds: { id: string; amount: number }[]
}

interface Hand {
  number: number
  dealer: string
  ceiling: number
  deck: Card[]
  seats: HandSeat[]
  pending: string[]
  turn: string | null
  price: number
  result: Result | null
}

export interface Game {
  hostId: string
  phase: Phase
  players: Player[]
  hand: Hand | null
  revision: number
}

export interface Options {
  reveal: boolean
  check: boolean
  call: number | null
  fold: boolean
  wager: { min: number; max: number } | null
  hit: boolean
  stay: boolean
}

export function createGame(hostId: string, name: string): Game {
  return {
    hostId, phase: 'lobby', hand: null, revision: 0,
    players: [{ id: hostId, name, chips: STARTING_STACK, connected: true, ready: true }],
  }
}

function update(game: Game): Game {
  const next = structuredClone(game)
  next.revision++
  return next
}

function player(game: Game, id: string): Player {
  return game.players.find((entry) => entry.id === id)!
}

export function sit(game: Game, id: string, name: string): Game {
  if (game.players.some((entry) => entry.id === id && entry.connected)) return game
  if (game.phase !== 'lobby') throw new Error('This table has already started.')
  if (game.players.length >= MAX_SEATS) throw new Error('All five seats are taken.')
  const next = update(game)
  next.players.push({ id, name, chips: STARTING_STACK, connected: true, ready: false })
  return next
}

export function markReady(game: Game, id: string): Game {
  if (game.phase !== 'lobby' || !game.players.some((entry) => entry.id === id && entry.connected && !entry.ready)) {
    return game
  }
  const next = update(game)
  player(next, id).ready = true
  return next
}

export function canDeal(game: Game): boolean {
  const available = game.players.filter((entry) => entry.connected && entry.chips >= ANTE)
  return (game.phase === 'lobby' || game.phase === 'result')
    && available.length >= MIN_SEATS && available.every((entry) => entry.ready)
}

export function deal(game: Game, random = Math.random): Game {
  if (!canDeal(game)) throw new Error('There are too few players to deal.')
  const next = update(game)
  const previousDealer = next.players.findIndex((entry) => entry.id === next.hand?.dealer)
  const ring = [...next.players.slice(previousDealer + 1), ...next.players.slice(0, previousDealer + 1)]
    .filter((entry) => entry.connected && entry.chips >= ANTE)
  const [dealer, ...others] = ring
  const deck = makeDeck(random)
  const seats = [...others, dealer].map((entry): HandSeat => {
    entry.chips -= ANTE
    return { id: entry.id, cards: [], exposed: null, folded: false, stayed: false, paid: ANTE, bet: 0 }
  })

  for (let i = 0; i < STARTING_HAND_SIZE; i++) {
    for (const entry of seats) entry.cards.push(deck.pop()!)
  }
  next.hand = {
    number: (next.hand?.number ?? 0) + 1, dealer: dealer.id,
    ceiling: CEILING_MIN + Math.floor(random() * (CEILING_MAX - CEILING_MIN + 1)), deck, seats,
    pending: [], turn: null, price: 0, result: null,
  }
  next.phase = 'reveal'
  return next
}

export function optionsFor(game: Game, id: string): Options {
  const options: Options = { reveal: false, check: false, call: null, fold: false, wager: null, hit: false, stay: false }
  const hand = game.hand
  const entry = hand?.seats.find((item) => item.id === id)
  if (!hand || !entry || entry.folded) return options
  if (game.phase === 'reveal') {
    options.reveal = entry.exposed === null
    return options
  }
  if (hand.turn !== id) return options

  if (game.phase === 'draw') {
    options.hit = hand.deck.length > 0
    options.stay = true
  } else if (game.phase === 'firstBet' || game.phase === 'finalBet') {
    const chips = player(game, id).chips
    const due = hand.price - entry.bet
    options.check = due === 0
    options.call = due > 0 ? Math.min(due, chips) : null
    options.fold = true
    const max = chips + entry.bet
    if (max > hand.price && hand.seats.some((other) =>
      other.id !== id && !other.folded && player(game, other.id).chips > 0,
    )) {
      options.wager = { min: hand.price + 1, max }
    }
  }
  return options
}

export function play(game: Game, id: string, move: Move): Game {
  const options = optionsFor(game, id)
  const next = update(game)
  const hand = next.hand
  if (!hand) throw new Error('There is no hand in play.')

  const entry = hand.seats.find((item) => item.id === id)
  if (!entry) throw new Error('You are sitting out this hand.')

  switch (move.type) {
    case 'reveal':
      if (!options.reveal || !entry.cards.some((card) => card.id === move.cardId)) {
        throw new Error('Choose one of your own cards to reveal.')
      }
      entry.exposed = move.cardId
      advance(next, id)
      return next
    case 'hit':
    case 'stay':
      if (!options[move.type]) throw new Error('That draw action is unavailable.')
      if (move.type === 'hit') entry.cards.push(hand.deck.pop()!)
      else entry.stayed = true
      advance(next, id)
      return next
    case 'call':
      if (options.call === null) throw new Error('There is no bet to call.')
      pay(next, entry, options.call)
      break
    case 'wager':
      if (!options.wager || !Number.isSafeInteger(move.amount)
        || move.amount < options.wager.min || move.amount > options.wager.max) {
        throw new Error('That wager is outside your available range.')
      }
      pay(next, entry, move.amount - entry.bet)
      hand.price = move.amount
      hand.pending = after(hand, id).filter((other) =>
        !other.folded && other.id !== id && player(next, other.id).chips > 0,
      ).map((other) => other.id)
      break
    case 'check':
    case 'fold':
      if (!options[move.type]) throw new Error('That betting action is unavailable.')
      if (move.type === 'fold') entry.folded = true
      break
  }
  hand.pending = hand.pending.filter((pendingId) => pendingId !== id)
  advance(next, id)
  return next
}

function after(hand: Hand, id: string): HandSeat[] {
  const index = hand.seats.findIndex((entry) => entry.id === id)
  return [...hand.seats.slice(index + 1), ...hand.seats.slice(0, index + 1)]
}

function pay(game: Game, entry: HandSeat, amount: number) {
  entry.bet += amount
  entry.paid += amount
  player(game, entry.id).chips -= amount
}

function startBet(game: Game, phase: 'firstBet' | 'finalBet') {
  const hand = game.hand!
  game.phase = phase
  hand.price = 0
  hand.turn = null
  for (const entry of hand.seats) entry.bet = 0
  hand.pending = hand.seats.filter((entry) => !entry.folded && player(game, entry.id).chips > 0)
    .map((entry) => entry.id)
  advance(game)
}

function advance(game: Game, lastActor?: string) {
  const hand = game.hand!
  const active = hand.seats.filter((entry) => !entry.folded)
  if (active.length <= 1) {
    settle(game, active)
    return
  }

  switch (game.phase) {
    case 'reveal':
      if (active.every((entry) => entry.exposed !== null)) startBet(game, 'firstBet')
      return
    case 'firstBet':
    case 'finalBet': {
      const funded = active.filter((entry) => player(game, entry.id).chips > 0)
      hand.pending = hand.pending.filter((id) => funded.some((entry) =>
        entry.id === id && (funded.length > 1 || entry.bet < hand.price),
      ))
      hand.turn = hand.pending[0] ?? null
      if (hand.turn) return
      if (game.phase === 'finalBet') {
        settle(game, active)
      } else {
        game.phase = 'draw'
        advance(game)
      }
      return
    }
    case 'draw': {
      const order = lastActor ? after(hand, lastActor) : hand.seats
      hand.turn = order.find((entry) => !entry.folded && !entry.stayed)?.id ?? null
      if (!hand.turn || hand.deck.length === 0) startBet(game, 'finalBet')
      return
    }
  }
}

export function disconnect(game: Game, id: string): Game {
  if (!game.players.some((entry) => entry.id === id && entry.connected)) return game
  const next = update(game)
  if (next.phase === 'lobby') {
    next.players = next.players.filter((entry) => entry.id !== id)
  } else {
    player(next, id).connected = false
    const hand = next.hand!
    const entry = hand.seats.find((item) => item.id === id)
    if (next.phase !== 'result' && entry && !entry.folded) {
      entry.folded = true
      const otherActive = hand.seats.filter((item) => !item.folded)
      if (next.phase !== 'draw' || hand.turn === id || otherActive.length <= 1) advance(next, id)
    }
  }
  return next
}

function settle(game: Game, active: HandSeat[]) {
  const hand = game.hand!
  const payouts: Result['payouts'] = []
  const refunds: Result['refunds'] = []
  const qualified = active.filter((entry) => total(entry.cards) <= hand.ceiling)
  const ranked = qualified.sort((a, b) => total(b.cards) - total(a.cards) || b.cards.length - a.cards.length)

  function addPayment(payments: Result['payouts'], id: string, amount: number) {
    if (!amount) return
    const existing = payments.find((entry) => entry.id === id)
    if (existing) existing.amount += amount
    else payments.push({ id, amount })
    player(game, id).chips += amount
  }

  function award(amount: number, eligible: HandSeat[]) {
    const best = eligible[0]
    const winners = eligible.filter((entry) =>
      total(entry.cards) === total(best.cards) && entry.cards.length === best.cards.length,
    )
    const share = Math.floor(amount / winners.length)
    let odd = amount % winners.length
    for (const entry of hand.seats) {
      if (!winners.includes(entry)) continue
      addPayment(payouts, entry.id, share + Number(odd > 0))
      odd--
    }
  }

  const levels = [...new Set(hand.seats.map((entry) => entry.paid))].sort((a, b) => a - b)
  let previous = 0
  for (const level of levels) {
    const contributors = hand.seats.filter((entry) => entry.paid >= level)
    const amount = (level - previous) * contributors.length
    if (contributors.length === 1) addPayment(refunds, contributors[0].id, amount)
    else if (active.length === 1) addPayment(payouts, active[0].id, amount)
    else {
      const eligible = ranked.filter((entry) => contributors.includes(entry))
      if (eligible.length) award(amount, eligible)
      else for (const entry of contributors) addPayment(refunds, entry.id, level - previous)
    }
    previous = level
  }
  const reason = active.length === 1 ? 'folds' : ranked.length ? 'showdown' : 'allBust'
  hand.result = { reason, payouts, refunds }
  hand.turn = null
  hand.pending = []
  game.phase = 'result'
}
