import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'

interface ModalProps {
  title: string
  children: ReactNode
  onDismiss: () => void
}

export function Modal({ title, children, onDismiss }: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className="modal"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onDismiss()
      }}
    >
      <h2 id={titleId}>{title}</h2>
      {children}
    </dialog>
  )
}

interface ConfirmDeleteProps {
  title: string
  children: ReactNode
  onConfirm: () => void
  onDismiss: () => void
}

export function ConfirmDelete({ title, children, onConfirm, onDismiss }: ConfirmDeleteProps) {
  return (
    <Modal title={title} onDismiss={onDismiss}>
      <p className="modal-message">{children}</p>
      <div className="modal-actions">
        <button className="button" type="button" onClick={onDismiss}>انصراف</button>
        <button className="button button-danger" type="button" onClick={onConfirm}>تأیید حذف</button>
      </div>
    </Modal>
  )
}
