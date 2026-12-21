import type { ReactNode } from 'react'
import { protectCommandInput } from '../../components/command-input/CommandInput'
import { fitCommandEditor } from '../../components/command-input/placement'
import { Modal } from '../../components/ui'

// Keep the shared dialog mounted through its inert exit. The session ends on dismissal.
export function KeyDialog({
  title,
  open,
  editor,
  onDismiss,
  children,
}: {
  title: string
  open: boolean
  editor?: boolean
  onDismiss: () => void
  children: ReactNode
}) {
  return (
    <Modal
      title={title}
      open={open}
      onOpenChange={(next) => {
        if (!next) onDismiss()
      }}
      contentProps={{
        ref: editor ? fitCommandEditor : undefined,
        className: editor ? 'key-dialog binding-editor' : 'key-dialog',
        onOpenAutoFocus: (event) => {
          const node = (event.target as HTMLElement).querySelector<HTMLElement>('[data-initial-focus]')
          if (node) {
            event.preventDefault()
            node.focus({ preventScroll: true })
          }
        },
        onCloseAutoFocus: (event) => event.preventDefault(),
        onEscapeKeyDown: protectCommandInput,
      }}
    >
      {children}
    </Modal>
  )
}
