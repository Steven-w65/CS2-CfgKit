import { checkedCommands } from './commandPlan'
import { defaultBindings, parameters } from '../data/catalog'
import { consoleBuild } from '../data/consoleSource'
import {
  categories,
  type Binding,
  type Category,
  type CustomCommand,
  type ExportOptions,
  type Parameter,
  type SourceRecord,
  type Workspace,
} from '../domain'
import { normalizeKey } from './keymap'
import { isPrivate, normalizeValue, parameterByName, quote, type Issue } from './policy'
import {
  bindingCommandIssue,
  formattedBinding,
  isBindingRecord,
  isCommandRecord,
  isParameterRecord,
  sourceOrder,
  presetBindings,
  presetValues,
  resolvedRecords,
} from './workspace'

import { categoryConfig } from '../data/parameterRegistry'
import { actions } from '../data/bindingActions'

const defaultValues = presetValues()
const defaultKeys = presetBindings()
const essential = actions.filter((a) => a.requiredForOverwrite).map((a) => a.command)

export { validateFilename } from './filename'
export function bindingLine({ key, original, command }: Pick<Binding, 'key' | 'original' | 'command'>) {
  return formattedBinding(normalizeKey(original) === key ? original.trim() : key, command)
}

function bindingIssue(
  key: string,
  binding: Binding,
  aliases: ReadonlySet<string>,
  blocked?: ReadonlySet<string>,
): Issue | undefined {
  if (normalizeKey(key) !== key || normalizeKey(binding.key) !== key) {
    return { status: 'unknown', reason: 'Unrecognized physical key code.' }
  }
  if (binding.command !== null) return bindingCommandIssue(binding.command, aliases, blocked)
}

export function canOverwrite(
  workspace: Workspace,
  aliases: ReadonlySet<string> = checkedCommands(workspace.commands, {
    declaredAliases: workspace.declaredAliases,
  }).aliases,
): boolean {
  if (
    workspace.origin !== 'defaults' ||
    Object.keys(defaultKeys).length === 0 ||
    Object.keys(defaultKeys).length !== Object.keys(defaultBindings).length ||
    !Object.keys(defaultKeys).every((key) => Object.hasOwn(workspace.bindings, key))
  )
    return false
  const available = new Set<string>()
  for (const [key, binding] of Object.entries(workspace.bindings)) {
    if (bindingIssue(key, binding, aliases)) return false
    if (binding.command) available.add(binding.command)
  }
  return essential.length > 0 && essential.every((command) => available.has(command))
}

export function matchesExportParameter(parameter: Parameter, choices: ReadonlySet<string>): boolean {
  // The "keys" choice selects bindings independently from any ordinary input settings.
  if (choices.has(parameter.name) || (parameter.category !== 'keys' && choices.has(parameter.category)))
    return true
  return !!parameter.group && (choices.has(parameter.group.en) || choices.has(parameter.group.zh))
}

export function blockedParameters(excluded: ReadonlySet<string>) {
  return new Set(
    excluded.size
      ? parameters.filter((p) => matchesExportParameter(p, excluded)).map((p) => p.name)
      : [],
  )
}

function selectedParameter(
  parameter: Parameter,
  options: ExportOptions,
  selected: Set<string>,
  excluded: Set<string>,
) {
  return (
    !matchesExportParameter(parameter, excluded) &&
    (options.mode === 'full' ||
      (options.mode === 'core' ? parameter.core : matchesExportParameter(parameter, selected)))
  )
}

function reportEntry(record: SourceRecord, { status, reason }: Issue): SourceRecord {
  if (status === 'private')
    return { ...record, status, reason, value: '[redacted]', normalized: undefined }
  return { ...record, status, reason }
}

function localReport(id: string, key: string, value: string, issue: Issue): SourceRecord {
  return reportEntry(
    {
      id: `export:${id}`,
      fileId: '',
      fileName: 'Workspace',
      kind: 'cfg',
      key,
      value,
      path: [],
      line: 0,
      column: 0,
      order: 0,
      status: 'unsupported',
    },
    issue,
  )
}

function allowsKeys(options: ExportOptions, excluded: ReadonlySet<string>) {
  return !excluded.has('keys') && (options.mode !== 'custom' || options.selected.includes('keys'))
}

export function includesBinding(
  options: ExportOptions,
  key: string,
  command: string | null,
  initial?: Binding,
  excluded: ReadonlySet<string> = new Set(options.exclude),
) {
  return (
    allowsKeys(options, excluded) &&
    !excluded.has('binding:' + key) &&
    (options.keys !== 'changed' || initial?.command !== command)
  )
}

