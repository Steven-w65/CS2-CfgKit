import { useLayoutEffect, useState, type RefObject } from 'react'
import { motionTiming, useEffectiveMotion } from '../../app/motion'
import { Pressable } from '../../components/Pressable'
import { actions, actionGroups, groupNames, type Action, type ActionGroup } from './actions'
import { actionRank } from './bindingView'
import { translator, type Lang } from './labels'
import {
  OptionGroup,
  PickerControls,
  PickerOption,
  revealOption,
  useChoiceList,
  type usePickerScope,
} from './PickerControls'

const categories = actionGroups.filter((id) => actions.some((entry) => entry.group === id))
export function ActionPicker({
  lang,
  current,
  selected,
  choose,
  apply,
  picker,
  show,
  toggleCommands,
  scroll,
  disabled,
}: {
  lang: Lang
  current?: Action
  selected?: Action
  choose: (entry: Action) => void
  apply: (entry: Action) => void
  picker: ReturnType<typeof usePickerScope<ActionGroup>>
  show: boolean
  toggleCommands: () => void
  scroll: RefObject<number | undefined>
  disabled: boolean
}) {
  const t = translator(lang)
  const groups = categories
    .filter((id) => picker.scope === 'all' || picker.scope === id)
    .map((id) => {
      const items = actions
        .filter((a) => a.group === id)
        .map((entry) => ({ entry, rank: actionRank(picker.search, entry) }))
        .filter((r) => Number.isFinite(r.rank))
        .sort((a, b) => a.rank - b.rank)
      return { id, items }
    })
    .filter((g) => g.items.length)
    .sort((a, b) => a.items[0].rank - b.items[0].rank)
  const results = groups.flatMap((g) => g.items.map((item) => item.entry))
  const options = useChoiceList(
    results.map((a) => a.command),
    selected?.command,
    !!picker.search,
  )
  const [location, locate] = useState<{ command: string }>()
  const motion = useEffectiveMotion()
  const target = results.find((item) => item.command === options.target)
  const { list, activeId } = options
  // Keep browsing context across mode changes, but discard navigation and locate state.
  useLayoutEffect(() => {
    const box = list.current
    if (!box) return
    if (scroll.current !== undefined) box.scrollTop = scroll.current
    return () => {
      scroll.current = box.scrollTop
    }
  }, [list, scroll])
  const locatedId = location && options.idOf(location.command)
  useLayoutEffect(() => {
    const box = list.current
    const node = locatedId && document.getElementById(locatedId)
    if (!location || !box || !node || disabled) return
    revealOption(box, node, motion === 'full' ? 'smooth' : 'instant')
    // Each request has a new identity, including consecutive clicks on the same target.
    if (node.getAttribute('aria-selected') !== 'true') {
      node.classList.add('search-located')
    }
    const timer = window.setTimeout(() => locate(undefined), Number(motionTiming('locate').duration))
    return () => {
      window.clearTimeout(timer)
      node.classList.remove('search-located')
      if (motion === 'full') {
        const outer = box.closest<HTMLElement>('.binding-scroll')
        box.scrollTo({ top: box.scrollTop, behavior: 'instant' })
        outer?.scrollTo({ top: outer.scrollTop, behavior: 'instant' })
      }
    }
  }, [location, locatedId, list, motion, disabled])
  function reset() {
    locate(undefined)
    options.reset()
  }
  function navigate(key: string, from?: string) {
    locate(undefined)
    options.step(key, from)
  }
  return (
    <>
      <div className="action-toolbar">
        <PickerControls
          picker={picker}
          t={t}
          label={t('searchActions')}
          groupLabel={t('groups')}
          items={[
            { id: 'all', label: t('all') },
            ...categories.map((id) => ({ id, label: groupNames[id][lang] })),
          ]}
          listId={options.listId}
          activeId={activeId}
          disabled={disabled}
          onReset={reset}
          onBlur={options.clear}
          onNavigate={(e) => {
            if (!target || disabled) return
            if (e.key === 'Enter') {
              e.preventDefault()
              locate(undefined)
              if (!e.repeat) choose(target)
            } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              navigate(e.key)
            }
          }}
        />
        <div className="action-tools">
          <span role="status">
            {t(results.length === 1 ? 'oneAction' : 'actionCount', { count: results.length })}
          </span>
          <Pressable
            type="button"
            feedback="subtle"
            disabled={!current || disabled}
            onClick={() => {
              if (!current) return
              picker.update('')
              picker.select(current.group)
              options.clear()
              locate({ command: current.command })
            }}
          >
            {t('locateCurrent')}
          </Pressable>
          <Pressable
            type="button"
            feedback="subtle"
            disabled={disabled}
            aria-pressed={show}
            onClick={() => {
              locate(undefined)
              toggleCommands()
            }}
          >
            {t('showCommands')}
          </Pressable>
        </div>
      </div>
      <div
        ref={list}
        className="key-picker-list choice-viewport action-options"
        role="listbox"
        id={options.listId}
        aria-label={t('chooseAction')}
        inert={disabled}
      >
        {groups.map(({ id, items }) => (
          <OptionGroup label={picker.scope === 'all' ? groupNames[id][lang] : undefined} key={id}>
            {items.map(({ entry }) => (
              <PickerOption
                key={entry.command}
                label={entry.label[lang]}
                id={options.idOf(entry.command)}
                tabIndex={entry === target ? 0 : -1}
                aria-label={entry.label[lang]}
                aria-description={show ? entry.command : undefined}
                selected={entry === selected}
                highlighted={entry.command === options.active}
                onFocus={(e) => {
                  locate(undefined)
                  if (list.current && e.currentTarget.matches(':focus-visible')) {
                    options.focusRow(entry.command)
                    revealOption(list.current, e.currentTarget)
                  }
                }}
                onBlur={options.clear}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229 || disabled) return
                  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                    e.preventDefault()
                    navigate(e.key, entry.command)
                  } else if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    if (!e.repeat) {
                      if (e.key === 'Enter') apply(entry)
                      else choose(entry)
                    }
                  }
                }}
                onClick={(e) => {
                  locate(undefined)
                  options.clear()
                  choose(entry)
                  e.currentTarget.focus({ preventScroll: true })
                }}
                onDoubleClick={() => apply(entry)}
              >
                {show && <code title={entry.command}>{entry.command}</code>}
              </PickerOption>
            ))}
          </OptionGroup>
        ))}
        {!results.length && <p className="key-muted">{t('noResults')}</p>}
      </div>
    </>
  )
}
