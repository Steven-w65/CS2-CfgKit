import { defaultBindings, parameters } from '../data/catalog'
import type { Binding, Workspace } from '../domain'
import { normalizeKey } from './keymap'
import { isPrivate } from './privacy'
import { normalizeValue } from './values'
export function emptyWorkspace(origin: Workspace['origin']): Workspace {
  return {
    origin,
    files: [],
    records: [],
    initial: {},
    values: {},
    initialBindings: {},
    bindings: {},
    commands: [],
  }
}

export function presetValues(): Record<string, string> {
  return Object.fromEntries(
    parameters.flatMap((parameter) => {
      if (parameter.defaultValue === undefined || isPrivate(parameter.name)) return []
      const normalized = normalizeValue(parameter, parameter.defaultValue)
      return normalized === null ? [] : [[parameter.name, normalized]]
    }),
  )
}

export function presetBindings(): Record<string, Binding> {
  return Object.fromEntries(
    Object.values(defaultBindings).flatMap((binding) => {
      const key = normalizeKey(binding.original) ?? normalizeKey(binding.key)
      return key ? [[key, { ...binding, key }]] : []
    }),
  )
}

export function createWorkspace(): Workspace {
  const initial = presetValues()
  const initialBindings = presetBindings()
  return {
    ...emptyWorkspace('defaults'),
    initial,
    initialBindings,
    values: { ...initial },
    bindings: Object.fromEntries(
      Object.entries(initialBindings).map(([key, binding]) => [key, { ...binding }]),
    ),
  }
}
