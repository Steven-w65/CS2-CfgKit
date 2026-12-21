import { isPrivate, possiblyPrivate } from './privacy'
export { isPrivate } from './privacy'
import { normalizeValue, numericPattern, integerParameter, type Issue } from './values'
export { normalizeValue, quote, type Issue } from './values'
import { parameters, versionRules } from '../data/catalog'
import policy from '../data/console-policy.json'
import { hasConsoleSymbol } from '../data/consoleSource'
import type { Parameter, RecordStatus } from '../domain'
import { actionFor } from '../data/bindingActions'
import { parseCfg, type RawEntry } from './parse'

const safeIdentifier = /^[+-]?[a-z_][a-z0-9_.-]*$/i
const machineField = /(?:timestamp|last[_$.-]*(?:sync|update)|(?:^|[._-])cache(?:$|[._-]))/i
const reserved = new Set(policy.protectedDirectives)
export type AliasLookup = ReadonlySet<string> & { unavailable?: ReadonlySet<string> }
type Visitor = (entry: RawEntry, depth: number) => void

export const parameterByName = new Map(parameters.map((parameter) => [parameter.name, parameter]))
const parameterAliases = new Map(
  parameters.flatMap((parameter) =>
    (parameter.aliases ?? []).map((alias) => [alias.toLowerCase(), parameter.name] as const),
  ),
)

export function findParameter(key: string): Parameter | undefined {
  const name = key.toLowerCase()
  const version = Object.hasOwn(versionRules, name) ? versionRules[name] : name
  return parameterByName.get(parameterAliases.get(version) ?? version)
}

export function isMachineInternal(key: string): boolean {
  return machineField.test(key)
}

function isReservedDirective(key: string): boolean {
  return reserved.has(key.toLowerCase())
}

export function validAliasName(name: string): boolean {
  return (
    safeIdentifier.test(name) &&
    !isPrivate(name) &&
    !isReservedDirective(name) &&
    !findParameter(name) &&
    !hasConsoleSymbol(name) &&
    !actionFor(name) &&
    !/^(?:alias|bind|unbind|exec|execifexists)$/i.test(name)
  )
}

export function aliasNames(expressions: string[]): Set<string> {
  const names = new Set<string>()
  for (const expression of expressions) {
    try {
      for (const entry of parseCfg(expression)) {
        if (
          entry.key.toLowerCase() === 'alias' &&
          entry.args?.length === 2 &&
          validAliasName(entry.args[0])
        ) {
          names.add(entry.args[0].toLowerCase())
        }
      }
    } catch {
      // Syntax issues are reported by the caller when validating the expression.
    }
  }
  return names
}

function fail(reason: string, status: RecordStatus = 'unsupported'): Issue {
  return { status, reason }
}

function invalidInput(reason: string): Issue {
  return { status: 'unsupported', reason, invalidInput: true }
}

export function blocksCommandSave(issue?: Issue) {
  return issue?.status === 'private' || issue?.invalidInput === true
}

export const missingAlias: Issue = {
  status: 'unknown',
  reason: 'This command depends on an unavailable alias.',
}

function privateIssue(): Issue {
  return fail('Account, device or authentication data was hidden.', 'private')
}

function inspectVariableOperation(key: string, args: string[]): Issue | undefined {
  if (!args.length || !safeIdentifier.test(args[0])) return fail('Specify a target setting.')
  if (isPrivate(args[0])) return privateIssue()
  const parameter = findParameter(args[0])
  if (parameter && parameter.name !== args[0].toLowerCase())
    return fail('Use the canonical setting name in a custom command.')
  const values = args.slice(1)
  if (key === 'toggle') {
    if (
      (parameter && !values.length && parameter.type !== 'boolean') ||
      (parameter && values.some((value) => normalizeValue(parameter, value) === null))
    )
      return fail('Invalid toggle values.')
  } else {
    const [min, max, step] = values
    if (
      values.length !== 3 ||
      !values.every((value) => numericPattern.test(value) && Number.isFinite(Number(value))) ||
      (parameter && normalizeValue(parameter, min) === null) ||
      (parameter && normalizeValue(parameter, max) === null) ||
      Number(min) > Number(max) ||
      (parameter && integerParameter(parameter) && !Number.isInteger(Number(step))) ||
      Number(step) === 0
    )
      return fail('Invalid increment range or step.')
  }
}

export const excludedWrite: Issue = {
  status: 'excluded',
  reason: 'This expression writes a setting excluded from export.',
}
export function assignmentTarget(entry: RawEntry) {
  const key = entry.key.toLowerCase()
  if (parameterByName.has(key)) return key
  if (key === 'toggle' || key === 'incrementvar') return entry.args?.[0]?.toLowerCase()
}

function inspectEntry(
  entry: RawEntry,
  aliases: AliasLookup | undefined,
  depth: number,
  visit?: Visitor,
): Issue | undefined {
  const key = entry.key.toLowerCase()
  const args = entry.args ?? []
  if (isPrivate(key)) return privateIssue()
  const parameter = findParameter(key)
  if (!safeIdentifier.test(key) && !parameter) return invalidInput('Invalid command name.')
  if (key === 'exec' || key === 'execifexists') {
    return fail('An exec reference requires an explicitly imported local CFG dependency.')
  }
  if (isReservedDirective(key))
    return fail('This directive is excluded from portable commands.', 'restricted')
  if (key === 'toggle' || key === 'incrementvar') return inspectVariableOperation(key, args)
  if (key === 'alias') {
    if (args.length !== 2 || !validAliasName(args[0])) {
      return possiblyPrivate(entry.value)
        ? privateIssue()
        : fail('Alias requires a valid name and a quoted body.')
    }
    if (args[1]) return inspectCommand(args[1], aliases, depth + 1, visit)
    return
  }
  if (key === 'bind' || key === 'unbind') {
    if (depth > 0) return fail('Nested key changes must be configured in the key editor.')
    if (args.length !== (key === 'unbind' ? 1 : 2))
      return possiblyPrivate(entry.value) ? privateIssue() : fail('Invalid binding syntax.')
    if (key === 'bind' && args[1]) return inspectCommand(args[1], aliases, depth + 1, visit)
    return
  }
  if (parameter) {
    if (parameter.name !== key) return fail('Use the canonical setting name in a custom command.')
    if (args.length !== 1 || normalizeValue(parameter, args[0]) === null)
      return fail('Expected one valid value within the supported range.')
    return
  }
  if (possiblyPrivate(entry.value)) return privateIssue()
  if (aliases?.unavailable?.has(key)) return missingAlias
}

export function inspectCommand(
  text: string,
  aliases?: AliasLookup,
  depth = 0,
  visit?: Visitor,
): Issue | undefined {
  if (depth > 12) return invalidInput('Command nesting exceeds the depth limit.')
  if (text.length > 16 * 1024)
    return possiblyPrivate(text) ? privateIssue() : invalidInput('Command exceeds the length limit.')
  try {
    const entries = parseCfg(text)
    if (!entries.length) return invalidInput('Enter a command.')
    let firstIssue: Issue | undefined
    for (const entry of entries) {
      visit?.(entry, depth)
      const issue = inspectEntry(entry, aliases, depth, visit)
      if (issue?.status === 'private') return issue
      if (issue && (!firstIssue || issue.invalidInput)) firstIssue = issue
    }
    return firstIssue
  } catch (error) {
    if (possiblyPrivate(text)) return privateIssue()
    return invalidInput(error instanceof Error ? error.message : 'Invalid command.')
  }
}

export function validateCommand(text: string): string | null {
  return inspectCommand(text)?.reason ?? null
}
