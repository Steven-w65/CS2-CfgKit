import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type CompositionEvent,
  type ReactNode,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { Popover } from 'radix-ui'
import { ChevronDown, X } from 'lucide-react'
import { commandAliasLabel, useLanguage, type Language } from '../../app/language'
import type { Issue } from '../../core/policy'
import { MotionDisclosure } from '../MotionDisclosure'
import { CommandStatus } from '../CommandStatus'
import { Pressable } from '../Pressable'
import { menuPosition } from '../menuPlacement'
import { useMenuExit } from '../useMenuExit'
import { commandAtCaret } from '../../core/parse'
import { fetchConsoleSnapshot, getLoadedConsoleSnapshot } from '../../data/consoleSnapshot'
import { registeredConVar, type ConsoleRow } from '../../data/consoleRows'
import type { ConsoleSnapshot } from '../../data/consoleTypes'
import { commandSuggestions, completeName, type Suggestion } from './commandSuggestions'
import { actionFor } from '../../data/bindingActions'
import { regularMenuHeight, useSuggestionPlacement } from './placement'
import './command-input.css'

function description(row: ConsoleRow, lang: Language) {
  return (
    row.definition?.description?.[lang] ||
    row.definition?.label[lang] ||
    row.raw?.help ||
    actionFor(row.name)?.label[lang]
  )
}

function SuggestionDetails({ row, snapshot }: { row: ConsoleRow; snapshot: ConsoleSnapshot }) {
  const { lang, l } = useLanguage()
  const variable = registeredConVar(row)
  const source = row.raw
    ? snapshot.source.repository
    : row.definition
      ? l('Local preset', '本地预设')
      : l('Game actions', '游戏操作')
  return (
    <div className="suggestion-details" data-menu-scroll>
      {row.raw?.help && <p>{row.raw.help}</p>}
      {row.definition?.description && <p>{row.definition.description[lang]}</p>}
      {variable && (
        <span>
          {l('Type', '类型')} · {variable.value_type} · {l('Console default', '控制台默认值')} ·{' '}
          <code>{variable.default}</code>
          {(variable.min !== null || variable.max !== null) && (
            <>
              · {l('Range', '范围')} · {variable.min ?? '…'} – {variable.max ?? '…'}
            </>
          )}
        </span>
      )}
      {!!row.flags.length && (
        <span>
          {l('Flags', '标志')} · {row.flags.join(', ')}
        </span>
      )}
      <span>
        {l('Source', '来源')} · {source} · Steam Build {snapshot.meta.build_id}
      </span>
    </div>
  )
}

type Field = HTMLInputElement | HTMLTextAreaElement

function commandFor(field: Field, trigger: 'auto' | 'manual') {
  const caret = field.selectionStart ?? 0
  const selectionEnd = field.selectionEnd ?? caret
  const command = commandAtCaret(field.value, caret, selectionEnd, trigger)
  return command && { ...command, caret, selectionEnd }
}

// Radix listens for Escape before React dispatches the key to the field.
export function protectCommandInput(event: KeyboardEvent) {
  const target = event.target
  const pending =
    (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) &&
    target.getAttribute('aria-busy') === 'true'
  if (pending || event.isComposing || event.keyCode === 229) event.preventDefault()
}

