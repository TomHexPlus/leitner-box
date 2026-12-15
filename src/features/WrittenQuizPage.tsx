import { useEffect, useRef, useState } from 'react'
import type { Deck, Flashcard } from '../domain/models'
import { advanceWrittenQuiz, createWrittenQuiz, getWrittenQuizResult, submitWrittenAnswer } from '../domain/writtenQuiz'
import type { WrittenAnswer } from '../domain/writtenQuiz'

interface WrittenQuizPageProps {
  deck: Deck
  cards: Flashcard[]
  onBack: () => void
}

const number = new Intl.NumberFormat('fa-IR')

export default function WrittenQuizPage({ deck, cards, onBack }: WrittenQuizPageProps) {
  const [quiz, setQuiz] = useState(() => createWrittenQuiz(cards))
  const headingRef = useRef<HTMLHeadingElement>(null)
  const { phase, answers, questions } = quiz
  const answer = phase === 'feedback' ? answers.at(-1) : undefined
  const questionIndex = answer ? answers.length - 1 : answers.length
  const question = questions[questionIndex]

  useEffect(() => {
    headingRef.current?.focus()
  }, [phase, questionIndex])

  return (
    <div className="study-frame">
      <button className="button button-quiet back-button" type="button" onClick={onBack}>
        بازگشت به مجموعه
      </button>
      <div className="page-heading">
        <div>
          <h1>آزمون نوشتاری</h1>
          <p className="study-deck"><bdi>{deck.name}</bdi></p>
        </div>
      </div>

      {questions.length === 0 ? (
        <div className="empty-state"><h2>این مجموعه هنوز کارتی ندارد</h2></div>
      ) : phase === 'complete' ? (
        <section className="study-card">
          <h2 tabIndex={-1} ref={headingRef}>نتیجهٔ آزمون نوشتاری</h2>
          <WrittenQuizResult answers={answers} />
        </section>
      ) : question && (
        <>
          <div className="study-progress">
            <progress aria-label="سؤال‌های پاسخ‌داده‌شده" value={answers.length} max={questions.length} />
          </div>
          <section className="study-card">
            <div>
              <h2 ref={answer ? undefined : headingRef} tabIndex={-1}>
                سؤال {number.format(questionIndex + 1)} از {number.format(questions.length)}
              </h2>
              <p className="study-card-text" id="written-prompt" dir="auto">{question.question}</p>
            </div>
            {answer ? (
              <>
                <div className="study-answer">
                  <h2
                    className={answer.correct ? 'written-feedback-correct' : 'written-feedback-incorrect'}
                    tabIndex={-1}
                    ref={headingRef}
                  >
                    {answer.correct ? 'پاسخ درست است' : 'پاسخ غلط است'}
                  </h2>
                  <dl className="card-text">
                    <div><dt>پاسخ درست</dt><dd dir="auto">{question.answer}</dd></div>
                  </dl>
                </div>
                <div className="study-card-actions">
                  <button
                    className="button button-primary"
                    type="button"
                    onClick={() => setQuiz((current) => advanceWrittenQuiz(current, question.id))}
                  >
                    {answers.length === questions.length ? 'نمایش نتیجه' : 'سؤال بعدی'}
                  </button>
                </div>
              </>
            ) : (
              <WrittenAnswerForm
                key={question.id}
                onSubmit={(response) => setQuiz((current) => submitWrittenAnswer(current, question.id, response))}
              />
            )}
          </section>
        </>
      )}
    </div>
  )
}

function WrittenAnswerForm({ onSubmit }: { onSubmit: (response: string) => void }) {
  const [response, setResponse] = useState('')

  return (
    <form className="form" onSubmit={(event) => {
      event.preventDefault()
      onSubmit(response)
    }}>
      <div className="field">
        <label htmlFor="written-response">پاسخ شما</label>
        <textarea
          id="written-response"
          aria-describedby="written-prompt"
          autoComplete="off"
          rows={3}
          dir="auto"
          value={response}
          onChange={(event) => setResponse(event.target.value)}
        />
      </div>
      <div className="study-card-actions">
        <button className="button button-primary" type="submit">ثبت پاسخ</button>
      </div>
    </form>
  )
}

function WrittenQuizResult({ answers }: { answers: WrittenAnswer[] }) {
  const { correct, incorrect, mistakes } = getWrittenQuizResult(answers)

  return (
    <>
      <dl className="study-results">
        <div><dt>درست</dt><dd>{number.format(correct)}</dd></div>
        <div><dt>غلط</dt><dd>{number.format(incorrect)}</dd></div>
      </dl>
      {mistakes.length > 0 && (
        <section className="written-mistakes" aria-labelledby="written-mistakes-title">
          <h2 id="written-mistakes-title">اشتباه‌ها</h2>
          <ul>
            {mistakes.map(({ question, response }) => (
              <li key={question.id}>
                <dl className="card-text">
                  <div><dt>سؤال</dt><dd dir="auto">{question.question}</dd></div>
                  <div><dt>پاسخ شما</dt><dd dir="auto">{response.trim() ? response : 'بدون پاسخ'}</dd></div>
                  <div><dt>پاسخ درست</dt><dd dir="auto">{question.answer}</dd></div>
                </dl>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
