import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import StatusNotice from '../components/StatusNotice'
import { searchCards } from '../domain/cardSearch'
import type { ReviewFilter } from '../domain/cardSearch'
import { parseCardTransfer, serializeCardTransfer } from '../domain/cardTransfer'
import type { CardTransfer } from '../domain/cardTransfer'
import { isCardDue } from '../domain/leitner'
import { getNextReviewAt } from '../domain/study'

interface AllCardsPageProps extends CardTransfer {
  onImport: (transfer: CardTransfer) => void
}

const number = new Intl.NumberFormat('fa-IR')
const reviewFilters: { value: ReviewFilter; label: string }[] = [
  { value: 'all', label: 'همه' },
  { value: 'due', label: 'سررسیدشده' },
  { value: 'upcoming', label: 'سررسیدنشده' },
]

type TransferNotice = { kind: 'success' | 'error'; message: string }

export default function AllCardsPage({ decks, cards, onImport }: AllCardsPageProps) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<ReviewFilter>('all')
  const [now, setNow] = useState(Date.now)
  const [importing, setImporting] = useState(false)
  const [notice, setNotice] = useState<TransferNotice | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const visibleCards = searchCards(cards, query, filter, now)
  const deckNames = new Map(decks.map((deck) => [deck.id, deck.name]))

  useEffect(() => {
    const next = getNextReviewAt(cards.filter((card) => !isCardDue(card, now)))
    if (next === null) return

    // Recompute the filter when a card becomes due, even without user input.
    const delay = Math.min(2_147_483_647, Math.max(0, next - Date.now()))
    const timerId = window.setTimeout(() => setNow(Date.now()), delay)
    return () => window.clearTimeout(timerId)
  }, [cards, now])

  function exportCards() {
    const file = new Blob([serializeCardTransfer({ decks, cards })], { type: 'application/json' })
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = 'leitner-cards.json'
    document.body.append(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function importCards(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return

    setNotice(null)
    setImporting(true)
    try {
      const transfer = parseCardTransfer(await file.text())
      if (!transfer) {
        setNotice({ kind: 'error', message: 'ساختار فایل JSON نامعتبر است. داده‌های فعلی حفظ شدند.' })
        return
      }

      onImport(transfer)
      setNotice({ kind: 'success', message: 'فایل JSON با موفقیت وارد شد.' })
    } catch {
      setNotice({ kind: 'error', message: 'خواندن فایل ممکن نبود. دوباره تلاش کن.' })
    } finally {
      setImporting(false)
    }
  }

  return (
    <>
      <div className="page-heading">
        <h1>همهٔ کارت‌ها</h1>
        <div className="item-actions" aria-busy={importing}>
          <button className="button" type="button" onClick={exportCards}>خروجی JSON</button>
          <button className="button button-primary" type="button" disabled={importing} onClick={() => inputRef.current?.click()}>
            ورود JSON
          </button>
          <input ref={inputRef} type="file" accept=".json,application/json" onChange={importCards} hidden />
        </div>
      </div>

      {importing ? (
        <StatusNotice tone="loading">در حال خواندن فایل JSON…</StatusNotice>
      ) : notice && <StatusNotice tone={notice.kind}>{notice.message}</StatusNotice>}

      <div className="card-filters">
        <label className="field">
          جست‌وجو در سؤال یا پاسخ
          <input type="search" dir="auto" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <fieldset className="review-filters">
          <legend>وضعیت مرور</legend>
          <div className="review-filter-options">
            {reviewFilters.map(({ value, label }) => (
              <label key={value}>
                <input type="radio" name="review-filter" checked={filter === value} onChange={() => setFilter(value)} />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      {cards.length > 0 && (
        <p className="card-result-count" aria-live="polite">
          {number.format(visibleCards.length)} از {number.format(cards.length)} کارت
        </p>
      )}

      {visibleCards.length ? (
        <ul className="item-grid">
          {visibleCards.map((card) => {
            const due = isCardDue(card, now)
            return (
              <li key={card.id} className="item flashcard">
                <article aria-label={`فلش‌کارت ${card.question}`}>
                  <div className="card-catalog-meta">
                    <bdi>{deckNames.get(card.deckId)}</bdi>
                    <span className={due ? 'card-meta' : 'card-meta card-meta-upcoming'}>
                      {due ? 'سررسیدشده' : 'سررسیدنشده'}
                    </span>
                  </div>
                  <dl className="card-text">
                    <div><dt>سؤال</dt><dd dir="auto">{card.question}</dd></div>
                    <div><dt>پاسخ</dt><dd dir="auto">{card.answer}</dd></div>
                  </dl>
                </article>
              </li>
            )
          })}
        </ul>
      ) : (
        <div className="empty-state">
          <h2>{cards.length ? 'کارت مطابق جست‌وجو و فیلتر پیدا نشد' : 'هنوز فلش‌کارتی وجود ندارد'}</h2>
          <p>{cards.length ? 'عبارت جست‌وجو یا وضعیت مرور را تغییر بده.' : 'از صفحهٔ مجموعه‌ها کارت بساز یا یک فایل JSON وارد کن.'}</p>
        </div>
      )}
    </>
  )
}
