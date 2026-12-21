import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { BookOpen, Braces, Download, Search, type LucideIcon } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useLocation, useNavigate } from 'react-router-dom'
import { categoryInfo } from '../app/categories'
import { useLanguage } from '../app/language'
import { motionTiming, useEffectiveMotion } from '../app/motion'
import { Button, ignoreDialogTriggerPointerDown } from './ui'
import { Pressable, PressPart } from './Pressable'
import { keyLabel } from '../core/keymap'
import { parameters } from '../data/catalog'
import { categories, type Category, type Workspace } from '../domain'
import { actionFor, actions } from '../features/keys/actions'
import './configuration-search.css'

interface Result {
  key: string
  suggested?: boolean
  title: string
  code?: string
  search: string
  category?: Category
  target: string
  icon?: LucideIcon
}
const recentKey = 'cfgkit-recent-parameters'
const recentLimit = 3
const persistentSettings = new Set(parameters.map((item) => `parameter:${item.name}`))
const persistentCategories = new Set(categories.map((item) => `category:${item}`))
export function readRecent(): string[] {
  try {
    const items: unknown = JSON.parse(localStorage.getItem(recentKey) || '[]')
    if (!Array.isArray(items)) return []
    const valid = items.filter(
      (item): item is string =>
        typeof item === 'string' &&
        (item.startsWith('parameter:')
          ? persistentSettings.has(item)
          : item.startsWith('category:')
            ? persistentCategories.has(item)
            : /^(action|binding|command):.+/.test(item)),
    )
    const recent = [...new Set(valid)].slice(0, recentLimit)
    if (recent.length !== items.length) localStorage.setItem(recentKey, JSON.stringify(recent))
    return recent
  } catch {
    return []
  }
}
const fold = (text: string) => text.toLowerCase().trim()
function indexed(item: Result) {
  return { item, code: fold(item.code ?? ''), title: fold(item.title), haystack: fold(item.search) }
}
function rank({ code, title, haystack }: ReturnType<typeof indexed>, query: string, words: string[]) {
  if (code === query) return 0
  if (title === query) return 1
  if (title.startsWith(query) || code.startsWith(query)) return 2
  if (haystack.includes(query)) return 3
  return words.every((word) => haystack.includes(word)) ? 4 : Infinity
}
function Highlight({ text, query }: { text: string; query: string }) {
  const index = query ? text.toLowerCase().indexOf(query) : -1
  return index < 0 ? (
    text
  ) : (
    <>
      {text.slice(0, index)}
      <mark>{text.slice(index, index + query.length)}</mark>
      {text.slice(index + query.length)}
    </>
  )
}

