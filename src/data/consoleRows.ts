import type { Parameter } from '../domain'
import { parameters } from './catalog'
import type { ConsoleCommand, ConsoleConVar, ConsoleSnapshot } from './consoleTypes'

const registry = new Map(parameters.map((p) => [p.name, p]))

export type ConsoleRow = {
  name: string
  key: string
  kind: 'convar' | 'command'
  raw?: ConsoleConVar | ConsoleCommand
  flags: string[]
  definition?: Parameter
  searchText: string
}

export type CatalogRow = ConsoleRow & { raw: ConsoleConVar | ConsoleCommand }

export function parameterSearchText(field: Parameter) {
  return [field.label.en, field.label.zh, field.description?.en, field.description?.zh].join(' ')
}

function catalogRow(kind: ConsoleRow['kind'], raw: CatalogRow['raw']): CatalogRow {
  const { name, flags, help } = raw
  const key = name.toLowerCase()
  const definition = kind === 'convar' ? registry.get(key) : undefined
  const searchText = [key, help, definition && parameterSearchText(definition)].join(' ').toLowerCase()
  return { name, key, kind, raw, flags, definition, searchText }
}

const indexes = new WeakMap<ConsoleSnapshot, CatalogRow[]>()
export function databaseRows(snapshot: ConsoleSnapshot): CatalogRow[] {
  const cached = indexes.get(snapshot)
  if (cached) return cached
  const rows = [
    ...snapshot.convars.convars.map((row) => catalogRow('convar', row)),
    ...snapshot.commands.commands.map((row) => catalogRow('command', row)),
  ]
  indexes.set(snapshot, rows)
  return rows
}

export function registeredConVar(row: ConsoleRow): ConsoleConVar | undefined {
  return row.raw && 'default' in row.raw ? row.raw : undefined
}
