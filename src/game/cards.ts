export type CardValue = -1 | 1 | 2 | 3 | 4 | 5 | 6 | 7

export interface Card {
  id: number
  value: CardValue
}

export const deckCounts = [
  [7, 1], [6, 2], [5, 3], [4, 4], [3, 5], [2, 6], [1, 7], [-1, 7],
] as const

export function makeDeck(random = Math.random): Card[] {
  const deck = deckCounts.flatMap(([value, count]) =>
    Array.from({ length: count }, () => value),
  ).map((value, id) => ({ id, value }))

  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    const card = deck[i]
    deck[i] = deck[j]
    deck[j] = card
  }

  return deck
}

export function total(cards: Card[]): number {
  return cards.reduce((sum, card) => sum + card.value, 0)
}