export function CommandInput({
  value,
  onChange,
  disabled,
  invalid,
  issue,
  multiline = false,
  feedback,
  aliases,
  open,
}: {
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  invalid?: boolean
  issue?: Issue
  multiline?: boolean
  feedback?: ReactNode
  aliases: ReadonlySet<string>
  open: boolean
}) {
  const { lang, l } = useLanguage()
  const input = useRef<Field>(null)
  const attachInput = useCallback((node: Field | null) => {
    input.current = node
  }, [])
  const toggleButton = useRef<HTMLButtonElement>(null)
  const [available, setAvailable] = useState(false)
  const fieldId = useId()
  const completionCaret = useRef<number | null>(null)
  const composing = useRef(false)
  const list = useId()
  const [span, setSpan] = useState<ReturnType<typeof commandFor>>()
  const [snapshot, setSnapshot] = useState<ConsoleSnapshot | undefined>(getLoadedConsoleSnapshot)
  const [failed, setFailed] = useState(false)
  const [cursor, setCursor] = useState<number>()
  const [keyboardChoice, setKeyboardChoice] = useState(false)
  const [details, setDetails] = useState(false)
  const shown = !!span && !disabled && open
  // Mount the positioned surface at its result size, never at a temporary loading height.
  const loading = shown && !snapshot && !failed
  const placement = useSuggestionPlacement(input, shown && !loading)
  const expanded = !!placement && placement.height > 10 && shown && !loading
  const { attach, changeMenu } = useMenuExit()
  const validationInMenu = issue && expanded && placement.side === 'bottom'
  const validationId = issue ? list + '-validation' : undefined
  const options = useMemo(
    () => (snapshot && span ? commandSuggestions(snapshot, span.query, aliases) : []),
    [snapshot, span, aliases],
  )
  const index = cursor ?? 0
  const current = options[index]
  const currentId = current ? list + '-' + index : undefined

  useEffect(() => {
    if (!shown || snapshot) return
    let live = true
    void fetchConsoleSnapshot().then(
      (data) => {
        if (live) setSnapshot(data)
      },
      () => {
        if (live) setFailed(true)
      },
    )
    return () => {
      live = false
    }
  }, [shown, snapshot])
  function syncAvailability(node: Field) {
    setAvailable(!composing.current && !!commandFor(node, 'manual'))
  }
  useLayoutEffect(() => {
    const node = input.current
    if (!node || !open) return
    const caret = completionCaret.current
    completionCaret.current = null
    if (caret !== null && node === document.activeElement) node.setSelectionRange(caret, caret)
    syncAvailability(node)
  }, [value, open, span])
  useLayoutEffect(() => {
    if (!currentId || !shown) return
    const item = document.getElementById(currentId)
    if (item && cursor !== undefined) item.scrollIntoView({ block: 'nearest' })
    else if (item?.parentElement) item.parentElement.scrollTop = 0
  }, [currentId, shown, cursor, span, details])

  function close() {
    if (shown) changeMenu(false)
    setSpan(undefined)
    setDetails(false)
    setKeyboardChoice(false)
    setCursor(undefined)
  }
  function search(node: Field, trigger: 'auto' | 'manual' = 'auto') {
    if (composing.current || disabled || !open) return
    const next = commandFor(node, trigger)
    if (!next) {
      close()
      return
    }
    if (!shown) {
      changeMenu(true)
      setFailed(false)
    }
    setSpan(next)
    setDetails(false)
    setKeyboardChoice(false)
    setCursor(undefined)
  }
  function toggle() {
    const node = input.current
    if (!node || disabled || !open || composing.current) return
    node.focus({ preventScroll: true })
    if (shown) close()
    else search(node, 'manual')
  }
  function accept(item: Suggestion) {
    const node = input.current
    if (!node || !span || composing.current) return
    const token = commandFor(node, 'manual')
    if (token?.start !== span.start || token.end !== span.end || token.query !== span.query) {
      close()
      return
    }
    completionCaret.current = span.start + item.name.length
    onChange(completeName(node.value, span, item.name))
    close()
    node.focus({ preventScroll: true })
  }
  function navigate(event: ReactKeyboardEvent<Field>) {
    if (composing.current || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return
    if (event.ctrlKey && event.code === 'Space') {
      event.preventDefault()
      if (!event.repeat) toggle()
      return
    }
    if (!shown) {
      if (!multiline && event.key === 'ArrowDown') {
        event.preventDefault()
        search(event.currentTarget)
      }
      return
    }
    const arrow = event.key === 'ArrowDown' || event.key === 'ArrowUp'
    if (
      multiline &&
      ((event.key === 'Enter' && (!keyboardChoice || !current || event.shiftKey)) ||
        (arrow && (!current || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey)))
    ) {
      // Let the textarea handle new lines, selections and navigation without a match.
      close()
      return
    }
    if (loading && event.key === 'Escape') {
      event.preventDefault()
      close()
    } else if (arrow) {
      event.preventDefault()
      setKeyboardChoice(true)
      if (options.length)
        setCursor((index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length)
    } else if (
      event.key === 'Enter' ||
      (event.key === 'Tab' &&
        !event.shiftKey &&
        current &&
        (multiline || (keyboardChoice && cursor !== undefined)))
    ) {
      event.preventDefault()
      if (current && !event.repeat) accept(current)
    } else if (event.key === 'F1' && current?.row) {
      event.preventDefault()
      setDetails(!details)
    } else if (['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Tab'].includes(event.key)) close()
  }
  const field = {
    id: fieldId,
    ref: attachInput,
    spellCheck: false,
    autoComplete: 'off',
    autoCapitalize: 'off',
    autoCorrect: 'off',
    'aria-autocomplete': 'list',
    'aria-keyshortcuts': 'Control+Space',
    'aria-busy': loading || undefined,
    'aria-controls': expanded ? list : undefined,
    'aria-activedescendant': expanded ? currentId : undefined,
    value,
    disabled,
    'aria-invalid': invalid,
    onChange: (event: ChangeEvent<Field>) => {
      onChange(event.currentTarget.value)
      search(event.currentTarget)
    },
    onCompositionStart: () => {
      composing.current = true
      setAvailable(false)
      close()
    },
    onCompositionEnd: (event: CompositionEvent<Field>) => {
      composing.current = false
      syncAvailability(event.currentTarget)
      search(event.currentTarget)
    },
    onKeyDown: navigate,
    onFocus: (e: React.FocusEvent<Field>) => syncAvailability(e.currentTarget),
    onSelect: (e: React.SyntheticEvent<Field>) => {
      const node = e.currentTarget
      syncAvailability(node)
      // Mouse-up on a suggestion can re-emit the original selection before click.
      if (span && (node.selectionStart !== span.caret || node.selectionEnd !== span.selectionEnd))
        close()
    },
    onClick: () => {
      if (shown) close()
    },
    onBlur: () => {
      composing.current = false
      close()
    },
  } as const

  const label = multiline ? l('Command expression', '指令表达式') : l('Console Command', '控制台指令')
  const heading = (
    <div className="command-field-heading">
      <div className="command-field-label">
        {loading ? (
          <span className="subtle" role="status">
            {l('Searching local data…', '正在搜索本地数据…')}
          </span>
        ) : (
          (feedback ?? <label htmlFor={fieldId}>{label}</label>)
        )}
      </div>
      <Pressable
        ref={toggleButton}
        type="button"
        className="suggestion-toggle"
        feedback="subtle"
        aria-label={l('Command suggestions', '指令建议')}
        aria-pressed={shown}
        aria-expanded={expanded}
        aria-controls={expanded ? list : undefined}
        disabled={!available || disabled || !open}
        onPointerDown={(e) => e.preventDefault()}
        onClick={toggle}
      >
        {l('Suggestions', '指令建议')}
        <span className="suggestion-shortcut" aria-hidden="true">
          <kbd>Ctrl</kbd> + <kbd>{l('Space', '空格')}</kbd>
        </span>
      </Pressable>
    </div>
  )
  return (
    <Popover.Root
      open={expanded}
      onOpenChange={(next) => {
        if (!next) close()
      }}
    >
      {multiline ? (
        <>
          {heading}
          <Popover.Anchor asChild>
            <textarea
              {...field}
              className="mono advanced-command-input"
              aria-label={label}
              aria-haspopup="listbox"
              placeholder={'fps_max 300\nalias quiet "volume 0.2"'}
            />
          </Popover.Anchor>
        </>
      ) : (
        <div className="command-input-field" data-validation-in-menu={validationInMenu || undefined}>
          {heading}
          <Popover.Anchor asChild>
            <input
              {...field}
              data-initial-focus
              className="mono"
              role="combobox"
              aria-expanded={expanded}
              aria-label={label}
              aria-describedby={validationId}
              placeholder={l('Search or enter a console command…', '搜索或输入控制台指令…')}
            />
          </Popover.Anchor>
          {issue && (
            <CommandStatus id={validationInMenu ? undefined : validationId} issue={issue} lang={lang} />
          )}
        </div>
      )}
      <Popover.Portal>
        <Popover.Content
          ref={attach}
          role="presentation"
          className="menu-surface command-suggestions"
          {...menuPosition}
          align="start"
          side={placement?.side}
          sideOffset={placement?.offset}
          avoidCollisions={false}
          style={{ '--suggestion-space': placement?.height + 'px' } as CSSProperties}
          data-compact={placement && placement.height < regularMenuHeight ? '' : undefined}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(event) => {
            const target = event.detail.originalEvent.target
            if (target instanceof Node && toggleButton.current?.contains(target)) event.preventDefault()
          }}
          onMouseDown={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => {
            e.preventDefault()
            if (!composing.current && !e.isComposing && e.keyCode !== 229) close()
          }}
        >
          <div className="suggestion-title">
            {validationInMenu ? (
              <CommandStatus id={validationId} issue={issue} lang={lang} />
            ) : (
              <span>
                {options.length
                  ? multiline
                    ? l('↑ ↓ Select · Tab Complete · Esc Close', '↑ ↓ 选择 · Tab 补全 · Esc 关闭')
                    : l('↑ ↓ Select · Enter Complete · Esc Close', '↑ ↓ 选择 · Enter 补全 · Esc 关闭')
                  : l('Command suggestions', '指令建议')}
              </span>
            )}
            {current?.row && (
              <Pressable
                type="button"
                tabIndex={-1}
                feedback="subtle"
                aria-expanded={details}
                onClick={() => setDetails(!details)}
              >
                {l('Details', '详情')} <span aria-hidden>· F1</span>{' '}
                <ChevronDown className="motion-chevron" size={13} />
              </Pressable>
            )}
            {placement?.side === 'top' && (
              <Pressable
                type="button"
                tabIndex={-1}
                feedback="subtle"
                aria-label={l('Close suggestions', '收起指令建议')}
                className="suggestion-close"
                onClick={close}
              >
                <X size={14} aria-hidden="true" />
              </Pressable>
            )}
          </div>
          <div
            id={list}
            role="listbox"
            className="choice-viewport"
            aria-label={l('Command suggestions', '指令建议')}
          >
            {options.map(({ name, row }, i) => {
              const hint = row
                ? description(row, lang)
                : l('Alias defined in this workspace', '当前工作区的自定义指令别名')
              return (
                <div
                  className="menu-row"
                  role="option"
                  key={(row?.kind ?? 'alias') + name}
                  id={list + '-' + i}
                  data-highlighted={(keyboardChoice && index === i) || undefined}
                  aria-selected={index === i}
                  onPointerMove={(e) => {
                    if (e.pointerType === 'mouse' && (keyboardChoice || index !== i)) {
                      setKeyboardChoice(false)
                      setCursor(i)
                    }
                  }}
                  onClick={() => accept(options[i])}
                >
                  <div>
                    <code title={name}>{name}</code>
                    {hint && <small title={hint}>{hint}</small>}
                  </div>
                  <span>
                    {!row
                      ? commandAliasLabel[lang]
                      : row.kind === 'command'
                        ? l('Command', '指令')
                        : 'ConVar'}
                  </span>
                </div>
              )
            })}
          </div>
          {!options.length && (
            <div className="suggestion-message" role="status">
              {failed
                ? l(
                    'Local suggestions unavailable. You can still type a command.',
                    '本地建议暂不可用，仍可手动输入。',
                  )
                : l(
                    'No matching commands. You can still enter a command manually.',
                    '未找到匹配指令，仍可手动输入。',
                  )}
            </div>
          )}
          <MotionDisclosure open={!!(snapshot && details && current?.row)}>
            {snapshot && current?.row && <SuggestionDetails row={current.row} snapshot={snapshot} />}
          </MotionDisclosure>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
