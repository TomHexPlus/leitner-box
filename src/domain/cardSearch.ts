import { isCardDue } from './leitner.ts'
import type { Flashcard } from './models'

export type ReviewFilter = 'all' | 'due' | 'upcoming'

export function searchCards(cards: Flashcard[], query: string, filter: ReviewFilter, now: number): Flashcard[] {
  const term = query.trim().normalize('NFC').toLowerCase()

  return cards.filter((card) => {
    if (filter !== 'all' && isCardDue(card, now) !== (filter === 'due')) return false
    if (!term) return true

    return card.question.normalize('NFC').toLowerCase().includes(term)
      || card.answer.normalize('NFC').toLowerCase().includes(term)
  })
}
