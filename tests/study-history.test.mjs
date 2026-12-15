import assert from 'node:assert/strict'
import test from 'node:test'
import { removeFlashcard } from '../src/domain/cards.ts'
import { startStudySession } from '../src/domain/study.ts'
import { answerWithStudyHistory, reconcileStudyHistory, redoStudyAnswer, undoStudyAnswer } from '../src/domain/studyHistory.ts'

const now = 1_800_000_000_000
const minute = 60_000

function begin(mode = 'normal') {
  const data = {
    decks: [{ id: 'd', name: 'Study' }],
    cards: [
      { id: 'a', deckId: 'd', question: 'A', answer: 'First', box: 3, nextReviewAt: now - 20 },
      { id: 'b', deckId: 'd', question: 'B', answer: 'Second', box: 1, nextReviewAt: now - 10 },
      { id: 'c', deckId: 'd', question: 'C', answer: 'Third', box: 2, nextReviewAt: now },
    ],
    settings: { testMode: true },
    activeSession: null,
  }
  return { data: startStudySession(data, 'd', 'session', now, mode), result: null, history: null }
}

function answer(state, cardId, outcome, time = now) {
  return answerWithStudyHistory(state, 'session', cardId, outcome, time)
}

function undo(state) {
  return undoStudyAnswer(state, 'session')
}

function redo(state, time = now + 50_000) {
  return redoStudyAnswer(state, 'session', time)
}

test('Undo restores card schedule and answer counts, and Redo reapplies the original deadline', () => {
  const start = begin()
  const answered = answer(start, 'a', 'correct', now + 2000)
  assert.equal(answered.data.cards[0].nextReviewAt, now + 2000 + 8 * minute)
  assert.deepEqual(answered.data.activeSession.answers.map((item) => item.outcome), ['correct'])

  const undone = undo(answered)
  assert.deepEqual(undone.data, start.data)
  assert.strictEqual(undone.data.cards[1], start.data.cards[1])
  assert.equal(undone.history.past.length, 0)
  assert.equal(undone.history.future.length, 1)

  const changedSettings = { ...undone, data: { ...undone.data, settings: { testMode: false } } }
  const replayed = redo(changedSettings)
  assert.deepEqual(replayed.data, { ...answered.data, settings: { testMode: false } })
  assert.equal(replayed.history.future.length, 0)
})

test('several answers undo and redo in order, and a new answer discards the old redo branch', () => {
  const start = begin()
  const first = answer(start, 'a', 'correct')
  const second = answer(first, 'b', 'incorrect')
  const bothUndone = undo(undo(second))
  assert.deepEqual(bothUndone.data, start.data)
  assert.deepEqual(redo(redo(bothUndone)).data, second.data)

  const alternate = answer(bothUndone, 'a', 'incorrect', now + 1200)
  assert.equal(alternate.history.future.length, 0)
  assert.equal(alternate.data.cards[0].box, 1)
  assert.deepEqual(alternate.data.activeSession.answers.map((item) => item.outcome), ['incorrect'])
  assert.strictEqual(redo(alternate), alternate)
})

test('timed sessions, wrong session IDs, and a freshly reloaded state cannot use history', () => {
  const timed = answer(begin('timed'), 'a', 'timeout')
  assert.equal(timed.history, null)
  assert.strictEqual(undo(timed), timed)
  assert.strictEqual(redo(timed), timed)

  const done = answer(begin(), 'a', 'correct')
  assert.strictEqual(undoStudyAnswer(done, 'old-session'), done)
  const reloaded = { ...done, data: JSON.parse(JSON.stringify(done.data)), history: null }
  assert.strictEqual(undo(reloaded), reloaded)
  assert.strictEqual(redo(reloaded), reloaded)
  assert.deepEqual(answer(reloaded, 'b', 'incorrect').history.past.map(({ answer }) => answer.cardId), ['b'])
})

test('the final answer clears history and finishes the session', () => {
  const first = answer(begin(), 'a', 'correct')
  const second = answer(first, 'b', 'incorrect')
  const done = answer(second, 'c', 'correct')
  assert.equal(done.history, null)
  assert.equal(done.data.activeSession, null)
  assert.equal(done.result.correct, 2)
  assert.strictEqual(undo(done), done)
})

test('deleting cards prunes old history and redo can complete a shortened queue', () => {
  const first = answer(begin(), 'a', 'correct')
  const second = answer(first, 'b', 'incorrect')
  const undone = undo(second)
  const data = removeFlashcard(removeFlashcard(undone.data, 'a'), 'c')
  const history = reconcileStudyHistory(undone.history, data.activeSession)

  assert.equal(history.past.length, 0)
  assert.equal(history.future.length, 1)
  assert.deepEqual(data.activeSession.cardIds, ['b'])
  const done = redo({ ...undone, data, history })
  assert.equal(done.history, null)
  assert.equal(done.data.activeSession, null)
  assert.equal(done.result.totalCards, 1)
  assert.equal(done.result.incorrect, 1)
  assert.deepEqual(done.data.cards, [second.data.cards[1]])
})

test('returning a schedule does not overwrite card text edited during the session', () => {
  const answered = answer(begin(), 'a', 'correct')
  const edited = { ...answered.data.cards[0], question: 'Updated question' }
  const next = undo({ ...answered, data: { ...answered.data, cards: [edited, ...answered.data.cards.slice(1)] } })
  assert.equal(next.data.cards[0].question, edited.question)
  assert.equal(next.data.cards[0].box, 3)
  assert.equal(next.data.cards[0].nextReviewAt, now - 20)
})
