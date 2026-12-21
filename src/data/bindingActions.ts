import type { Localized } from '../domain'
import keys from './categories/keys.json' with { type: 'json' }

export const groupNames = keys.groups
export type ActionGroup = keyof typeof groupNames
export const actionGroups = Object.keys(groupNames) as ActionGroup[]
export interface Action {
  group: ActionGroup
  command: string
  label: Localized
  aliases?: string[]
  suggested?: boolean
  requiredForOverwrite?: boolean
}

type ActionEntry = Omit<Action, 'group'> & { group: string }
export const actions: Action[] = keys.actions.map((entry: ActionEntry) => {
  if (
    !Object.hasOwn(groupNames, entry.group) ||
    !entry.label?.en?.trim() ||
    !entry.label.zh?.trim() ||
    !entry.command?.trim() ||
    (entry.aliases !== undefined && !Array.isArray(entry.aliases)) ||
    (entry.suggested !== undefined && typeof entry.suggested !== 'boolean') ||
    (entry.requiredForOverwrite !== undefined && typeof entry.requiredForOverwrite !== 'boolean')
  ) {
    throw new Error('categories/keys.json: invalid action ' + entry.command)
  }
  return { ...entry, group: entry.group as ActionGroup, aliases: entry.aliases ?? [] }
})

const actionsByCommand = new Map<string, Action>()
for (const entry of actions) {
  for (const token of [entry.command, ...(entry.aliases ?? [])]) {
    const name = token.trim().toLowerCase()
    if (!name || actionsByCommand.has(name))
      throw new Error('categories/keys.json: invalid or duplicate action ' + token)
    actionsByCommand.set(name, entry)
  }
}

export function actionFor(command?: string | null) {
  return command ? actionsByCommand.get(command.trim().toLowerCase()) : undefined
}
