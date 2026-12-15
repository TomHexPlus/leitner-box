import { isRecord, readCardCatalog } from './cardCatalog.ts'
import { registerClozeSlot } from './cloze.ts'
import type { ClozeGroups } from './cloze'
import { comparableName } from './decks.ts'
import type { AppData } from './models'

export type CardTransfer = Pick<AppData, 'decks' | 'cards'>

const version = 1

export function serializeCardTransfer({ decks, cards }: CardTransfer): string {
  return JSON.stringify({ version, decks, cards }, null, 2)
}

export function parseCardTransfer(text: string): CardTransfer | null {
  let value: unknown
  try {
    value = JSON.parse(text.replace(/^\uFEFF/u, ''))
  } catch {
    return null
  }

  if (!isRecord(value) || (value.version !== undefined && value.version !== version)) return null
  const { decks, cards, complete } = readCardCatalog(value)
  if (!complete) return null

  return { decks: [...decks.values()], cards: [...cards.values()] }
}

export function mergeCardTransfer(current: AppData, transfer: CardTransfer): AppData {
  const decks = [...current.decks]
  const cards = [...current.cards]
  const decksById = new Map(decks.map((deck) => [deck.id, deck]))
  const decksByName = new Map(decks.map((deck) => [comparableName(deck.name), deck]))
  const targetDeckIds = new Map<string, string>()
  const cardIds = new Set(cards.map((card) => card.id))
  const clozeGroups: ClozeGroups = new Map()
  for (const card of cards) {
    if (card.cloze) registerClozeSlot(clozeGroups, card.deckId, card.cloze)
  }

  for (const deck of transfer.decks) {
    const name = comparableName(deck.name)
    const existing = decksById.get(deck.id) ?? decksByName.get(name)
    targetDeckIds.set(deck.id, existing?.id ?? deck.id)
    if (existing) continue

    decks.push(deck)
    decksById.set(deck.id, deck)
    decksByName.set(name, deck)
  }

  for (const card of transfer.cards) {
    const deckId = targetDeckIds.get(card.deckId)
    if (deckId === undefined || cardIds.has(card.id)) continue
    if (card.cloze && !registerClozeSlot(clozeGroups, deckId, card.cloze)) continue
    cards.push({ ...card, deckId })
    cardIds.add(card.id)
  }

  if (decks.length === current.decks.length && cards.length === current.cards.length) return current
  return { ...current, decks, cards }
}
