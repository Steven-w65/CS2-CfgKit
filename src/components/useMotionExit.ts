import { useEffectEvent, useLayoutEffect, useRef } from 'react'
import { useEffectiveMotion } from '../app/motion'

// Only visual cleanup waits for motion. A reversal invalidates the pending cleanup.
export function useMotionExit(exiting: boolean, onExited: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  const motion = useEffectiveMotion()
  const finish = useEffectEvent(onExited)
  useLayoutEffect(() => {
    if (!exiting) return
    const transitions = motion !== 'off' && !document.hidden ? ref.current?.getAnimations() : []
    let cancelled = false
    void Promise.allSettled((transitions ?? []).map((transition) => transition.finished)).then(() => {
      if (!cancelled) finish()
    })
    return () => {
      cancelled = true
    }
  }, [exiting, motion])
  return ref
}
