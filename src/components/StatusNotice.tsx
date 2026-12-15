import type { ReactNode } from 'react'

interface StatusNoticeProps {
  tone: 'loading' | 'success' | 'warning' | 'error'
  children: ReactNode
}

export default function StatusNotice({ tone, children }: StatusNoticeProps) {
  return (
    <p className={`notice notice-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      {tone === 'loading' && <span className="notice-spinner" aria-hidden="true" />}
      {children}
    </p>
  )
}
