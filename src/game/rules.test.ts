import { describe, expect, it } from 'vitest'
import { deckCounts, makeDeck, type CardValue } from './cards'
import { canDeal, createGame, deal, disconnect, markReady, optionsFor, play, sit, type Game, type Move } from './rules'
import { viewFor } from './view'

function lobby(count = 4) {
  let game = createGame('a', 'A')
  for (const id of 'bcde'.slice(0, count - 1)) game = markReady(sit(game, id, id.toUpperCase()), id)
  return game
}

function revealAll(game: Game) {
  for (const entry of game.hand!.seats) game = play(game, entry.id, { type: 'reveal', cardId: entry.cards[0].id })
  return game
}

function turn(game: Game, move: Move) {
  return play(game, game.hand!.turn!, move)
}

function passPhase(game: Game, move: 'check' | 'stay') {
  const phase = game.phase
  for (let i = 0; i < 5 && game.phase === phase; i++) game = turn(game, { type: move })
  expect(game.phase).not.toBe(phase)
  return game
}

function setHands(game: Game, values: Record<string, CardValue[]>, ceiling: number) {
  game.hand!.ceiling = ceiling
  let id = 100
  for (const entry of game.hand!.seats) entry.cards = values[entry.id].map((value) => ({ id: id++, value }))
  return game
}

describe('dealing and private views', () => {
  it('creates exactly the requested 35-card deck without duplicate IDs', () => {
    const deck = makeDeck(() => 0.5)
    expect(deck).toHaveLength(35)
    expect(new Set(deck.map((card) => card.id)).size).toBe(35)
    for (const [value, count] of deckCounts) expect(deck.filter((card) => card.value === value)).toHaveLength(count)
  })

  it('requires two to deal, allows five, and takes one token from every stack', () => {
    expect(canDeal(lobby(1))).toBe(false)
    expect(canDeal(lobby(2))).toBe(true)
    expect(() => sit(lobby(5), 'f', 'F')).toThrow(/five/)
    const game = deal(lobby(5), () => 0.999)
    expect(game.players.map((player) => player.chips)).toEqual([39, 39, 39, 39, 39])
    expect(game.hand?.deck).toHaveLength(20)
    expect(game.hand?.seats.every((entry) => entry.cards.length === 3)).toBe(true)
  })

  it('rolls the eight ceiling values from 5 through 12', () => {
    const rolls = Array.from({ length: 8 }, (_, index) => deal(lobby(2), () => index / 8).hand?.ceiling)
    expect(rolls).toEqual([5, 6, 7, 8, 9, 10, 11, 12])
    expect(deal(lobby(2), () => 0.999).hand?.ceiling).toBe(12)
  })

  it('reveals exactly the chosen card to opponents and keeps private IDs and totals hidden', () => {
    let game = deal(lobby())
    const cards = game.hand!.seats.find((entry) => entry.id === 'b')!.cards
    expect(() => play(game, 'b', { type: 'reveal', cardId: 99 })).toThrow(/own cards/)
    game = play(game, 'b', { type: 'reveal', cardId: cards[1].id })
    const guest = viewFor(game, 'a').players.find((entry) => entry.id === 'b')!
    expect(guest.cards.map((item) => item.card)).toEqual([null, cards[1], null])
    expect(guest.total).toBeNull()
    expect(viewFor(game, 'b').players.find((entry) => entry.id === 'b')!.cards.every((item) => item.card)).toBe(true)
    expect(() => play(game, 'b', { type: 'reveal', cardId: cards[0].id })).toThrow()
  })

  it('shows every drawn card to opponents while keeping unshown starting cards private', () => {
    let game = passPhase(revealAll(deal(lobby())), 'check')
    game = turn(game, { type: 'hit' })
    for (let i = 0; i < 3; i++) game = turn(game, { type: 'stay' })
    game = turn(game, { type: 'hit' })
    const [shown, , , firstDraw, secondDraw] = game.hand!.seats.find((entry) => entry.id === 'b')!.cards
    const publicCards = [shown, null, null, firstDraw, secondDraw]

    for (const opponent of ['a', 'c', 'd']) {
      const seat = viewFor(game, opponent).players.find((entry) => entry.id === 'b')!
      expect(seat.cards.map((item) => item.card)).toEqual(publicCards)
      expect(seat.cards.map((item) => item.exposed)).toEqual([true, false, false, true, true])
      expect(seat.total).toBeNull()
    }

    game = turn(turn(game, { type: 'stay' }), { type: 'fold' })
    const folded = viewFor(game, 'a').players.find((entry) => entry.id === 'b')!
    expect(folded.folded).toBe(true)
    expect(folded.cards.map((item) => item.card)).toEqual(publicCards)
  })
})

