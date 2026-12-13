import type { AppData, Flashcard } from './models'

export function createFlashcard(
  { deckId, question, answer }: Pick<Flashcard, 'deckId' | 'question' | 'answer'>,
  now = Date.now(),
): Flashcard {
  return {
    id: crypto.randomUUID(),
    deckId,
    question,
    answer,
    box: 1,
    nextReviewAt: now,
  }
}

export function removeFlashcard(data: AppData, cardId: Flashcard['id']): AppData {
  const cards = data.cards.filter((card) => card.id !== cardId)
  const session = data.activeSession
  if (!session?.cardIds.includes(cardId)) return { ...data, cards }

  const cardIds = session.cardIds.filter((id) => id !== cardId)
  const answers = session.answers.filter((answer) => answer.cardId !== cardId)
  const activeSession = cardIds.length > answers.length ? { ...session, cardIds, answers } : null

  return { ...data, cards, activeSession }
}
