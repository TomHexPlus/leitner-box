import { finishStudySession, getCurrentCardId, recordStudyAnswer } from './study.ts'
import type { StudyResult } from './study'
import type { AppData, Flashcard, StudyAnswer, StudyOutcome, StudySession } from './models'

type CardSchedule = Pick<Flashcard, 'box' | 'nextReviewAt'>

interface AnswerChange {
  answer: StudyAnswer
  before: CardSchedule
  after: CardSchedule
}

export interface StudyHistory {
  sessionId: string
  past: AnswerChange[]
  future: AnswerChange[]
}

export interface StudyState {
  data: AppData
  result: StudyResult | null
  history: StudyHistory | null
}

function scheduleOf(card: Flashcard): CardSchedule {
  return { box: card.box, nextReviewAt: card.nextReviewAt }
}

function withSchedule(data: AppData, session: StudySession, cardId: string, schedule: CardSchedule): AppData {
  return {
    ...data,
    activeSession: session,
    cards: data.cards.map((card) => card.id === cardId ? { ...card, ...schedule } : card),
  }
}

export function reconcileStudyHistory(history: StudyHistory | null, session: StudySession | null): StudyHistory | null {
  if (!history || session?.mode !== 'normal' || session.id !== history.sessionId) return null
  const queue = new Set(session.cardIds)
  return {
    ...history,
    past: history.past.filter(({ answer }) => queue.has(answer.cardId)),
    future: history.future.filter(({ answer }) => queue.has(answer.cardId)),
  }
}

export function answerWithStudyHistory(
  state: StudyState,
  sessionId: string,
  cardId: string,
  outcome: StudyOutcome,
  now: number,
): StudyState {
  const update = recordStudyAnswer(state.data, sessionId, cardId, outcome, now)
  if (!update) return state

  const session = update.data.activeSession
  if (session?.mode !== 'normal') return { ...update, history: null }

  const answer = session.answers.at(-1)
  const before = state.data.cards.find((card) => card.id === cardId)
  const after = update.data.cards.find((card) => card.id === cardId)
  if (!answer || !before || !after) return { ...update, history: null }

  const previous = state.history?.sessionId === sessionId ? state.history.past : []
  const change = { answer, before: scheduleOf(before), after: scheduleOf(after) }
  return { ...update, history: { sessionId, past: [...previous, change], future: [] } }
}

export function undoStudyAnswer(state: StudyState, sessionId: string): StudyState {
  const { data, history } = state
  const session = data.activeSession
  if (session?.mode !== 'normal' || session.id !== sessionId || history?.sessionId !== sessionId) return state

  const change = history.past.at(-1)
  if (!change || session.answers.at(-1) !== change.answer) return state

  return {
    data: withSchedule(data, { ...session, answers: session.answers.slice(0, -1) }, change.answer.cardId, change.before),
    result: null,
    history: { sessionId, past: history.past.slice(0, -1), future: [...history.future, change] },
  }
}

export function redoStudyAnswer(state: StudyState, sessionId: string, now: number): StudyState {
  const { data, history } = state
  const session = data.activeSession
  if (session?.mode !== 'normal' || session.id !== sessionId || history?.sessionId !== sessionId) return state

  const change = history.future.at(-1)
  if (!change || getCurrentCardId(session) !== change.answer.cardId) return state

  const updatedSession = { ...session, answers: [...session.answers, change.answer] }
  const updatedData = withSchedule(data, updatedSession, change.answer.cardId, change.after)
  if (getCurrentCardId(updatedSession) === undefined) {
    const finished = finishStudySession(updatedData, sessionId, now)
    return finished ? { ...finished, history: null } : state
  }

  return {
    data: updatedData,
    result: null,
    history: { sessionId, past: [...history.past, change], future: history.future.slice(0, -1) },
  }
}
