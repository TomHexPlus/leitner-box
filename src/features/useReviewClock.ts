import { useEffect, useState } from 'react'
import { isCardDue } from '../domain/leitner'
import type { Flashcard } from '../domain/models'
import { getNextReviewAt } from '../domain/study'

const maxTimeoutMs = 2_147_483_647

export function useReviewClock(cards: Flashcard[]): number {
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    const refresh = () => setNow(Date.now())
    const next = getNextReviewAt(cards.filter((card) => !isCardDue(card, now)))
    const timerId = next === null
      ? undefined
      : window.setTimeout(refresh, Math.min(maxTimeoutMs, Math.max(0, next - Date.now())))

    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearTimeout(timerId)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [cards, now])

  return now
}
