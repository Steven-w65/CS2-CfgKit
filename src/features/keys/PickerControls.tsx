import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { Check, Search, X } from 'lucide-react'
import { Pressable } from '../../components/Pressable'
import { IconButton } from '../../components/ui'
import type { Translate } from './labels'

// Search expands the scope only when it starts. An explicit category stays in
// effect for the rest of the search and becomes the new browsing category.
export function usePickerScope<T extends string>(initial: T | 'all') {
  const [browse, setBrowse] = useState<T | 'all'>(initial)
  const [query, setQuery] = useState('')
  const [narrow, setNarrow] = useState(false)
  const search = query.trim().toLowerCase()
  const scope = search && !narrow ? 'all' : browse
  function update(text: string) {
    if (!search || !text.trim()) setNarrow(false)
    setQuery(text)
  }
  function select(id: T | 'all') {
    setBrowse(id)
    setNarrow(!!search)
  }
  return { scope, query, search, update, select }
}

export function PickerControls<T extends string>({
  picker,
  t,
  label,
  groupLabel,
  items,
  listId,
  activeId,
  disabled,
  onReset,
  onBlur,
  onNavigate,
}: {
  picker: ReturnType<typeof usePickerScope<T>>
  t: Translate
  label: string
  groupLabel: string
  items: { id: T | 'all'; label: string }[]
  listId: string
  activeId?: string
  disabled?: boolean
  onReset: () => void
  onBlur: () => void
  onNavigate: (e: KeyboardEvent<HTMLInputElement>) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const rail = useRef<HTMLDivElement>(null)
  const composing = useRef(false)
  const update = (q: string) => {
    picker.update(q)
    onReset()
  }
  useLayoutEffect(() => {
    const box = rail.current
    const active = box?.querySelector<HTMLElement>('[aria-pressed=true]')
    if (!box || !active) return
    const offset = active.getBoundingClientRect().left - box.getBoundingClientRect().left
    if (offset < 0 || offset + active.offsetWidth > box.clientWidth) box.scrollLeft += offset
  }, [picker.scope])
  return (
    <>
      <div className="key-search">
        <Search size={16} aria-hidden />
        <input
          ref={input}
          data-initial-focus
          type="search"
          role="combobox"
          aria-label={label}
          placeholder={label}
          aria-expanded="true"
          aria-autocomplete="list"
          autoComplete="off"
          aria-controls={listId}
          aria-activedescendant={activeId}
          value={picker.query}
          disabled={disabled}
          onChange={(e) => update(e.target.value)}
          onCompositionStart={() => {
            composing.current = true
          }}
          onCompositionEnd={() => {
            composing.current = false
          }}
          onBlur={() => {
            onBlur()
            composing.current = false
          }}
          onKeyDown={(e) => {
            if (composing.current || e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return
            onNavigate(e)
          }}
        />
        <IconButton
          className="picker-clear"
          aria-hidden={!picker.query || undefined}
          disabled={disabled || !picker.query}
          label={t('clearSearch')}
          onClick={() => {
            update('')
            input.current?.focus()
          }}
        >
          <X size={14} />
        </IconButton>
      </div>
      <div className="keys-groups binding-categories" role="group" aria-label={groupLabel} ref={rail}>
        {items.map((item) => (
          <Pressable
            key={item.id}
            type="button"
            disabled={disabled}
            feedback="subtle"
            aria-pressed={picker.scope === item.id}
            onClick={() => {
              picker.select(item.id)
              onReset()
            }}
          >
            {item.label}
          </Pressable>
        ))}
      </div>
    </>
  )
}

export function useChoiceList(ids: string[], selected?: string, searching = false) {
  const listId = useId()
  const list = useRef<HTMLDivElement>(null)
  const [cursor, setCursor] = useState<{ id: string; source: 'input' | 'row' }>()
  // A tab stop / quick Enter target is not a keyboard highlight.
  const active = cursor && ids.includes(cursor.id) ? cursor.id : undefined
  const preferred = selected && ids.includes(selected) ? selected : undefined
  const target = active ?? (searching ? ids[0] : preferred) ?? ids[0]
  const idOf = (id: string) => listId + '-' + encodeURIComponent(id)
  const activeId = active && cursor?.source === 'input' ? idOf(active) : undefined
  const initialId = useRef(preferred && idOf(preferred))

  function focusRow(id: string) {
    setCursor({ id, source: 'row' })
  }
  function clear() {
    setCursor(undefined)
  }
  function reset() {
    clear()
    list.current?.scrollTo({ top: 0, behavior: 'instant' })
  }
  function step(key: string, from?: string) {
    if (!ids.length) return
    const down = key === 'ArrowDown'
    const anchor = from ?? active ?? (searching ? ids[0] : undefined)
    const index = anchor ? ids.indexOf(anchor) : down ? -1 : 0
    const next = ids[(index + (down ? 1 : -1) + ids.length) % ids.length]
    if (from) document.getElementById(idOf(next))?.focus({ preventScroll: true })
    else setCursor({ id: next, source: 'input' })
  }
  useLayoutEffect(() => {
    const box = list.current
    const id = activeId ?? initialId.current
    initialId.current = undefined
    const item = id && document.getElementById(id)
    if (box && item) revealOption(box, item)
  }, [activeId])
  return { list, listId, active, activeId, target, idOf, reset, step, clear, focusRow }
}
export function revealOption(box: HTMLElement, item: HTMLElement, behavior: ScrollBehavior = 'instant') {
  // On short screens the list is nested inside another scrollable body.
  const outer = box.closest<HTMLElement>('.binding-scroll, .manual-picker')
  if (outer && outer.scrollHeight > outer.clientHeight) {
    const viewport = outer.getBoundingClientRect()
    const rect = box.getBoundingClientRect()
    // Scroll offsets are rounded to pixels, while a centered dialog can have fractional edges.
    const delta =
      rect.top < viewport.top
        ? Math.floor(rect.top - viewport.top)
        : Math.max(0, Math.ceil(rect.bottom - viewport.bottom))
    if (delta) outer.scrollBy({ top: delta, behavior })
  }
  const header = item.parentElement?.querySelector<HTMLElement>('.picker-heading')?.offsetHeight ?? 0
  const y = item.offsetTop - box.scrollTop
  if (y < header) box.scrollTo({ top: item.offsetTop - header, behavior })
  else if (y + item.offsetHeight > box.clientHeight)
    box.scrollTo({ top: item.offsetTop + item.offsetHeight - box.clientHeight, behavior })
}
export function PickerOption({
  label,
  selected,
  highlighted,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  label: string
  selected: boolean
  highlighted: boolean
}) {
  return (
    <div
      {...props}
      role="option"
      className="menu-row"
      data-pressable="static"
      aria-selected={selected}
      data-highlighted={highlighted || undefined}
    >
      <span>{label}</span>
      {children}
      <span className="choice-indicator" aria-hidden="true">
        {selected && (
          <span>
            <Check size={14} data-choice-check />
          </span>
        )}
      </span>
    </div>
  )
}

export function OptionGroup({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      {label && (
        <div className="picker-heading" aria-hidden>
          {label}
        </div>
      )}
      {children}
    </div>
  )
}
