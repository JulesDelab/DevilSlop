import type { Move } from '../game/rules'
import type { GameView } from '../game/view'

export type ClientMessage =
  | { type: 'join'; name: string }
  | { type: 'ready' }
  | { type: 'remove'; playerId: string }
  | { type: 'deal'; revision: number }
  | { type: 'move'; revision: number; hand: number; move: Move }
  | { type: 'leave' }

export type HostMessage =
  | { type: 'view'; view: GameView }
  | { type: 'reject'; message: string }
  | { type: 'removed' }
  | { type: 'closed' }

export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const CODE_LENGTH = 6
export const MAX_NAME_LENGTH = 20

export function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, ' ')
}

export function validName(name: string): boolean {
  return name.length > 0 && name.length <= MAX_NAME_LENGTH && !/[\p{Cc}\p{Cf}]/u.test(name)
}

export function cleanCode(code: string): string {
  return code.toUpperCase().replace(/[\s-]+/g, '')
}

export function validCode(code: string): boolean {
  return code.length === CODE_LENGTH && [...code].every((char) => CODE_ALPHABET.includes(char))
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function integer(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function parseMove(value: unknown): Move | null {
  if (!record(value)) return null
  switch (value.type) {
    case 'reveal':
      return integer(value.cardId) ? { type: value.type, cardId: value.cardId } : null
    case 'wager':
      return integer(value.amount) ? { type: value.type, amount: value.amount } : null
    case 'check':
    case 'call':
    case 'fold':
    case 'hit':
    case 'stay':
      return { type: value.type }
    default:
      return null
  }
}

export function parseClientMessage(value: unknown): ClientMessage | null {
  if (!record(value)) return null
  switch (value.type) {
    case 'join': {
      if (typeof value.name !== 'string' || value.name.length > MAX_NAME_LENGTH) return null
      const name = cleanName(value.name)
      return validName(name) ? { type: 'join', name } : null
    }
    case 'deal':
      return integer(value.revision) ? { type: 'deal', revision: value.revision } : null
    case 'remove':
      return typeof value.playerId === 'string' && value.playerId.length > 0
        ? { type: 'remove', playerId: value.playerId } : null
    case 'move': {
      const move = parseMove(value.move)
      return move && integer(value.revision) && integer(value.hand)
        ? { type: 'move', revision: value.revision, hand: value.hand, move } : null
    }
    case 'ready':
    case 'leave':
      return { type: value.type }
    default:
      return null
  }
}
