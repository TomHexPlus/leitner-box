import assert from 'node:assert/strict'
import test from 'node:test'
import { isCardDue, scheduleReview } from '../src/domain/leitner.ts'

const minute = 60_000
const day = 86_400_000
const reviewedAt = Date.UTC(2026, 11, 13, 9)

const cases = [
  { from: 1, outcome: 'correct', to: 2, interval: 2 },
  { from: 2, outcome: 'correct', to: 3, interval: 4 },
  { from: 3, outcome: 'correct', to: 4, interval: 8 },
  { from: 4, outcome: 'correct', to: 5, interval: 16 },
  { from: 5, outcome: 'correct', to: 5, interval: 16 },
  { from: 1, outcome: 'incorrect', to: 1, interval: 1 },
  { from: 2, outcome: 'incorrect', to: 1, interval: 1 },
  { from: 3, outcome: 'incorrect', to: 1, interval: 1 },
  { from: 4, outcome: 'incorrect', to: 1, interval: 1 },
  { from: 5, outcome: 'incorrect', to: 1, interval: 1 },
]

const modes = [
  { name: 'days', testMode: false, unit: day },
  { name: 'minutes', testMode: true, unit: minute },
]

function cardInBox(box) {
  return Object.freeze({
    id: 'card-1',
    deckId: 'deck-1',
    question: 'What is acceleration?',
    answer: 'The rate of change of velocity.',
    box,
    nextReviewAt: reviewedAt - day,
  })
}

for (const { name, testMode, unit } of modes) {
  for (const { from, outcome, to, interval } of cases) {
    test(`box ${from}, ${outcome}: box ${to} after ${interval} ${name}`, () => {
      const card = cardInBox(from)
      const result = scheduleReview(card, outcome, { testMode }, reviewedAt)

      assert.deepEqual(result, { ...card, box: to, nextReviewAt: reviewedAt + interval * unit })
      assert.notStrictEqual(result, card)
    })
  }

  test(`timeout returns the card to box 1 with a one-unit interval in ${name}`, () => {
    const card = cardInBox(4)
    const result = scheduleReview(card, 'timeout', { testMode }, reviewedAt)

    assert.deepEqual(result, { ...card, box: 1, nextReviewAt: reviewedAt + unit })
  })
}

test('a card is due at and after its next review time', () => {
  const card = { ...cardInBox(1), nextReviewAt: reviewedAt }

  assert.equal(isCardDue(card, reviewedAt - 1), false)
  assert.equal(isCardDue(card, reviewedAt), true)
  assert.equal(isCardDue(card, reviewedAt + 1), true)
})
