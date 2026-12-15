import assert from 'node:assert/strict'
import test from 'node:test'
import { finishStudySession, getCurrentCardId, getNextReviewAt, recordStudyAnswer, startStudySession } from '../src/domain/study.ts'

const now = 1_800_000_000_000
const minute = 60_000

function card(id, nextReviewAt, box = 1, deckId = 'deck-a') {
  return { id, deckId, question: `Question ${id}`, answer: `Answer ${id}`, nextReviewAt, box }
}

function fixture() {
  return {
    decks: [{ id: 'deck-a', name: 'A' }, { id: 'deck-b', name: 'B' }],
    cards: [card('latest', now), card('future', now + minute), card('earliest', now - minute, 2), card('other', now - 2 * minute, 1, 'deck-b')],
    activeSession: null,
    settings: { testMode: true },
  }
}

test('a session selects due cards from one deck in order of oldest review time', () => {
  const data = fixture()
  const started = startStudySession(data, 'deck-a', 'session', now)

  assert.deepEqual(started.activeSession, {
    id: 'session', deckId: 'deck-a', mode: 'normal', startedAt: now,
    cardIds: ['earliest', 'latest'], answers: [],
  })
  assert.equal(getCurrentCardId(started.activeSession), 'earliest')
  assert.equal(data.activeSession, null)
  assert.strictEqual(started.cards, data.cards)
})

test('starting is a no-op for a missing deck, a deck without due cards, or an active session', () => {
  const data = fixture()
  assert.strictEqual(startStudySession(data, 'missing', 'none', now), data)

  const future = { ...data, cards: [data.cards[1]] }
  assert.strictEqual(startStudySession(future, 'deck-a', 'none', now), future)
  assert.equal(getNextReviewAt(future.cards), now + minute)
  assert.equal(getNextReviewAt([]), null)

  const started = startStudySession(data, 'deck-a', 'session', now)
  assert.strictEqual(startStudySession(started, 'deck-b', 'second', now), started)
})

test('recording an answer updates only the current card and rejects stale actions', () => {
  const started = startStudySession(fixture(), 'deck-a', 'session', now)
  assert.equal(recordStudyAnswer(started, 'old-session', 'earliest', 'correct', now), null)
  assert.equal(recordStudyAnswer(started, 'session', 'latest', 'correct', now), null)

  const time = now + 5_000
  const first = recordStudyAnswer(started, 'session', 'earliest', 'correct', time)
  assert.equal(first.result, null)
  assert.deepEqual(first.data.activeSession.answers, [
    { cardId: 'earliest', outcome: 'correct', boxBefore: 2, boxAfter: 3 },
  ])
  assert.equal(getCurrentCardId(first.data.activeSession), 'latest')
  assert.deepEqual(first.data.cards[2], card('earliest', time + 4 * minute, 3))
  assert.strictEqual(first.data.cards[0], started.cards[0])
  assert.strictEqual(first.data.cards[1], started.cards[1])
  assert.strictEqual(first.data.cards[3], started.cards[3])
  assert.equal(recordStudyAnswer(first.data, 'session', 'earliest', 'correct', time), null)
})

test('the final answer clears the active session and returns the full result', () => {
  const started = startStudySession(fixture(), 'deck-a', 'session', now)
  const first = recordStudyAnswer(started, 'session', 'earliest', 'correct', now + 1000)
  const finished = recordStudyAnswer(first.data, 'session', 'latest', 'incorrect', now + 6500)

  assert.equal(finished.data.activeSession, null)
  assert.deepEqual(finished.data.cards[0], card('latest', now + 6500 + minute))
  assert.deepEqual(finished.result, {
    mode: 'normal', totalCards: 2, correct: 1, incorrect: 1, timedOut: 0,
    accuracy: 50, changedBoxes: 1, durationMs: 6500, endedEarly: false,
  })
  assert.equal(recordStudyAnswer(finished.data, 'session', 'latest', 'incorrect', now + 6500), null)
})

test('ending early leaves unanswered cards intact and computes accuracy from answered cards', () => {
  const data = fixture()
  data.cards[2].box = 5
  const started = startStudySession(data, 'deck-a', 'session', now)
  const first = recordStudyAnswer(started, 'session', 'earliest', 'correct', now + 1000)
  assert.equal(finishStudySession(first.data, 'wrong-id', now + 2000), null)
  const ended = finishStudySession(first.data, 'session', now + 2500)

  assert.equal(ended.data.activeSession, null)
  assert.strictEqual(ended.data.cards, first.data.cards)
  assert.strictEqual(ended.data.cards[0], data.cards[0])
  assert.deepEqual(ended.result, {
    mode: 'normal', totalCards: 2, correct: 1, incorrect: 0, timedOut: 0,
    accuracy: 100, changedBoxes: 0, durationMs: 2500, endedEarly: true,
  })
})

test('a session can end before any response without a division by zero', () => {
  const started = startStudySession(fixture(), 'deck-a', 'session', now)
  const ended = finishStudySession(started, 'session', now + 1)

  assert.equal(ended.result.correct, 0)
  assert.equal(ended.result.accuracy, 0)
  assert.equal(ended.result.endedEarly, true)
  assert.strictEqual(ended.data.cards, started.cards)
})

test('a timed session saves its mode and counts an expired card as incorrect and timed out', () => {
  const started = startStudySession(fixture(), 'deck-a', 'timed-session', now, 'timed')
  assert.equal(started.activeSession.mode, 'timed')
  assert.strictEqual(startStudySession(started, 'deck-b', 'other-session', now, 'normal'), started)

  const expiry = now + 15_000
  const expired = recordStudyAnswer(started, 'timed-session', 'earliest', 'timeout', expiry)
  assert.deepEqual(expired.data.activeSession.answers, [
    { cardId: 'earliest', outcome: 'timeout', boxBefore: 2, boxAfter: 1 },
  ])
  assert.deepEqual(expired.data.cards[2], card('earliest', expiry + minute, 1))
  assert.equal(recordStudyAnswer(expired.data, 'timed-session', 'earliest', 'correct', expiry), null)

  const finished = recordStudyAnswer(expired.data, 'timed-session', 'latest', 'incorrect', expiry + 1000)
  assert.deepEqual(finished.result, {
    mode: 'timed', totalCards: 2, correct: 0, incorrect: 2, timedOut: 1,
    accuracy: 0, changedBoxes: 1, durationMs: 16_000, endedEarly: false,
  })
})

test('a normal session ignores a timeout action', () => {
  const started = startStudySession(fixture(), 'deck-a', 'session', now)
  assert.equal(recordStudyAnswer(started, 'session', 'earliest', 'timeout', now + 15_000), null)
  assert.deepEqual(started.activeSession.answers, [])
})
