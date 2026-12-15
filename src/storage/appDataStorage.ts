import { isBox, isRecord, isText, isTimestamp, readCardCatalog } from '../domain/cardCatalog.ts'
import { getReviewedBox } from '../domain/leitner.ts'
import type { AppData, Flashcard, Settings, StudyAnswer, StudySession } from '../domain/models'

const STORAGE_KEY = 'leitner-box:data:v1'

interface LoadResult {
  data: AppData
  status: 'ready' | 'recovered' | 'unavailable'
}

function emptyData(): AppData {
  return { decks: [], cards: [], activeSession: null, settings: { testMode: false } }
}

function isAnswer(value: unknown): value is StudyAnswer {
  return isRecord(value)
    && isText(value.cardId)
    && (value.outcome === 'correct' || value.outcome === 'incorrect' || value.outcome === 'timeout')
    && isBox(value.boxBefore)
    && isBox(value.boxAfter)
}

function readSession(
  value: unknown,
  cards: Map<string, Flashcard>,
): StudySession | null {
  if (!isRecord(value) || !isText(value.id) || !isText(value.deckId)) return null
  const { id, deckId, mode, startedAt } = value
  if ((mode !== 'normal' && mode !== 'timed') || !isTimestamp(startedAt)) return null
  if (!Array.isArray(value.cardIds) || !Array.isArray(value.answers)) return null

  const queue: unknown[] = value.cardIds
  const recordedAnswers: unknown[] = value.answers
  if (recordedAnswers.length >= queue.length) return null

  const cardIds: string[] = []
  const seen = new Set<string>()
  for (const cardId of queue) {
    if (!isText(cardId) || seen.has(cardId) || cards.get(cardId)?.deckId !== deckId) return null
    cardIds.push(cardId)
    seen.add(cardId)
  }

  const answers: StudyAnswer[] = []
  for (const answer of recordedAnswers) {
    if (!isAnswer(answer) || answer.cardId !== cardIds[answers.length]) return null
    if (mode === 'normal' && answer.outcome === 'timeout') return null
    if (answer.boxAfter !== getReviewedBox(answer.boxBefore, answer.outcome)
      || cards.get(answer.cardId)?.box !== answer.boxAfter) return null
    answers.push(answer)
  }

  return { id, deckId, mode, startedAt, cardIds, answers }
}

function readSettings(value: unknown): Settings | null {
  if (!isRecord(value) || typeof value.testMode !== 'boolean') return null
  return { testMode: value.testMode }
}

function readSnapshot(value: unknown): LoadResult {
  if (!isRecord(value)) return { data: emptyData(), status: 'recovered' }

  const { decks, cards, complete } = readCardCatalog(value)
  const activeSession = readSession(value.activeSession, cards)
  const settings = readSettings(value.settings)
  const needsRecovery = !complete
    || (value.activeSession !== null && activeSession === null) || settings === null

  return {
    data: {
      decks: [...decks.values()],
      cards: [...cards.values()],
      activeSession,
      settings: settings ?? { testMode: false },
    },
    status: needsRecovery ? 'recovered' : 'ready',
  }
}

export function loadAppData(): LoadResult {
  let raw: string | null

  try {
    raw = window.localStorage.getItem(STORAGE_KEY)
  } catch {
    return { data: emptyData(), status: 'unavailable' }
  }

  if (raw === null) return { data: emptyData(), status: 'ready' }

  try {
    const value: unknown = JSON.parse(raw)
    return readSnapshot(value)
  } catch {
    return { data: emptyData(), status: 'recovered' }
  }
}

export function saveAppData(data: AppData): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}
