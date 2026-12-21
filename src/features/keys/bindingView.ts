import { modifiedBindingKeys } from '../../core/changes'
import { keyOrder } from '../../core/history'
import { keyDefinition, supportedKeys } from '../../core/keymap'
import { blocksCommandSave } from '../../core/policy'
import { bindingCommandIssue, isBindingRecord } from '../../core/workspace'
import type { Binding, Workspace } from '../../domain'
import { actionFor, actionGroups, actions, groupFor, type Action, type ActionGroup } from './actions'
import { bindingChanged, type Bindings } from './bindingEdits'
import { keycapLabel, localizedKeyName, type Lang, type Translate } from './labels'

export function bindingState(binding?: Binding) {
  return binding ? (binding.command === null ? 'unbound' : 'bound') : 'unspecified'
}

export function bindingName(binding: Binding | undefined, lang: Lang, t: Translate) {
  return (
    binding?.note ||
    actionFor(binding?.command)?.label[lang] ||
    binding?.command ||
    t(bindingState(binding))
  )
}

export function rowId(binding: Binding) {
  const action = actionFor(binding.command)
  return action ? 'action:' + action.command : 'custom:' + binding.key
}

export function checkBindingCommand(command: string, aliases: ReadonlySet<string>) {
  const issue = bindingCommandIssue(command, aliases)
  const invalid = !command.trim() || /[\p{Cc}\p{Zl}\p{Zp}]/u.test(command) || blocksCommandSave(issue)
  return { invalid, issue }
}

export interface KeyFilters {
  status: 'all' | ReturnType<typeof bindingState>
  modifiedOnly: boolean
  conflictsOnly: boolean
}
export const noFilters: KeyFilters = { status: 'all', modifiedOnly: false, conflictsOnly: false }
export function filterCount(filters: KeyFilters) {
  return Number(filters.status !== 'all') + Number(filters.modifiedOnly) + Number(filters.conflictsOnly)
}

export function keysOf(...sets: Bindings[]) {
  return new Set(sets.flatMap(Object.keys))
}

export function resetKeys(bindings: Bindings, baseline: Bindings, group?: ActionGroup) {
  return [...keysOf(bindings, baseline)].filter(
    (key) =>
      bindingChanged(baseline[key], bindings[key]) &&
      (!group ||
        [bindings[key], baseline[key]].some(
          (binding) => binding?.command && groupFor(binding.command) === group,
        )),
  )
}

function match(query: string, priority: number, ...fields: (string | null | undefined)[]) {
  if (!query) return 0
  let rank = Infinity
  for (const field of fields) {
    if (!field) continue
    const text = field.toLowerCase()
    if (text === query) return priority
    if (text.startsWith(query)) rank = 3
    else if (text.includes(query)) rank = Math.min(rank, 4)
  }
  return rank
}

export function actionRank(query: string, action: Action) {
  return Math.min(
    match(query, 1, action.label.en, action.label.zh),
    match(query, 2, action.command, ...(action.aliases ?? [])),
  )
}

const hardware = new Map(
  supportedKeys.map((def) => [
    def.key,
    [
      def.key,
      def.label,
      def.code,
      def.original,
      keycapLabel(def.key),
      keycapLabel(def.key)
        .replace(/^L /, 'Left ')
        .replace(/^R /, 'Right ')
        .replace(/^Numpad /, 'Num '),
      localizedKeyName(def.key, 'zh'),
      ...(keyDefinition(def.key)?.search ?? []),
      ...(def.aliases ?? []),
    ],
  ]),
)

const keyTerms = new Map(
  [...hardware].map(([key, names]) => [
    key,
    names.filter((n): n is string => !!n).map((n) => n.toLowerCase().replaceAll(' ', '')),
  ]),
)
export function keyNameRank(key: string, query: string) {
  if (!query) return 0
  const term = query.toLowerCase().replaceAll(' ', '')
  const names = keyTerms.get(key) ?? []
  if (names.includes(term)) return 0
  if (names.some((name) => name.startsWith(term))) return 1
  return names.some((name) => name.includes(term)) ? 2 : Infinity
}

