import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import StatusNotice from './components/StatusNotice'
import { mergeCardTransfer } from './domain/cardTransfer'
import { createFlashcard, removeFlashcard } from './domain/cards'
import { deleteClozeCard, saveClozeGroup } from './domain/cloze'
import type { ClozeTemplate } from './domain/cloze'
import { removeDeck } from './domain/decks'
import type { AppData, Deck, Flashcard, StudyMode, StudyOutcome } from './domain/models'
import { finishStudySession, startStudySession, timedCardDurationMs } from './domain/study'
import { answerWithStudyHistory, reconcileStudyHistory, redoStudyAnswer, undoStudyAnswer } from './domain/studyHistory'
import type { StudyState } from './domain/studyHistory'
import AllCardsPage from './features/AllCardsPage'
import DeckPage from './features/DeckPage'
import DecksPage from './features/DecksPage'
import SettingsPage from './features/SettingsPage'
import StudyPage from './features/StudyPage'
import WrittenQuizPage from './features/WrittenQuizPage'
import { loadAppData, saveAppData } from './storage/appDataStorage'

const storageMessages = {
  recovered: 'داده‌های ذخیره‌شده ناقص یا نامعتبر بودند. فقط داده‌های معتبر بارگذاری شدند.',
  unavailable: 'ذخیره‌سازی محلی در دسترس نیست. تغییرات ممکن است بعد از بستن صفحه از دست بروند.',
}

type Page = { kind: 'decks' } | { kind: 'deck'; deckId: Deck['id'] }
  | { kind: 'study'; deckId: Deck['id']; mode: StudyMode } | { kind: 'written'; deckId: Deck['id'] }
  | { kind: 'settings' } | { kind: 'cards' }

interface CardDeadline {
  sessionId: string
  cardId: Flashcard['id']
  expiresAt: number
}

