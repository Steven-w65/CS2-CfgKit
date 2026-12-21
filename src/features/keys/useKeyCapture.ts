import { useEffect, useEffectEvent, useState } from 'react'
import type { RefObject } from 'react'
import { keyboardInput, mouseInput, wheelInput } from '../../core/keymap'
import type { KeyInput } from '../../core/keymap'

export function useKeyCapture(
  active: object | null,
  area: RefObject<HTMLButtonElement | null>,
  onInput: (input: KeyInput) => void,
  onCancel: () => void,
  onManual: () => void,
) {
  const [armed, setArmed] = useState<object | null>(null)
  const [unsupported, setUnsupported] = useState<object | null>(null)
  const consumeInput = useEffectEvent(onInput)
  const cancelInput = useEffectEvent(onCancel)
  const openPicker = useEffectEvent(onManual)

  useEffect(() => {
    if (!active) return
    const surface = area.current
    if (!surface) return
    const group = surface.closest('.recording-group')
    let shift: string | undefined
    let ready = false
    let finished = false
    let pendingPointer: number | null = null
    const arm = window.requestAnimationFrame(() => {
      ready = true
      setArmed(active)
      surface.focus({ preventScroll: true })
    })

    const complete = (input: KeyInput | null) => {
      if (finished) return
      if (!input) {
        setUnsupported(active)
        return
      }
      finished = true
      consumeInput(input)
    }
    const cancel = () => {
      if (finished) return
      finished = true
      cancelInput()
    }
    const suppress = (event: Event) => {
      if (event.cancelable) event.preventDefault()
      event.stopPropagation()
    }
    const keydown = (event: KeyboardEvent) => {
      // Keep Tab navigation and activation of the two tools native.
      if (event.key === 'Tab') {
        shift = undefined
        return
      }
      const tool =
        event.target instanceof Node && event.target !== surface && group?.contains(event.target)
      if (tool && ['Shift', 'Enter', ' '].includes(event.key)) return
      suppress(event)
      if (event.repeat || event.isComposing || event.keyCode === 229 || finished) return
      if (event.code === 'Escape' || event.key === 'Escape') cancel()
      else if ((event.shiftKey && event.code === 'F10') || event.code === 'ContextMenu') {
        openPicker()
      } else if (event.key === 'Shift') {
        // Distinguish a physical Shift from Shift+Tab and Shift+F10.
        shift = event.code
      } else complete(keyboardInput(shift ?? event.code))
    }
    const keyup = (event: KeyboardEvent) => {
      if (shift && shift === event.code) complete(keyboardInput(shift))
    }
    const leaveGroup = (event: FocusEvent) => {
      if (ready && event.target instanceof Node && group && !group.contains(event.target)) cancel()
    }
    const pointerdown = (event: PointerEvent) => {
      if (!ready || finished || event.pointerType === 'touch') return
      suppress(event)
      pendingPointer = event.button
    }
    const pointerup = (event: PointerEvent) => {
      if (pendingPointer !== event.button) return
      suppress(event)
      pendingPointer = null
      // Capture finishes on the click/auxclick, after browser defaults can be suppressed.
    }
    const click = (event: MouseEvent) => {
      if (!event.isTrusted || !ready || finished || event.detail === 0) return
      if (event instanceof PointerEvent && event.pointerType === 'touch') return
      suppress(event)
      complete(mouseInput(event.button))
    }
    const wheel = (event: WheelEvent) => {
      const input = wheelInput(event.deltaY)
      if (!input || !ready || finished) return
      suppress(event)
      complete(input)
    }
    const hide = () => {
      if (document.hidden) cancel()
    }

    window.addEventListener('keydown', keydown, true)
    window.addEventListener('keyup', keyup, true)
    window.addEventListener('focusin', leaveGroup, true)
    window.addEventListener('blur', cancel)
    document.addEventListener('visibilitychange', hide)
    surface.addEventListener('pointerdown', pointerdown)
    surface.addEventListener('pointerup', pointerup)
    surface.addEventListener('click', click)
    surface.addEventListener('auxclick', click)
    surface.addEventListener('contextmenu', suppress)
    window.addEventListener('wheel', wheel, { capture: true, passive: false })

    return () => {
      window.cancelAnimationFrame(arm)
      window.removeEventListener('keydown', keydown, true)
      window.removeEventListener('keyup', keyup, true)
      window.removeEventListener('focusin', leaveGroup, true)
      window.removeEventListener('blur', cancel)
      document.removeEventListener('visibilitychange', hide)
      surface.removeEventListener('pointerdown', pointerdown)
      surface.removeEventListener('pointerup', pointerup)
      surface.removeEventListener('click', click)
      surface.removeEventListener('auxclick', click)
      surface.removeEventListener('contextmenu', suppress)
      window.removeEventListener('wheel', wheel, true)
    }
  }, [active, area])

  return {
    armed: active !== null && armed === active,
    unsupported: active !== null && unsupported === active,
  }
}
