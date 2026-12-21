import { useState, type ComponentProps, type ReactNode } from 'react'
import { DropdownMenu } from 'radix-ui'
import { useMenuAnchor } from './menuPlacement'
import { useMenuExit } from './useMenuExit'

export function ActionMenu({
  trigger,
  children,
  contentClassName,
  open: controlled,
  defaultOpen,
  onOpenChange,
  ...props
}: ComponentProps<typeof DropdownMenu.Root> & { trigger: ReactNode; contentClassName?: string }) {
  const [localOpen, setLocalOpen] = useState(defaultOpen ?? false)
  const open = controlled ?? localOpen
  function setOpen(next: boolean) {
    if (controlled === undefined) setLocalOpen(next)
    onOpenChange?.(next)
  }
  const { anchor, position, restoreFocus } = useMenuAnchor(open, () => setOpen(false))
  const { attach, changeMenu } = useMenuExit()
  return (
    <DropdownMenu.Root
      {...props}
      open={open}
      onOpenChange={(next) => {
        changeMenu(next)
        setOpen(next)
      }}
    >
      <DropdownMenu.Trigger ref={anchor} asChild>
        {trigger}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          ref={attach}
          align="end"
          {...position}
          onCloseAutoFocus={restoreFocus}
          className={['menu-surface dropdown-surface', contentClassName].filter(Boolean).join(' ')}
        >
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

export const MenuItem = DropdownMenu.Item
export const MenuDivider = DropdownMenu.Separator
export const MenuCheckbox = DropdownMenu.CheckboxItem
