import { menuPosition } from '../../components/menuPlacement'
import { useState, type MouseEvent, type ReactElement } from 'react'
import { Copy, Ellipsis, Keyboard, RotateCcw, Unlink, ListFilter, List, Pencil } from 'lucide-react'
import { Tooltip } from 'radix-ui'
import { ActionMenu, MenuItem, MenuDivider } from '../../components/ActionMenu'
import { useMenuExit } from '../../components/useMenuExit'
import { IconButton } from '../../components/ui'
import { Pressable } from '../../components/Pressable'
import type { Binding } from '../../domain'
import { actionFor } from './actions'
import { bindingName, bindingState } from './bindingView'
import { keycapLabel, localizedKeyName, translator } from './labels'
import type { Lang } from './labels'

export interface KeyInfo {
  code: string
  binding?: Binding
  lang: Lang
  changed: boolean
  conflict: boolean
  technical: boolean
}

export function KeyTooltip({
  info,
  children,
  changeKey,
}: {
  info: KeyInfo
  children: ReactElement
  changeKey?: boolean
}) {
  const { code, binding, lang, technical, changed, conflict } = info
  const t = translator(lang)
  const { attach, changeMenu } = useMenuExit()
  const name = bindingName(binding, lang, t)
  const localized = localizedKeyName(code, lang)
  return (
    <Tooltip.Root onOpenChange={changeMenu}>
      <Tooltip.Trigger
        asChild
        onFocus={(event) => {
          if (!event.currentTarget.matches(':focus-visible')) event.preventDefault()
        }}
      >
        {children}
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content ref={attach} className="motion-tooltip key-tooltip" {...menuPosition}>
          <strong>
            {keycapLabel(code)}
            {localized && ' · ' + localized}
          </strong>
          <span>{name}</span>
          {binding?.command && name !== binding.command && (technical || binding.note) && (
            <code>{binding.command}</code>
          )}
          {changeKey && <span>{t('clickToChange')}</span>}
          {changed && <span>{t('modified')}</span>}
          {conflict && <span className="key-tooltip-warning">{t('warning')}</span>}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}

export interface KeyCommands {
  edit: (trigger?: HTMLElement) => void
  restoreInitial?: () => void
  restoreGame?: () => void
  knownDefault: boolean
  copy?: () => void
  unbind?: () => void
  locate?: () => void
}

export function KeyMenu({
  info,
  commands,
  open,
  onOpenChange,
  disabled,
  record,
  choose,
}: {
  info: KeyInfo
  commands: KeyCommands
  open?: boolean
  onOpenChange?: (value: boolean) => void
  disabled?: boolean
  record?: (trigger?: HTMLElement) => void
  choose?: () => void
}) {
  const t = translator(info.lang)
  const custom = !!record && !actionFor(info.binding?.command)
  return (
    <ActionMenu
      modal={false}
      open={open}
      onOpenChange={onOpenChange}
      contentClassName={record ? 'key-menu keycap-menu' : 'key-menu'}
      trigger={
        <IconButton
          label={t('more') + ' · ' + keycapLabel(info.code)}
          className={record ? 'key-more' : undefined}
          disabled={disabled}
        >
          <Ellipsis size={16} />
        </IconButton>
      }
    >
      {custom && (
        <MenuItem onSelect={() => commands.edit()}>
          <Pencil size={15} />
          {t('edit')}
        </MenuItem>
      )}
      {record && (
        <MenuItem onSelect={() => record()}>
          <Keyboard size={15} />
          {t(custom ? 'changeKey' : 'record')}
        </MenuItem>
      )}
      {choose && (
        <MenuItem onSelect={choose}>
          <ListFilter size={15} />
          {t('manual')}
        </MenuItem>
      )}
      <MenuItem disabled={!commands.locate} onSelect={commands.locate}>
        {record ? <Keyboard size={15} /> : <List size={15} />}
        {t(record ? 'viewKeyboard' : 'viewAction')}
      </MenuItem>
      <MenuDivider />
      <MenuItem disabled={!commands.copy} onSelect={commands.copy}>
        <Copy size={15} />
        {t('copy')}
      </MenuItem>
      <MenuDivider />
      <MenuItem
        disabled={!commands.restoreInitial}
        onSelect={commands.restoreInitial}
        title={t('restoreHint')}
      >
        <RotateCcw size={15} />
        {t('initial')}
      </MenuItem>
      <MenuItem
        disabled={!commands.restoreGame}
        onSelect={commands.restoreGame}
        title={commands.knownDefault ? undefined : t('unknownDefault')}
      >
        <RotateCcw size={15} />
        {t('game')}
      </MenuItem>
      <MenuDivider />
      <MenuItem className="key-destructive" disabled={!commands.unbind} onSelect={commands.unbind}>
        <Unlink size={15} />
        {t('unbind')}
      </MenuItem>
    </ActionMenu>
  )
}

export function Keycap(props: KeycapProps | { code: string }) {
  if ('code' in props) return <span className="keycap">{keycapLabel(props.code)}</span>
  return <InteractiveKeycap {...props} />
}

function InteractiveKeycap({ info, id, replacing, disabled, record, choose, commands }: KeycapProps) {
  const [open, setOpen] = useState(false)
  const { code, lang, binding } = info
  const t = translator(lang)
  const context = (event: MouseEvent) => {
    if (disabled) return
    event.preventDefault()
    setOpen(true)
  }
  return (
    <span className="keycap-wrap" data-key-motion-item={code} data-replacing={replacing || undefined}>
      <KeyTooltip info={info} changeKey>
        <Pressable
          type="button"
          feedback="keycap"
          className="keycap"
          data-key-trigger={id}
          data-modified={info.changed}
          data-conflict={info.conflict}
          disabled={disabled}
          aria-description={[
            localizedKeyName(code, lang),
            t(bindingState(binding)),
            t('changeKey'),
            info.changed && t('modified'),
            info.conflict && t('warning'),
          ]
            .filter(Boolean)
            .join(' · ')}
          onContextMenu={context}
          onKeyDown={(event) => {
            if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
              event.preventDefault()
              setOpen(true)
            }
          }}
          onClick={(event) => record(event.currentTarget)}
        >
          {keycapLabel(code)}
        </Pressable>
      </KeyTooltip>
      {!replacing && (
        <KeyMenu {...{ info, commands, open, onOpenChange: setOpen, disabled, record, choose }} />
      )}
    </span>
  )
}

interface KeycapProps {
  info: KeyInfo
  id: string
  replacing?: boolean
  disabled: boolean
  record: (trigger?: HTMLElement) => void
  choose: () => void
  commands: KeyCommands
}
