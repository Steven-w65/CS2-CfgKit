import { menuPosition } from '../../components/menuPlacement'
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  ChevronRight,
  Ellipsis,
  Plus,
  Redo2,
  RotateCcw,
  TriangleAlert,
  Undo2,
  Pencil,
} from 'lucide-react'
import { DropdownMenu, Tooltip } from 'radix-ui'
import { motionTiming } from '../../app/motion'
import { copyWithNotice, notify, dismissBindingNotice, type NoticeAction } from '../../app/notices'
import { ActionMenu } from '../../components/ActionMenu'
import { DialogActions, Button, IconButton, PageHeader } from '../../components/ui'
import { Pressable } from '../../components/Pressable'
import { checkedCommands } from '../../core/commandPlan'
import { bindingLine } from '../../core/serialize'
import { CommandStatus } from '../../components/CommandStatus'
import { isBindingRecord, resolveRecord, presetBindings } from '../../core/workspace'
import { keyInput, normalizeKey } from '../../core/keymap'
import type { KeyInput } from '../../core/keymap'
import type { Binding, BindingHistory, Workspace } from '../../domain'
import { actionFor, groupFor, groupNames } from './actions'
import type { ActionGroup } from './actions'
import {
  appendHistory,
  bindingChanged,
  rebind,
  redoHistory,
  restoreBindings,
  unbind,
  undoHistory,
} from './bindingEdits'
import type { Bindings, RebindRequest } from './bindingEdits'
import { BindingEditor } from './BindingEditor'
import { CaptureControl } from './CaptureControl'
import { KeyInspector } from './KeyInspector'
import {
  indexBindings,
  filterBindings,
  noFilters,
  checkBindingCommand,
  resetKeys,
  bindingName,
  rowId,
  type KeyFilters,
} from './bindingView'
import { KeyboardBoard, isVisiblePhysicalKey } from './KeyboardBoard'
import { KeyToolbar } from './KeyToolbar'
import type { KeyView } from './KeyToolbar'
import { Keycap, type KeyCommands, type KeyInfo } from './Keycap'
import { KeyDialog } from './KeyDialog'
import { keycapLabel, translator } from './labels'
import type { Label, Lang } from './labels'
import { useBindingMotion } from './useBindingMotion'
import './keys.css'

const emptyHistory: BindingHistory = { past: [], future: [] }
const defaultBindings = presetBindings()

interface Draft {
  command: string
  note?: string
  replaceKey?: string
  row?: string
}
type Session =
  | { kind: 'record' | 'manual'; draft: Draft }
  | { kind: 'conflict'; request: RebindRequest; existing: Binding }
  | { kind: 'editor'; key?: string }
  | { kind: 'sources'; key: string }
  | { kind: 'reset'; baseline: Bindings; group?: ActionGroup }

interface LocationTarget {
  id: string
  key?: string
  keepFocus?: boolean
}

interface Props {
  workspace: Workspace
  onBindings: (next: Bindings, history: BindingHistory) => void
  onCapture: (active: boolean) => void
  technical: boolean
  lang: Lang
  focusKey?: string
  focusToken: string
  onInspect: (target: { key: string }) => void
}

const triggerId = (command: string, key?: string) => JSON.stringify([command, key])

