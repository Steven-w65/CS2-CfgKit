import { actionFor, type ActionGroup } from '../../data/bindingActions'

export {
  actions,
  actionGroups,
  groupNames,
  actionFor,
  type Action,
  type ActionGroup,
} from '../../data/bindingActions'

export function groupFor(command?: string | null): ActionGroup {
  if (/^buy\s+[^;]/i.test(command ?? '') && !command?.includes(';')) return 'buy'
  return actionFor(command)?.group ?? 'custom'
}
