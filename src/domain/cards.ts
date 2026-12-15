import type { AppData, Flashcard } from './models'

export function createFlashcard(
  { deckId, question, answer }: Pick<Flashcard, 'deckId' | 'question' | 'answer'>,
  now = Date.now(),
  id: string = crypto.randomUUID(),
): Flashcard {
  return {
    id,
    deckId,
    question,
    answer,
    box: 1,
    nextReviewAt: now,
  }
}

export function removeFlashcard(data: AppData, cardId: Flashcard['id']): AppData {
  return removeFlashcards(data, new Set([cardId]))
}

export function removeFlashcards(data: AppData, ids: ReadonlySet<Flashcard['id']>): AppData {
  if (!ids.size) return data
  const cards = data.cards.filter((card) => !ids.has(card.id))
  const session = data.activeSession
  if (!session?.cardIds.some((id) => ids.has(id))) return { ...data, cards }

  const cardIds = session.cardIds.filter((id) => !ids.has(id))
  const answers = session.answers.filter((answer) => !ids.has(answer.cardId))
  const activeSession = cardIds.length > answers.length ? { ...session, cardIds, answers } : null

  return { ...data, cards, activeSession }
}
