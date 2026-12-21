import type { SourceRecord, Workspace } from '../domain'
export const rule = {
  binding: 'Verified physical key mapping',
  parameter: 'Registered ConVar',
  alias: 'Verified compatibility alias',
  version: 'Verified versioned mapping',
  command: 'Ordered CFG command',
}

export function isBindingRecord(record: SourceRecord): boolean {
  return record.rule === rule.binding
}

export function isCommandRecord(record: SourceRecord): boolean {
  return record.rule === rule.command
}

export function isParameterRecord(record: SourceRecord): boolean {
  return record.rule === rule.parameter || record.rule === rule.version || record.rule === rule.alias
}

export function recordGroup(record: SourceRecord) {
  return (isBindingRecord(record) ? 'key:' : 'parameter:') + record.name
}
export function sourceIndex(workspace: Pick<Workspace, 'records' | 'initial'>) {
  const sources = new Map<string, SourceRecord>()
  for (const row of workspace.records) {
    if (row.name && isParameterRecord(row) && row.normalized === workspace.initial[row.name])
      sources.set(row.name, row)
  }
  return sources
}
export function duplicateCount(records: SourceRecord[]) {
  const seen = new Set<string>()
  for (const row of records) {
    seen.add(
      row.name && (isParameterRecord(row) || isBindingRecord(row))
        ? recordGroup(row)
        : JSON.stringify([row.path, row.key.toLowerCase(), row.value]),
    )
  }
  return records.length - seen.size
}
