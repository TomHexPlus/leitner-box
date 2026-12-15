import type { BoxNumber, Flashcard, Settings, StudyOutcome } from './models'

const minuteInMs = 60_000
const dayInMs = 24 * 60 * minuteInMs

const correctDestinations: Record<BoxNumber, BoxNumber> = {
  1: 2,
  2: 3,
  3: 4,
  4: 5,
  5: 5,
}

const reviewIntervals: Record<BoxNumber, number> = {
  1: 1,
  2: 2,
  3: 4,
  4: 8,
  5: 16,
}

export function getReviewedBox(box: BoxNumber, outcome: StudyOutcome): BoxNumber {
  return outcome === 'correct' ? correctDestinations[box] : 1
}

export function scheduleReview(
  card: Flashcard,
  outcome: StudyOutcome,
  settings: Settings,
  reviewedAt: number,
): Flashcard {
  const box = getReviewedBox(card.box, outcome)
  const unitInMs = settings.testMode ? minuteInMs : dayInMs

  return {
    ...card,
    box,
    nextReviewAt: reviewedAt + reviewIntervals[box] * unitInMs,
  }
}

export function isCardDue(card: Flashcard, now: number): boolean {
  return card.nextReviewAt <= now
}
