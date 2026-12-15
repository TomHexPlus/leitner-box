export type BoxNumber = 1 | 2 | 3 | 4 | 5

export interface Deck {
  id: string
  name: string
}

export interface ClozeReference {
  groupId: string
  source: string
  blankIndex: number
}

export interface Flashcard {
  id: string
  deckId: Deck['id']
  question: string
  answer: string
  box: BoxNumber
  nextReviewAt: number // Unix time in milliseconds.
  cloze?: ClozeReference
}

export type StudyMode = 'normal' | 'timed'
export type StudyOutcome = 'correct' | 'incorrect' | 'timeout'

export interface StudyAnswer {
  cardId: Flashcard['id']
  outcome: StudyOutcome
  boxBefore: BoxNumber
  boxAfter: BoxNumber
}

export interface StudySession {
  id: string
  deckId: Deck['id']
  mode: StudyMode
  startedAt: number // Unix time in milliseconds.
  cardIds: Flashcard['id'][] // Ordered review queue.
  answers: StudyAnswer[]
}

export interface Settings {
  testMode: boolean
}

export interface AppData {
  decks: Deck[]
  cards: Flashcard[]
  activeSession: StudySession | null
  settings: Settings
}
