import { createContext, useContext, useEffect, useReducer, useRef } from 'react'
import type { Move } from './game/rules'
import type { GameView } from './game/view'
import { cleanCode } from './net/messages'
import { newRoomCode, openRoom, roomUrl, type Connection, type RoomSession } from './net/room'
import { Home } from './ui/Home'
import { JoinFailed, Lobby } from './ui/Lobby'
import { Table } from './ui/Table'

interface State {
  code: string | null
  name: string
  status: Connection
  view: GameView | null
  error: string | null
  pending: boolean
  removed: boolean
}

type Action =
  | { type: 'open'; code: string; name: string }
  | { type: 'view'; view: GameView }
  | { type: 'status'; status: Exclude<Connection, 'removed'> }
  | { type: 'error'; message: string }
  | { type: 'pending' }
  | { type: 'home'; removed: boolean }
  | { type: 'dismissNotice' }

const initial: State = { code: null, name: '', status: 'connecting', view: null, error: null, pending: false, removed: false }

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'open': return { ...initial, code: action.code, name: action.name }
    case 'home': return { ...initial, removed: action.removed }
    case 'dismissNotice': return { ...state, removed: false }
    case 'view': return { ...state, view: action.view, pending: false, error: null }
    case 'status': return { ...state, status: action.status, pending: false, error: null }
    case 'error': return { ...state, error: action.message, pending: false }
    case 'pending': return { ...state, pending: true, error: null }
  }
}

interface RoomContextValue extends State {
  leave: () => void
  deal: () => void
  move: (move: Move) => void
  removePlayer: (id: string) => void
}

const RoomContext = createContext<RoomContextValue | null>(null)

export function useRoom(): RoomContextValue {
  const context = useContext(RoomContext)
  if (!context) throw new Error('A room is required.')
  return context
}

function RemovalNotice({ dismiss }: { dismiss: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal()
  }, [])

  return (
    <dialog ref={dialog} className="panel removal-notice" aria-labelledby="removal-title"
      aria-describedby="removal-message" onClose={dismiss}>
      <h2 id="removal-title">Removed from room</h2>
      <p id="removal-message">The host removed you from the lobby.</p>
      <form method="dialog">
        <button type="submit" className="button primary">OK</button>
      </form>
    </dialog>
  )
}

export function App() {
  const [state, dispatch] = useReducer(reducer, initial)
  const session = useRef<RoomSession | null>(null)
  const generation = useRef(0)
  const pendingTimer = useRef<number | undefined>(undefined)

  function clearPendingTimer() {
    window.clearTimeout(pendingTimer.current)
  }

  useEffect(() => () => {
    generation.current++
    clearPendingTimer()
    if (session.current) void session.current.close().catch(() => {})
  }, [])

  function enter(name: string, code?: string) {
    if (session.current) return
    const key = ++generation.current
    const roomCode = code ?? newRoomCode()
    dispatch({ type: 'open', code: roomCode, name })
    history.replaceState(null, '', roomUrl(roomCode))

    function receive(action: Action) {
      if (generation.current !== key) return
      clearPendingTimer()
      dispatch(action)
    }

    try {
      session.current = openRoom(roomCode, name, !code, {
        onView: (view) => receive({ type: 'view', view }),
        onStatus: (status) => {
          if (status !== 'removed') receive({ type: 'status', status })
          else if (generation.current === key) returnHome(true)
        },
        onError: (message) => receive({ type: 'error', message }),
      })
    } catch {
      receive({ type: 'status', status: 'rejected' })
      receive({ type: 'error', message: 'The room could not open. Try again in a WebRTC-enabled browser.' })
    }
  }

  function returnHome(removed = false) {
    generation.current++
    clearPendingTimer()
    const active = session.current
    session.current = null
    if (active) void active.close().catch(() => {})
    history.replaceState(null, '', roomUrl(null))
    dispatch({ type: 'home', removed })
  }

  function command(action: 'deal' | Move) {
    const { view, status, pending } = state
    if (!view || status !== 'connected' || pending || !session.current) return
    dispatch({ type: 'pending' })
    pendingTimer.current = window.setTimeout(() => {
      dispatch({ type: 'error', message: 'The host has not responded. Try again.' })
    }, 8_000)
    if (action === 'deal') session.current.send({ type: 'deal', revision: view.revision })
    else if (view.hand) {
      session.current.send({ type: 'move', hand: view.hand.number, revision: view.revision, move: action })
    }
  }

  if (!state.code) {
    const invite = cleanCode(new URLSearchParams(location.search).get('room') ?? '')
    return (
      <>
        <Home invite={invite} onEnter={enter} />
        {state.removed && <RemovalNotice dismiss={() => dispatch({ type: 'dismissNotice' })} />}
      </>
    )
  }

  return (
    <RoomContext.Provider value={{
      ...state, leave: () => returnHome(), deal: () => command('deal'), move: command,
      removePlayer: (playerId) => session.current?.send({ type: 'remove', playerId }),
    }}>
      {state.view?.hand ? <Table /> : state.status === 'rejected' ? <JoinFailed /> : <Lobby />}
    </RoomContext.Provider>
  )
}
