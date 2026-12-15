import { isCardDue, scheduleReview } from './leitner.ts'
import type { AppData, Deck, Flashcard, StudyAnswer, StudyMode, StudyOutcome, StudySession } from './models'

export const timedCardDurationMs = 15_000

export interface StudyResult {
  mode: StudyMode
  totalCards: number
  correct: number
  incorrect: number
  timedOut: number
  accuracy: number
  changedBoxes: number
  durationMs: number
  endedEarly: boolean
}

interface StudyUpdate {
  data: AppData
  result: StudyResult | null
}

export function getCurrentCardId(session: StudySession): Flashcard['id'] | undefined {
  return session.cardIds[session.answers.length]
}

export function getNextReviewAt(cards: Flashcard[]): number | null {
  return cards.reduce<number | null>((earliest, card) => {
    return earliest === null ? card.nextReviewAt : Math.min(earliest, card.nextReviewAt)
  }, null)
}

export function getStudyCounts(answers: StudyAnswer[]) {
  const correct = answers.filter((answer) => answer.outcome === 'correct').length
  return { correct, incorrect: answers.length - correct }
}

export function startStudySession(
  data: AppData,
  deckId: Deck['id'],
  id: string,
  now: number,
  mode: StudyMode = 'normal',
): AppData {
  if (data.activeSession || !data.decks.some((deck) => deck.id === deckId)) return data

  const cardIds = data.cards
    .filter((card) => card.deckId === deckId && isCardDue(card, now))
    .sort((a, b) => a.nextReviewAt - b.nextReviewAt)
    .map((card) => card.id)

  if (!cardIds.length) return data

  const activeSession: StudySession = { id, deckId, mode, startedAt: now, cardIds, answers: [] }
  return { ...data, activeSession }
}

export function finishStudySession(data: AppData, sessionId: string, now: number): StudyUpdate | null {
  const session = data.activeSession
  if (!session || session.id !== sessionId) return null

  const answeredCount = session.answers.length
  const { correct, incorrect } = getStudyCounts(session.answers)

  return {
    data: { ...data, activeSession: null },
    result: {
      mode: session.mode,
      totalCards: session.cardIds.length,
      correct,
      incorrect,
      timedOut: session.answers.filter((answer) => answer.outcome === 'timeout').length,
      accuracy: answeredCount ? Math.round((correct / answeredCount) * 100) : 0,
      changedBoxes: session.answers.filter((answer) => answer.boxBefore !== answer.boxAfter).length,
      durationMs: Math.max(0, now - session.startedAt),
      endedEarly: answeredCount < session.cardIds.length,
    },
  }
}

export function recordStudyAnswer(
  data: AppData,
  sessionId: string,
  cardId: Flashcard['id'],
  outcome: StudyOutcome,
  now: number,
): StudyUpdate | null {
  const session = data.activeSession
  if (!session || session.id !== sessionId || getCurrentCardId(session) !== cardId) return null
  if (outcome === 'timeout' && session.mode !== 'timed') return null

  const card = data.cards.find((item) => item.id === cardId && item.deckId === session.deckId)
  if (!card) return null

  const reviewedCard = scheduleReview(card, outcome, data.settings, now)
  const answer: StudyAnswer = { cardId, outcome, boxBefore: card.box, boxAfter: reviewedCard.box }
  const activeSession = { ...session, answers: [...session.answers, answer] }
  const updatedData = {
    ...data,
    cards: data.cards.map((item) => (item.id === cardId ? reviewedCard : item)),
    activeSession,
  }

  return getCurrentCardId(activeSession) === undefined
    ? finishStudySession(updatedData, sessionId, now)
    : { data: updatedData, result: null }
}