export function includesCommands(options: ExportOptions) {
  return (
    !options.exclude.includes('commands') &&
    (options.mode === 'full' || (options.mode === 'custom' && options.selected.includes('commands')))
  )
}
export function serialize(workspace: Workspace, options: ExportOptions) {
  const selected = new Set(options.selected)
  const excluded = new Set(options.exclude)
  const allowKeys = allowsKeys(options, excluded)
  const allowCommands = includesCommands(options)
  const blocked = blockedParameters(excluded)
  const commands = checkedCommands(workspace.commands, {
    inScope: allowCommands,
    blocked,
    declaredAliases: workspace.declaredAliases,
  })
  const values = new Map<string, string>()
  const parameterExclusions = new Map<string, Issue>()
  const bindingExclusions = new Map<string, Issue>()
  const additionalReport: SourceRecord[] = []
  const excludedBySelection: Issue = {
    status: 'excluded',
    reason: 'Omitted by the current export selection.',
  }
  let count = 0
  let convars = 0
  let bindings = 0
  let unbinds = 0
  const header = [
    '// Generated by CfgKit',
    '// Counter-Strike 2 Configuration',
    `// Console catalog: Steam Build ${consoleBuild.buildId}`,
    '',
  ]
  const lines: string[] = []
  const lineMap = {
    // Custom commands can override a value after the editable assignment.
    parameters: {} as Record<string, number>,
    workspaceParameters: {} as Record<string, number>,
    bindings: {} as Record<string, number>,
    commands: Object.create(null) as Record<string, number>,
    categories: {} as Partial<Record<Category, number>>,
  }
  let nextLine = header.length + 1
  let userExcluded = excluded.has('commands')
    ? workspace.commands.filter(({ enabled }) => enabled).length
    : 0

  function add(command: string, statements = 1) {
    lines.push(command)
    count += statements
    nextLine += command.split(/\r\n|\r|\n/).length
  }
  function section(title: string, category?: Category) {
    if (lines.length) {
      lines.push('')
      nextLine++
    }
    if (category) lineMap.categories[category] = nextLine
    lines.push(`// ${title}`)
    nextLine++
  }
  function mapParameter(name: string, line: number) {
    lineMap.parameters[name] = line
    const category = parameterByName.get(name)?.category
    // An imported sequence or custom command can be the only source for a category.
    if (category) lineMap.categories[category] ??= line
    convars++
  }
  function addParameter(name: string, value: string) {
    lineMap.workspaceParameters[name] = nextLine
    mapParameter(name, nextLine)
    add(`${name} ${quote(value)}`)
  }
  const emittedCommands = new Set<string>()
  function addCustom(command: CustomCommand) {
    const text = command.text.trim()
    const statements = commands.statements.get(command.id)!
    const offset = (command.text.match(/^\s*/)?.[0].split(/\r\n|\r|\n/).length ?? 1) - 1
    lineMap.commands[command.id] = nextLine
    for (const entry of statements) {
      const name = entry.key.toLowerCase()
      if (!parameterByName.has(name)) {
        emittedCommands.add(name)
        continue
      }
      if (lineMap.parameters[name] !== undefined)
        additionalReport.push(
          localReport(command.id + ':' + entry.line + ':' + entry.column, 'Command', text, {
            status: 'conflict',
            reason: 'Custom command overrides ' + name + '.',
          }),
        )
      mapParameter(name, nextLine + entry.line - 1 - offset)
    }
    add(text, statements.length)
  }

  for (const parameter of parameters) {
    if (isPrivate(parameter.name)) continue
    const raw = Object.hasOwn(workspace.values, parameter.name)
      ? workspace.values[parameter.name]
      : options.includeDefaults
        ? defaultValues[parameter.name]
        : undefined
    if (!selectedParameter(parameter, options, selected, excluded)) {
      parameterExclusions.set(parameter.name, excludedBySelection)
      if (raw !== undefined && matchesExportParameter(parameter, excluded)) userExcluded++
    } else if (raw === undefined) {
      parameterExclusions.set(parameter.name, {
        status: 'excluded',
        reason: 'Removed from the workspace.',
      })
    } else {
      const value = normalizeValue(parameter, raw)
      if (value !== null) values.set(parameter.name, value)
      else {
        const issue: Issue = {
          status: 'unsupported',
          reason: 'Current workspace value is outside the supported range or format.',
        }
        parameterExclusions.set(parameter.name, issue)
        additionalReport.push(localReport(parameter.name, parameter.name, raw, issue))
      }
    }
  }

  const selectedCommands = commands.valid
  const commandRecords = new Set(workspace.records.filter(isCommandRecord).map(({ id }) => id))
  const orderedCommands = new Set([...selectedCommands.keys()].filter((id) => commandRecords.has(id)))
  const cfgAssignments = workspace.records.filter(
    (record) =>
      record.kind === 'cfg' && isParameterRecord(record) && record.name && values.has(record.name),
  )
  const anchored = new Map<string, string>()
  if (orderedCommands.size) {
    for (const record of cfgAssignments) {
      if (record.name) anchored.set(record.name, record.id)
    }
  }

  function writeCategory(category: Category, includeEmpty = false) {
    const group = parameters
      .filter(
        ({ category: itemCategory, name }) =>
          itemCategory === category && values.has(name) && !anchored.has(name),
      )
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || sourceOrder(a, b))
    if (!group.length && !includeEmpty) return
    section(categoryConfig[category].heading, category)
    for (const { name } of group) addParameter(name, values.get(name)!)
  }
  for (const category of categories) {
    if (category !== 'keys') writeCategory(category)
  }

  if (orderedCommands.size) {
    section('Imported CFG Sequence')
    const assignments = new Set(cfgAssignments.map(({ id }) => id))
    let previousAssignment = ''
    for (const source of workspace.records) {
      const command = orderedCommands.has(source.id) ? selectedCommands.get(source.id) : undefined
      if (command) {
        lineMap.categories.advanced ??= nextLine
        addCustom(command)
        previousAssignment = ''
      } else if (assignments.has(source.id) && source.name) {
        const value =
          anchored.get(source.name) === source.id ? values.get(source.name) : source.normalized
        if (value !== undefined) {
          const line = `${source.name} ${quote(value)}`
          if (line !== previousAssignment) addParameter(source.name, value)
          previousAssignment = line
        }
      }
    }
  }

  const userCommands = [...selectedCommands.values()].filter(({ id }) => !commandRecords.has(id))
  if (userCommands.length) {
    section('Custom Commands')
    lineMap.categories.advanced ??= nextLine - 1
    for (const command of userCommands) addCustom(command)
  }

  const redactedKeys = new Set(
    workspace.records.flatMap((record) =>
      isBindingRecord(record) && record.status === 'private' && record.name ? [record.name] : [],
    ),
  )
  const currentKeys =
    options.includeDefaultBindings && options.keys === 'merge'
      ? {
          ...Object.fromEntries(Object.entries(defaultKeys).filter(([key]) => !redactedKeys.has(key))),
          ...workspace.bindings,
        }
      : workspace.bindings
  const overwriteAllowed =
    allowKeys &&
    ![...excluded].some((entry) => entry.startsWith('binding:')) &&
    canOverwrite(workspace, commands.aliases) &&
    Object.entries(currentKeys).every(
      ([key, binding]) => !bindingIssue(key, binding, commands.aliases, blocked),
    )
  const overwrite = options.keys === 'overwrite' && options.overwriteConfirmed && overwriteAllowed
  const keyLines: { text: string; key?: string }[] = overwrite ? [{ text: 'unbindall' }] : []
  if (allowKeys && options.keys === 'overwrite' && !overwrite) {
    additionalReport.push(
      localReport('overwrite', 'unbindall', '', {
        status: 'excluded',
        reason:
          'Overwrite requires a complete selected key set and confirmation. This export merges bindings.',
      }),
    )
  }
  for (const [key, binding] of Object.entries(currentKeys).sort(([a], [b]) =>
    sourceOrder({ name: a }, { name: b }),
  )) {
    if (!includesBinding(options, key, binding.command, workspace.initialBindings[key], excluded)) {
      bindingExclusions.set(key, excludedBySelection)
      if (excluded.has('keys') || excluded.has(`binding:${key}`)) userExcluded++
      continue
    }
    const issue = bindingIssue(key, binding, commands.aliases, blocked)
    if (issue) {
      if (issue.status === 'excluded') userExcluded++
      bindingExclusions.set(key, issue)
      additionalReport.push(localReport(`bind:${key}`, key, binding.command ?? '', issue))
      continue
    }
    if (overwrite && binding.command === null) continue
    keyLines.push({ text: bindingLine(binding), key })
    if (binding.command === null) unbinds++
    else bindings++
  }
  writeCategory('keys', keyLines.length > 0)
  if (keyLines.length) {
    for (const line of keyLines) {
      if (line.key) lineMap.bindings[line.key] = nextLine
      emittedCommands.add(line.text.split(' ', 1)[0])
      add(line.text)
    }
  }

  if (count) {
    section('End of configuration')
    if (options.echo) emittedCommands.add('echo')
    if (options.writeConfig) emittedCommands.add('host_writeconfig')
    if (options.echo) add('echo "CfgKit configuration loaded"')
    if (options.writeConfig) add('host_writeconfig')
  }

  const commandsById = new Map(workspace.commands.map((command) => [command.id, command]))
  for (const [id, issue] of commands.issues) {
    if (issue.status === 'excluded') userExcluded++
    if (!commandRecords.has(id))
      additionalReport.push(localReport(id, 'Command', commandsById.get(id)?.text ?? '', issue))
  }
  const report = resolvedRecords(workspace, commands.aliases).map((record) => {
    let issue: Issue | undefined
    if (record.status !== 'conflict' && record.status !== 'private' && record.name) {
      if (isParameterRecord(record)) issue = parameterExclusions.get(record.name)
      if (isBindingRecord(record)) issue = bindingExclusions.get(record.name)
    }
    if (isCommandRecord(record)) {
      issue = commands.issues.get(record.id)
      if (!issue && commands.valid.has(record.id))
        return { ...record, status: 'preserved' as const, reason: undefined }
      if (!issue) issue = excludedBySelection
    }
    return issue ? reportEntry(record, issue) : record
  })

  const text = count ? [...header, ...lines, ''].join('\n') : ''
  return {
    text,
    count,
    report: [...report, ...additionalReport],
    bindings,
    unbinds,
    convars,
    userExcluded,
    emittedCommands,
    overwriteAllowed,
    overwrite,
    lineMap,
  }
}
