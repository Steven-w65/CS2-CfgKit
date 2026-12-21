import { useMenuExit } from './useMenuExit'
import { menuPosition } from './menuPlacement'
import { useRef, type ComponentProps, type ReactNode } from 'react'
import { Check, X } from 'lucide-react'
import { Dialog, Switch, Tooltip } from 'radix-ui'
import { cva, type VariantProps } from 'class-variance-authority'
import { clsx } from 'clsx'
import { useLanguage } from '../app/language'
import { Pressable } from './Pressable'

export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: string
  description?: string
  actions?: ReactNode
  className?: string
}) {
  return (
    <header className={clsx('page-heading', actions && 'with-actions', className)}>
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="page-heading-actions">{actions}</div>}
    </header>
  )
}

const buttonStyle = cva('button', {
  variants: {
    variant: {
      default: 'button-primary',
      outline: 'button-outline',
      ghost: 'button-ghost',
      danger: 'button-danger',
    },
  },
  defaultVariants: { variant: 'outline' },
})
export function Button({
  className,
  variant,
  ...props
}: ComponentProps<typeof Pressable> & VariantProps<typeof buttonStyle>) {
  return <Pressable className={buttonStyle({ variant, className })} {...props} />
}
export function DialogActions({
  onDismiss,
  cancelRef,
  summary,
  children,
}: {
  onDismiss: () => void
  cancelRef?: ComponentProps<'button'>['ref']
  summary?: ReactNode
  children: ReactNode
}) {
  const { l } = useLanguage()
  return (
    <div className="dialog-actions">
      {summary}
      <div className="dialog-buttons">
        <Button ref={cancelRef} data-initial-focus type="button" onClick={onDismiss}>
          {l('Cancel', '取消')}
        </Button>
        {children}
      </div>
    </div>
  )
}

export function IconButton({
  label,
  title = label,
  tooltip,
  className,
  ...props
}: Omit<ComponentProps<typeof Pressable>, 'asChild'> & {
  label: string
  tooltip?: boolean | ComponentProps<typeof Tooltip.Content>['side']
}) {
  const button = (
    <Pressable
      type="button"
      feedback="icon"
      className={clsx('icon-button', className)}
      title={tooltip ? undefined : title}
      aria-label={label}
      {...props}
    />
  )
  return tooltip ? (
    <IconTooltip title={title} side={tooltip === true ? 'bottom' : tooltip}>
      {button}
    </IconTooltip>
  ) : (
    button
  )
}

function IconTooltip({
  title,
  side,
  children,
}: {
  title: string
  side: ComponentProps<typeof Tooltip.Content>['side']
  children: ReactNode
}) {
  const { attach, changeMenu } = useMenuExit()
  return (
    <Tooltip.Root onOpenChange={changeMenu}>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content ref={attach} className="motion-tooltip" side={side} {...menuPosition}>
          {title}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}

export function Toggle({
  label,
  checked,
  onChange,
  id,
  describedBy,
}: {
  label: string
  checked: boolean
  onChange: (value: boolean) => void
  id?: string
  describedBy?: string
}) {
  return (
    <Switch.Root
      id={id}
      className="switch"
      checked={checked}
      onCheckedChange={onChange}
      aria-label={label}
      aria-describedby={describedBy}
    >
      <Switch.Thumb />
    </Switch.Root>
  )
}

export function ignoreDialogTriggerPointerDown(
  event: Parameters<NonNullable<ComponentProps<typeof Dialog.Content>['onPointerDownOutside']>>[0],
  trigger: HTMLElement | null,
) {
  // Radix can deliver an outside press on click while the previous dialog is still fading out.
  const target = event.detail.originalEvent.target
  if (target instanceof Node && trigger?.contains(target)) event.preventDefault()
}

export function Modal({
  title,
  description,
  open,
  onOpenChange,
  children,
  beforeTitle,
  contentProps,
}: {
  title: string
  description?: string
  open: boolean
  onOpenChange: (value: boolean) => void
  children: ReactNode
  beforeTitle?: ReactNode
  contentProps?: Pick<
    ComponentProps<typeof Dialog.Content>,
    'className' | 'ref' | 'onEscapeKeyDown' | 'onOpenAutoFocus' | 'onCloseAutoFocus'
  >
}) {
  const { l } = useLanguage()
  const opener = useRef<HTMLElement | null>(null)
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content
          {...contentProps}
          className={clsx('modal', contentProps?.className)}
          inert={!open}
          {...(!description ? { 'aria-describedby': undefined } : {})}
          onPointerDownOutside={(event) => ignoreDialogTriggerPointerDown(event, opener.current)}
          onOpenAutoFocus={(event) => {
            opener.current =
              document.activeElement instanceof HTMLElement ? document.activeElement : null
            contentProps?.onOpenAutoFocus?.(event)
          }}
          onCloseAutoFocus={(event) => {
            contentProps?.onCloseAutoFocus?.(event)
            if (event.defaultPrevented) return
            if (opener.current?.isConnected) {
              event.preventDefault()
              opener.current.focus({ preventScroll: true })
            }
          }}
        >
          <div className="modal-heading">
            {beforeTitle}
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close asChild>
              <IconButton label={l('Close', '关闭')}>
                <X />
              </IconButton>
            </Dialog.Close>
          </div>
          {description && <Dialog.Description className="subtle">{description}</Dialog.Description>}
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
export function FilterCount({ count, announce = false }: { count: number; announce?: boolean }) {
  return (
    <span className="filter-count" aria-hidden={!announce || !count} data-empty={!count}>
      {count}
    </span>
  )
}

export function CheckLabel({
  label,
  checked,
  onChange,
  disabled,
}: {
  label: ReactNode
  checked: boolean
  onChange: (value: boolean) => void
  disabled?: boolean
}) {
  return (
    <label className="check-label">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="check-indicator">
        <Check size={12} />
      </span>
      <span>{label}</span>
    </label>
  )
}
