import {
  rule,
  recordGroup as groupKey,
  isCommandRecord,
  isBindingRecord,
  isParameterRecord,
} from './records'
export { isCommandRecord, isBindingRecord, isParameterRecord } from './records'
import { appendHistory } from './history'
import { possiblyPrivate } from './privacy'
import { emptyWorkspace } from './defaults'
import importRules from '../data/import-rules.json'
export { createWorkspace, presetValues, presetBindings } from './defaults'
import { hasConsoleSymbol } from '../data/consoleSource'
import type { Binding, InputFile, Kind, ParsedFile, SourceRecord, Workspace } from '../domain'
import { normalizeKey } from './keymap'
import {
  detectStructure,
  identify,
  isConfigFilename,
  limits,
  parseCfg,
  parseKeyValues,
  type RawEntry,
} from './parse'
import {
  aliasNames,
  assignmentTarget,
  excludedWrite,
  findParameter,
  inspectCommand,
  isMachineInternal,
  isPrivate,
  normalizeValue,
  quote,
  type Issue,
  type AliasLookup,
} from './policy'

const deprecatedVcfgFields = new Set(importRules.deprecatedVcfgFields)

type Parsed = { file: ParsedFile; entries: RawEntry[] }
type Located = { file: ParsedFile; entry: RawEntry; dependency?: Issue }

