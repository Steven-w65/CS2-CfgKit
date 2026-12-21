import { useRef, type ReactElement } from 'react'
import { X } from 'lucide-react'
import { Popover } from 'radix-ui'
import { IconButton } from '../../components/ui'
import { useMenuAnchor } from '../../components/menuPlacement'
import { useMenuExit } from '../../components/useMenuExit'
import { inputGroups, keyDefinition, supportedKeys, type KeyInput } from '../../core/keymap'
import { keyNameRank } from './bindingView'
import { keycapLabel, localizedKeyName, translator, type Lang } from './labels'
import {
  usePickerScope,
  useChoiceList,
  PickerControls,
  PickerOption,
  OptionGroup,
} from './PickerControls'

const scopes = ['all', 'keyboard', 'keypad', 'mouse'] as const
const groups = Object.keys(inputGroups) as (keyof typeof inputGroups)[]
const choices = groups.flatMap((group) =>
  supportedKeys
    .filter(({ key }) => keyDefinition(key)?.group === group)
    .sort((a, b) => (keyDefinition(a.key)?.rank ?? 0) - (keyDefinition(b.key)?.rank ?? 0))
    .map((input) => ({
      ...input,
      group,
      scope: group === 'keypad' || group === 'mouse' ? group : 'keyboard',
    })),
)

interface Props {
  lang: Lang
  current?: string
  technical: boolean
  onChoose: (input: KeyInput) => void
}
function KeyOptions({ lang, current, technical, onChoose }: Props) {
  const t = translator(lang)
  const picker = usePickerScope<(typeof scopes)[number]>('all')
  const results = choices
    .filter((item) => picker.scope === 'all' || picker.scope === item.scope)
    .map((item) => ({ ...item, rank: keyNameRank(item.key, picker.search) }))
    .filter((item) => Number.isFinite(item.rank))
    .sort((a, b) => a.rank - b.rank)
  const options = useChoiceList(
    results.map((item) => item.key),
    current,
    !!picker.search,
  )
  const sections = picker.search
    ? [{ label: undefined, items: results }]
    : groups.map((group) => ({
        label: inputGroups[group][lang],
        items: results.filter((item) => item.group === group),
      }))
  return (
    <>
      <div className="manual-title">
        <strong>{t('manual')}</strong>
        <Popover.Close asChild>
          <IconButton label={t('close')}>
            <X size={15} />
          </IconButton>
        </Popover.Close>
      </div>
      <PickerControls
        picker={picker}
        t={t}
        label={t('searchKeys')}
        groupLabel={t('keyGroups')}
        items={scopes.map((id) => ({ id, label: t(id) }))}
        listId={options.listId}
        activeId={options.activeId}
        onReset={options.reset}
        onBlur={options.clear}
        onNavigate={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            const item = results.find((item) => item.key === options.target)
            if (!e.repeat && item) onChoose(item)
          } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault()
            if (results.length) options.step(e.key)
          }
        }}
      />
      <div
        className="key-picker-list choice-viewport"
        ref={options.list}
        role="listbox"
        id={options.listId}
        aria-label={t('chooseKey')}
      >
        {sections.map(
          ({ label, items }) =>
            items.length > 0 && (
              <OptionGroup key={label ?? 'results'} label={label}>
                {items.map((item) => {
                  const name = keycapLabel(item.key)
                  const hint =
                    localizedKeyName(item.key, lang) ?? (item.label !== name ? item.label : undefined)
                  return (
                    <PickerOption
                      key={item.key}
                      label={name}
                      id={options.idOf(item.key)}
                      selected={current === item.key}
                      aria-current={current === item.key || undefined}
                      highlighted={options.active === item.key}
                      onClick={() => onChoose(item)}
                    >
                      {technical ? <code>{item.original}</code> : <small>{hint}</small>}
                    </PickerOption>
                  )
                })}
              </OptionGroup>
            ),
        )}
        {!results.length && (
          <p className="key-muted" role="status">
            {t('noKeys')}
          </p>
        )}
      </div>
      <div className="manual-footer">
        <span>{t('pickHint')}</span>
        <span>{results.length}</span>
      </div>
    </>
  )
}

export function ManualKeyPicker({
  open,
  onOpenChange,
  children,
  onChoose,
  resumeCapture,
  ...props
}: Props & {
  open: boolean
  onOpenChange: (open: boolean) => void
  children: ReactElement
  resumeCapture?: boolean
}) {
  const { anchor, position, restoreFocus } = useMenuAnchor(open, () => onOpenChange(false))
  const { attach, content, changeMenu } = useMenuExit()
  const chosen = useRef(false)
  function toggle(next: boolean) {
    if (next) chosen.current = false
    changeMenu(next)
    onOpenChange(next)
  }
  return (
    <Popover.Root open={open} onOpenChange={toggle}>
      <Popover.Trigger ref={anchor} asChild>
        {children}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          ref={attach}
          className="menu-surface manual-picker"
          aria-label={translator(props.lang)('manual')}
          align="end"
          {...position}
          sticky="always"
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            content.current?.querySelector('input')?.focus({ preventScroll: true })
          }}
          onCloseAutoFocus={(e) => {
            if (chosen.current || resumeCapture) e.preventDefault()
            else restoreFocus(e)
          }}
          onEscapeKeyDown={(e) => {
            if (e.isComposing || e.keyCode === 229) e.preventDefault()
          }}
        >
          <KeyOptions
            {...props}
            onChoose={({ key, original }) => {
              if (chosen.current) return
              chosen.current = true
              changeMenu(false)
              onChoose({ key, original })
            }}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
