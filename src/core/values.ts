import { findConsoleConVar } from '../data/consoleCurated'
import type { Parameter, RecordStatus } from '../domain'
export interface Issue {
  status: RecordStatus
  reason: string
  /** Invalid input cannot be stored as a command. */
  invalidInput?: boolean
}

export const numericPattern = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i
export function quote(value: string): string {
  return `"${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`
}

export function integerParameter(parameter: Parameter) {
  return /^U?Int\d+$/.test(findConsoleConVar(parameter.name)?.value_type ?? '')
}

export function normalizeValue(parameter: Parameter, raw: string): string | null {
  if (/[\p{Cc}\p{Zl}\p{Zp}]/u.test(raw)) return null
  if (parameter.type === 'string') return raw
  const value = raw.trim()
  if (parameter.type === 'boolean') {
    if (/^(?:true|1)$/i.test(value)) return '1'
    if (/^(?:false|0)$/i.test(value)) return '0'
    return null
  }
  if (integerParameter(parameter) && !Number.isInteger(Number(value))) return null
  if (parameter.options?.length) {
    return parameter.options.some(
      (option) =>
        option.value === value ||
        (numericPattern.test(value) &&
          numericPattern.test(option.value) &&
          Number(option.value) === Number(value)),
    )
      ? value
      : null
  }
  if (parameter.type === 'color' && /^#[\da-f]{6}(?:[\da-f]{2})?$/i.test(value)) return value
  if (!numericPattern.test(value)) return null
  const numeric = Number(value)
  if (
    !Number.isFinite(numeric) ||
    (parameter.min !== undefined && numeric < parameter.min) ||
    (parameter.max !== undefined && numeric > parameter.max)
  )
    return null
  return value
}
