import { useLayoutEffect, useState, type RefObject } from 'react'
import { menuGap } from '../menuPlacement'

// Some mobile keyboards shrink only the visual viewport, leaving dvh unchanged.
export function fitCommandEditor(node: HTMLDivElement | null) {
  const view = window.visualViewport
  if (!node || !view) return
  const fit = () => {
    const reduced = view.scale === 1 && view.height < window.innerHeight - 1
    node.style.top = reduced ? view.offsetTop + view.height / 2 + 'px' : ''
    node.style.setProperty('--editor-viewport', reduced ? view.height + 'px' : '')
    node.toggleAttribute('data-compact-viewport', view.height <= 360)
    const input = document.activeElement
    if (
      (input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement) &&
      node.contains(input)
    ) {
      input.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    }
  }
  fit()
  view.addEventListener('resize', fit)
  view.addEventListener('scroll', fit)
  return () => {
    view.removeEventListener('resize', fit)
    view.removeEventListener('scroll', fit)
  }
}

type Placement = {
  side: 'top' | 'bottom'
  offset: number
  height: number
}

// A header and usable list without compacting the rows.
export const regularMenuHeight = 100
const edge = 8

function measure(field: HTMLElement, area: Element | null): Placement {
  const view = window.visualViewport
  const top = (view?.offsetTop ?? 0) + edge
  const bottom = top + (view?.height ?? window.innerHeight) - 2 * edge
  const input = field.getBoundingClientRect()
  // Suggestions may float over the footer, but never over the title or field.
  const bounds = area?.getBoundingClientRect()
  const start = Math.max(bounds?.top ?? input.top, top)
  const before = Math.min(bottom, input.top - menuGap)
  const after = Math.max(start, input.bottom + menuGap)
  const above = Math.floor(before - start)
  const below = Math.floor(bottom - after)
  if (below < regularMenuHeight && above > below)
    return { side: 'top', offset: input.top - before, height: above }
  return { side: 'bottom', offset: after - input.bottom, height: below }
}

export function useSuggestionPlacement(input: RefObject<HTMLElement | null>, active: boolean) {
  const [placement, setPlacement] = useState<Placement>()
  useLayoutEffect(() => {
    const field = input.current
    const dialog = field?.closest('[role=dialog]')
    if (!active || !field || !dialog) {
      setPlacement(undefined)
      return
    }
    const area = field.closest('[data-menu-boundary]')
    const update = () => {
      const next = measure(field, area)
      setPlacement((old) =>
        old?.side === next.side && old.height === next.height && old.offset === next.offset ? old : next,
      )
    }
    update()
    const observer = new ResizeObserver(update)
    for (const node of [field, dialog, area]) if (node) observer.observe(node)
    const view = window.visualViewport
    const scroll = area ?? dialog
    scroll.addEventListener('scroll', update)
    window.addEventListener('resize', update)
    view?.addEventListener('resize', update)
    view?.addEventListener('scroll', update)
    const onTransition = (event: Event) => {
      if (event.target === dialog) update()
    }
    dialog.addEventListener('transitionend', onTransition)
    return () => {
      observer.disconnect()
      scroll.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
      view?.removeEventListener('resize', update)
      view?.removeEventListener('scroll', update)
      dialog.removeEventListener('transitionend', onTransition)
    }
  }, [active, input])
  return placement
}
