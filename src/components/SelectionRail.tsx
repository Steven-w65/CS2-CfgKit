import { useLayoutEffect, useRef } from 'react'
import { motionTiming, useEffectiveMotion } from '../app/motion'

const defaultSelector = ':scope > [aria-pressed="true"], :scope > [data-state="active"]'

export function SelectionRail({
  value,
  selector = defaultSelector,
  centerVertically = false,
}: {
  value: string | number | boolean | undefined
  selector?: string
  centerVertically?: boolean
}) {
  const ref = useRef<HTMLSpanElement>(null)
  const animation = useRef<Animation | null>(null)
  const mode = useEffectiveMotion()

  useLayoutEffect(() => {
    const rail = ref.current
    const group = rail?.parentElement
    if (!rail || !group) return
    function position(animate: boolean) {
      if (!rail || !group) return
      const item = group.querySelector<HTMLElement>(selector)
      if (!item || !item.getClientRects().length) {
        animation.current?.cancel()
        delete rail.dataset.positioned
        return
      }
      // Map the target center back to the group's unscaled layout, including fractional positions.
      const parent = group.getBoundingClientRect()
      const bounds = item.getBoundingClientRect()
      const groupStyle = getComputedStyle(group)
      const itemStyle = getComputedStyle(item)
      const scaleX = parent.width / Number.parseFloat(groupStyle.width) || 1
      const scaleY = parent.height / Number.parseFloat(groupStyle.height) || 1
      const width = Number.parseFloat(itemStyle.width)
      const height = Number.parseFloat(itemStyle.height)
      const x =
        (bounds.left + bounds.width / 2 - parent.left) / scaleX -
        width / 2 +
        group.scrollLeft -
        group.clientLeft
      const y = centerVertically
        ? 0
        : (bounds.top + bounds.height / 2 - parent.top) / scaleY -
          height / 2 +
          group.scrollTop -
          group.clientTop
      const previous =
        animate && mode === 'full' && rail.hasAttribute('data-positioned') && !document.hidden
          ? {
              transform: new DOMMatrixReadOnly(getComputedStyle(rail).transform),
              width: Number.parseFloat(rail.style.width),
            }
          : undefined
      const destination = `translate(${x}px, ${y}px)`
      animation.current?.cancel()
      rail.style.width = `${width}px`
      rail.style.height = `${height}px`
      rail.style.transform = destination
      rail.dataset.positioned = ''
      if (!previous) return
      const { a: scale, e: previousX, f: previousY } = previous.transform
      const previousWidth = previous.width * scale
      const dy = previousY - y
      if (previousX === x && dy === 0 && previousWidth === width) return
      const timing = motionTiming('normal')
      if (Math.abs(dy) > height * 1.8) {
        animation.current = rail.animate([{ opacity: 0.2 }, { opacity: 1 }], timing)
        return
      }
      const from = `translate(${previousX}px, ${previousY}px) scaleX(${previousWidth / width})`
      const selectionSpring = getComputedStyle(rail).getPropertyValue('--motion-ease-selection').trim()
      animation.current = rail.animate([{ transform: from }, { transform: destination }], {
        ...timing,
        easing: CSS.supports('animation-timing-function', selectionSpring)
          ? selectionSpring
          : timing.easing,
      })
    }

    position(true)
    let measured = false
    // Keep the initial notification from interrupting a selection transition.
    const observer = new ResizeObserver(() => {
      if (measured) position(false)
      measured = true
    })
    observer.observe(group)
    return () => observer.disconnect()
  }, [centerVertically, mode, selector, value])

  useLayoutEffect(() => () => animation.current?.cancel(), [])
  return (
    <span
      ref={ref}
      className="motion-selection-rail"
      data-center-vertically={centerVertically || undefined}
      aria-hidden="true"
    />
  )
}
