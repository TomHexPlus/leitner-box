import { useId } from 'react'

interface SettingsPageProps {
  testMode: boolean
  onChangeTestMode: (enabled: boolean) => void
}

export default function SettingsPage({ testMode, onChangeTestMode }: SettingsPageProps) {
  const inputId = useId()
  const helpId = useId()

  return (
    <>
      <div className="page-heading">
        <h1>تنظیمات</h1>
      </div>
      <div className="setting-card">
        <input
          id={inputId}
          type="checkbox"
          checked={testMode}
          aria-describedby={helpId}
          onChange={(event) => onChangeTestMode(event.target.checked)}
        />
        <div>
          <label htmlFor={inputId}>حالت آزمایشی مرور</label>
          <p id={helpId}>با روشن کردن این حالت، فاصلهٔ مرورهای بعدی به دقیقه محاسبه می‌شود.</p>
        </div>
      </div>
    </>
  )
}
