import { useCallback, useEffect, useRef, useState } from 'react'
import { Modal } from '../components/Modal'
import { getClozePrompt, parseClozeTemplate } from '../domain/cloze'
import type { Deck, Flashcard, StudyOutcome, StudySession } from '../domain/models'
import { getCurrentCardId, getNextReviewAt, getStudyCounts } from '../domain/study'
import type { StudyResult } from '../domain/study'
import { useStudyCardTimer } from './useStudyCardTimer'

interface StudyPageProps {
  deck: Deck
  cards: Flashcard[]
  session: StudySession | null
  result: StudyResult | null
  getCardDeadline: (sessionId: string, cardId: Flashcard['id']) => number
  onAnswer: (sessionId: string, cardId: Flashcard['id'], outcome: StudyOutcome) => void
  canUndo: boolean
  canRedo: boolean
  onHistory: (action: 'undo' | 'redo', sessionId: string) => void
  onEnd: (sessionId: string) => void
  onRetry: () => void
  onBack: () => void
}

const number = new Intl.NumberFormat('fa-IR')
const percent = new Intl.NumberFormat('fa-IR', { style: 'percent' })
const dateTime = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' })

function studyDuration(durationMs: number) {
  const seconds = Math.floor(durationMs / 1000)
  const minutes = Math.floor(seconds / 60)
  const remainder = number.format(seconds % 60)
  return minutes ? `${number.format(minutes)} دقیقه و ${remainder} ثانیه` : `${remainder} ثانیه`
}

