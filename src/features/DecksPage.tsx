import { useId, useState } from 'react'
import type { SubmitEvent } from 'react'
import { ConfirmDelete, Modal } from '../components/Modal'
import { getDeckCardCounts, getDeckNameError } from '../domain/decks'
import type { Deck, Flashcard } from '../domain/models'
import { useReviewClock } from './useReviewClock'

interface DecksPageProps {
  decks: Deck[]
  cards: Flashcard[]
  onOpen: (id: Deck['id']) => void
  onSave: (name: string, id?: Deck['id']) => void
  onDelete: (id: Deck['id']) => void
}

type DeckDialog = { kind: 'create' } | { kind: 'edit' | 'delete'; deck: Deck }

const numberFormat = new Intl.NumberFormat('fa-IR')

export default function DecksPage({ decks, cards, onOpen, onSave, onDelete }: DecksPageProps) {
  const [dialog, setDialog] = useState<DeckDialog | null>(null)
  const now = useReviewClock(cards)
  const counts = getDeckCardCounts(cards, now)
  const closeDialog = () => setDialog(null)

  return (
    <>
      <div className="page-heading">
        <h1>مجموعه‌ها</h1>
        <button className="button button-primary" onClick={() => setDialog({ kind: 'create' })}>
          ساخت مجموعه
        </button>
      </div>

      {decks.length === 0 ? (
        <div className="empty-state">
          <h2>هنوز مجموعه‌ای نداری</h2>
          <p>با ساخت یک مجموعه می‌توانی فلش‌کارت‌هایش را اضافه کنی.</p>
        </div>
      ) : (
        <ul className="item-grid">
          {decks.map((deck) => {
            const count = counts.get(deck.id)

            return (
              <li key={deck.id} className="item">
                <article>
                  <h2 className="item-title"><bdi>{deck.name}</bdi></h2>
                  <dl className="deck-stats">
                    <div>
                      <dt>کل کارت‌ها</dt>
                      <dd>{numberFormat.format(count?.total ?? 0)}</dd>
                    </div>
                    <div>
                      <dt>آمادهٔ مرور</dt>
                      <dd>{numberFormat.format(count?.due ?? 0)}</dd>
                    </div>
                  </dl>
                  <div className="item-actions">
                    <button
                      className="button button-accent"
                      onClick={() => onOpen(deck.id)}
                      aria-label={`باز کردن مجموعهٔ ${deck.name}`}
                    >
                      مشاهدهٔ کارت‌ها
                    </button>
                    <button
                      className="button button-quiet"
                      onClick={() => setDialog({ kind: 'edit', deck })}
                      aria-label={`ویرایش مجموعهٔ ${deck.name}`}
                    >
                      ویرایش
                    </button>
                    <button
                      className="button button-quiet button-remove"
                      onClick={() => setDialog({ kind: 'delete', deck })}
                      aria-label={`حذف مجموعهٔ ${deck.name}`}
                    >
                      حذف
                    </button>
                  </div>
                </article>
              </li>
            )
          })}
        </ul>
      )}

      {dialog?.kind === 'delete' && (
        <ConfirmDelete
          title="حذف مجموعه"
          onDismiss={closeDialog}
          onConfirm={() => {
            onDelete(dialog.deck.id)
            closeDialog()
          }}
        >
          مجموعهٔ «<bdi>{dialog.deck.name}</bdi>»، کارت‌هایش و جلسهٔ نیمه‌تمام آن در صورت وجود حذف می‌شوند.
        </ConfirmDelete>
      )}

      {dialog && dialog.kind !== 'delete' && (
        <DeckForm
          decks={decks}
          deck={dialog.kind === 'edit' ? dialog.deck : undefined}
          onSave={(name, id) => {
            onSave(name, id)
            closeDialog()
          }}
          onDismiss={closeDialog}
        />
      )}
    </>
  )
}

interface DeckFormProps {
  decks: Deck[]
  deck?: Deck
  onSave: DecksPageProps['onSave']
  onDismiss: () => void
}

function DeckForm({ decks, deck, onSave, onDismiss }: DeckFormProps) {
  const [name, setName] = useState(deck?.name ?? '')
  const [submitted, setSubmitted] = useState(false)
  const inputId = useId()
  const validationError = getDeckNameError(name, decks, deck?.id)
  const error = submitted ? validationError : ''

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitted(true)
    if (!validationError) onSave(name.trim(), deck?.id)
  }

  return (
    <Modal title={deck ? 'ویرایش مجموعه' : 'ساخت مجموعه'} onDismiss={onDismiss}>
      <form className="form" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor={inputId}>نام مجموعه</label>
          <input
            id={inputId}
            dir="auto"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${inputId}-error` : undefined}
          />
          {error && <p className="field-error" id={`${inputId}-error`} role="alert">{error}</p>}
        </div>
        <div className="modal-actions">
          <button className="button button-primary" type="submit">{deck ? 'ذخیرهٔ تغییرات' : 'ساخت مجموعه'}</button>
          <button className="button" type="button" onClick={onDismiss}>انصراف</button>
        </div>
      </form>
    </Modal>
  )
}
