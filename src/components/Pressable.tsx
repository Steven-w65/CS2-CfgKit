import { cloneElement, isValidElement, type ComponentProps, type ReactNode } from 'react'
import { Slot } from 'radix-ui'

type PressFeedback = 'standard' | 'icon' | 'subtle' | 'keycap' | 'static'

export function PressPart({
  children,
  className,
}: Pick<ComponentProps<'span'>, 'children' | 'className'>) {
  return <span className={className ? `press-visual ${className}` : 'press-visual'}>{children}</span>
}

export function Pressable({
  asChild,
  feedback = 'standard',
  split = false,
  children,
  ...props
}: ComponentProps<'button'> & { asChild?: boolean; feedback?: PressFeedback; split?: boolean }) {
  const layout = (content: ReactNode) => (
    <span className="press-layout">{split ? content : <PressPart>{content}</PressPart>}</span>
  )
  if (asChild) {
    if (!isValidElement<{ children?: ReactNode }>(children)) {
      throw new Error('Pressable asChild requires a single element.')
    }
    return (
      <Slot.Root {...props} data-pressable={feedback}>
        {cloneElement(children, undefined, layout(children.props.children))}
      </Slot.Root>
    )
  }

  return (
    <button {...props} data-pressable={feedback}>
      {layout(children)}
    </button>
  )
}