export default function App() {
  const [initialSnapshot] = useState(loadAppData)
  const [{ data, result, history }, setAppState] = useState<StudyState>({
    data: initialSnapshot.data, result: null, history: null,
  })
  const [storageStatus, setStorageStatus] = useState(initialSnapshot.status)
  const [page, setPage] = useState<Page>(() => {
    const savedSession = initialSnapshot.data.activeSession
    return savedSession
      ? { kind: 'study', deckId: savedSession.deckId, mode: savedSession.mode }
      : { kind: 'decks' }
  })
  const lastSavedData = useRef(data)
  const lastPage = useRef(page)
  const mainRef = useRef<HTMLElement>(null)
  const cardDeadline = useRef<CardDeadline | null>(null)
  const selectedDeck = 'deckId' in page ? data.decks.find((deck) => deck.id === page.deckId) : undefined
  const activeSession = data.activeSession

  useLayoutEffect(() => {
    // Keep the stored snapshot intact until the user actually changes data.
    if (lastSavedData.current === data) return

    if (saveAppData(data)) {
      lastSavedData.current = data
      setStorageStatus('ready')
    } else {
      setStorageStatus('unavailable')
    }
  }, [data])

  useEffect(() => {
    if (lastPage.current === page) return
    lastPage.current = page
    window.scrollTo(0, 0)
    mainRef.current?.focus({ preventScroll: true })
  }, [page])

  function setData(update: (current: AppData) => AppData) {
    setAppState((current) => {
      const next = update(current.data)
      if (next === current.data) return current

      const history = next.activeSession === current.data.activeSession
        ? current.history
        : reconcileStudyHistory(current.history, next.activeSession)
      return { ...current, data: next, history }
    })
  }

  function saveDeck(name: string, deckId?: Deck['id']) {
    if (deckId === undefined) {
      const deck = { id: crypto.randomUUID(), name }
      setData((current) => ({ ...current, decks: [...current.decks, deck] }))
      return
    }

    setData((current) => ({
      ...current,
      decks: current.decks.map((deck) => (deck.id === deckId ? { ...deck, name } : deck)),
    }))
  }

  function saveCard(
    deckId: Deck['id'],
    text: Pick<Flashcard, 'question' | 'answer'>,
    cardId?: Flashcard['id'],
  ) {
    if (cardId === undefined) {
      const card = createFlashcard({ deckId, ...text })
      setData((current) => ({ ...current, cards: [...current.cards, card] }))
      return
    }

    setData((current) => ({
      ...current,
      cards: current.cards.map((card) => (card.id === cardId ? { ...card, ...text } : card)),
    }))
  }

  function deleteCard(cardId: Flashcard['id']) {
    setData((current) => {
      const card = current.cards.find((item) => item.id === cardId)
      return card?.cloze ? deleteClozeCard(current, card) : removeFlashcard(current, cardId)
    })
  }

  function saveCloze(deckId: Deck['id'], template: ClozeTemplate, groupId: string = crypto.randomUUID()) {
    const newIds = template.blanks.map(() => crypto.randomUUID())
    const now = Date.now()
    setData((current) => saveClozeGroup(current, deckId, groupId, template, newIds, now))
  }

  function openStudy(requestedDeckId: Deck['id'], requestedMode: StudyMode = 'normal') {
    const deckId = activeSession?.deckId ?? requestedDeckId
    const mode = activeSession?.mode ?? requestedMode
    if (!activeSession) {
      const sessionId = crypto.randomUUID()
      const now = Date.now()
      setAppState((current) => ({
        data: startStudySession(current.data, deckId, sessionId, now, mode), result: null, history: null,
      }))
    }
    setPage({ kind: 'study', deckId, mode })
  }

  const getCardDeadline = useCallback((sessionId: string, cardId: Flashcard['id']) => {
    const existing = cardDeadline.current
    if (existing?.sessionId === sessionId && existing.cardId === cardId) return existing.expiresAt

    const expiresAt = performance.now() + timedCardDurationMs
    cardDeadline.current = { sessionId, cardId, expiresAt }
    return expiresAt
  }, [])

  const answerStudyCard = useCallback((sessionId: string, cardId: Flashcard['id'], outcome: StudyOutcome) => {
    const now = Date.now()
    setAppState((current) => answerWithStudyHistory(current, sessionId, cardId, outcome, now))
  }, [])

  function changeStudyHistory(action: 'undo' | 'redo', sessionId: string) {
    const now = Date.now()
    setAppState((current) => action === 'undo'
      ? undoStudyAnswer(current, sessionId)
      : redoStudyAnswer(current, sessionId, now))
  }

  function endStudy(sessionId: string) {
    const now = Date.now()
    setAppState((current) => {
      const finished = finishStudySession(current.data, sessionId, now)
      return finished ? { ...finished, history: null } : current
    })
  }

  return (
    <>
      <a className="skip-link" href="#main-content">رفتن به محتوای اصلی</a>
      <header className="site-header">
        <div className="shell header-content">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true" />
            جعبه لایتنر
          </div>
          <nav className="site-nav" aria-label="صفحه‌های برنامه">
            <button
              className="button button-quiet"
              type="button"
              aria-current={page.kind === 'decks' ? 'page' : 'deckId' in page ? 'location' : undefined}
              onClick={() => setPage({ kind: 'decks' })}
            >
              مجموعه‌ها
            </button>
            <button
              className="button button-quiet"
              type="button"
              aria-current={page.kind === 'cards' ? 'page' : undefined}
              onClick={() => setPage({ kind: 'cards' })}
            >
              همهٔ کارت‌ها
            </button>
            {activeSession && page.kind !== 'study' && (
              <button
                className="button button-quiet"
                type="button"
                onClick={() => openStudy(activeSession.deckId)}
              >
                ادامهٔ جلسه
              </button>
            )}
            <button
              className="button button-quiet"
              type="button"
              aria-current={page.kind === 'settings' ? 'page' : undefined}
              onClick={() => setPage({ kind: 'settings' })}
            >
              تنظیمات
            </button>
          </nav>
        </div>
      </header>
      <main id="main-content" className="shell main-content" ref={mainRef} tabIndex={-1}>
        {storageStatus !== 'ready' && (
          <StatusNotice tone="warning">{storageMessages[storageStatus]}</StatusNotice>
        )}
        {page.kind === 'settings' ? (
          <SettingsPage
            testMode={data.settings.testMode}
            onChangeTestMode={(testMode) => setData((current) => ({
              ...current,
              settings: { ...current.settings, testMode },
            }))}
          />
        ) : page.kind === 'cards' ? (
          <AllCardsPage
            decks={data.decks}
            cards={data.cards}
            onImport={(transfer) => setData((current) => mergeCardTransfer(current, transfer))}
          />
        ) : selectedDeck && page.kind === 'study' ? (
          <StudyPage
            key={selectedDeck.id}
            deck={selectedDeck}
            cards={data.cards.filter((card) => card.deckId === selectedDeck.id)}
            session={activeSession}
            result={result}
            getCardDeadline={getCardDeadline}
            onAnswer={answerStudyCard}
            canUndo={Boolean(history?.past.length)}
            canRedo={Boolean(history?.future.length)}
            onHistory={changeStudyHistory}
            onEnd={endStudy}
            onRetry={() => openStudy(selectedDeck.id, page.mode)}
            onBack={() => setPage({ kind: 'deck', deckId: selectedDeck.id })}
          />
        ) : selectedDeck && page.kind === 'written' ? (
          <WrittenQuizPage
            key={selectedDeck.id}
            deck={selectedDeck}
            cards={data.cards.filter((card) => card.deckId === selectedDeck.id)}
            onBack={() => setPage({ kind: 'deck', deckId: selectedDeck.id })}
          />
        ) : selectedDeck ? (
          <DeckPage
            key={selectedDeck.id}
            deck={selectedDeck}
            cards={data.cards.filter((card) => card.deckId === selectedDeck.id)}
            activeStudyDeckId={activeSession?.deckId}
            onStudy={(mode) => openStudy(selectedDeck.id, mode)}
            onWrittenQuiz={() => setPage({ kind: 'written', deckId: selectedDeck.id })}
            onBack={() => setPage({ kind: 'decks' })}
            onSave={(text, cardId) => saveCard(selectedDeck.id, text, cardId)}
            onSaveCloze={(template, groupId) => saveCloze(selectedDeck.id, template, groupId)}
            onDelete={deleteCard}
          />
        ) : (
          <DecksPage
            decks={data.decks}
            cards={data.cards}
            onOpen={(deckId) => setPage({ kind: 'deck', deckId })}
            onSave={saveDeck}
            onDelete={(deckId) => setData((current) => removeDeck(current, deckId))}
          />
        )}
      </main>
    </>
  )
}
