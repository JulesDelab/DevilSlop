import { createGame, deal, disconnect, markReady, play, sit } from '../game/rules'
import { viewFor } from '../game/view'
import { parseClientMessage, type HostMessage } from './messages'

export const LOCAL_HOST = 'host'

export function createHost(name: string, send: (recipient: string, message: HostMessage) => void, random = Math.random) {
  let game = createGame(LOCAL_HOST, name)
  const removedPeers = new Set<string>()

  function publishView(id: string) {
    send(id, { type: 'view', view: viewFor(game, id) })
  }

  function publish() {
    for (const entry of game.players) {
      if (entry.connected) publishView(entry.id)
    }
  }

  function remove(id: string) {
    if (id === LOCAL_HOST) return
    const next = disconnect(game, id)
    if (next === game) return
    game = next
    publish()
  }

  function receive(id: string, data: unknown) {
    try {
      const message = parseClientMessage(data)
      if (!message) throw new Error('Invalid room message.')
      if (removedPeers.has(id)) {
        send(id, { type: 'removed' })
        return
      }
      if (message.type === 'join' || message.type === 'ready') {
        if (message.type === 'ready' && !game.players.some((entry) => entry.id === id && entry.connected)) return
        const next = message.type === 'join' ? sit(game, id, message.name) : markReady(game, id)
        if (next === game) publishView(id)
        else {
          game = next
          publish()
        }
        return
      }

      if (!game.players.some((entry) => entry.id === id && entry.connected)) {
        throw new Error('You do not have a seat at this table.')
      }
      if (message.type === 'leave') {
        remove(id)
        return
      }
      if (message.type === 'remove') {
        if (id !== LOCAL_HOST) throw new Error('Only the host can remove a player.')
        if (game.phase !== 'lobby') throw new Error('Players can only be removed in the lobby.')
        if (message.playerId === LOCAL_HOST || !game.players.some((entry) => entry.id === message.playerId)) {
          throw new Error('That seat cannot be removed.')
        }
        removedPeers.add(message.playerId)
        remove(message.playerId)
        send(message.playerId, { type: 'removed' })
        return
      }
      if (message.type === 'deal' && id !== LOCAL_HOST) {
        throw new Error('Only the host can deal.')
      }
      const isReveal = message.type === 'move' && message.move.type === 'reveal'
      if (message.revision > game.revision || (!isReveal && message.revision !== game.revision)) {
        throw new Error('The table has moved on. Try again.')
      }
      if (message.type === 'move' && game.hand?.number !== message.hand) {
        throw new Error('That hand has ended.')
      }
      game = message.type === 'deal' ? deal(game, random) : play(game, id, message.move)
      publish()
    } catch (error) {
      send(id, { type: 'reject', message: error instanceof Error ? error.message : 'The action was rejected.' })
    }
  }

  return { publish, receive, remove }
}
