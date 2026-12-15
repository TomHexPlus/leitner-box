import type { Flashcard } from './models'

type WrittenQuestion = Pick<Flashcard, 'id' | 'question' | 'answer'>

export interface WrittenAnswer {
  question: WrittenQuestion
  response: string
  correct: boolean
}

export interface WrittenQuiz {
  questions: WrittenQuestion[]
  answers: WrittenAnswer[]
  phase: 'question' | 'feedback' | 'complete'
}

export function createWrittenQuiz(cards: readonly Flashcard[]): WrittenQuiz {
  return {
    questions: cards.map(({ id, question, answer }) => ({ id, question, answer })),
    answers: [],
    phase: cards.length > 0 ? 'question' : 'complete',
  }
}

export function submitWrittenAnswer(quiz: WrittenQuiz, cardId: Flashcard['id'], response: string): WrittenQuiz {
  const question = quiz.questions[quiz.answers.length]
  if (quiz.phase !== 'question' || !question || question.id !== cardId) return quiz

  return {
    ...quiz,
    phase: 'feedback',
    answers: [...quiz.answers, { question, response, correct: response.trim() === question.answer.trim() }],
  }
}

export function advanceWrittenQuiz(quiz: WrittenQuiz, cardId: Flashcard['id']): WrittenQuiz {
  const answer = quiz.answers.at(-1)
  if (quiz.phase !== 'feedback' || answer?.question.id !== cardId) return quiz

  return { ...quiz, phase: quiz.answers.length === quiz.questions.length ? 'complete' : 'question' }
}

export function getWrittenQuizResult(answers: readonly WrittenAnswer[]) {
  const mistakes = answers.filter(({ correct }) => !correct)
  return { correct: answers.length - mistakes.length, incorrect: mistakes.length, mistakes }
}
