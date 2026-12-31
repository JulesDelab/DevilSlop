import { useState } from 'react'
import { useRoom } from '../App'
import { roomUrl } from '../net/room'
import { MAX_SEATS, MIN_SEATS, STARTING_STACK } from '../game/rules'
import { Wordmark } from './Home'

export function RoomBar({ showLeave = true }: { showLeave?: boolean }) {
  const { code, status, leave } = useRoom()
  return (
    <header className="site-header room-header">
      <Wordmark />
      <div className="flex items-center gap-2 sm:gap-4">
        <span className={`connection ${status === 'connected' ? 'is-connected' : ''}`} role="status">
          <span className="live-dot" />
          {status === 'rejected' ? 'Unable to join' : status}
        </span>
        <span className="room-badge max-sm:hidden">{code}</span>
        {showLeave && (
          <button type="button" className="subtle-button" onClick={leave}>
            {status === 'connecting' ? 'Cancel' : <>Leave<span className="max-sm:hidden"> room</span></>}
          </button>
        )}
      </div>
    </header>
  )
}

function SeatLoading() {
  return <span className="seat-loading"><span className="room-spinner" aria-hidden="true" />Loading…</span>
}

export function JoinFailed() {
  const { code, error, leave } = useRoom()

  return (
    <div className="site-shell">
      <RoomBar showLeave={false} />
      <main className="room-main">
        <section className="panel room-entry" aria-labelledby="room-entry-title">
          <p className="eyebrow">ROOM {code}</p>
          <h1 id="room-entry-title">Unable to join</h1>
          {error && <p className="room-entry-error" role="alert">{error}</p>}
          <button type="button" className="button secondary" onClick={leave}>Back home</button>
        </section>
      </main>
    </div>
  )
}

export function Lobby() {
  const { code, name, status, view, deal, pending, error, leave, removePlayer } = useRoom()
  const [copied, setCopied] = useState(false)
  const [showLink, setShowLink] = useState(false)
  const self = view?.self ?? 'local-seat'
  const hostId = view?.host
  const host = self === hostId
  const players = view?.players ?? [{ id: self, name, ready: false }]
  const loading = players.some((player) => !player.ready)
  const invite = roomUrl(code)

  async function copy() {
    try {
      await navigator.clipboard.writeText(invite.href)
      setCopied(true)
    } catch {
      setShowLink(true)
    }
  }

  return (
    <div className="site-shell">
      <RoomBar />
      <main className="room-main">
        <p className="eyebrow"><span className="live-dot" /> THE LOBBY</p>
        <h1>Take a seat.</h1>
        <div className="lobby-grid">
          <section className="panel lobby-seats">
            <div className="panel-heading">
              <h2>Players</h2><span>{players.length} / {MAX_SEATS}</span>
            </div>
            <ul>
              {Array.from({ length: MAX_SEATS }, (_, index) => {
                const player = players[index]
                const ownSeat = player?.id === self
                return (
                  <li key={ownSeat ? 'own-seat' : player?.id ?? index}>
                    <span className={`avatar ${player ? '' : 'empty-avatar'}`}>{player ? Array.from(player.name)[0].toUpperCase() : '＋'}</span>
                    <span className="seat-name">{player?.name ?? 'Open seat'} {ownSeat && <small>You</small>}</span>
                    {player && !player.ready && <SeatLoading />}
                    {player && player.id === hostId && <span className="room-badge">Host</span>}
                    {host && status === 'connected' && player && !ownSeat && (
                      <button type="button" className="subtle-button seat-remove" aria-label={`Remove ${player.name}`}
                        onClick={() => removePlayer(player.id)}>Remove</button>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
          <section className="panel invite-panel">
            <h2>Invite friends</h2>
            <p>Share this room code or send the invite link.</p>
            <div className="invite-code">{code}</div>
            <button className="button secondary" type="button" onClick={() => void copy()}>{copied ? 'Link copied' : 'Copy invite link'} <span aria-hidden="true">↗</span></button>
            {showLink && <label className="invite-fallback">Invite link<input readOnly value={invite.href} onFocus={(event) => event.target.select()} /></label>}
          </section>
        </div>
        {error && <p className="error room-feedback" role="alert">{error}</p>}
        <div className="lobby-footer">
          <p>{status === 'host left' ? 'The room ended when the host left.'
            : status === 'connecting' ? 'Connecting to the room…'
              : players.length < MIN_SEATS ? `Waiting for ${MIN_SEATS - players.length} more ${MIN_SEATS - players.length === 1 ? 'player' : 'players'}.`
                : loading ? 'Waiting for players to finish connecting.'
                  : host ? `Everyone starts with ${STARTING_STACK} tokens.` : 'Waiting for the host to deal.'}</p>
          {status === 'connected' && host && <button className="button primary" type="button" onClick={deal} disabled={!view?.canDeal || pending}>Deal first hand <span aria-hidden="true">↗</span></button>}
          {status === 'host left' && <button className="button primary" type="button" onClick={leave}>Back home</button>}
        </div>
      </main>
    </div>
  )
}
