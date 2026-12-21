import type {
  ConsoleCommand,
  ConsoleConVar,
  ConsoleDocuments,
  ConsoleSnapshot,
} from '../src/data/consoleTypes.ts'

type Dict = Record<string, unknown>
const namePattern = /^[+-]?[a-z_][a-z0-9_.-]*$/i
const commitPattern = /^[0-9a-f]{40}$/
const datePattern = /^\d{4}-\d{2}-\d{2}$/
const fold = (value: string) => value.toLowerCase()

function dict(value: unknown, path: string): Dict {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${path} must be an object.`)
  }
  return value as Dict
}

function text(value: unknown, path: string, pattern?: RegExp): string {
  if (typeof value !== 'string' || (pattern && !pattern.test(value))) {
    throw new Error(`${path} must be a valid string.`)
  }
  return value
}

function count(value: unknown, path: string) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${path} must be a nonnegative integer count.`)
  }
  return value
}

function bound(value: unknown, path: string) {
  if (value === null || (typeof value === 'number' && Number.isFinite(value))) return value
  throw new Error(`${path} must be a finite bound or null.`)
}

function list(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`${path} must be an array.`)
  return value
}

function namedRecords(value: unknown, path: string, check: (record: Dict, key: string) => void) {
  const seen = new Set<string>()
  return list(value, path).map((item, index) => {
    const record = dict(item, `${path}[${index}]`)
    const name = text(record.name, `${path}[${index}].name`, namePattern)
    if (seen.has(fold(name))) throw new Error(`Duplicate name ${name} in ${path}.`)
    seen.add(fold(name))
    check(record, `${path}.${name}`)
    return record
  })
}

function checkConsoleEntry(record: Dict, key: string) {
  const flags = list(record.flags, `${key}.flags`).map((flag) => text(flag, `${key}.flag`, namePattern))
  if (new Set(flags).size !== flags.length) throw new Error(`Duplicate flags in ${key}.`)
  text(record.help, `${key}.help`)
  text(record.prefix, `${key}.prefix`)
}

function checkLegend(document: Dict, path: string) {
  namedRecords(document.flags, `${path}.flags`, (flag, key) => {
    text(flag.description, `${key}.description`)
    count(flag.command_count, `${key}.command_count`)
    count(flag.convar_count, `${key}.convar_count`)
  })
}

export function parseConsoleData(input: unknown): ConsoleDocuments {
  const source = dict(input, 'console data')
  const convars = dict(source.convars, 'convars.json')
  const commands = dict(source.commands, 'commands.json')
  const meta = dict(source.meta, 'meta.json')
  const totals = dict(meta.counts, 'meta.counts')

  text(meta.build_id, 'meta.build_id', /^\d+$/)
  text(meta.steam_date, 'meta.steam_date', datePattern)
  if (Number.isNaN(Date.parse(text(meta.steam_manifest_utc, 'meta.steam_manifest_utc')))) {
    throw new Error('meta.steam_manifest_utc must be a valid timestamp.')
  }
  text(meta.tool_commit, 'meta.tool_commit', commitPattern)
  for (const key of ['platform', 'schema_version', 'tool_version']) text(meta[key], `meta.${key}`, /\S/)

  const vars = namedRecords(convars.convars, 'convars', (record, key) => {
    checkConsoleEntry(record, key)
    text(record.default, `${key}.default`)
    text(record.value_type, `${key}.value_type`, /\S/)
    const min = bound(record.min, `${key}.min`)
    const max = bound(record.max, `${key}.max`)
    if (min !== null && max !== null && min > max) throw new Error(`Invalid range in ${key}.`)
  })
  const cmds = namedRecords(commands.commands, 'commands', (record, key) => {
    checkConsoleEntry(record, key)
    if (typeof record.has_completion_callback !== 'boolean') {
      throw new Error(`${key}.has_completion_callback must be boolean.`)
    }
  })
  checkLegend(convars, 'convars')
  checkLegend(commands, 'commands')

  if (
    count(totals.convars, 'meta.counts.convars') !== vars.length ||
    count(totals.commands, 'meta.counts.commands') !== cmds.length
  )
    throw new Error('Metadata counts do not match the console data.')

  return source as unknown as ConsoleDocuments
}

type DriftValue = string | string[] | number | boolean | null | undefined
type ChangedFields = Record<string, { before: DriftValue; after: DriftValue }>
type CompareEntry = Omit<ConsoleCommand, 'has_completion_callback'> &
  Partial<
    Pick<ConsoleCommand, 'has_completion_callback'> &
      Pick<ConsoleConVar, 'default' | 'value_type' | 'min' | 'max'>
  >
interface Drift {
  kind: 'convar' | 'command'
  name: string
  change: 'added' | 'removed' | 'modified'
  fields?: ChangedFields
}
const flagSet = (flags: string[]) => [...new Set(flags)].sort()
const sameFlags = (a: string[], b: string[]) => flagSet(a).join(' ') === flagSet(b).join(' ')
const commonFields = ['name', 'flags', 'help', 'prefix'] as const

function diffEntries(
  kind: Drift['kind'],
  first: CompareEntry[],
  second: CompareEntry[],
  keys: ReadonlyArray<keyof CompareEntry>,
): Drift[] {
  const from = new Map(first.map((entry) => [fold(entry.name), entry]))
  const to = new Map(second.map((entry) => [fold(entry.name), entry]))
  const names = [...new Set([...from.keys(), ...to.keys()])].sort()
  return names.flatMap<Drift>((name) => {
    const before = from.get(name)
    const after = to.get(name)
    if (!before && after) return [{ kind, name: after.name, change: 'added' }]
    if (before && !after) return [{ kind, name: before.name, change: 'removed' }]
    if (!before || !after) return []
    const fields: ChangedFields = Object.fromEntries(
      keys.flatMap<[string, ChangedFields[string]]>((key) => {
        if (key === 'flags')
          return sameFlags(before.flags, after.flags)
            ? []
            : [[key, { before: flagSet(before.flags), after: flagSet(after.flags) }]]
        return before[key] === after[key] ? [] : [[key, { before: before[key], after: after[key] }]]
      }),
    )
    return Object.keys(fields).length ? [{ kind, name: after.name, change: 'modified', fields }] : []
  })
}

export function compareConsoleData(before: ConsoleDocuments, after: ConsoleDocuments) {
  return [
    ...diffEntries('convar', before.convars.convars, after.convars.convars, [
      ...commonFields,
      'default',
      'value_type',
      'min',
      'max',
    ]),
    ...diffEntries('command', before.commands.commands, after.commands.commands, [
      ...commonFields,
      'has_completion_callback',
    ]),
  ]
}

export function compactIndex(snapshot: ConsoleSnapshot, names: ReadonlySet<string>) {
  return {
    build: {
      buildId: snapshot.meta.build_id,
      platform: snapshot.meta.platform,
      steamDate: snapshot.meta.steam_date,
      commit: snapshot.source.commit,
    },
    symbols: [...snapshot.convars.convars, ...snapshot.commands.commands]
      .map(({ name }) => fold(name))
      .sort()
      .join('\n'),
    curated: Object.fromEntries(
      snapshot.convars.convars.flatMap((row) => {
        const key = fold(row.name)
        return names.has(key) ? [[key, row]] : []
      }),
    ),
  }
}