export function sourceOrder<T extends { name: string }>(a: T, b: T): number {
  return compare(a.name.toLowerCase(), b.name.toLowerCase()) || compare(a.name, b.name)
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

function parseInputs(inputs: InputFile[]): Parsed[] {
  const previous = new Map<string, Set<string>>()
  return inputs.map((input, index) => {
    const file: ParsedFile = { ...input, kind: identify(input.name) }
    const entries = (): RawEntry[] => {
      if (index >= limits.files) throw new Error(`Select at most ${limits.files} files.`)
      if (!isConfigFilename(file.name)) throw new Error('This file type is not supported.')
      if (
        input.size > limits.bytes ||
        input.text.length > limits.bytes ||
        new TextEncoder().encode(input.text).length > limits.bytes
      ) {
        throw new Error('File exceeds the 1 MiB size limit.')
      }
      if (!input.text.trim()) throw new Error('File is empty.')
      const lowerName = file.name.toLowerCase()
      const identical = previous.get(lowerName) ?? new Set<string>()
      if (identical.has(input.text)) throw new Error('Duplicate file. The first copy was used.')
      identical.add(input.text)
      previous.set(lowerName, identical)
      const result = file.kind === 'cfg' ? parseCfg(input.text) : parseKeyValues(input.text)
      if (!result.length) throw new Error('File has no configuration records.')
      if (file.kind === 'unknown') {
        file.kind = detectStructure(result)
        if (file.kind === 'unknown' && result.some(({ key }) => findParameter(key))) file.kind = 'user'
      }
      return result
    }
    try {
      return { file, entries: entries() }
    } catch (error) {
      file.error = error instanceof Error ? error.message : 'File could not be parsed.'
      return { file, entries: [] }
    }
  })
}

const priority: Record<Kind, number> = { unknown: 0, machine: 2, user: 3, bindings: 3, cfg: 4 }

function localReference(entry: RawEntry): string | null {
  if (!/^(?:exec|execifexists)$/i.test(entry.key) || entry.args?.length !== 1) return null
  const name = entry.args[0].toLowerCase()
  if (!/^[a-z0-9_-][a-z0-9_. -]*$/i.test(name) || name.includes('..')) return null
  return name.endsWith('.cfg') ? name : `${name}.cfg`
}

function orderedEntries(parsed: Parsed[]): Located[] {
  const sorted = parsed
    .filter(({ file }) => !file.error)
    .sort(
      (a, b) =>
        priority[a.file.kind] - priority[b.file.kind] ||
        sourceOrder(a.file, b.file) ||
        compare(a.file.text, b.file.text),
    )
  const cfg = sorted.filter(({ file }) => file.kind === 'cfg')
  const byFilename = new Map<string, Parsed[]>()
  for (const source of cfg) {
    const key = source.file.name.toLowerCase()
    const matches = byFilename.get(key) ?? []
    matches.push(source)
    byFilename.set(key, matches)
  }
  function findDependency(entry: RawEntry): Parsed | undefined {
    const key = localReference(entry)
    const matches = key ? byFilename.get(key) : undefined
    if (matches?.length === 1) return matches[0]
  }
  const dependencies = new Set<Parsed>()
  for (const source of cfg) {
    for (const entry of source.entries) {
      const target = findDependency(entry)
      if (target) dependencies.add(target)
    }
  }

  const visited = new Set<Parsed>()
  const result: Located[] = []
  function expand(source: Parsed, stack: Parsed[]) {
    visited.add(source)
    for (const entry of source.entries) {
      const file = source.file
      if (result.length >= limits.expandedRecords) {
        file.error = 'Import reached the workspace record limit. Later records were skipped.'
        return
      }
      if (file.kind !== 'cfg' || !/^(?:exec|execifexists)$/i.test(entry.key)) {
        result.push({ file, entry })
        continue
      }
      const target = findDependency(entry)
      if (!target) {
        result.push({
          file,
          entry,
          dependency: {
            status: 'unsupported',
            reason: 'Provide one matching local CFG file to resolve this exec reference.',
          },
        })
      } else if (stack.includes(target) || stack.length >= limits.depth) {
        result.push({
          file,
          entry,
          dependency: {
            status: 'unsupported',
            reason: 'This exec reference forms a cycle or exceeds the dependency depth limit.',
          },
        })
      } else {
        result.push({
          file,
          entry,
          dependency: {
            status: 'preserved',
            reason: 'The explicitly supplied dependency was read at this position.',
          },
        })
        expand(target, [...stack, target])
      }
    }
  }
  for (const source of sorted) {
    if (!dependencies.has(source)) expand(source, [source])
  }
  for (const source of cfg) {
    if (!visited.has(source)) expand(source, [source])
  }
  return result
}

function annotate(record: SourceRecord, issue: Issue): SourceRecord {
  return {
    ...record,
    status: issue.status,
    reason: issue.reason,
    value: issue.status === 'private' ? '[redacted]' : record.value,
  }
}

export function formattedBinding(key: string, command: string | null): string {
  return command === null ? `unbind ${quote(key)}` : `bind ${quote(key)} ${quote(command)}`
}

export function bindingCommandIssue(
  command: string,
  aliases: AliasLookup,
  blocked?: ReadonlySet<string>,
): Issue | undefined {
  let excluded = false
  const issue = inspectCommand(
    command,
    aliases,
    1,
    blocked?.size
      ? (entry) => {
          const target = assignmentTarget(entry)
          if (target && blocked.has(target)) excluded = true
        }
      : undefined,
  )
  if (issue?.status === 'private') return issue
  if (excluded) return excludedWrite
  if (/[\p{Cc}\p{Zl}\p{Zp}]/u.test(command)) {
    return { status: 'unsupported', reason: 'A binding must use one line without control characters.' }
  }
  return issue
}

function normalizeBinding(
  record: SourceRecord,
  rawKey: string | undefined,
  command: string | undefined,
  aliases: ReadonlySet<string>,
): SourceRecord {
  if (rawKey === undefined || command === undefined) {
    return annotate(record, { status: 'unsupported', reason: 'Invalid binding syntax.' })
  }
  const key = normalizeKey(rawKey)
  const issue = command ? bindingCommandIssue(command, aliases) : undefined
  if (issue?.status === 'private') {
    return annotate(key ? { ...record, name: key, rule: rule.binding } : record, issue)
  }
  if (!key) return annotate(record, { status: 'unknown', reason: 'Unrecognized physical key code.' })
  const named: SourceRecord = {
    ...record,
    name: key,
    normalized: command,
    rule: rule.binding,
    status: 'converted',
  }
  return issue ? annotate(named, issue) : named
}

function normalizeRecord(
  { file, entry, dependency }: Located,
  order: number,
  aliases: ReadonlySet<string>,
): SourceRecord {
  const record: SourceRecord = {
    id: `${file.id}:${order}`,
    fileId: file.id,
    fileName: file.name,
    kind: file.kind,
    key: entry.key,
    value: entry.value,
    path: entry.path,
    line: entry.line,
    column: entry.column,
    order,
    status: 'unknown',
  }
  const key = entry.key.toLowerCase()
  const path = entry.path.map((section) => section.toLowerCase())
  if (isPrivate(key) || path.some(isPrivate)) {
    return annotate(record, {
      status: 'private',
      reason: 'Account, device or authentication data was hidden.',
    })
  }
  if (dependency) return annotate(record, dependency)
  if (file.kind !== 'cfg' && (isMachineInternal(key) || path.some(isMachineInternal))) {
    return annotate(record, { status: 'excluded', reason: 'Internal machine state is not portable.' })
  }
  if (path.includes('analogbindings')) {
    return annotate(record, {
      status: 'unsupported',
      reason: 'Analog input is outside the digital key map.',
    })
  }
  if (path.includes('bindings')) return normalizeBinding(record, entry.key, entry.value, aliases)

  if (file.kind === 'cfg' && (key === 'bind' || key === 'unbind')) {
    const args = entry.args ?? []
    const correctArity = args.length === (key === 'bind' ? 2 : 1)
    if (!correctArity && possiblyPrivate(record.value))
      return annotate(record, {
        status: 'private',
        reason: 'Account, device or authentication data was hidden.',
      })
    return normalizeBinding(
      record,
      args[0],
      correctArity ? (key === 'bind' ? args[1] : '') : undefined,
      aliases,
    )
  }
  if (file.kind !== 'cfg' && path.some((section) => section !== 'config' && section !== 'convars')) {
    return annotate(record, {
      status: 'unsupported',
      reason: 'This KeyValues section has no conversion rule.',
    })
  }

  const parameter = findParameter(key)
  if (parameter) {
    const named = { ...record, name: parameter.name }
    const value = file.kind === 'cfg' ? (entry.args?.length === 1 ? entry.args[0] : null) : entry.value
    const normalized = value === null ? null : normalizeValue(parameter, value)
    if (normalized === null) {
      return annotate(named, {
        status: 'unsupported',
        reason: 'Expected one valid value within the supported range.',
      })
    }
    const conversionRule =
      parameter.name === key ? rule.parameter : /\$\d+$/.test(key) ? rule.version : rule.alias
    return { ...named, normalized, rule: conversionRule, status: 'converted' }
  }

  if (file.kind === 'cfg' && entry.expression && !/\$\d+$/.test(key)) {
    const issue = inspectCommand(entry.expression, aliases)
    if (!issue) {
      const expression =
        key === 'alias' && entry.args
          ? `alias ${quote(entry.args[0])} ${quote(entry.args[1])}`
          : entry.expression
      return {
        ...record,
        normalized: expression,
        rule: rule.command,
        status: 'preserved',
      }
    }
    return annotate(record, issue)
  }
  // Report unmapped storage fields without reinterpreting their original units.
  if (file.kind !== 'cfg' && deprecatedVcfgFields.has(key)) {
    return annotate(
      { ...record, name: key },
      {
        status: 'deprecated',
        reason: 'This legacy field has no direct VCFG conversion.',
      },
    )
  }
  const inCatalog = hasConsoleSymbol(key)
  return annotate(record, {
    status: inCatalog ? 'unsupported' : 'unknown',
    reason: inCatalog
      ? 'No VCFG mapping exists for this console variable.'
      : /\$\d+$/.test(key)
        ? 'No mapping exists for this versioned setting.'
        : 'Unrecognized setting.',
  })
}

function bindingFromRecord(record: SourceRecord): Binding {
  const original =
    record.kind === 'cfg'
      ? (parseCfg(`bind ${record.value}`)[0].args?.[0] ?? record.name ?? '')
      : record.key
  return {
    key: record.name ?? '',
    original,
    command: record.normalized || null,
    source: 'imported',
    sourceFile: record.fileName,
    recordId: record.id,
  }
}

function againstWinner(record: SourceRecord, winner: SourceRecord): SourceRecord {
  if (record.id === winner.id) return winner
  if (record.status === 'private') return record
  const same = record.normalized === winner.normalized
  return {
    ...record,
    status: same ? 'preserved' : 'conflict',
    reason: same
      ? 'Duplicate value retained for provenance.'
      : `Using the value from ${winner.fileName}, line ${winner.line}.`,
  }
}

export function importWorkspace(inputs: InputFile[]): Workspace {
  const workspace = emptyWorkspace('import')
  const parsed = parseInputs(inputs)
  workspace.files = parsed.map(({ file }) => file)
  const ordered = orderedEntries(parsed)
  const aliases = aliasNames(
    ordered.flatMap(({ entry }) =>
      entry.key.toLowerCase() === 'alias' && entry.expression ? [entry.expression] : [],
    ),
  )
  if (aliases.size) workspace.declaredAliases = [...aliases]
  const winners = new Map<string, SourceRecord>()
  const records = ordered.map((entry, index) => {
    const row = normalizeRecord(entry, index, aliases)
    if (isBindingRecord(row) || isParameterRecord(row)) winners.set(groupKey(row), row)
    if (isCommandRecord(row) && row.normalized !== undefined) {
      workspace.commands.push({ id: row.id, text: row.normalized, enabled: true })
    }
    return row
  })
  const values = new Map<string, string>()
  const bindings = new Map<string, Binding>()
  for (const row of winners.values()) {
    if (row.name === undefined || row.normalized === undefined) continue
    if (isBindingRecord(row)) bindings.set(row.name, bindingFromRecord(row))
    else values.set(row.name, row.normalized)
  }
  workspace.records = records.map((row) => {
    if (!isBindingRecord(row) && !isParameterRecord(row)) return row
    const winner = winners.get(groupKey(row))
    return winner ? againstWinner(row, winner) : row
  })
  workspace.initial = Object.fromEntries(values)
  workspace.values = { ...workspace.initial }
  workspace.initialBindings = Object.fromEntries(bindings)
  workspace.bindings = Object.fromEntries(
    Array.from(bindings, ([key, binding]) => [key, { ...binding }]),
  )
  return workspace
}

export function resolveRecord(workspace: Workspace, recordId: string): Workspace {
  const row = workspace.records.find(({ id }) => id === recordId)
  if (!row?.name || row.normalized === undefined || (!isBindingRecord(row) && !isParameterRecord(row)))
    return workspace

  if (isBindingRecord(row)) {
    const bindings = { ...workspace.bindings, [row.name]: bindingFromRecord(row) }
    return {
      ...workspace,
      bindings,
      bindingHistory: appendHistory(
        workspace.bindingHistory ?? { past: [], future: [] },
        workspace.bindings,
        bindings,
      ),
    }
  }
  return { ...workspace, values: { ...workspace.values, [row.name]: row.normalized } }
}

// Derive the active winner from the current snapshot. Undo and reset never rewrite provenance.
export function resolvedRecords(workspace: Workspace, aliases: ReadonlySet<string>) {
  const candidates = new Map<string, SourceRecord>()
  for (const row of workspace.records) {
    if (!row.name || row.normalized === undefined) continue
    if (isParameterRecord(row) && workspace.values[row.name] === row.normalized) {
      candidates.set(groupKey(row), row)
    }
    if (isBindingRecord(row)) {
      const binding = workspace.bindings[row.name]
      if (
        binding &&
        (binding.command ?? '') === row.normalized &&
        (!binding.recordId || binding.recordId === row.id)
      )
        candidates.set(groupKey(row), row)
    }
  }
  const changed = new Map<string, SourceRecord>()
  for (const [key, row] of candidates) {
    // A binding imported before its local alias was defined may now resolve.
    if (
      row.status !== 'conflict' &&
      row.status !== 'preserved' &&
      !(row.status === 'unknown' && isBindingRecord(row))
    )
      continue
    const issue =
      isBindingRecord(row) && row.normalized ? bindingCommandIssue(row.normalized, aliases) : undefined
    changed.set(key, { ...row, status: issue?.status ?? 'converted', reason: issue?.reason })
  }
  if (!changed.size) return workspace.records
  return workspace.records.map((row) => {
    if (!isParameterRecord(row) && !isBindingRecord(row)) return row
    const winner = changed.get(groupKey(row))
    return winner ? againstWinner(row, winner) : row
  })
}
