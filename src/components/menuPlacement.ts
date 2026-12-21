import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react'

export const menuGap = 5

export const menuPosition = {
  sideOffset: menuGap,
  collisionPadding: 12,
  updatePositionStrategy: 'always',
} as const

// Exclude the fixed bars vertically, but allow a wide list to stay aligned
// with the trigger past the left or right edge of a narrow dialog.
export function useMenuAnchor(open: boolean, onDetach: () => void) {
  const anchor = useRef<HTMLButtonElement>(null)
  const detached = useRef(false)
  const dismiss = useEffectEvent(onDetach)
  // A portalled menu can outlive its anchor in a scrolling container.
  // Dismiss it without an exit copy or scrolling the anchor back into view.
  useLayoutEffect(() => {
    const trigger = anchor.current
    if (!open || !trigger) return
    detached.current = false
    const visibility = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) {
        detached.current = true
        dismiss()
      }
    })
    visibility.observe(trigger)
    return () => visibility.disconnect()
  }, [open])

  function restoreFocus(event: Event) {
    if (!detached.current) return
    event.preventDefault()
    anchor.current?.focus({ preventScroll: true })
  }

  const [insets, setInsets] = useState<{ top: number; bottom: number }>()
  useLayoutEffect(() => {
    if (!open) return
    const area = anchor.current?.closest('[data-menu-boundary]')
    if (!area) return
    const view = window.visualViewport
    const update = () => {
      const rect = area.getBoundingClientRect()
      const y = view?.offsetTop ?? 0
      const top = Math.max(0, Math.ceil(rect.top - y))
      const bottom = Math.max(0, Math.ceil(y + (view?.height ?? window.innerHeight) - rect.bottom))
      setInsets((old) => (old?.top === top && old.bottom === bottom ? old : { top, bottom }))
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(area)
    const dialog = area.closest('[role=dialog]')
    const onTransition = (event: Event) => {
      if (event.target === dialog) update()
    }
    dialog?.addEventListener('transitionend', onTransition)
    window.addEventListener('resize', update)
    view?.addEventListener('resize', update)
    view?.addEventListener('scroll', update)
    return () => {
      observer.disconnect()
      dialog?.removeEventListener('transitionend', onTransition)
      window.removeEventListener('resize', update)
      view?.removeEventListener('resize', update)
      view?.removeEventListener('scroll', update)
    }
  }, [open])
  const padding = menuPosition.collisionPadding
  return {
    anchor,
    restoreFocus,
    position: insets
      ? { ...menuPosition, collisionPadding: { ...insets, left: padding, right: padding } }
      : menuPosition,
  }
}
