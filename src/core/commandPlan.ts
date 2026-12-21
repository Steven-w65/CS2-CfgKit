import type { CustomCommand, Workspace } from '../domain'
import { inspectCommand, assignmentTarget, excludedWrite, missingAlias, type Issue } from './policy'
import type { RawEntry } from './parse'

function analyze(text: string) {
  const statements: RawEntry[] = []
  const assignments = new Set<string>()
  const reads = new Set<string>()
  const definitions = new Map<string, Set<string>>()
  let bind = false
  let dependencies: Set<string> | undefined
  const issue = inspectCommand(text, undefined, 0, (entry, depth) => {
    const key = entry.key.toLowerCase()
    reads.add(key)
    if (depth === 0) {
      statements.push(entry)
      dependencies = undefined
      if (key === 'bind' || key === 'unbind') bind = true
      if (key === 'alias' && entry.args?.length === 2) {
        dependencies = new Set()
        definitions.set(entry.args[0].toLowerCase(), dependencies)
      }
    } else dependencies?.add(key)
    const target = assignmentTarget(entry)
    if (target) assignments.add(target)
  })
  return {
    text,
    statements,
    assignments,
    reads,
    definitions,
    issue:
      issue ??
      (bind
        ? {
            status: 'unsupported' as const,
            reason: 'Use the key editor to include binding changes in the selected strategy.',
          }
        : undefined),
  }
}

type Analysis = ReturnType<typeof analyze>
const cache = new WeakMap<CustomCommand, Analysis>()
function analysis(command: CustomCommand) {
  const cached = cache.get(command)
  if (cached?.text === command.text) return cached
  const result = analyze(command.text)
  cache.set(command, result)
  return result
}

export function hasAliasDefinition(command: CustomCommand) {
  return analysis(command).definitions.size > 0
}

// Disabled commands still need the same validation message in the editor, including
// standalone key changes that cannot participate in the binding export strategy.
export function disabledCommandIssue(command: CustomCommand, aliases: ReadonlySet<string>) {
  return analysis(command).issue ?? inspectCommand(command.text, aliases)
}

// Keep removed definitions known so their callers cannot turn into free-standing custom commands.
export function replaceCommands(workspace: Workspace, commands: CustomCommand[]): Workspace {
  const names = new Set(workspace.declaredAliases)
  for (const item of workspace.commands)
    for (const name of analysis(item).definitions.keys()) names.add(name)
  return { ...workspace, commands, declaredAliases: [...names] }
}

export function checkedCommands(
  commands: CustomCommand[],
  {
    blocked,
    declaredAliases,
    inScope = true,
  }: { blocked?: ReadonlySet<string>; declaredAliases?: string[]; inScope?: boolean } = {},
) {
  const declared = new Set(declaredAliases)
  for (const command of commands)
    for (const name of analysis(command).definitions.keys()) declared.add(name)
  const issues = new Map<string, Issue>()
  const valid = new Map<string, CustomCommand>()
  const providers = new Map<string, number>()
  const definitions = new Map<string, Set<string>>()
  const dependents = new Map<string, Set<string>>()
  const statements = new Map<string, RawEntry[]>()
  for (const command of commands) {
    if (!inScope || !command.enabled) continue
    const { id } = command
    const item = analysis(command)
    let issue: Issue | undefined = item.issue
    if (!issue && blocked && [...item.assignments].some((name) => blocked.has(name))) {
      issue = excludedWrite
    }
    if (issue) {
      issues.set(id, issue)
      continue
    }
    valid.set(id, command)
    statements.set(id, item.statements)
    for (const [name, reads] of item.definitions) {
      providers.set(name, (providers.get(name) ?? 0) + 1)
      definitions.set(name, new Set([...reads].filter((dep) => declared.has(dep))))
    }
    for (const name of item.reads) {
      if (!declared.has(name)) continue
      const uses = dependents.get(name) ?? new Set()
      uses.add(id)
      dependents.set(name, uses)
    }
  }
  const reverse = new Map<string, string[]>()
  const pending = new Map<string, number>()
  const resolved: string[] = []
  for (const [name, reads] of definitions) {
    pending.set(name, reads.size)
    if (!reads.size) resolved.push(name)
    for (const dep of reads) {
      const users = reverse.get(dep) ?? []
      users.push(name)
      reverse.set(dep, users)
    }
  }
  for (const name of resolved) {
    for (const user of reverse.get(name) ?? []) {
      const count = pending.get(user)! - 1
      pending.set(user, count)
      if (!count) resolved.push(user)
    }
  }
  const missing = [...dependents.keys()].filter((name) => !providers.has(name))
  function omit(id: string, reason: string) {
    const command = valid.get(id)
    if (!command) return
    valid.delete(id)
    issues.set(id, { status: 'unknown', reason })
    for (const name of analysis(command).definitions.keys()) {
      const left = providers.get(name)! - 1
      if (left) providers.set(name, left)
      else {
        providers.delete(name)
        missing.push(name)
      }
    }
  }
  function propagate() {
    while (missing.length) {
      const name = missing.pop()!
      for (const id of dependents.get(name) ?? []) omit(id, missingAlias.reason)
    }
  }
  propagate()
  for (const [id, command] of valid) {
    for (const name of analysis(command).definitions.keys()) {
      if (pending.get(name)) omit(id, 'Alias dependency cycle or unresolved definition.')
    }
  }
  propagate()
  const unavailable = new Set([...declared].filter((name) => !providers.has(name)))
  const aliases = Object.assign(new Set(providers.keys()), { unavailable })
  return { aliases, issues, valid, statements }
}
