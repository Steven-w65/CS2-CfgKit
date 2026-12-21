import { useCallback, useLayoutEffect, useRef } from 'react'
import { getEffectiveMotion } from '../app/motion'

type Exit = { ghost: HTMLDivElement; remove: () => void }
let activeExit: Exit | undefined

export function useMenuExit() {
  const content = useRef<HTMLDivElement>(null)
  const ownExit = useRef<Exit | undefined>(undefined)

  useLayoutEffect(() => () => ownExit.current?.remove(), [])

  // Portals can mount after the trigger has committed. Transfer opacity before
  // the new surface paints, and only when reopening the same menu.
  const attach = useCallback((node: HTMLDivElement | null) => {
    content.current = node
    if (!node || !activeExit) return
    if (activeExit === ownExit.current) {
      node.style.setProperty('--menu-entry-opacity', getComputedStyle(activeExit.ghost).opacity)
    }
    activeExit.remove()
  }, [])

  function changeMenu(open: boolean) {
    if (open) return
    const node = content.current
    if (ownExit.current || !node?.isConnected || document.hidden || getEffectiveMotion() === 'off')
      return
    const { left, top, width, height } = node.getBoundingClientRect()
    if (!width || !height) return
    activeExit?.remove()

    // The live menu can unmount immediately and release Radix's focus and dismissal layers.
    const ghost = node.cloneNode(true) as HTMLDivElement
    ghost.removeAttribute('id')
    ghost.querySelectorAll('[id]').forEach((element) => element.removeAttribute('id'))
    ghost
      .querySelectorAll('[aria-activedescendant]')
      .forEach((element) => element.removeAttribute('aria-activedescendant'))
    ghost.classList.add('menu-exit')
    ghost.inert = true
    ghost.setAttribute('aria-hidden', 'true')
    ghost.dataset.state = 'closed'
    ghost.style.removeProperty('pointer-events')
    Object.assign(ghost.style, {
      left: `${left}px`,
      top: `${top}px`,
      width: `${width}px`,
      height: `${height}px`,
    })
    ghost.style.setProperty('--menu-exit-opacity', getComputedStyle(node).opacity)
    // Freeze a partially folded disclosure and its nested scrollers at the
    // live frame. A fresh clone would otherwise snap to the end of the fold.
    const panel = node.querySelector<HTMLElement>('.motion-panel')
    const frozen = ghost.querySelector<HTMLElement>('.motion-panel')
    if (panel && frozen) {
      frozen.style.blockSize = panel.getBoundingClientRect().height + 'px'
      frozen.style.contentVisibility = getComputedStyle(panel).contentVisibility
    }
    document.body.append(ghost)
    ghost.scrollTop = node.scrollTop
    const scrollers = '.choice-viewport, [data-menu-scroll]'
    const copies = ghost.querySelectorAll(scrollers)
    node.querySelectorAll(scrollers).forEach((viewport, i) => {
      copies[i].scrollTop = viewport.scrollTop
    })

    const remove = () => {
      ghost.remove()
      if (ownExit.current?.ghost === ghost) ownExit.current = undefined
      if (activeExit?.ghost === ghost) activeExit = undefined
    }
    activeExit = ownExit.current = { ghost, remove }
    const animation = ghost.getAnimations()[0]
    if (animation) void animation.finished.then(remove, remove)
    else remove()
  }

  return { attach, content, changeMenu }
}
