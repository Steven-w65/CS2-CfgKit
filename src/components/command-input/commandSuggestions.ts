import { parameters } from '../../data/catalog'
import { databaseRows, parameterSearchText, type ConsoleRow } from '../../data/consoleRows'
import type { ConsoleSnapshot } from '../../data/consoleTypes'
import { actions } from '../../data/bindingActions'

const actionAliases = new Map(actions.map((action) => [action.command, action.aliases]))
// Local actions and presets augment suggestions without creating upstream database entries.
const supplemental = new WeakMap<ConsoleSnapshot, ConsoleRow[]>()
function localRows(snapshot: ConsoleSnapshot, rows: ConsoleRow[]) {
  const cached = supplemental.get(snapshot)
  if (cached) return cached
  const known = new Set(rows.map((row) => row.key))
  const extra = actions.flatMap(({ command, label }): ConsoleRow[] => {
    if (known.has(command) || /\s/.test(command)) return []
    return [
      {
        kind: 'command',
        key: command,
        name: command,
        flags: [],
        searchText: [command, label.en, label.zh].join(' ').toLowerCase(),
      },
    ]
  })
  for (const definition of parameters) {
    const key = definition.name
    if (known.has(key)) continue
    extra.push({
      kind: 'convar',
      key,
      name: key,
      definition,
      flags: [],
      searchText: [key, parameterSearchText(definition)].join(' ').toLowerCase(),
    })
  }
  supplemental.set(snapshot, extra)
  return extra
}
export const suggestionLimit = 8
export type Suggestion = { name: string; row?: ConsoleRow }

function matchRank(query: string, key: string, row?: ConsoleRow) {
  if (key === query) return 0
  if (key.startsWith(query)) return 1
  const aliases = row?.definition?.aliases ?? actionAliases.get(key)
  if (aliases?.some((alias) => alias.toLowerCase().startsWith(query))) return 2
  if (key.includes(query)) return 3
  if (row?.searchText.includes(query)) return 4
  return -1
}

// Search the same cached text as the database. Keep only the top
// few entries per rank, even when a one-character query matches most of the snapshot.
export function commandSuggestions(
  snapshot: ConsoleSnapshot,
  text: string,
  aliases: ReadonlySet<string>,
) {
  const query = text.trim().toLowerCase()
  if (!query) return []
  const buckets: Suggestion[][] = Array.from({ length: 5 }, () => [])
  function collect(name: string, key: string, row?: ConsoleRow) {
    const rank = matchRank(query, key, row)
    if (rank < 0) return
    const bucket = buckets[rank]
    if (bucket.length < suggestionLimit) bucket.push({ name, row })
  }
  for (const alias of aliases) collect(alias, alias.toLowerCase())
  const rows = databaseRows(snapshot)
  for (const row of localRows(snapshot, rows)) collect(row.name, row.key, row)
  for (const row of rows) collect(row.name, row.key, row)
  return buckets.flat().slice(0, suggestionLimit)
}

export function completeName(text: string, span: { start: number; end: number }, name: string) {
  return text.slice(0, span.start) + name + text.slice(span.end)
}
