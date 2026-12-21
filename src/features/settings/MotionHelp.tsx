import { useId, useState, type PointerEvent } from 'react'
import { Info } from 'lucide-react'
import { Popover } from 'radix-ui'
import { useLanguage } from '../../app/language'
import { IconButton } from '../../components/ui'
import { useMenuAnchor } from '../../components/menuPlacement'
import { useMenuExit } from '../../components/useMenuExit'
import { settingsCopy as copy } from './copy'

export const motionModes = [
  ['system', copy.systemMotion],
  ['full', copy.fullMotion],
  ['reduced', copy.reducedMotion],
  ['off', copy.offMotion],
] as const

export function MotionHelp() {
  const { label } = useLanguage()
  const id = useId()
  const [view, setView] = useState<'preview' | 'pinned' | null>(null)
  const { anchor, position } = useMenuAnchor(view !== null, () => setView(null))
  const { attach, content, changeMenu } = useMenuExit()

  function changeView(next: typeof view) {
    if ((next === null) !== (view === null)) changeMenu(next !== null)
    setView(next)
  }

  function dismissPreview() {
    if (view === 'preview') changeView(null)
  }

  function leave(event: PointerEvent) {
    const target = event.relatedTarget
    if (
      target instanceof Node &&
      (content.current?.contains(target) || anchor.current?.contains(target))
    )
      return
    if (anchor.current?.matches(':focus-visible')) return
    dismissPreview()
  }

  return (
    <Popover.Root open={view !== null} onOpenChange={(value) => changeView(value ? 'pinned' : null)}>
      <Popover.Trigger asChild>
        <IconButton
          ref={anchor}
          className="settings-motion-info"
          label={label(copy.motionHelp)}
          title=""
          aria-describedby={view ? id : undefined}
          onPointerEnter={(event) => {
            if (event.pointerType === 'mouse' && !view) changeView('preview')
          }}
          onPointerLeave={leave}
          onFocus={(event) => {
            if (!view && event.currentTarget.matches(':focus-visible')) changeView('preview')
          }}
          onBlur={dismissPreview}
          onClick={(event) => {
            event.preventDefault()
            changeView(view === 'pinned' ? null : 'pinned')
          }}
        >
          <Info size={14} aria-hidden="true" />
        </IconButton>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          ref={attach}
          className="menu-surface settings-motion-help"
          side="bottom"
          align="start"
          {...position}
          aria-label={label(copy.motionHelp)}
          role={view === 'preview' ? 'tooltip' : 'dialog'}
          onOpenAutoFocus={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => event.preventDefault()}
          onPointerLeave={leave}
        >
          <dl id={id}>
            {motionModes.map(([value, description]) => (
              <div key={value}>
                <dt>{label(copy[value])}</dt>
                <dd>{label(description)}</dd>
              </div>
            ))}
          </dl>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