export default function StudyPage({
  deck, cards, session, result, getCardDeadline, onAnswer, canUndo, canRedo, onHistory, onEnd, onRetry, onBack,
}: StudyPageProps) {
  const [confirmEndCardId, setConfirmEndCardId] = useState<Flashcard['id'] | null>(null)
  const currentCardId = session ? getCurrentCardId(session) : undefined
  const currentCard = cards.find((card) => card.id === currentCardId)

  return (
    <div className="study-frame">
      <button className="button button-quiet back-button" onClick={onBack}>
        بازگشت به مجموعه
      </button>
      <div className="page-heading">
        <div>
          <h1>جلسهٔ مطالعه</h1>
          <p className="study-deck"><bdi>{deck.name}</bdi></p>
        </div>
        {session && currentCard && (
          <button className="button button-remove" onClick={() => setConfirmEndCardId(currentCard.id)}>
            پایان جلسه
          </button>
        )}
      </div>

      {result ? (
        <ResultPanel result={result} />
      ) : session && currentCard ? (
        <>
          <StudyProgress session={session} />
          <StudyCard
            key={`${session.id}:${currentCard.id}`}
            card={currentCard}
            sessionId={session.id}
            timed={session.mode === 'timed'}
            getCardDeadline={getCardDeadline}
            onAnswer={onAnswer}
          />
          {session.mode === 'normal' && (
            <div className="study-history-actions" role="group" aria-label="تاریخچهٔ پاسخ‌ها">
              <button className="button" type="button" disabled={!canUndo} onClick={() => onHistory('undo', session.id)}>
                بازگرداندن پاسخ <bdi>(Undo)</bdi>
              </button>
              <button className="button" type="button" disabled={!canRedo} onClick={() => onHistory('redo', session.id)}>
                اعمال دوباره <bdi>(Redo)</bdi>
              </button>
            </div>
          )}
        </>
      ) : (
        <NoCardsDue cards={cards} onRetry={onRetry} />
      )}

      {session && currentCard && confirmEndCardId === currentCard.id && (
        <Modal title="پایان جلسهٔ مطالعه" onDismiss={() => setConfirmEndCardId(null)}>
          <p className="modal-message">پاسخ‌های ثبت‌شده حفظ می‌شوند. کارت‌های بی‌پاسخ برای مرور بعدی می‌مانند.</p>
          <div className="modal-actions">
            <button className="button" onClick={() => setConfirmEndCardId(null)}>ادامهٔ مطالعه</button>
            <button className="button button-danger" onClick={() => {
              setConfirmEndCardId(null)
              onEnd(session.id)
            }}>
              پایان و نمایش نتیجه
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}

function StudyProgress({ session }: { session: StudySession }) {
  const { correct, incorrect } = getStudyCounts(session.answers)
  const current = session.answers.length + 1
  const total = session.cardIds.length

  return (
    <div className="study-progress">
      <div className="study-progress-label">
        <strong>کارت {number.format(current)} از {number.format(total)}</strong>
        <span aria-live="polite">درست {number.format(correct)} · غلط {number.format(incorrect)}</span>
      </div>
      <progress aria-label="کارت‌های پاسخ‌داده‌شده" value={session.answers.length} max={total} />
    </div>
  )
}

interface StudyCardProps {
  card: Flashcard
  sessionId: string
  timed: boolean
  getCardDeadline: StudyPageProps['getCardDeadline']
  onAnswer: StudyPageProps['onAnswer']
}

function StudyCard({ card, sessionId, timed, getCardDeadline, onAnswer }: StudyCardProps) {
  const [revealed, setRevealed] = useState(false)
  const focusRef = useRef<HTMLParagraphElement>(null)
  const getDeadline = useCallback(() => getCardDeadline(sessionId, card.id), [getCardDeadline, sessionId, card.id])
  const recordAnswer = useCallback((outcome: StudyOutcome) => {
    onAnswer(sessionId, card.id, outcome)
  }, [onAnswer, sessionId, card.id])
  const { secondsLeft, submitAnswer } = useStudyCardTimer(timed ? getDeadline : null, recordAnswer)
  const template = card.cloze ? parseClozeTemplate(card.cloze.source) : null
  const cloze = template && card.cloze ? getClozePrompt(template, card.cloze.blankIndex) : null

  useEffect(() => {
    focusRef.current?.focus()
  }, [revealed])

  return (
    <article className="study-card review-card" aria-label="کارت مطالعه">
      {timed && <StudyCountdown secondsLeft={secondsLeft} />}
      <div>
        <h2>{revealed && cloze ? 'پاسخ' : 'سؤال'}</h2>
        <p className="study-card-text" dir="auto" ref={!revealed || cloze ? focusRef : null} tabIndex={-1}>
          {revealed && cloze ? <>{cloze.before}<mark className="cloze-answer">{cloze.answer}</mark>{cloze.after}</> : card.question}
        </p>
      </div>
      {revealed && !cloze && (
        <div className="study-answer">
          <h2>پاسخ</h2>
          <p className="study-card-text" dir="auto" ref={focusRef} tabIndex={-1}>{card.answer}</p>
        </div>
      )}
      <div className="study-card-actions">
        {revealed ? (
          <>
            <button className="button button-primary" onClick={() => submitAnswer('correct')}>بلد بودم</button>
            <button className="button" onClick={() => submitAnswer('incorrect')}>بلد نبودم</button>
          </>
        ) : (
          <button className="button button-primary" onClick={() => setRevealed(true)}>نمایش پاسخ</button>
        )}
      </div>
    </article>
  )
}

function StudyCountdown({ secondsLeft }: { secondsLeft: number }) {
  const warning = secondsLeft <= 5

  return (
    <div className={`study-countdown${warning ? ' study-countdown-warning' : ''}`}>
      <div role="timer" aria-label="زمان باقی‌مانده">
        <strong>{number.format(secondsLeft)} ثانیه</strong>
      </div>
      {warning && <span role="status">۵ ثانیهٔ پایانی</span>}
    </div>
  )
}

function NoCardsDue({ cards, onRetry }: { cards: Flashcard[]; onRetry: () => void }) {
  const nextReviewAt = getNextReviewAt(cards)

  return (
    <div className="empty-state">
      <h2>کارتی برای مرور آماده نیست</h2>
      {nextReviewAt === null ? (
        <p>با ساخت فلش‌کارت در این مجموعه می‌توانی مطالعه را شروع کنی.</p>
      ) : (
        <>
          <p>نزدیک‌ترین مرور در <time dateTime={new Date(nextReviewAt).toISOString()}>{dateTime.format(nextReviewAt)}</time> است.</p>
          <button className="button study-retry" onClick={onRetry}>بررسی دوباره</button>
        </>
      )}
    </div>
  )
}

function ResultPanel({ result }: { result: StudyResult }) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const metrics = [
    ['پاسخ درست', number.format(result.correct)],
    ['پاسخ غلط', number.format(result.incorrect)],
    ['درصد موفقیت', percent.format(result.accuracy / 100)],
    ['مدت جلسه', studyDuration(result.durationMs)],
    ['کارت‌های با تغییر جعبه', number.format(result.changedBoxes)],
  ]
  if (result.mode === 'timed') metrics.push(['کارت‌های با اتمام زمان', number.format(result.timedOut)])

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  return (
    <section className="study-card" aria-labelledby="study-result-heading">
      <div>
        <h2 id="study-result-heading" ref={headingRef} tabIndex={-1}>نتیجهٔ جلسه</h2>
        <p className="study-deck">
          {number.format(result.correct + result.incorrect)} از {number.format(result.totalCards)} کارت مرور شد.
          {result.endedEarly && ' جلسه زودتر پایان یافت.'}
        </p>
      </div>
      <dl className="study-results">
        {metrics.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
