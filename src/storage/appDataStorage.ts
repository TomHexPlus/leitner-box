import { comparableName } from '../domain/decks'
import type { AppData, BoxNumber, Deck, Flashcard, Settings, StudyAnswer, StudySession } from '../domain/models'

const STORAGE_KEY = 'leitner-box:data:v1'

interface LoadResult {
  data: AppData
  status: 'ready' | 'recovered' | 'unavailable'
}

function emptyData(): AppData {
  return { decks: [], cards: [], activeSession: null, settings: { testMode: false } }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function isBox(value: unknown): value is BoxNumber {
  return value === 1 || value === 2 || value === 3 || value === 4 || value === 5
}

function isTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 8_640_000_000_000_000
}

function isDeck(value: unknown): value is Deck {
  return isRecord(value) && isText(value.id) && isText(value.name)
}

function isCard(value: unknown): value is Flashcard {
  return isRecord(value)
    && isText(value.id)
    && isText(value.deckId)
    && isText(value.question)
    && isText(value.answer)
    && isBox(value.box)
    && isTimestamp(value.nextReviewAt)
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

  const storedDecks: unknown[] = Array.isArray(value.decks) ? value.decks : []
  const storedCards: unknown[] = Array.isArray(value.cards) ? value.cards : []
  const decks = new Map<string, Deck>()
  const deckNames = new Set<string>()

  for (const deck of storedDecks) {
    if (!isDeck(deck) || decks.has(deck.id)) continue
    const name = comparableName(deck.name)
    if (!name || deckNames.has(name)) continue
    decks.set(deck.id, deck)
    deckNames.add(name)
  }

  const cards = new Map<string, Flashcard>()
  for (const card of storedCards) {
    if (!isCard(card) || !decks.has(card.deckId) || cards.has(card.id)) continue
    cards.set(card.id, card)
  }

  const activeSession = readSession(value.activeSession, cards)
  const settings = readSettings(value.settings)
  const needsRecovery = !Array.isArray(value.decks) || !Array.isArray(value.cards)
    || decks.size !== storedDecks.length || cards.size !== storedCards.length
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
