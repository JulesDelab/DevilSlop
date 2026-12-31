import { joinRoom } from 'trystero'
import type { GameView } from '../game/view'
import { createHost, LOCAL_HOST } from './host'
import { CODE_ALPHABET, CODE_LENGTH, type ClientMessage, type HostMessage } from './messages'

export type Connection = 'connecting' | 'connected' | 'host left' | 'rejected' | 'removed'

export interface RoomEvents {
  onView: (view: GameView) => void
  onStatus: (status: Connection) => void
  onError: (message: string) => void
}

export interface RoomSession {
  send: (message: ClientMessage) => void
  close: () => Promise<void>
}

export function roomUrl(code: string | null): URL {
  const url = new URL(window.location.href)
  if (code) url.searchParams.set('room', code)
  else url.searchParams.delete('room')
  url.hash = ''
  return url
}

export function newRoomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH))
  return [...bytes].map((byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join('')
}

export function openRoom(code: string, name: string, isHost: boolean, events: RoomEvents): RoomSession {
  const room = joinRoom({ appId: 'jules/devilslop-v2', password: code, identity: 'none' }, code)
  const commands = room.makeAction<ClientMessage>('command')
  const updates = room.makeAction<HostMessage>('update')
  let closed = false
  let hostPeer: string | null = null
  let revision = -1

  function failedToOpen() {
    if (closed) return
    events.onStatus('rejected')
    events.onError('The room could not open. Try opening it again.')
  }

  function deliver(message: HostMessage) {
    if (message.type === 'view') events.onView(message.view)
    if (message.type === 'reject') events.onError(message.message)
  }

  if (isHost) {
    const host = createHost(name, (recipient, message) => {
      if (closed) return
      if (recipient === LOCAL_HOST) deliver(message)
      else void updates.send(message, { target: recipient }).catch(() => {})
    })
    commands.onReceive(({ byteLength }) => byteLength <= 1024)
    commands.onMessage((data, { peerId }) => host.receive(peerId, data))
    room.onPeerLeave(({ peerId }) => host.remove(peerId))
    void room.ready.then(() => {
      if (closed) return
      events.onStatus('connected')
      host.publish()
    }, failedToOpen)

    return {
      send: (message) => {
        if (!closed) host.receive(LOCAL_HOST, message)
      },
      async close() {
        if (closed) return
        closed = true
        try {
          await updates.send({ type: 'closed' })
        } finally {
          await room.leave()
        }
      },
    }
  }

  let stopped = false
  let admitted = false
  function introduce(target?: string) {
    if (admitted || stopped || closed) return
    if (hostPeer) void commands.send({ type: 'ready' }, { target: hostPeer }).catch(() => {})
    else void commands.send({ type: 'join', name }, { target }).catch(() => {})
  }

  const retry = window.setInterval(introduce, 2500)
  const slow = window.setTimeout(() => {
    if (admitted || stopped || closed) return
    events.onError(hostPeer ? 'Your seat is still loading. You can cancel and try again.'
      : 'Still looking for the host. Check that they have the room open.')
  }, 15_000)

  function stopWaiting() {
    window.clearInterval(retry)
    window.clearTimeout(slow)
  }

  void room.ready.catch(() => {
    stopped = true
    stopWaiting()
    failedToOpen()
  })

  function hostLeft() {
    if (stopped || closed) return
    stopped = true
    stopWaiting()
    events.onStatus('host left')
  }

  const self = room.getSelf()
  void self.catch(() => {})
  updates.onMessage(async (message, { peerId }) => {
    if (stopped || closed || (hostPeer && peerId !== hostPeer) || !message) return
    if (message.type === 'closed') {
      if (peerId === hostPeer) hostLeft()
      return
    }
    if (message.type === 'removed') {
      if (peerId !== hostPeer) return
      closed = true
      stopWaiting()
      events.onStatus('removed')
      void room.leave().catch(() => {})
      return
    }
    if (message.type === 'reject' && typeof message.message === 'string') {
      if (!hostPeer) {
        stopped = true
        stopWaiting()
        events.onStatus('rejected')
      }
      deliver(message)
      return
    }
    if (message.type !== 'view' || !message.view) return
    const local = await self.catch(() => null)
    if (stopped || closed || (hostPeer && peerId !== hostPeer)
      || message.view.self !== local?.peerId || message.view.host !== LOCAL_HOST
      || message.view.revision <= revision) return
    const seat = Array.isArray(message.view.players) && message.view.players.find((entry) => entry.id === local?.peerId)
    if (!seat) return
    const firstView = !hostPeer
    hostPeer = peerId
    if (!admitted && seat.ready) {
      admitted = true
      stopWaiting()
      events.onStatus('connected')
    }
    revision = message.view.revision
    deliver(message)
    if (firstView && !admitted) introduce()
  })
  room.onPeerJoin(({ peerId }) => {
    if (!hostPeer) introduce(peerId)
  }, { replay: true })
  room.onPeerLeave(({ peerId }) => {
    if (peerId === hostPeer) hostLeft()
  })

  return {
    send(message) {
      if (!admitted || !hostPeer || stopped || closed) return
      void commands.send(message, { target: hostPeer }).catch(() => {
        if (!closed) events.onError('The move could not reach the host. Try again.')
      })
    },
    async close() {
      if (closed) return
      closed = true
      stopWaiting()
      try {
        if (hostPeer && !stopped) await commands.send({ type: 'leave' }, { target: hostPeer })
      } finally {
        await room.leave()
      }
    },
  }
}
