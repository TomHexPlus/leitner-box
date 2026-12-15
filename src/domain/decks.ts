import { isCardDue } from './leitner.ts'
import type { AppData, Deck, Flashcard } from './models'

export function comparableName(name: string) {
  return name.trim().replace(/\s+/gu, ' ').normalize('NFC').toLowerCase()
}

export function getDeckNameError(name: string, decks: Deck[], editingId?: Deck['id']) {
  const key = comparableName(name)
  if (!key) return 'نام مجموعه را وارد کن.'

  const duplicate = decks.some((deck) => deck.id !== editingId && comparableName(deck.name) === key)
  return duplicate ? 'مجموعه‌ای با این نام وجود دارد.' : ''
}

export function getDeckCardCounts(cards: Flashcard[], now: number) {
  const counts = new Map<Deck['id'], { total: number; due: number }>()

  for (const card of cards) {
    const count = counts.get(card.deckId) ?? { total: 0, due: 0 }
    count.total += 1
    if (isCardDue(card, now)) count.due += 1
    counts.set(card.deckId, count)
  }

  return counts
}

export function removeDeck(data: AppData, deckId: Deck['id']): AppData {
  return {
    ...data,
    decks: data.decks.filter((deck) => deck.id !== deckId),
    cards: data.cards.filter((card) => card.deckId !== deckId),
    activeSession: data.activeSession?.deckId === deckId ? null : data.activeSession,
  }
}
