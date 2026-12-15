import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import type { StudyOutcome } from '../domain/models'
import { timedCardDurationMs } from '../domain/study'

export function useStudyCardTimer(getDeadline: (() => number) | null, onAnswer: (outcome: StudyOutcome) => void) {
  const [secondsLeft, setSecondsLeft] = useState(timedCardDurationMs / 1000)
  const deadline = useRef<number | null>(null)
  const submitted = useRef(false)

  const submitAnswer = useCallback((outcome: StudyOutcome) => {
    if (submitted.current) return

    const expired = deadline.current !== null && performance.now() >= deadline.current
    submitted.current = true
    onAnswer(expired ? 'timeout' : outcome)
  }, [onAnswer])

  useLayoutEffect(() => {
    if (!getDeadline) return

    let timerId: number | undefined
    const tick = () => {
      window.clearTimeout(timerId)
      if (submitted.current) return

      if (deadline.current === null) {
        // A newly queued card starts only when its question can be seen.
        if (document.visibilityState === 'hidden') return
        deadline.current = getDeadline()
      }

      const remainingMs = deadline.current - performance.now()
      if (remainingMs <= 0) {
        submitAnswer('timeout')
        return
      }

      const seconds = Math.ceil(remainingMs / 1000)
      setSecondsLeft(seconds)
      timerId = window.setTimeout(tick, remainingMs - (seconds - 1) * 1000)
    }

    tick()
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearTimeout(timerId)
      document.removeEventListener('visibilitychange', tick)
      deadline.current = null
    }
  }, [getDeadline, submitAnswer])

  return { secondsLeft, submitAnswer }
}