export function indexBindings({ bindings, initialBindings, bindingHistory, records }: Workspace) {
  const conflicts = new Set(
    records.flatMap((record) =>
      record.name && record.status === 'conflict' && isBindingRecord(record) ? [record.name] : [],
    ),
  )
  const modified = modifiedBindingKeys({ initialBindings, bindings })
  let bound = 0
  const byAction = new Map<Action, Binding[]>()
  const custom = new Map<ActionGroup, Binding[]>()
  const released = new Map<Action, string[]>()
  const changedActions = new Set<Action>()
  for (const key of modified) {
    for (const snapshot of [initialBindings, bindings]) {
      const action = actionFor(snapshot[key]?.command)
      if (action) changedActions.add(action)
    }
  }
  for (const key of keyOrder(bindings, bindingHistory?.keyOrder?.[bindingHistory.past.length])) {
    const binding = bindings[key]
    const action = actionFor(binding.command)!
    const caps = byAction.get(action) ?? []
    caps.push(binding)
    byAction.set(action, caps)
  }
  for (const binding of Object.values(bindings)) {
    const { key, command } = binding
    if (command === null) {
      // Only an explicit unbind belongs to the last operation on this key.
      const last = bindingHistory?.past.findLast((snapshot) => snapshot[key]?.command)
      const action = actionFor((last ?? initialBindings)[key]?.command)
      if (action) released.set(action, [...(released.get(action) ?? []), key])
      continue
    }
    bound++
    if (!actionFor(command)) {
      const group = groupFor(command)
      custom.set(group, [...(custom.get(group) ?? []), binding])
    }
  }
  return { bindings, bound, byAction, custom, released, changedActions, conflicts, modified }
}

export function filterBindings(
  index: ReturnType<typeof indexBindings>,
  query: string,
  filters: KeyFilters,
  revealKey?: string,
) {
  const { bindings, byAction, custom, released, changedActions, conflicts, modified } = index
  const search = query.trim().toLowerCase()
  const ranks = new Map<string, number>()
  for (const [key, names] of hardware) {
    const binding = bindings[key]
    if (
      (filters.status !== 'all' && bindingState(binding) !== filters.status) ||
      (filters.modifiedOnly && !modified.has(key)) ||
      (filters.conflictsOnly && !conflicts.has(key))
    )
      continue
    const action = actionFor(binding?.command)
    const rank = Math.min(
      match(search, 0, ...names, binding?.original),
      match(search, 1, binding?.note),
      match(search, 2, binding?.command),
      action ? actionRank(search, action) : Infinity,
    )
    if (Number.isFinite(rank)) ranks.set(key, rank)
  }
  const shown = (b: Binding) => ranks.has(b.key) || revealKey === b.key
  const rankOf = (key: string) => ranks.get(key) ?? Infinity
  const targets: { id: string; group: ActionGroup; rank: number; key?: string }[] = []
  const groups = actionGroups
    .map((id) => {
      const rows = actions
        .filter((action) => action.group === id)
        .flatMap((entry) => {
          const all = byAction.get(entry) ?? []
          const affected = changedActions.has(entry)
          // Keep the old action visible after its last edited key moves elsewhere.
          // This is context only. The physical filter and key flags still come from the per-key diff.
          const includeContext =
            filters.modifiedOnly &&
            filters.status === 'all' &&
            !filters.conflictsOnly &&
            Number.isFinite(actionRank(search, entry)) &&
            affected
          const defined = all.filter((b) => includeContext || shown(b))
          const prior = released.get(entry) ?? []
          const unbound = prior.length > 0
          if (!defined.length) {
            if (all.length || !Number.isFinite(actionRank(search, entry))) return []
            if (filters.status !== 'all' && filters.status !== (unbound ? 'unbound' : 'unspecified'))
              return []
            if (
              !includeContext &&
              (filters.modifiedOnly || filters.conflictsOnly) &&
              !prior.some(
                (key) =>
                  (!filters.modifiedOnly || modified.has(key)) &&
                  (!filters.conflictsOnly || conflicts.has(key)),
              )
            )
              return []
          }
          // Rank the search target without sorting the physical caps.
          const key = defined.reduce<string | undefined>(
            (best, binding) =>
              shown(binding) && (!best || rankOf(binding.key) < rankOf(best)) ? binding.key : best,
            undefined,
          )
          const rank = key ? rankOf(key) : actionRank(search, entry)
          targets.push({ id: 'action:' + entry.command, group: id, rank, key })
          return [{ entry, defined, changed: affected, unbound, rank }]
        })
        .sort((a, b) => a.rank - b.rank)
      const other = (custom.get(id) ?? []).filter(shown).sort((a, b) => rankOf(a.key) - rankOf(b.key))
      for (const b of other) targets.push({ id: rowId(b), group: id, rank: rankOf(b.key), key: b.key })
      return { id, rows, custom: other }
    })
    .filter(
      ({ id, rows, custom }) =>
        rows.length || custom.length || (id === 'custom' && !search && !filterCount(filters)),
    )
  return {
    groups,
    targets: targets.sort((a, b) => a.rank - b.rank),
    keys: [...ranks.keys()].sort((a, b) => rankOf(a) - rankOf(b)),
    ranks,
  }
}
