import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createFlashcard, removeFlashcard } from './domain/cards'
import { removeDeck } from './domain/decks'
import type { Deck, Flashcard } from './domain/models'
import DeckPage from './features/DeckPage'
import DecksPage from './features/DecksPage'
import { loadAppData, saveAppData } from './storage/appDataStorage'

const storageMessages = {
  recovered: 'داده‌های ذخیره‌شده ناقص یا نامعتبر بودند. فقط داده‌های معتبر بارگذاری شدند.',
  unavailable: 'ذخیره‌سازی محلی در دسترس نیست. تغییرات ممکن است بعد از بستن صفحه از دست بروند.',
}

export default function App() {
  const [initialSnapshot] = useState(loadAppData)
  const [data, setData] = useState(initialSnapshot.data)
  const [storageStatus, setStorageStatus] = useState(initialSnapshot.status)
  const [selectedDeckId, setSelectedDeckId] = useState<Deck['id'] | null>(null)
  const lastSavedData = useRef(data)
  const mainRef = useRef<HTMLElement>(null)
  const selectedDeck = data.decks.find((deck) => deck.id === selectedDeckId)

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
    mainRef.current?.focus()
  }, [selectedDeckId])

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
    setData((current) => removeFlashcard(current, cardId))
  }

  return (
    <>
      <header className="site-header">
        <div className="shell brand">
          <span className="brand-mark" aria-hidden="true" />
          جعبه لایتنر
        </div>
      </header>
      <main className="shell main-content" ref={mainRef} tabIndex={-1}>
        {storageStatus !== 'ready' && (
          <p className="storage-notice" role="status">{storageMessages[storageStatus]}</p>
        )}
        {selectedDeck ? (
          <DeckPage
            key={selectedDeck.id}
            deck={selectedDeck}
            cards={data.cards.filter((card) => card.deckId === selectedDeck.id)}
            onBack={() => setSelectedDeckId(null)}
            onSave={(text, cardId) => saveCard(selectedDeck.id, text, cardId)}
            onDelete={deleteCard}
          />
        ) : (
          <DecksPage
            decks={data.decks}
            cards={data.cards}
            onOpen={setSelectedDeckId}
            onSave={saveDeck}
            onDelete={(deckId) => setData((current) => removeDeck(current, deckId))}
          />
        )}
      </main>
    </>
  )
}
