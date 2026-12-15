import { useId, useState } from 'react'
import type { SubmitEvent } from 'react'
import { Modal } from '../components/Modal'
import { parseClozeTemplate } from '../domain/cloze'
import type { ClozeTemplate } from '../domain/cloze'
import type { ClozeReference } from '../domain/models'

interface ClozeFormProps {
  reference?: ClozeReference
  onSave: (template: ClozeTemplate, groupId?: string) => void
  onDismiss: () => void
}

export default function ClozeForm({ reference, onSave, onDismiss }: ClozeFormProps) {
  const [source, setSource] = useState(reference?.source ?? '')
  const [submitted, setSubmitted] = useState(false)
  const inputId = useId()
  const template = parseClozeTemplate(source)
  const invalid = submitted && template === null

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitted(true)
    if (template) onSave(template, reference?.groupId)
  }

  return (
    <Modal title={reference ? 'ویرایش متن جای خالی' : 'ساخت کارت جای خالی'} onDismiss={onDismiss}>
      <form className="form" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor={inputId}>متن کارت جای خالی</label>
          <p id={`${inputId}-hint`} className="field-hint">
            هر عبارت پنهان را مثل <bdi dir="ltr">[[تهران]]</bdi> بنویس. برای هر جای خالی یک کارت ساخته می‌شود.
          </p>
          <textarea
            id={inputId}
            dir="auto"
            rows={5}
            value={source}
            onChange={(event) => setSource(event.target.value)}
            required
            aria-invalid={invalid}
            aria-describedby={invalid ? `${inputId}-hint ${inputId}-error` : `${inputId}-hint`}
          />
          {invalid && (
            <p className="field-error" id={`${inputId}-error`} role="alert">
              دست‌کم یک جای خالیِ غیرخالی را با دو کروشه در هر طرف کامل کن.
            </p>
          )}
        </div>
        <div className="modal-actions">
          <button className="button button-primary" type="submit">{reference ? 'ذخیرهٔ تغییرات' : 'ساخت کارت‌ها'}</button>
          <button className="button" type="button" onClick={onDismiss}>انصراف</button>
        </div>
      </form>
    </Modal>
  )
}
