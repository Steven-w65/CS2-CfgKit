import type { Workspace } from '../domain'
import { bindingChanged } from './history'
import { isCommandRecord } from './records'

// Parameter edits can reuse the command diff for unchanged source and command arrays.
const commandDiffs = new WeakMap<
  Workspace['commands'],
  { records: Workspace['records']; count: number }
>()
function commandChanges(workspace: Workspace) {
  const cached = commandDiffs.get(workspace.commands)
  if (cached?.records === workspace.records) return cached.count
  const initial = new Map<string, string | undefined>()
  for (const row of workspace.records) if (isCommandRecord(row)) initial.set(row.id, row.normalized)
  let count = 0
  for (const row of workspace.commands) {
    if (!row.enabled) continue
    if (initial.get(row.id) !== row.text) count++
    initial.delete(row.id)
  }
  count += initial.size
  commandDiffs.set(workspace.commands, { records: workspace.records, count })
  return count
}
// Compare physical identities, including deletions and explicit null commands.
// A row's list of actions is a projection and must never mark a sibling key.
export function modifiedBindingKeys({
  initialBindings,
  bindings,
}: Pick<Workspace, 'initialBindings' | 'bindings'>) {
  const keys = new Set([...Object.keys(initialBindings), ...Object.keys(bindings)])
  for (const key of keys) if (!bindingChanged(initialBindings[key], bindings[key])) keys.delete(key)
  return keys
}

const changes = new WeakMap<Workspace, number>()
export function countChanges(workspace: Workspace) {
  const cached = changes.get(workspace)
  if (cached !== undefined) return cached
  const values = new Set([...Object.keys(workspace.initial), ...Object.keys(workspace.values)])
  const result =
    [...values].filter((name) => workspace.initial[name] !== workspace.values[name]).length +
    modifiedBindingKeys(workspace).size +
    commandChanges(workspace)
  changes.set(workspace, result)
  return result
}