function PaletteBody({
  workspace,
  composing,
  onSelect,
}: {
  workspace: Workspace
  composing: RefObject<boolean>
  onSelect: (item: Result) => void
}) {
  const { l, label } = useLanguage()
  const { pathname } = useLocation()
  const [query, setQuery] = useState('')
  const [activeKey, setActiveKey] = useState<string>()
  const [history] = useState(readRecent)
  const input = useRef<HTMLInputElement>(null)
  const listId = useId()
  const list = useRef<HTMLUListElement>(null)
  const motion = useEffectiveMotion()
  const listHeight = useRef<number | undefined>(undefined)
  const layoutAnimation = useRef<Animation | null>(null)
  const normalized = fold(query)
  const records = useMemo(() => {
    const parameterItems: Result[] = parameters.map((p) => ({
      key: `parameter:${p.name}`,
      title: label(p.label),
      code: p.name,
      suggested: p.suggested,
      search: [p.label.en, p.label.zh, p.name, ...(p.aliases ?? []), ...(p.storageKeys ?? [])].join(' '),
      category: p.category,
      target: p.name,
    }))
    const keysByAction = new Map<string, string[]>()
    for (const binding of Object.values(workspace.bindings)) {
      if (!binding.command) continue
      const command = actionFor(binding.command)?.command ?? binding.command
      const keys = keysByAction.get(command) ?? []
      keys.push(keyLabel(binding.key))
      keysByAction.set(command, keys)
    }
    const operationItems: Result[] = actions.map((a) => {
      const keys = keysByAction.get(a.command) ?? []
      return {
        key: `action:${a.command}`,
        title: label(a.label),
        code: a.command,
        suggested: a.suggested,
        search: `${a.label.en} ${a.label.zh} ${a.command} ${a.aliases?.join(' ') ?? ''} ${keys.join(' ')}`,
        category: 'keys',
        target: a.command,
      }
    })
    const keyItems: Result[] = Object.values(workspace.bindings).map((b) => ({
      key: `binding:${b.key}`,
      title: keyLabel(b.key),
      code: b.command ?? b.original,
      search: `${b.key} ${keyLabel(b.key)} ${b.original} ${b.command ?? ''} ${b.note ?? ''}`,
      category: 'keys',
      target: b.key,
    }))
    const customItems: Result[] = workspace.commands.map((c) => ({
      key: `command:${c.id}`,
      title: l('Custom command', '自定义指令'),
      code: c.text,
      search: c.text,
      category: 'advanced',
      target: c.id,
    }))
    const categoryItems: Result[] = categories.map((id) => {
      const entry = categoryInfo[id].label
      return {
        key: `category:${id}`,
        title: label(entry),
        icon: categoryInfo[id].icon,
        search: `${entry.en} ${entry.zh}`,
        target: `/editor/${id}`,
      }
    })
    return [...parameterItems, ...operationItems, ...keyItems, ...customItems, ...categoryItems]
  }, [l, label, workspace.bindings, workspace.commands])
  const searchIndex = useMemo(() => records.map(indexed), [records])
  const groups = useMemo(() => {
    const words = normalized.split(/\s+/)
    const suggestions = history.flatMap((key) => records.find((item) => item.key === key) ?? [])
    const common = records.filter((item) => item.suggested && !history.includes(item.key))
    const shortcuts: Result[] = [
      {
        key: 'page:export',
        title: l('Export configuration', '导出配置'),
        search: '',
        target: '/export',
        icon: Download,
      },
      {
        key: 'page:preview',
        title: l('CFG source', 'CFG 源码'),
        search: '',
        target: '/preview',
        icon: Braces,
      },
      { key: 'page:guide', title: l('Guide', '使用指南'), search: '', target: '/guide', icon: BookOpen },
    ].filter((item) => item.target !== pathname)
    return normalized
      ? [
          {
            title: l('Results', '搜索结果'),
            items: [...searchIndex, ...shortcuts.map((item) => indexed({ ...item, search: item.title }))]
              .map((row) => ({ item: row.item, rank: rank(row, normalized, words) }))
              .filter((entry) => Number.isFinite(entry.rank))
              .sort((a, b) => a.rank - b.rank)
              .slice(0, 40)
              .map((entry) => entry.item),
          },
        ]
      : [
          { title: l('Recently visited', '最近访问'), items: suggestions },
          { title: l('Common settings', '常用配置'), items: common },
          { title: l('Actions', '常用功能'), items: shortcuts },
        ]
  }, [l, history, normalized, pathname, records, searchIndex])
  const items = groups.flatMap((group) => group.items)
  const activeItem = items.find((item) => item.key === activeKey)
  const selected = activeItem ?? items[0]
  const resultKey = items.map((item) => item.key).join('\n')
  const optionId = (item: Result) => `${listId}-${encodeURIComponent(item.key)}`
  const selectedId = selected ? optionId(selected) : undefined

  // The input is replaced on a new open, even if Radix is still holding the prior exit.
  useLayoutEffect(() => {
    input.current?.focus({ preventScroll: true })
  }, [])

  useLayoutEffect(() => {
    const element = list.current
    if (!element) return
    const animatingHeight = layoutAnimation.current ? element.getBoundingClientRect().height : undefined
    layoutAnimation.current?.cancel()
    layoutAnimation.current = null
    const height = element.getBoundingClientRect().height
    const previous = animatingHeight ?? listHeight.current
    listHeight.current = height
    if (
      motion !== 'full' ||
      document.hidden ||
      previous === undefined ||
      Math.abs(height - previous) < 1 ||
      Math.abs(height - previous) > 120 ||
      element.scrollHeight > element.clientHeight + 1
    )
      return
    const animation = element.animate(
      [{ height: `${previous}px` }, { height: `${height}px` }],
      motionTiming('fast'),
    )
    layoutAnimation.current = animation
    animation.onfinish = () => {
      if (layoutAnimation.current === animation) layoutAnimation.current = null
    }
  }, [motion, resultKey])

  useLayoutEffect(
    () => () => {
      layoutAnimation.current?.cancel()
    },
    [],
  )

  useLayoutEffect(() => {
    const element = list.current
    const option = selectedId ? document.getElementById(selectedId) : undefined
    if (!element || !option) return
    const viewport = element.getBoundingClientRect()
    const row = option.getBoundingClientRect()
    if (row.top < viewport.top) element.scrollTop += row.top - viewport.top
    else if (row.bottom > viewport.bottom) element.scrollTop += row.bottom - viewport.bottom
  }, [resultKey, selectedId])

  return (
    <>
      <div className="palette-input">
        <Search size={19} />
        <input
          aria-label={l('Search configuration', '搜索配置')}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={selectedId}
          autoComplete="off"
          placeholder={l('Search settings, commands or keys…', '搜索设置、指令或键位…')}
          ref={input}
          value={query}
          onCompositionStart={() => {
            composing.current = true
          }}
          onCompositionEnd={() => {
            composing.current = false
          }}
          onChange={(event) => {
            setQuery(event.target.value)
            setActiveKey(activeItem?.key)
          }}
          onKeyDown={(event) => {
            if (composing.current || event.nativeEvent.isComposing || event.keyCode === 229) return
            if (event.key === 'Enter' && selected) {
              event.preventDefault()
              onSelect(selected)
            }
            if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && selected) {
              event.preventDefault()
              const next =
                (items.indexOf(selected) + (event.key === 'ArrowDown' ? 1 : -1) + items.length) %
                items.length
              setActiveKey(items[next].key)
            }
          }}
        />
        <Dialog.Close asChild>
          <Pressable
            type="button"
            feedback="subtle"
            className="palette-close"
            aria-label={l('Close search', '关闭搜索')}
          >
            <kbd>Esc</kbd>
          </Pressable>
        </Dialog.Close>
      </div>
      <ul
        id={listId}
        ref={list}
        role="listbox"
        aria-label={l('Configuration results', '配置搜索结果')}
        className="palette-results"
      >
        {groups
          .filter((group) => group.items.length)
          .map((group) => (
            <li role="group" aria-label={group.title} key={group.title}>
              <div className="palette-group-heading" aria-hidden>
                {group.title}
              </div>
              {group.items.map((item) => {
                const active = selected?.key === item.key
                const Icon = item.icon ?? (item.category ? categoryInfo[item.category].icon : Braces)
                return (
                  <div
                    key={item.key}
                    id={optionId(item)}
                    role="option"
                    aria-selected={active}
                    className="palette-option"
                    onPointerMove={(event) => {
                      if (event.pointerType === 'mouse' && (event.movementX || event.movementY))
                        setActiveKey(item.key)
                    }}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => onSelect(item)}
                  >
                    <Icon size={16} aria-hidden="true" />
                    <span>
                      <strong>
                        <Highlight text={item.title} query={normalized} />
                      </strong>
                      {item.code && (
                        <code>
                          <Highlight text={item.code} query={normalized} />
                        </code>
                      )}
                    </span>
                    {item.category && <small>{label(categoryInfo[item.category].label)}</small>}
                    <span className="palette-enter" aria-hidden="true">
                      {active && <kbd>Enter</kbd>}
                    </span>
                  </div>
                )
              })}
            </li>
          ))}
        {items.length === 0 && (
          <li role="presentation" className="palette-empty">
            <p role="status">{l('No matching results.', '没有匹配的结果。')}</p>
          </li>
        )}
      </ul>
      <div className="palette-footer">
        <span>
          <kbd>↑</kbd> <kbd>↓</kbd> {l('Select', '选择')}
        </span>
        <span>
          <kbd>Enter</kbd> {l('Open', '跳转')}
        </span>
        <span>
          <kbd>Esc</kbd> {l('Close', '关闭')}
        </span>
      </div>
    </>
  )
}