describe('turns and betting', () => {
  it('rejects wrong turns and invalid wagers, and reopens action after a raise', () => {
    let game = revealAll(deal(lobby()))
    expect(game.hand?.turn).toBe('b')
    expect(() => play(game, 'c', { type: 'check' })).toThrow()
    expect(() => turn(game, { type: 'wager', amount: 40 })).toThrow()
    game = turn(game, { type: 'check' })
    game = turn(game, { type: 'wager', amount: 2 })
    game = turn(game, { type: 'call' })
    game = turn(game, { type: 'wager', amount: 3 })
    expect(game.hand?.turn).toBe('b')
    expect(optionsFor(game, 'b').call).toBe(3)
    game = turn(game, { type: 'call' })
    expect(optionsFor(game, 'c').call).toBe(1)
    game = turn(turn(game, { type: 'call' }), { type: 'call' })
    expect(game.phase).toBe('draw')
    expect(viewFor(game, 'a').hand?.pot).toBe(16)
  })

  it('alternates hitters, skips players who stay, and lets a bust recover with −1', () => {
    let game = setHands(deal(lobby()), { a: [1, 1, 1], b: [4, 3, 3], c: [2, 2, 2], d: [1, 2, 3] }, 9)
    game.hand!.deck.push({ id: 200, value: -1 }, { id: 201, value: 1 }, { id: 202, value: -1 })
    game = passPhase(revealAll(game), 'check')
    game = turn(game, { type: 'hit' })
    expect(viewFor(game, 'b').players.find((entry) => entry.id === 'b')?.total).toBe(9)
    expect(game.hand?.turn).toBe('c')
    game = turn(game, { type: 'stay' })
    game = turn(game, { type: 'hit' })
    game = turn(game, { type: 'stay' })
    game = turn(game, { type: 'hit' })
    expect(game.hand?.turn).toBe('d')
    game = turn(game, { type: 'stay' })
    expect(game.hand?.turn).toBe('b')
    game = turn(game, { type: 'hit' })
    expect(game.hand?.turn).toBe('b')
    expect(turn(game, { type: 'stay' }).phase).toBe('finalBet')
  })

  it('ends drawing when the deck empties', () => {
    let game = passPhase(revealAll(deal(lobby())), 'check')
    game.hand!.deck = [{ id: 200, value: 1 }]
    game = turn(game, { type: 'hit' })
    expect(game.phase).toBe('finalBet')
    expect(game.hand?.deck).toHaveLength(0)
  })

  it('folds a disconnected player and preserves another player’s draw turn', () => {
    let game = passPhase(revealAll(deal(lobby())), 'check')
    game = disconnect(game, 'd')
    expect(game.hand?.turn).toBe('b')
    game = disconnect(game, 'b')
    expect(game.hand?.turn).toBe('c')
    expect(viewFor(game, 'a').players.find((entry) => entry.id === 'b')?.folded).toBe(true)
  })
})

describe('settlement', () => {
  const base = { a: [1, 1, 2], b: [1, 1, 2], c: [7, 1, 1], d: [1, 1, 1] } satisfies Record<string, CardValue[]>

  function showdown(game: Game) {
    return passPhase(passPhase(passPhase(revealAll(game), 'check'), 'stay'), 'check')
  }

  it('plays through a two-player hand and can deal again', () => {
    const game = showdown(setHands(deal(lobby(2)), { a: [1, 1, 2], b: [1, 1, 1] }, 4))
    expect(game.hand?.result?.payouts).toEqual([{ id: 'a', amount: 2 }])
    expect(deal(game).hand?.number).toBe(2)
  })

  it('uses the closest non-bust total, then the larger hand', () => {
    const game = showdown(setHands(deal(lobby()), { ...base, a: [1, 1, 1, 1] }, 5))
    expect(game.hand?.result?.payouts).toEqual([{ id: 'a', amount: 4 }])
    const next = deal(game)
    expect(next.hand?.number).toBe(2)
    expect(next.hand?.dealer).toBe('b')
  })

  it('splits exact ties and assigns a leftover token in seat order', () => {
    const game = showdown(setHands(deal(lobby(5)), { ...base, e: [1, 1, 1] }, 5))
    expect(game.hand?.result?.payouts).toEqual([{ id: 'b', amount: 3 }, { id: 'a', amount: 2 }])
  })

  it('awards the pot to the only remaining player even if they bust', () => {
    let game = revealAll(setHands(deal(lobby()), base, 1))
    game = turn(game, { type: 'wager', amount: 4 })
    for (let i = 0; i < 3; i++) game = turn(game, { type: 'fold' })
    expect(game.hand?.result).toEqual({
      reason: 'folds', payouts: [{ id: 'b', amount: 4 }], refunds: [{ id: 'b', amount: 4 }],
    })
    expect(viewFor(game, 'a').players.find((entry) => entry.id === 'b')?.total).toBeNull()
  })

  it('returns tokens when all remaining players bust', () => {
    const game = showdown(setHands(deal(lobby()), base, 2))
    expect(game.hand?.result?.reason).toBe('allBust')
    expect(game.players.map((entry) => entry.chips)).toEqual([40, 40, 40, 40])
  })

  it('limits a short all-in hand to the main pot and settles the side pot', () => {
    const table = lobby()
    table.players.find((entry) => entry.id === 'c')!.chips = 3
    let game = revealAll(setHands(deal(table), { ...base, c: [3, 1, 1] }, 5))
    game = turn(game, { type: 'wager', amount: 6 })
    expect(optionsFor(game, 'c').call).toBe(2)
    game = turn(game, { type: 'call' })
    game = turn(game, { type: 'call' })
    game = turn(game, { type: 'fold' })
    game = passPhase(passPhase(game, 'stay'), 'check')
    expect(game.hand?.result?.payouts).toEqual([{ id: 'c', amount: 10 }, { id: 'b', amount: 8 }])
    expect(game.players.reduce((sum, entry) => sum + entry.chips, 0)).toBe(123)
  })
})
