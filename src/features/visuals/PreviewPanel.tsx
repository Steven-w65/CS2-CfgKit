import { useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Maximize2, Minimize2 } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { Pressable } from '../../components/Pressable'
import { ignoreDialogTriggerPointerDown } from '../../components/ui'

interface PreviewPanelProps {
  title: string
  description: string
  layout: 'crosshair' | 'radar' | 'viewmodel'
  lang: 'en' | 'zh'
  children: ReactNode
  controls?: ReactNode
  options?: ReactNode
}

export function PreviewPanel({
  title,
  description,
  layout,
  lang,
  children,
  controls,
  options,
}: PreviewPanelProps) {
  const heading = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <section className="visual-panel visual-figure" aria-labelledby={heading}>
        <div className="visual-figure-top">
          <h2 id={heading}>{title}</h2>
          <Dialog.Trigger asChild>
            <Pressable type="button" ref={trigger} className="visual-expand">
              <Maximize2 aria-hidden="true" size={14} />
              {lang === 'en' ? 'Fullscreen' : '全屏'}
            </Pressable>
          </Dialog.Trigger>
        </div>
        <div className="visual-canvas" data-layout={layout}>
          {children}
        </div>
        {controls && <div className="visual-figure-controls">{controls}</div>}
        <div className="visual-figure-options">
          {options}
          <small>{description}</small>
        </div>
      </section>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay visual-dialog-overlay" />
        <Dialog.Content
          className="visual-dialog"
          inert={!open}
          aria-hidden={!open || undefined}
          onPointerDownOutside={(event) => ignoreDialogTriggerPointerDown(event, trigger.current)}
        >
          <div className="visual-figure-top">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close asChild>
              <Pressable type="button" className="visual-expand">
                <Minimize2 aria-hidden="true" size={14} />
                {lang === 'en' ? 'Exit fullscreen' : '退出全屏'}
              </Pressable>
            </Dialog.Close>
          </div>
          <div className="visual-canvas" data-layout={layout}>
            {children}
          </div>
          {controls && <div className="visual-figure-controls">{controls}</div>}
          <div className="visual-figure-options">
            {options}
            <Dialog.Description asChild>
              <small>{description}</small>
            </Dialog.Description>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