export function ConfigurationSearch({
  workspace,
  capturing,
}: {
  workspace: Workspace
  capturing: RefObject<boolean>
}) {
  const { l } = useLanguage()
  useEffect(() => {
    readRecent()
  }, [])
  const [{ open, session }, setPalette] = useState({ open: false, session: 0 })
  const composing = useRef(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const restoreFocus = useRef(false)
  const navigate = useNavigate()
  const location = useLocation()
  const shortcut = /Mac/i.test(navigator.platform) ? '⌘ K' : 'Ctrl K'
  useLayoutEffect(() => {
    if (!open && restoreFocus.current) {
      restoreFocus.current = false
      trigger.current?.focus({ preventScroll: true })
    }
  }, [open])

  function close(returnToTrigger: boolean) {
    restoreFocus.current = returnToTrigger
    composing.current = false
    setPalette((state) => ({ ...state, open: false }))
  }

  useEffect(() => {
    function hotkey(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.isComposing ||
        event.keyCode === 229 ||
        composing.current ||
        capturing.current
      )
        return
      if (event.target instanceof Element) {
        const dialog = event.target.closest('[role="dialog"], dialog[open]')
        if (dialog && !dialog.matches('.command-palette[data-state="closed"]')) return
      }
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPalette((state) => (state.open ? state : { open: true, session: state.session + 1 }))
      }
    }
    window.addEventListener('keydown', hotkey)
    return () => window.removeEventListener('keydown', hotkey)
  }, [capturing])
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(value) => {
        if (!value) close(true)
        else if (!capturing.current)
          setPalette((state) => (state.open ? state : { open: true, session: state.session + 1 }))
      }}
    >
      <Dialog.Trigger asChild>
        <Button
          ref={trigger}
          split
          type="button"
          variant="ghost"
          className="top-search"
          aria-label={l('Search configuration', '搜索配置')}
          aria-keyshortcuts="Control+k Meta+k"
          title={`${l('Search configuration', '搜索配置')} (${shortcut})`}
        >
          <PressPart>
            <Search size={16} />
          </PressPart>
          <PressPart className="search-shortcut">
            <kbd aria-hidden="true">{shortcut}</kbd>
          </PressPart>
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay palette-overlay" />
        <Dialog.Content
          className="modal command-palette"
          inert={!open}
          aria-describedby={undefined}
          onPointerDownOutside={(event) => ignoreDialogTriggerPointerDown(event, trigger.current)}
          onOpenAutoFocus={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => {
            if (composing.current || event.isComposing || event.keyCode === 229) event.preventDefault()
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
          }}
        >
          <Dialog.Title className="sr-only">{l('Search configuration', '搜索配置')}</Dialog.Title>
          <PaletteBody
            key={session}
            workspace={workspace}
            composing={composing}
            onSelect={(item) => {
              if (!item.key.startsWith('page:')) {
                try {
                  localStorage.setItem(
                    recentKey,
                    JSON.stringify(
                      [item.key, ...readRecent().filter((key) => key !== item.key)].slice(
                        0,
                        recentLimit,
                      ),
                    ),
                  )
                } catch {
                  /* search works when storage is unavailable */
                }
              }
              close(false)
              const to = item.category
                ? `/editor/${item.category}?focus=${encodeURIComponent(item.target)}`
                : item.target
              navigate(to, {
                state: { returnTo: location.pathname + location.search, returnScroll: window.scrollY },
              })
            }}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
