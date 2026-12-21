import { useState, type ReactNode } from 'react'
import { useMotionExit } from './useMotionExit'

// Keep the last open content intact while its entire box (including margins) folds.
// The real open state controls focus and accessibility from the first frame.
export function MotionDisclosure({
  open,
  id,
  className,
  children,
}: {
  open: boolean
  id?: string
  className?: string
  children: ReactNode
}) {
  const [content, setContent] = useState(open ? children : null)
  if (open && content !== children) setContent(children)

  const ref = useMotionExit(!open && content != null, () => setContent(null))

  return (
    <div
      ref={ref}
      id={id}
      className={['motion-disclosure', 'motion-panel', className].filter(Boolean).join(' ')}
      data-state={open ? 'open' : 'closed'}
      inert={!open}
      aria-hidden={!open || undefined}
    >
      {content}
    </div>
  )
}
