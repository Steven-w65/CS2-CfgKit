import { menuPosition } from '../../components/menuPlacement'
import { Check, Keyboard, List, Search, SlidersHorizontal } from 'lucide-react'
import { DropdownMenu, Tooltip } from 'radix-ui'
import { ActionMenu } from '../../components/ActionMenu'
import { SelectionRail } from '../../components/SelectionRail'
import { Button, FilterCount } from '../../components/ui'
import { Pressable } from '../../components/Pressable'
import type { Translate } from './labels'

import { filterCount, noFilters, type KeyFilters } from './bindingView'
export type KeyView = 'action' | 'keyboard'

export function KeyToolbar({
  t,
  view,
  onView,
  query,
  onQuery,
  filters,
  onFilters,
  modified,
  matches,
  bound,
  onNavigate,
  disabled,
}: {
  t: Translate
  view: KeyView
  onView: (view: KeyView) => void
  query: string
  onQuery: (query: string) => void
  filters: KeyFilters
  onFilters: (filters: KeyFilters) => void
  matches: number
  bound: number
  onNavigate: (direction: number) => void
  modified: number
  disabled: boolean
}) {
  const count = filterCount(filters)
  const filterLabel = count ? t('filterActive', { count }) : t('filters')
  const active = filters.modifiedOnly
  const locked = !active && !modified
  const hint = t(active ? 'clearModified' : locked ? 'noneModified' : 'selectModified')

  return (
    <div className="key-toolbar">
      <div className="keys-segment motion-segmented" role="group" aria-label={t('title')}>
        <SelectionRail value={view} />
        <Pressable
          type="button"
          feedback="subtle"
          aria-pressed={view === 'action'}
          onClick={() => onView('action')}
        >
          <List size={15} />
          {t('byAction')}
        </Pressable>
        <Pressable
          type="button"
          feedback="subtle"
          aria-pressed={view === 'keyboard'}
          onClick={() => onView('keyboard')}
        >
          <Keyboard size={16} />
          {t('byKeyboard')}
        </Pressable>
      </div>
      <div className="key-toolbar-end">
        <label className="key-search key-local-search">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            aria-label={t('search')}
            placeholder={t('search')}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229 || !query.trim())
                return
              if (['Enter', 'ArrowDown', 'ArrowUp'].includes(event.key)) {
                event.preventDefault()
                onNavigate(event.key === 'Enter' ? 0 : event.key === 'ArrowUp' ? -1 : 1)
              }
            }}
            value={query}
            disabled={disabled}
            onChange={(event) => onQuery(event.target.value)}
          />
        </label>
        <ActionMenu
          modal={false}
          contentClassName="key-menu key-filters"
          trigger={
            <Button
              disabled={disabled}
              className="key-filter-trigger"
              aria-label={filterLabel}
              title={filterLabel}
              data-filtered={count > 0}
            >
              <SlidersHorizontal size={15} />
              <span className="key-filter-label">{t('filters')}</span>
              <FilterCount count={count} />
            </Button>
          }
        >
          <DropdownMenu.Label className="key-menu-label">{t('state')}</DropdownMenu.Label>
          <DropdownMenu.RadioGroup value={filters.status}>
            {(['all', 'bound', 'unbound', 'unspecified'] as const).map((status) => (
              <DropdownMenu.RadioItem
                key={status}
                value={status}
                onSelect={(event) => {
                  event.preventDefault()
                  onFilters({ ...filters, status })
                }}
              >
                <span className="key-filter-check key-radio">
                  <DropdownMenu.ItemIndicator forceMount className="motion-check">
                    <Check size={12} />
                  </DropdownMenu.ItemIndicator>
                </span>
                {t(status)}
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
          <DropdownMenu.Separator />
          <DropdownMenu.Label className="key-menu-label">{t('additional')}</DropdownMenu.Label>
          {(['modifiedOnly', 'conflictsOnly'] as const).map((filter) => (
            <DropdownMenu.CheckboxItem
              key={filter}
              checked={filters[filter]}
              onSelect={(event) => event.preventDefault()}
              onCheckedChange={(enabled) => onFilters({ ...filters, [filter]: enabled })}
            >
              <span className="key-filter-check">
                <DropdownMenu.ItemIndicator forceMount className="motion-check">
                  <Check size={14} />
                </DropdownMenu.ItemIndicator>
              </span>
              {t(filter)}
            </DropdownMenu.CheckboxItem>
          ))}
          <DropdownMenu.Separator />
          <DropdownMenu.Item disabled={!count} onSelect={() => onFilters(noFilters)}>
            {t('clearFilters')}
          </DropdownMenu.Item>
        </ActionMenu>
        <div className="key-modified-count">
          <span role="status">
            {query.trim() || count > 0
              ? t(matches === 1 ? 'matchesOne' : 'matchesTotal', { count: matches })
              : t('boundTotal', { count: bound })}
          </span>
          {' · '}
          <Tooltip.Root>
            <Tooltip.Trigger asChild>
              <Pressable
                className="key-modified-toggle"
                type="button"
                feedback="subtle"
                aria-pressed={active}
                aria-description={hint}
                disabled={disabled}
                aria-disabled={locked || undefined}
                onClick={() => {
                  if (!locked) onFilters({ ...filters, modifiedOnly: !active })
                }}
              >
                {t('modifiedTotal', { count: modified })}
              </Pressable>
            </Tooltip.Trigger>
            <Tooltip.Portal>
              <Tooltip.Content className="motion-tooltip" side="bottom" {...menuPosition}>
                {hint}
              </Tooltip.Content>
            </Tooltip.Portal>
          </Tooltip.Root>
        </div>
      </div>
    </div>
  )
}
