import { useEffect, useRef, useState } from 'react'
import { createFlashcard } from './domain/cards'
import { removeDeck } from './domain/decks'
import type { AppData, Deck, Flashcard } from './domain/models'
import DeckPage from './features/DeckPage'
import DecksPage from './features/DecksPage'

const initialData: AppData = {
  decks: [],
  cards: [],
  activeSession: null,
  settings: { testMode: false },
}

export default function App() {
  const [data, setData] = useState(initialData)
  const [selectedDeckId, setSelectedDeckId] = useState<Deck['id'] | null>(null)
  const mainRef = useRef<HTMLElement>(null)
  const selectedDeck = data.decks.find((deck) => deck.id === selectedDeckId)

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
    setData((current) => ({
      ...current,
      cards: current.cards.filter((card) => card.id !== cardId),
    }))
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
