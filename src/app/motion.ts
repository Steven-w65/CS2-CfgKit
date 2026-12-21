import { useSyncExternalStore } from 'react'

export type EffectiveMotion = 'full' | 'reduced' | 'off'
export type MotionPreference = 'system' | EffectiveMotion

const motionChange = 'cfgkit:motionchange'
export const reduceMotionQuery = '(prefers-reduced-motion: reduce)'

export function resolveMotionPreference(preference: unknown, systemReduced: boolean): EffectiveMotion {
  if (preference === 'full' || preference === 'reduced' || preference === 'off') return preference
  return systemReduced ? 'reduced' : 'full'
}

export function applyEffectiveMotion(mode: EffectiveMotion) {
  const root = document.documentElement
  if (root.dataset.motion === mode) return
  root.dataset.motion = mode
  window.dispatchEvent(new Event(motionChange))
}

export function getEffectiveMotion(): EffectiveMotion {
  const mode = document.documentElement.dataset.motion
  if (mode === 'full' || mode === 'reduced' || mode === 'off') return mode
  return window.matchMedia(reduceMotionQuery).matches ? 'reduced' : 'full'
}

function subscribeMotion(listener: () => void) {
  window.addEventListener(motionChange, listener)
  return () => window.removeEventListener(motionChange, listener)
}

export function useEffectiveMotion() {
  return useSyncExternalStore(subscribeMotion, getEffectiveMotion)
}

export function cssTimeInMilliseconds(time: string): number {
  const value = time.trim()
  const number = Number.parseFloat(value)
  if (!Number.isFinite(number) || number < 0) return 0
  if (value.endsWith('ms')) return number
  return value.endsWith('s') ? number * 1000 : 0
}

export function motionTiming(
  duration: 'fast' | 'normal' | 'smooth' | 'feedback' | 'locate',
): KeyframeAnimationOptions {
  const styles = getComputedStyle(document.documentElement)
  return {
    duration: cssTimeInMilliseconds(styles.getPropertyValue(`--motion-duration-${duration}`)),
    easing: styles.getPropertyValue('--motion-ease-out').trim() || 'ease-out',
  }
}
