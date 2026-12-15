import assert from 'node:assert/strict'
import test from 'node:test'
import { loadAppData } from '../src/storage/appDataStorage.ts'

const key = 'leitner-box:data:v1'
const deckId = 'deck'
const startedAt = 1_800_000_000_000
const data = {
  decks: [{ id: deckId, name: 'جغرافیا' }],
  cards: [
    { id: 'answered', deckId, question: 'ایران؟', answer: 'تهران', box: 3, nextReviewAt: startedAt + 240_000 },
    { id: 'pending', deckId, question: 'ژاپن؟', answer: 'توکیو', box: 1, nextReviewAt: startedAt },
  ],
  activeSession: {
    id: 'study', deckId, mode: 'normal', startedAt, cardIds: ['answered', 'pending'],
    answers: [{ cardId: 'answered', outcome: 'correct', boxBefore: 2, boxAfter: 3 }],
  },
  settings: { testMode: true },
}

function read(snapshot) {
  globalThis.window = {
    localStorage: {
      getItem(storageKey) {
        assert.equal(storageKey, key)
        return JSON.stringify(snapshot)
      },
    },
  }
  try {
    return loadAppData()
  } finally {
    delete globalThis.window
  }
}

test('storage restores a valid session with the existing card schedule', () => {
  assert.deepEqual(read(data), { data, status: 'ready' })
  const timed = {
    ...data,
    cards: [{ ...data.cards[0], box: 1 }, data.cards[1]],
    activeSession: {
      ...data.activeSession,
      mode: 'timed',
      answers: [{ cardId: 'answered', outcome: 'timeout', boxBefore: 2, boxAfter: 1 }],
    },
  }
  assert.deepEqual(read(timed), { data: timed, status: 'ready' })
})

test('storage recovers valid data when saved session answers are inconsistent', () => {
  const invalidAnswers = [
    { cardId: 'answered', outcome: 'timeout', boxBefore: 3, boxAfter: 1 },
    { cardId: 'answered', outcome: 'correct', boxBefore: 1, boxAfter: 3 },
    { cardId: 'answered', outcome: 'correct', boxBefore: 3, boxAfter: 4 },
  ]

  for (const answer of invalidAnswers) {
    const cards = answer.outcome === 'timeout' ? [{ ...data.cards[0], box: 1 }, data.cards[1]] : data.cards
    const snapshot = { ...data, cards, activeSession: { ...data.activeSession, answers: [answer] } }
    assert.deepEqual(read(snapshot), {
      data: { ...data, cards, activeSession: null },
      status: 'recovered',
    })
  }
})