export function KeyEditor({
  workspace,
  onBindings,
  onCapture,
  technical,
  lang,
  focusKey,
  focusToken,
  onInspect,
}: Props) {
  const t = translator(lang)
  const { bindings, initialBindings, bindingHistory: history = emptyHistory } = workspace
  const editor = useRef<HTMLDivElement>(null)
  const groupNav = useRef<HTMLElement>(null)
  const focusAfter = useRef<{ trigger?: HTMLElement; id?: string; fallback?: string }>(null)
  const [view, setView] = useState<KeyView>('action')
  const [full, setFull] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [navigationFocus, setNavigationFocus] = useState<LocationTarget | null>(null)
  const [reveal, setReveal] = useState<string>()
  const searchPosition = useRef(-1)
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<KeyFilters>(noFilters)
  const [collapsed, setCollapsed] = useState<Set<ActionGroup>>(() => new Set())
  const [activeGroup, setActiveGroup] = useState<ActionGroup>('movement')
  const [session, setSession] = useState<Session | null>(null)
  const [leaving, setLeaving] = useState<Session | null>(null)
  const [revision, setRevision] = useState(0)
  const popup = session ?? leaving
  const noticeAction = useRef<(after: Bindings, key?: string) => void>(undefined)
  useLayoutEffect(() => {
    noticeAction.current = (after, key) => {
      if (active || after !== bindings || !history.past.length) return
      if (key && bindings[key]) locateAction(bindings[key])
      else navigateHistory('undo')
    }
  })
  useLayoutEffect(() => () => dismissBindingNotice(), [])
  // A row without a specific key carries no physical target. Keep the board's prior selection.
  const contextKey = useRef<string | undefined>(undefined)
  const positions = useRef({ action: 0, keyboard: 0, horizontal: 0 })
  const restorePosition = useRef(false)
  const capture = session?.kind === 'record' || session?.kind === 'manual' ? session : null
  const prepareBindingMotion = useBindingMotion(editor, view, bindings, !!capture)
  function prepareRecording(draft: Draft) {
    const source = draft.replaceKey && bindings[draft.replaceKey]
    prepareBindingMotion(bindings, source ? rowId(source) : 'action:' + draft.command)
  }
  const active = session !== null
  const index = useMemo(() => indexBindings(workspace), [workspace])
  const { modified, conflicts } = index
  const results = useMemo(
    () => filterBindings(index, query, filters, reveal),
    [index, query, filters, reveal],
  )
  const { groups, ranks } = results
  const keyMatches = results.keys.filter((key) => isVisiblePhysicalKey(key, true))
  const matches = view === 'action' ? results.targets.length : keyMatches.length
  const aliases = useMemo(
    () => checkedCommands(workspace.commands, { declaredAliases: workspace.declaredAliases }).aliases,
    [workspace.commands, workspace.declaredAliases],
  )
  const checks = useMemo(
    () =>
      new Map(
        Object.values(bindings)
          .filter((binding) => binding.command !== null)
          .map((binding) => [binding.key, checkBindingCommand(binding.command!, aliases)]),
      ),
    [bindings, aliases],
  )
  const displayBinding = (binding?: Binding) => bindingName(binding, lang, t)
  const selectKey = useCallback(
    (key: string) => {
      contextKey.current = key
      setSelected(key)
      onInspect({ key })
    },
    [onInspect],
  )

  const modify = useCallback(
    (key?: string, trigger?: HTMLElement) => {
      dismissBindingNotice()
      if (key) {
        contextKey.current = key
        onInspect({ key })
      }
      focusAfter.current = {
        trigger,
        id: key ? triggerId('edit', key) : undefined,
        fallback: 'custom-add',
      }
      setRevision((prev) => prev + 1)
      setSession({ kind: 'editor', key })
    },
    [onInspect],
  )
  const editKey = useCallback(
    (key: string, trigger: HTMLElement) => {
      setSelected(key)
      modify(key, trigger)
    },
    [modify],
  )

  function rememberFocus(trigger?: HTMLElement, id?: string, fallback?: string) {
    focusAfter.current = { trigger, id, fallback }
  }

  function finish() {
    if (!session) return
    if (capture) prepareRecording(capture.draft)
    setLeaving(session.kind === 'record' || session.kind === 'manual' ? null : session)
    setSession(null)
    const target = focusAfter.current
    focusAfter.current = null
    if (!target) return
    window.requestAnimationFrame(() => {
      const triggers = [...(editor.current?.querySelectorAll<HTMLElement>('[data-key-trigger]') ?? [])]
      const node =
        (target.trigger?.isConnected ? target.trigger : undefined) ??
        triggers.find((item) => item.dataset.keyTrigger === target.id) ??
        triggers.find((item) => item.dataset.keyTrigger === target.fallback)
      if (!focusAfter.current)
        (node ?? editor.current?.querySelector<HTMLInputElement>('.key-local-search input'))?.focus({
          preventScroll: true,
        })
    })
  }

  function transact(next: Bindings, message: Label, detail?: string, key?: string, replaceKey?: string) {
    if (next === bindings) return
    prepareBindingMotion(next)
    onBindings(next, appendHistory(history, bindings, next, key ? { key, replaceKey } : undefined))
    if (key) contextKey.current = key
    const before = key && bindings[key]?.command
    const actions: NoticeAction[] = [
      { label: t('undo'), accessibleName: t('undoChange'), run: () => noticeAction.current?.(next) },
    ]
    const after = key && next[key]
    if (before && after && after.command && groupFor(before) !== groupFor(after.command)) {
      const name = actionFor(after.command)?.label[lang] ?? displayBinding(after)
      const group = groupNames[groupFor(after.command)][lang]
      detail = t('moved', { key: keycapLabel(after.key), name, group })
      actions.push({ label: t('viewBinding'), run: () => noticeAction.current?.(next, after.key) })
    }
    notify(t(message), 'success', { scope: 'binding', detail, actions })
  }

  function navigateHistory(direction: 'undo' | 'redo') {
    if (active) return
    const result = direction === 'undo' ? undoHistory(history, bindings) : redoHistory(history, bindings)
    if (!result) return
    prepareBindingMotion(result.bindings)
    onBindings(result.bindings, result.history)
    dismissBindingNotice()
  }

  function apply(request: RebindRequest, confirm = false) {
    const result = rebind(bindings, request, confirm)
    if (result.status === 'conflict') {
      if (capture) prepareRecording(capture.draft)
      setSession({ kind: 'conflict', request, existing: result.existing })
      return
    }
    if (result.status === 'applied') {
      const key = keycapLabel(request.key)
      const detail =
        request.replaceKey && request.replaceKey !== request.key
          ? keycapLabel(request.replaceKey) + ' → ' + key
          : key + ' · ' + displayBinding(result.bindings[request.key])
      if (request.replaceKey && request.key !== request.replaceKey && focusAfter.current) {
        const action = actionFor(request.command)
        focusAfter.current.id = triggerId(
          action?.command ?? triggerId('custom', request.key),
          request.key,
        )
      }
      transact(result.bindings, 'updated', detail, request.key, request.replaceKey)
    } else notify(t('noChanges'), 'info', { scope: 'binding', detail: keycapLabel(request.key) })
    finish()
  }

  function applyKey(draft: Draft, input: KeyInput) {
    const current = bindings[input.key]
    const nextAction = actionFor(draft.command)
    const sameAction = nextAction && actionFor(current?.command) === nextAction
    apply({
      ...input,
      command: sameAction ? current.command! : draft.command,
      note: sameAction && !draft.replaceKey ? current.note : draft.note,
      confirmOccupied: !nextAction,
      replaceKey: draft.replaceKey,
    })
  }

  useEffect(() => {
    if (!active) return
    onCapture(true)
    return () => onCapture(false)
  }, [active, onCapture])

  const onUndoKey = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      event.isComposing ||
      active ||
      !(event.ctrlKey || event.metaKey) ||
      event.altKey ||
      event.repeat
    )
      return
    if (
      document.querySelector(
        '[role="dialog"][data-state="open"],[role="alertdialog"],[role="menu"],[role="listbox"],dialog[open]',
      )
    )
      return
    const target = event.target
    if (target instanceof HTMLElement && target.closest('input, textarea, [contenteditable="true"]'))
      return
    const key = event.key.toLowerCase()
    if (key !== 'z' && (key !== 'y' || !event.ctrlKey)) return
    event.preventDefault()
    navigateHistory(key === 'y' || event.shiftKey ? 'redo' : 'undo')
  })
  const cancelForNavigation = useEffectEvent(finish)

  useEffect(() => {
    window.addEventListener('keydown', onUndoKey)
    window.addEventListener('hashchange', cancelForNavigation)
    return () => {
      window.removeEventListener('keydown', onUndoKey)
      window.removeEventListener('hashchange', cancelForNavigation)
    }
  }, [])

  function expand(group: ActionGroup) {
    setActiveGroup(group)
    setCollapsed((previous) => {
      if (!previous.has(group)) return previous
      const next = new Set(previous)
      next.delete(group)
      return next
    })
  }

  function switchView(next: KeyView, restore = false) {
    if (next === view) return
    const node = editor.current
    positions.current[view] = node?.closest('.editor-scroll')?.scrollTop ?? 0
    if (view === 'keyboard')
      positions.current.horizontal = node?.querySelector('.physical-scroll')?.scrollLeft ?? 0
    restorePosition.current = restore
    setView(next)
  }

  useLayoutEffect(() => {
    if (!restorePosition.current) return
    restorePosition.current = false
    const node = editor.current
    const scroller = node?.closest('.editor-scroll')
    if (scroller) scroller.scrollTop = positions.current[view]
    const board = node?.querySelector('.physical-scroll')
    if (board) board.scrollLeft = positions.current.horizontal
  }, [view])

  function locateKey(key: string, keepFocus = false) {
    dismissBindingNotice()
    switchView('keyboard')
    const onBoard = isVisiblePhysicalKey(key, true)
    if (onBoard && !isVisiblePhysicalKey(key, false)) setFull(true)
    if (!keepFocus) selectKey(key)
    setNavigationFocus({ id: onBoard ? 'key:' + key : 'inspector', key, keepFocus })
  }

  function locateAction(binding: Binding) {
    contextKey.current = binding.key
    dismissBindingNotice()
    switchView('action')
    expand(groupFor(binding.command))
    setReveal(ranks.has(binding.key) ? undefined : binding.key)
    setNavigationFocus({ id: rowId(binding), key: binding.key })
    onInspect({ key: binding.key })
  }

  function navigateResults(direction: number) {
    if (!matches) return
    const pos = searchPosition.current
    const next =
      direction === 0
        ? Math.max(0, pos) % matches
        : pos < 0
          ? direction > 0
            ? 0
            : matches - 1
          : (pos + direction + matches) % matches
    searchPosition.current = next
    if (view === 'keyboard') locateKey(keyMatches[next], direction !== 0)
    else {
      const target = results.targets[next]
      expand(target.group)
      if (direction === 0) {
        const action = target.id.startsWith('action:') && actionFor(target.id.slice(7))
        const multiple = action && (index.byAction.get(action)?.length ?? 0) > 1
        contextKey.current = multiple ? undefined : target.key
        if (target.key && !multiple) onInspect({ key: target.key })
      }
      setNavigationFocus({ ...target, keepFocus: direction !== 0 })
    }
  }

  const followExternal = useEffectEvent((value: string) => {
    const key = normalizeKey(value)
    const action = actionFor(value)
    if (key) locateKey(key)
    else if (action) {
      contextKey.current = undefined
      switchView('action')
      setQuery('')
      setFilters(noFilters)
      expand(action.group)
      setNavigationFocus({ id: 'action:' + action.command })
    } else {
      switchView('action')
      setQuery(value)
      setFilters(noFilters)
    }
  })
  useEffect(() => {
    if (focusKey) followExternal(focusKey)
  }, [focusKey, focusToken])

  useLayoutEffect(() => {
    if (!navigationFocus) return
    const { id, key, keepFocus } = navigationFocus
    const target = [...(editor.current?.querySelectorAll<HTMLElement>('[data-key-focus]') ?? [])].find(
      (node) => node.dataset.keyFocus === id,
    )
    if (!target) return
    const cap =
      key &&
      [...target.querySelectorAll<HTMLElement>('[data-key-motion-item]')].find(
        (el) => el.dataset.keyMotionItem === key,
      )
    target.scrollIntoView({
      block: id.startsWith('key:') ? 'nearest' : 'center',
      inline: 'nearest',
      behavior: 'instant',
    })
    if (!keepFocus) target.focus({ preventScroll: true })
    target.classList.add('search-located')
    if (cap) cap.classList.add('search-located')
    const clear = window.setTimeout(
      () => setNavigationFocus(null),
      Number(motionTiming('feedback').duration),
    )
    return () => {
      window.clearTimeout(clear)
      target.classList.remove('search-located')
      if (cap) cap.classList.remove('search-located')
    }
  }, [navigationFocus])

  function start(kind: 'record' | 'manual', draft: Draft, trigger?: HTMLElement) {
    if (active) return
    rememberFocus(
      trigger,
      draft.row && triggerId(draft.row, draft.replaceKey),
      draft.row && triggerId(draft.row),
    )
    dismissBindingNotice()
    contextKey.current = draft.replaceKey
    if (draft.replaceKey) onInspect({ key: draft.replaceKey })
    prepareRecording(draft)
    setSession({ kind, draft })
  }

  function restore(key: string, baseline: Bindings) {
    transact(restoreBindings(bindings, baseline, [key]), 'restored', keycapLabel(key), key)
  }

  function resetTo(baseline: Bindings, group?: ActionGroup) {
    transact(
      restoreBindings(bindings, baseline, resetKeys(bindings, baseline, group)),
      'restored',
      group && groupNames[group][lang],
    )
    finish()
  }

  function remove(binding: Binding) {
    transact(
      { ...bindings, [binding.key]: unbind(binding) },
      'removed',
      keycapLabel(binding.key),
      binding.key,
    )
  }

  function copy(binding: Binding) {
    void copyWithNotice(bindingLine(binding), t('copied'), t('copyFailed'))
  }

  function infoFor(code: string): KeyInfo {
    return {
      code,
      binding: bindings[code],
      lang,
      technical,
      changed: modified.has(code),
      conflict: conflicts.has(code),
    }
  }

  function commandsFor(key: string): KeyCommands {
    const binding = bindings[key]
    const game = defaultBindings[key]
    const issue = checks.get(key)?.issue
    const canCopy = binding && keyInput(key) && !issue
    return {
      edit: (trigger) => modify(key, trigger),
      knownDefault: !!game,
      restoreInitial: modified.has(key) ? () => restore(key, initialBindings) : undefined,
      restoreGame:
        game && bindingChanged(game, binding) ? () => restore(key, defaultBindings) : undefined,
      copy: canCopy ? () => void copy(binding) : undefined,
      unbind: binding?.command ? () => remove(binding) : undefined,
      locate:
        view === 'keyboard'
          ? binding?.command
            ? () => locateAction(binding)
            : undefined
          : isVisiblePhysicalKey(key, true)
            ? () => locateKey(key)
            : undefined,
    }
  }

  const currentGroup = groups.some(({ id }) => id === activeGroup) ? activeGroup : groups[0]?.id
  const syncCurrentGroup = useEffectEvent((scroller: Element) => {
    if (!groupNav.current || !groups.length || navigationFocus) return
    const navBottom = groupNav.current.getBoundingClientRect().bottom
    if (scroller.scrollHeight - scroller.scrollTop <= scroller.clientHeight + 1) {
      // Near the end, a selected group can be visible before its heading reaches the nav.
      const currentTop = document
        .getElementById('key-group-' + currentGroup)
        ?.getBoundingClientRect().top
      if (
        currentTop !== undefined &&
        currentTop >= navBottom &&
        currentTop < scroller.getBoundingClientRect().bottom
      )
        return
    }
    const inView = groups.findLast(({ id }) => {
      const group = document.getElementById('key-group-' + id)
      return group && group.getBoundingClientRect().top <= navBottom + 22
    })
    setActiveGroup(inView?.id ?? groups[0].id)
  })

  useEffect(() => {
    if (view !== 'action') return
    const scroller = editor.current?.closest('.editor-scroll')
    if (!scroller) return
    const onScroll = () => syncCurrentGroup(scroller)
    scroller.addEventListener('scroll', onScroll, { passive: true })
    return () => scroller.removeEventListener('scroll', onScroll)
  }, [view])

  function changeView(next: KeyView) {
    if (next === view) return
    if (active) finish()
    setNavigationFocus(null)
    setReveal(undefined)
    searchPosition.current = -1
    dismissBindingNotice()
    const key = contextKey.current
    if (key && next === 'action' && bindings[key]?.command) locateAction(bindings[key])
    else if (key && next === 'keyboard') locateKey(key)
    else switchView(next, true)
  }

  function jumpTo(group: ActionGroup) {
    expand(group)
    window.requestAnimationFrame(() => {
      document.getElementById('key-group-' + group)?.scrollIntoView({ block: 'start' })
    })
  }

  function actionCap(binding: Binding, row: string) {
    const draft = { command: binding.command ?? row, note: binding.note, replaceKey: binding.key, row }
    return (
      <Keycap
        key={binding.key}
        info={infoFor(binding.key)}
        commands={commandsFor(binding.key)}
        id={triggerId(row, binding.key)}
        replacing={capture?.draft.replaceKey === binding.key}
        disabled={active}
        record={(trigger) => start('record', draft, trigger)}
        choose={() => start('manual', draft)}
      />
    )
  }

  function captureControl() {
    return (
      capture && (
        <CaptureControl
          session={capture}
          lang={lang}
          technical={technical}
          current={capture.draft.replaceKey}
          manualOnly={capture.kind === 'manual'}
          onInput={(input) => applyKey(capture.draft, input)}
          cancel={finish}
        />
      )
    )
  }

  return (
    <Tooltip.Provider delayDuration={280}>
      <div className="keys-editor" ref={editor}>
        <PageHeader
          title={t('title')}
          description={t('subtitle')}
          className="keys-header"
          actions={
            <div className="keys-tools">
              <IconButton
                label={t('undo')}
                tooltip
                title={t('undoChange')}
                disabled={active || !history.past.length}
                onClick={() => navigateHistory('undo')}
              >
                <Undo2 size={16} />
              </IconButton>
              <IconButton
                label={t('redo')}
                tooltip
                title={t('redoChange')}
                disabled={active || !history.future.length}
                onClick={() => navigateHistory('redo')}
              >
                <Redo2 size={16} />
              </IconButton>
              <ActionMenu
                modal={false}
                contentClassName="key-menu key-page-menu"
                trigger={
                  <IconButton disabled={active} label={t('allKeys')} data-key-trigger="page-actions">
                    <Ellipsis size={16} />
                  </IconButton>
                }
              >
                <DropdownMenu.Label className="key-menu-label">{t('allKeys')}</DropdownMenu.Label>
                {[initialBindings, defaultBindings].map((baseline) => {
                  const label = baseline === initialBindings ? 'resetInitial' : 'resetGame'
                  return (
                    <DropdownMenu.Item
                      key={label}
                      disabled={!resetKeys(bindings, baseline).length}
                      onSelect={() => {
                        rememberFocus(undefined, 'page-actions')
                        setSession({ kind: 'reset', baseline })
                      }}
                    >
                      <RotateCcw size={15} />
                      {t(label)}
                    </DropdownMenu.Item>
                  )
                })}
              </ActionMenu>
            </div>
          }
        />

        <KeyToolbar
          t={t}
          view={view}
          onView={changeView}
          query={query}
          onQuery={(value) => {
            setQuery(value)
            setReveal(undefined)
            setNavigationFocus(null)
            searchPosition.current = -1
          }}
          filters={filters}
          onFilters={(value) => {
            setFilters(value)
            setReveal(undefined)
            setNavigationFocus(null)
            searchPosition.current = -1
          }}
          matches={matches}
          bound={index.bound}
          onNavigate={navigateResults}
          modified={modified.size}
          disabled={active}
        />

        {reveal && view === 'action' && (
          <div className="key-reveal key-muted">
            {t('reveal')} · {keycapLabel(reveal)}
            <Button variant="ghost" onClick={() => setReveal(undefined)}>
              {t('endReveal')}
            </Button>
          </div>
        )}
        {view === 'keyboard' && !matches && (
          <p role="status" className="key-muted">
            {t('noResults')}
          </p>
        )}
        {view === 'action' && (
          <>
            {!!groups.length && (
              <nav className="keys-groups" aria-label={t('groups')} ref={groupNav}>
                {groups.map(({ id }) => (
                  <Pressable
                    type="button"
                    feedback="subtle"
                    disabled={active}
                    key={id}
                    aria-current={currentGroup === id ? 'location' : undefined}
                    onClick={() => jumpTo(id)}
                  >
                    {groupNames[id][lang]}
                  </Pressable>
                ))}
                {!!collapsed.size && (
                  <Pressable
                    type="button"
                    feedback="subtle"
                    disabled={active}
                    onClick={() => setCollapsed(new Set())}
                  >
                    {t('expand')}
                  </Pressable>
                )}
              </nav>
            )}
            {!groups.length && <p className="key-muted">{t('noResults')}</p>}
            {groups.map(({ id, rows, custom }) => (
              <section className="key-group" id={'key-group-' + id} key={id}>
                <div className="key-group-header">
                  <h2>
                    <Pressable
                      type="button"
                      feedback="subtle"
                      disabled={active}
                      aria-expanded={!collapsed.has(id)}
                      aria-controls={'key-group-content-' + id}
                      onClick={() =>
                        setCollapsed((previous) => {
                          const next = new Set(previous)
                          if (!next.delete(id)) next.add(id)
                          return next
                        })
                      }
                    >
                      <ChevronRight size={15} className="motion-chevron" aria-hidden="true" />
                      {groupNames[id][lang]}
                      <span className="key-group-count">{rows.length + custom.length}</span>
                    </Pressable>
                  </h2>
                  <div>
                    {id === 'custom' && (
                      <Button
                        className="custom-add"
                        variant="ghost"
                        data-key-trigger="custom-add"
                        title={t('customAdd')}
                        disabled={active}
                        onClick={(event) => modify(undefined, event.currentTarget)}
                      >
                        <Plus size={15} />
                        {t('add')}
                      </Button>
                    )}
                    <ActionMenu
                      modal={false}
                      contentClassName="key-menu"
                      trigger={
                        <IconButton
                          data-key-trigger={'group:' + id}
                          label={t('groupActions') + ' · ' + groupNames[id][lang]}
                          disabled={active}
                        >
                          <Ellipsis size={16} />
                        </IconButton>
                      }
                    >
                      <DropdownMenu.Item
                        disabled={!resetKeys(bindings, initialBindings, id).length}
                        onSelect={() => {
                          rememberFocus(undefined, 'group:' + id)
                          setSession({ kind: 'reset', baseline: initialBindings, group: id })
                        }}
                      >
                        <RotateCcw size={15} />
                        {t('restoreInitialGroup')}
                      </DropdownMenu.Item>
                      <DropdownMenu.Item
                        disabled={!resetKeys(bindings, defaultBindings, id).length}
                        onSelect={() => {
                          rememberFocus(undefined, 'group:' + id)
                          setSession({ kind: 'reset', baseline: defaultBindings, group: id })
                        }}
                      >
                        <RotateCcw size={15} />
                        {t('restoreGameGroup')}
                      </DropdownMenu.Item>
                    </ActionMenu>
                  </div>
                </div>
                <div
                  id={'key-group-content-' + id}
                  className="motion-disclosure"
                  data-state={collapsed.has(id) ? 'closed' : 'open'}
                  data-motion-instant={
                    navigationFocus &&
                    (rows.some(({ entry }) => navigationFocus.id === 'action:' + entry.command) ||
                      custom.some((b) => navigationFocus.id === rowId(b)))
                      ? ''
                      : undefined
                  }
                  aria-hidden={collapsed.has(id) || undefined}
                  inert={collapsed.has(id)}
                >
                  {rows.map(({ entry, defined, unbound, changed }) => {
                    const rowCapture = capture?.draft.row === entry.command ? capture : null
                    return (
                      <div
                        className="key-row"
                        role="group"
                        aria-label={entry.label[lang]}
                        aria-description={changed ? t('actionModified') : undefined}
                        tabIndex={-1}
                        data-key-focus={'action:' + entry.command}
                        data-key-motion-row={'action:' + entry.command}
                        key={entry.command}
                        data-capture={Boolean(rowCapture)}
                      >
                        <div className="key-row-name">
                          <span>{entry.label[lang]}</span>
                          {technical && (
                            <code>
                              {defined
                                .map(({ command }) => command)
                                .filter(Boolean)
                                .filter((command, index, list) => list.indexOf(command) === index)
                                .join(' / ') || entry.command}
                            </code>
                          )}
                        </div>
                        <div className="key-bindings">
                          {!defined.length && !rowCapture && (
                            <span className="key-muted">{t(unbound ? 'unbound' : 'unspecified')}</span>
                          )}
                          {defined.map((binding) => (
                            <Fragment key={binding.key}>
                              {actionCap(binding, entry.command)}
                              {rowCapture?.draft.replaceKey === binding.key && captureControl()}
                            </Fragment>
                          ))}
                          {rowCapture && !rowCapture.draft.replaceKey && captureControl()}
                          {!rowCapture && (
                            <IconButton
                              label={t('add')}
                              data-key-trigger={triggerId(entry.command)}
                              data-key-motion-item=""
                              disabled={active}
                              onClick={(event) =>
                                start(
                                  'record',
                                  { command: entry.command, row: entry.command },
                                  event.currentTarget,
                                )
                              }
                            >
                              <Plus size={15} />
                            </IconButton>
                          )}
                        </div>
                      </div>
                    )
                  })}
                  {custom.map((binding) => {
                    const name = binding.note || binding.command || t('custom')
                    const validation = checks.get(binding.key)!
                    const customRow = triggerId('custom', binding.key)
                    return (
                      <div
                        className="key-custom-row"
                        role="group"
                        aria-label={name + ' · ' + keycapLabel(binding.key)}
                        tabIndex={-1}
                        data-key-focus={rowId(binding)}
                        key={binding.key}
                        data-capture={capture?.draft.row === customRow}
                        data-key-motion-row={rowId(binding)}
                      >
                        <Tooltip.Root>
                          <Tooltip.Trigger asChild>
                            <Pressable
                              disabled={active}
                              aria-description={t('edit')}
                              className="custom-name"
                              feedback="subtle"
                              data-key-trigger={triggerId('edit', binding.key)}
                              onClick={(event) => modify(binding.key, event.currentTarget)}
                            >
                              <span>
                                <strong>
                                  {name}
                                  <Pencil size={13} aria-hidden="true" />
                                </strong>
                                {(technical || name !== binding.command) && (
                                  <code className="key-bind-preview">
                                    {technical ? bindingLine(binding) : binding.command}
                                  </code>
                                )}
                                {validation.issue && (
                                  <CommandStatus issue={validation.issue} lang={lang} />
                                )}
                              </span>
                            </Pressable>
                          </Tooltip.Trigger>
                          <Tooltip.Portal>
                            <Tooltip.Content className="motion-tooltip" {...menuPosition}>
                              {t('edit')}
                            </Tooltip.Content>
                          </Tooltip.Portal>
                        </Tooltip.Root>
                        <div className="key-bindings">
                          {actionCap(binding, customRow)}
                          {capture?.draft.row === customRow && captureControl()}
                        </div>
                      </div>
                    )
                  })}
                  {id === 'custom' && !custom.length && (
                    <p className="key-muted key-custom-empty">{t('customEmpty')}</p>
                  )}
                </div>
              </section>
            ))}
          </>
        )}

        {view === 'keyboard' && (
          <div className="key-visual-content">
            <KeyboardBoard
              infoFor={infoFor}
              selected={selected}
              onSelect={selectKey}
              onEdit={editKey}
              lang={lang}
              full={full}
              onLayout={setFull}
              shown={(key) => ranks.has(key)}
            />
            {selected ? (
              <KeyInspector
                info={infoFor(selected)}
                commands={commandsFor(selected)}
                initial={initialBindings[selected]}
                game={defaultBindings[selected]}
                aliases={aliases}
                outside={!isVisiblePhysicalKey(selected, full)}
                source={
                  initialBindings[selected]?.recordId
                    ? workspace.records.find((r) => r.id === initialBindings[selected].recordId)
                    : undefined
                }
                review={(trigger) => {
                  rememberFocus(trigger)
                  setSession({ kind: 'sources', key: selected })
                }}
              />
            ) : (
              <section className="key-details" aria-label={t('details')}>
                <p className="key-muted">{t('select')}</p>
              </section>
            )}
          </div>
        )}

        {popup?.kind === 'editor' && (
          <KeyDialog
            key={revision}
            editor
            open={active}
            title={t(popup.key && bindings[popup.key]?.command ? 'editTitle' : 'addTitle')}
            onDismiss={finish}
          >
            <BindingEditor
              fixedKey={popup.key}
              bindings={bindings}
              aliases={aliases}
              lang={lang}
              technical={technical}
              open={active}
              onApply={apply}
              onDismiss={finish}
            />
          </KeyDialog>
        )}
        {popup?.kind === 'sources' && (
          <KeyDialog
            title={t('conflictReview') + ' · ' + keycapLabel(popup.key)}
            open={active}
            onDismiss={finish}
          >
            <div className="dialog-body">
              <p className="key-muted">{t('sourceConflict')}</p>
              {workspace.records
                .filter(
                  (row) =>
                    row.name === popup.key && isBindingRecord(row) && row.normalized !== undefined,
                )
                .map((row) => {
                  const current = bindings[popup.key]?.recordId === row.id
                  return (
                    <div className="key-source" key={row.id}>
                      <div>
                        <strong>
                          {row.fileName} · {row.line}
                        </strong>
                        <code className="key-bind-preview">{row.normalized || t('unbound')}</code>
                      </div>
                      <Button
                        disabled={current}
                        onClick={() => {
                          const result = resolveRecord(workspace, row.id)
                          transact(result.bindings, 'updated', keycapLabel(popup.key), popup.key)
                          finish()
                        }}
                      >
                        {t(current ? 'activeSource' : 'useSource')}
                      </Button>
                    </div>
                  )
                })}
            </div>
            <DialogActions onDismiss={finish}>
              <Button
                variant="default"
                onClick={() => {
                  setRevision((prev) => prev + 1)
                  setSession({ kind: 'editor', key: popup.key })
                }}
              >
                {t('edit')}
              </Button>
            </DialogActions>
          </KeyDialog>
        )}
        {popup?.kind === 'conflict' && (
          <KeyDialog title={t('conflict')} open={active} onDismiss={finish}>
            <div className="dialog-body">
              <p className="key-conflict-key">
                <TriangleAlert size={17} />
                <strong>{keycapLabel(popup.request.key)}</strong>
              </p>
              <dl className="key-conflict-summary">
                <div>
                  <dt>{t('currently')}</dt>
                  <dd>
                    {displayBinding(popup.existing)}
                    {popup.existing.command &&
                      (actionFor(popup.existing.command) || popup.existing.note) && (
                        <code>{popup.existing.command}</code>
                      )}
                  </dd>
                </div>
                <div>
                  <dt>{t('incoming')}</dt>
                  <dd>
                    {actionFor(popup.request.command)?.label[lang] ??
                      popup.request.note ??
                      popup.request.command}
                    {(actionFor(popup.request.command) || popup.request.note) && (
                      <code>{popup.request.command}</code>
                    )}
                  </dd>
                </div>
              </dl>
              <p className="key-muted">
                {t('conflictImpact')}
                {popup.request.replaceKey &&
                  popup.request.replaceKey !== popup.request.key &&
                  ' ' + t('releasesOldKey')}
              </p>
            </div>
            <DialogActions onDismiss={finish}>
              <Button variant="default" onClick={() => apply(popup.request, true)}>
                {t('replace')}
              </Button>
            </DialogActions>
          </KeyDialog>
        )}
        {popup?.kind === 'reset' && (
          <KeyDialog
            open={active}
            title={
              popup.group
                ? groupNames[popup.group][lang] +
                  ' · ' +
                  t(popup.baseline === initialBindings ? 'restoreInitialGroup' : 'restoreGameGroup')
                : t(popup.baseline === initialBindings ? 'resetInitial' : 'resetGame')
            }
            onDismiss={finish}
          >
            <div className="dialog-body">
              <p className="key-muted">
                {t(popup.baseline === initialBindings ? 'resetInitialInfo' : 'resetGameInfo')}
              </p>
              <p className="key-affected">
                {resetKeys(bindings, popup.baseline, popup.group).map(keycapLabel).join(' · ')}
              </p>
            </div>
            <DialogActions onDismiss={finish}>
              <Button variant="default" onClick={() => resetTo(popup.baseline, popup.group)}>
                {t('confirm')}
              </Button>
            </DialogActions>
          </KeyDialog>
        )}
      </div>
    </Tooltip.Provider>
  )
}
