import type { SourceRecord } from '../domain'
import policy from '../data/console-policy.json'
const privateNames = new Set(policy.privateNames)
const privateField =
  /(?:password|passwd|(?:auth|access|session)[_$.-]*token|rcon|steam[_$.-]*id|account[_$.-]*id|player[_$.-]*id|(?:direct[_$.-]*)?challenge|friend[_$.-]*(?:ship[_$.-]*)?(?:code|invite)|invite[_$.-]*code|(?:gpu[_$.-]*)?(?:vendor|device|hardware)[_$.-]*id|(?:monitor|display)[_$.-]*(?:name|index)|(?:^|[._-])(?:serial|clientname|playername)(?:$|[._-]))/i

export function isPrivate(key: string): boolean {
  return privateField.test(key) || privateNames.has(key.toLowerCase())
}

export function possiblyPrivate(text: string): boolean {
  return text.split(/[^a-z0-9_.-]+/i).some((word) => word.length > 0 && isPrivate(word))
}

// Treat malformed binding bodies conservatively, including in pre-fix drafts.
export function redactRecord(row: SourceRecord): SourceRecord {
  if (
    row.status !== 'private' &&
    !isPrivate(row.key) &&
    !row.path.some(isPrivate) &&
    !(/^(?:bind|unbind|alias)$/i.test(row.key) && !row.rule && possiblyPrivate(row.value))
  )
    return row
  if (row.status === 'private' && row.value === '[redacted]' && row.normalized === undefined) return row
  return {
    ...row,
    status: 'private',
    value: '[redacted]',
    normalized: undefined,
    reason: 'Account, device or authentication data was hidden.',
  }
}
