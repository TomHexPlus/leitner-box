import { useId, useState } from 'react'
import type { SubmitEvent } from 'react'
import { ConfirmDelete, Modal } from '../components/Modal'
import ClozeForm from './ClozeForm'
import type { ClozeTemplate } from '../domain/cloze'
import type { Deck, Flashcard, StudyMode } from '../domain/models'

type CardText = Pick<Flashcard, 'question' | 'answer'>
type CardDialog = { kind: 'create' | 'cloze' } | { kind: 'edit' | 'delete'; card: Flashcard }

interface DeckPageProps {
  deck: Deck
  cards: Flashcard[]
  activeStudyDeckId?: Deck['id']
  onStudy: (mode: StudyMode) => void
  onWrittenQuiz: () => void
  onBack: () => void
  onSave: (text: CardText, id?: Flashcard['id']) => void
  onSaveCloze: (template: ClozeTemplate, groupId?: string) => void
  onDelete: (id: Flashcard['id']) => void
}

const numberFormat = new Intl.NumberFormat('fa-IR')

export default function DeckPage({
  deck, cards, activeStudyDeckId, onStudy, onWrittenQuiz, onBack, onSave, onSaveCloze, onDelete,
}: DeckPageProps) {
  const [dialog, setDialog] = useState<CardDialog | null>(null)
  const closeDialog = () => setDialog(null)
  const clozeReference = dialog?.kind === 'edit' ? dialog.card.cloze : undefined

  return (
    <>
      <button className="button button-quiet back-button" onClick={onBack}>
        بازگشت به مجموعه‌ها
      </button>
      <div className="page-heading">
        <h1><bdi>{deck.name}</bdi></h1>
        <div className="item-actions">
          <button className="button" onClick={() => setDialog({ kind: 'create' })}>
            ساخت فلش‌کارت
          </button>
          <button className="button" onClick={() => setDialog({ kind: 'cloze' })}>
            ساخت کارت جای خالی
          </button>
          {cards.length > 0 && (activeStudyDeckId ? (
            <button className="button button-primary" onClick={() => onStudy('normal')}>ادامهٔ جلسهٔ فعال</button>
          ) : (
            <>
              <button className="button button-primary" onClick={() => onStudy('normal')}>شروع مطالعه</button>
              <button className="button" onClick={() => onStudy('timed')}>مطالعهٔ زمان‌دار</button>
            </>
          ))}
          {cards.length > 0 && (
            <button className="button" type="button" onClick={onWrittenQuiz}>آزمون نوشتاری</button>
          )}
        </div>
      </div>

      {cards.length === 0 ? (
        <div className="empty-state">
          <h2>این مجموعه هنوز کارتی ندارد</h2>
          <p>با یک سؤال و پاسخ یا یک متن جای خالی، اولین کارتت را بساز.</p>
        </div>
      ) : (
        <ul className="item-grid">
          {cards.map((card) => (
            <li key={card.id} className="item flashcard">
              <article aria-label={`فلش‌کارت ${card.question}`}>
                <div className="card-meta">{card.cloze && 'جای خالی · '}جعبهٔ {numberFormat.format(card.box)}</div>
                <dl className="card-text">
                  <div>
                    <dt>سؤال</dt>
                    <dd dir="auto">{card.question}</dd>
                  </div>
                  <div>
                    <dt>پاسخ</dt>
                    <dd dir="auto">{card.answer}</dd>
                  </div>
                </dl>
                <div className="item-actions">
                  <button
                    className="button button-quiet"
                    aria-label={`ویرایش فلش‌کارت ${card.question}`}
                    onClick={() => setDialog({ kind: 'edit', card })}
                  >
                    ویرایش
                  </button>
                  <button
                    className="button button-quiet button-remove"
                    aria-label={`حذف فلش‌کارت ${card.question}`}
                    onClick={() => setDialog({ kind: 'delete', card })}
                  >
                    حذف
                  </button>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}

      {dialog?.kind === 'delete' && (
        <ConfirmDelete
          title="حذف فلش‌کارت"
          onDismiss={closeDialog}
          onConfirm={() => {
            onDelete(dialog.card.id)
            closeDialog()
          }}
        >
          فلش‌کارت «<bdi>{dialog.card.question}</bdi>» حذف می‌شود.
        </ConfirmDelete>
      )}

      {(dialog?.kind === 'cloze' || clozeReference) && (
        <ClozeForm
          reference={clozeReference}
          onSave={(template, groupId) => {
            onSaveCloze(template, groupId)
            closeDialog()
          }}
          onDismiss={closeDialog}
        />
      )}

      {(dialog?.kind === 'create' || (dialog?.kind === 'edit' && !clozeReference)) && (
        <CardForm
          card={dialog.kind === 'edit' ? dialog.card : undefined}
          onSave={(text, id) => {
            onSave(text, id)
            closeDialog()
          }}
          onDismiss={closeDialog}
        />
      )}
    </>
  )
}

interface CardFormProps {
  card?: Flashcard
  onSave: DeckPageProps['onSave']
  onDismiss: () => void
}

function CardForm({ card, onSave, onDismiss }: CardFormProps) {
  const [question, setQuestion] = useState(card?.question ?? '')
  const [answer, setAnswer] = useState(card?.answer ?? '')
  const [submitted, setSubmitted] = useState(false)
  const formId = useId()
  const questionId = `${formId}-question`
  const answerId = `${formId}-answer`
  const questionMissing = submitted && !question.trim()
  const answerMissing = submitted && !answer.trim()

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitted(true)

    const text = { question: question.trim(), answer: answer.trim() }
    if (text.question && text.answer) onSave(text, card?.id)
  }

  return (
    <Modal title={card ? 'ویرایش فلش‌کارت' : 'ساخت فلش‌کارت'} onDismiss={onDismiss}>
      <form className="form" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor={questionId}>سؤال</label>
          <textarea
            id={questionId}
            dir="auto"
            rows={3}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            required
            aria-invalid={questionMissing}
            aria-describedby={questionMissing ? `${questionId}-error` : undefined}
          />
          {questionMissing && <p className="field-error" id={`${questionId}-error`} role="alert">سؤال کارت را وارد کن.</p>}
        </div>
        <div className="field">
          <label htmlFor={answerId}>پاسخ</label>
          <textarea
            id={answerId}
            dir="auto"
            rows={3}
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            required
            aria-invalid={answerMissing}
            aria-describedby={answerMissing ? `${answerId}-error` : undefined}
          />
          {answerMissing && <p className="field-error" id={`${answerId}-error`} role="alert">پاسخ کارت را وارد کن.</p>}
        </div>
        <div className="modal-actions">
          <button className="button button-primary" type="submit">{card ? 'ذخیرهٔ تغییرات' : 'ساخت فلش‌کارت'}</button>
          <button className="button" type="button" onClick={onDismiss}>انصراف</button>
        </div>
      </form>
    </Modal>
  )
}
