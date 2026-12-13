import type { Flashcard } from './models'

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
