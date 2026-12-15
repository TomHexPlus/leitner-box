import assert from 'node:assert/strict'
import test from 'node:test'
import {
  advanceWrittenQuiz,
  createWrittenQuiz,
  getWrittenQuizResult,
  submitWrittenAnswer,
} from '../src/domain/writtenQuiz.ts'

const futureCard = Object.freeze({
  id: 'card-1',
  deckId: 'deck-1',
  question: 'Where?',
  answer: 'New York',
  box: 4,
  nextReviewAt: 1_800_000_000_000,
})

const clozeCard = Object.freeze({
  ...futureCard,
  id: 'card-2',
  question: 'پایتخت ایران […] است.',
  answer: 'تهران',
  cloze: { groupId: 'group-1', source: 'پایتخت ایران [[تهران]] است.', blankIndex: 0 },
})

test('written quiz checks exact text after trimming both answers', () => {
  const cases = [
    [' \tNew York\n', true],
    ['new york', false],
    ['New  York', false],
    ['New\nYork', false],
    ['New York!', false],
    ['', false],
  ]
  for (const [response, correct] of cases) {
    const quiz = createWrittenQuiz([{ ...futureCard, answer: ' New York ' }])
    const submitted = submitWrittenAnswer(quiz, futureCard.id, response)
    assert.equal(submitted.phase, 'feedback')
    assert.deepEqual(submitted.answers, [{ question: quiz.questions[0], response, correct }])
  }
})

test('written quiz accepts one answer per question and advances only after feedback', () => {
  const quiz = createWrittenQuiz([futureCard, clozeCard])
  assert.equal(advanceWrittenQuiz(quiz, futureCard.id), quiz)
  assert.equal(submitWrittenAnswer(quiz, clozeCard.id, 'تهران'), quiz)

  const feedback = submitWrittenAnswer(quiz, futureCard.id, 'New York')
  assert.equal(submitWrittenAnswer(feedback, futureCard.id, 'elsewhere'), feedback)
  assert.equal(advanceWrittenQuiz(feedback, clozeCard.id), feedback)

  const next = advanceWrittenQuiz(feedback, futureCard.id)
  assert.equal(next.phase, 'question')
  assert.equal(advanceWrittenQuiz(next, futureCard.id), next)
  assert.equal(submitWrittenAnswer(next, futureCard.id, 'New York'), next)

  const last = submitWrittenAnswer(next, clozeCard.id, '  شیراز ')
  const complete = advanceWrittenQuiz(last, clozeCard.id)
  assert.equal(complete.phase, 'complete')
  assert.equal(advanceWrittenQuiz(complete, clozeCard.id), complete)
  assert.equal(submitWrittenAnswer(complete, clozeCard.id, 'تهران'), complete)
  assert.deepEqual(getWrittenQuizResult(complete.answers), {
    correct: 1,
    incorrect: 1,
    mistakes: [{
      question: { id: clozeCard.id, question: clozeCard.question, answer: clozeCard.answer },
      response: '  شیراز ',
      correct: false,
    }],
  })
})

test('written quiz snapshots card text in deck order without review state', () => {
  const card = { ...futureCard }
  const quiz = createWrittenQuiz([card, clozeCard])
  card.answer = 'Boston'
  assert.deepEqual(quiz.questions, [futureCard, clozeCard].map(({ id, question, answer }) => ({ id, question, answer })))
  assert.equal(submitWrittenAnswer(quiz, card.id, 'New York').answers[0].correct, true)
  assert.equal(card.box, futureCard.box)
  assert.equal(card.nextReviewAt, futureCard.nextReviewAt)
  assert.deepEqual(quiz.answers, [])
})

test('written quiz handles an empty deck', () => {
  const quiz = createWrittenQuiz([])
  assert.equal(quiz.phase, 'complete')
  assert.equal(submitWrittenAnswer(quiz, futureCard.id, 'New York'), quiz)
  assert.deepEqual(getWrittenQuizResult(quiz.answers), { correct: 0, incorrect: 0, mistakes: [] })
})
