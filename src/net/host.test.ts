import { expect, it } from 'vitest'
import { createHost, LOCAL_HOST } from './host'
import type { HostMessage } from './messages'

function table() {
  const outbox = new Map<string, HostMessage>()
  const host = createHost('Host', (id, message) => outbox.set(id, message), () => 0.5)
  function view(id: string) {
    const message = outbox.get(id)
    if (message?.type !== 'view') throw new Error('Expected a player view.')
    return message.view
  }
  host.publish()
  return { host, outbox, view }
}

it('validates commands, scopes views to their recipients and rejects stale moves', () => {
  const { host, outbox, view } = table()
  host.receive('guest', { type: 'join', name: 123 })
  expect(outbox.get('guest')).toEqual({ type: 'reject', message: 'Invalid room message.' })
  for (const id of ['guest', 'two', 'three']) {
    host.receive(id, { type: 'join', name: id })
    host.receive(id, { type: 'ready' })
  }
  const revision = view('guest').revision
  host.receive('guest', { type: 'deal', revision })
  expect(outbox.get('guest')).toMatchObject({ type: 'reject', message: 'Only the host can deal.' })
  host.receive(LOCAL_HOST, { type: 'deal', revision })
  const hand = view('guest').hand!.number
  const revealRevision = view('guest').revision
  for (const id of ['guest', 'two', 'three', LOCAL_HOST]) {
    const playerView = view(id)
    const own = playerView.players.find((entry) => entry.id === id)!
    expect(own.cards.every((entry) => entry.card !== null)).toBe(true)
    expect(playerView.players.filter((entry) => entry.id !== id).every((entry) =>
      entry.cards.filter((card) => !card.exposed).every((card) => card.card === null),
    )).toBe(true)
    host.receive(id, { type: 'move', hand, revision: revealRevision, move: { type: 'reveal', cardId: own.cards[0].card!.id } })
  }
  expect(view('guest').phase).toBe('firstBet')
  host.receive('guest', { type: 'move', hand, revision: revealRevision, move: { type: 'check' } })
  expect(outbox.get('guest')).toMatchObject({ type: 'reject', message: 'The table has moved on. Try again.' })
})

it('publishes a loading seat until the guest finishes connecting', () => {
  const { host, view } = table()
  host.receive('john', { type: 'join', name: 'John' })
  expect(view(LOCAL_HOST).players).toContainEqual(expect.objectContaining({ name: 'John', ready: false }))
  expect(view(LOCAL_HOST).canDeal).toBe(false)
  host.receive('john', { type: 'ready' })
  expect(view(LOCAL_HOST).players).toContainEqual(expect.objectContaining({ name: 'John', ready: true }))
  expect(view(LOCAL_HOST).canDeal).toBe(true)
  const revision = view(LOCAL_HOST).revision
  host.receive('john', { type: 'ready' })
  expect(view(LOCAL_HOST).revision).toBe(revision)
})

it('lets only the host remove lobby seats and ignores retries from removed peers', () => {
  const { host, outbox, view } = table()
  host.receive('john', { type: 'join', name: 'John' })
  host.receive('john', { type: 'ready' })
  host.receive('guest', { type: 'join', name: 'Guest' })
  expect(view(LOCAL_HOST).canDeal).toBe(false)
  host.receive('john', { type: 'remove', playerId: 'guest' })
  expect(outbox.get('john')).toMatchObject({ type: 'reject', message: 'Only the host can remove a player.' })
  host.receive(LOCAL_HOST, { type: 'remove', playerId: 'guest' })
  expect(outbox.get('guest')).toEqual({ type: 'removed' })
  expect(view(LOCAL_HOST).players.map((player) => player.id)).toEqual([LOCAL_HOST, 'john'])
  expect(view(LOCAL_HOST).canDeal).toBe(true)
  host.receive('guest', { type: 'join', name: 'Guest' })
  host.receive('guest', { type: 'ready' })
  expect(outbox.get('guest')).toEqual({ type: 'removed' })
  expect(view(LOCAL_HOST).players).toHaveLength(2)
  host.receive(LOCAL_HOST, { type: 'remove', playerId: 'john' })
  expect(outbox.get('john')).toEqual({ type: 'removed' })
  expect(view(LOCAL_HOST).canDeal).toBe(false)
})
