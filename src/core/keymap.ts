import keys from '../data/categories/keys.json' with { type: 'json' }

/** USB keyboard usages from SDL 3.2.26 and the pinned CS2 console spellings. */
interface KeyDefinition {
  key: string
  label: string
  group: string
  code?: string
  scan?: number
  aliases?: string[]
  cap?: string
  zh?: string
  search?: string[]
  rank?: number
  button?: number
  wheel?: number
  symbol?: string
}

export interface KeyInput {
  key: string
  original: string
}

export const inputGroups = keys.inputGroups
const definitions: KeyDefinition[] = keys.inputs
const byCode = new Map<string, KeyDefinition>()
const byName = new Map<string, KeyDefinition>()
const buttons = new Map<number, KeyDefinition>()
const wheels = new Map<number, KeyDefinition>()
function register<T>(index: Map<T, KeyDefinition>, id: T, definition: KeyDefinition) {
  const previous = index.get(id)
  if (previous && previous !== definition) throw new Error('categories/keys.json: duplicate input ' + id)
  index.set(id, definition)
}
for (const definition of definitions) {
  const { key, label, code, scan, aliases, button, wheel } = definition
  if (
    !key ||
    key !== key.trim().toLowerCase() ||
    !label ||
    !Object.hasOwn(inputGroups, definition.group) ||
    ((code !== undefined || scan !== undefined) && (!code || !Number.isInteger(scan))) ||
    (button !== undefined && (!Number.isInteger(button) || button < 0)) ||
    (wheel !== undefined && ![-1, 1].includes(wheel))
  )
    throw new Error('categories/keys.json: invalid input ' + key)
  register(byName, key, definition)
  for (const alias of aliases ?? []) register(byName, alias.toLowerCase(), definition)
  if (code) register(byCode, code, definition)
  if (scan !== undefined) register(byName, 'scancode' + scan, definition)
  if (button !== undefined) register(buttons, button, definition)
  if (wheel !== undefined) register(wheels, wheel, definition)
}

export function keyDefinition(key: string) {
  return byName.get(key)
}

function asInput(definition: KeyDefinition): KeyInput {
  return {
    key: definition.key,
    original: definition.scan === undefined ? definition.key : 'scancode' + definition.scan,
  }
}

export const supportedKeys = definitions.map((definition) => ({
  ...asInput(definition),
  label: definition.label,
  aliases: definition.aliases ?? (definition.code ? [] : undefined),
  code: definition.code,
}))

export function normalizeKey(raw: string): string | null {
  return byName.get(raw.trim().toLowerCase())?.key ?? null
}

export function keyboardInput(code: string): KeyInput | null {
  const definition = byCode.get(code)
  return definition ? asInput(definition) : null
}

export function keyInput(key: string): KeyInput | null {
  const definition = byName.get(key)
  return definition ? asInput(definition) : null
}

export function keyLabel(key: string): string {
  return byName.get(key)?.label ?? key
}

export const mouseKeys = definitions.filter((d) => d.group === 'mouse').map((d) => d.key)

export function mouseInput(button: number): KeyInput | null {
  const definition = buttons.get(button)
  return definition ? asInput(definition) : null
}

export function wheelInput(delta: number): KeyInput | null {
  if (!Number.isFinite(delta) || delta === 0) return null
  const definition = wheels.get(Math.sign(delta))
  return definition ? asInput(definition) : null
}

export type PositionedKey = {
  key: string
  column: number
  width: number
  row: number
  height: number
  short?: string
}

const placed = new Set<string>()
function position(items: Partial<PositionedKey>[]): PositionedKey[] {
  return items.map(({ key, row, column, width = 4, height = 1, short }) => {
    if (
      !key ||
      !keyDefinition(key) ||
      placed.has(key) ||
      !row ||
      !column ||
      ![row, column, width, height].every((n) => Number.isInteger(n) && n > 0)
    )
      throw new Error('categories/keys.json: invalid keyboard position ' + key)
    placed.add(key)
    return { key, row, column, width, height, short }
  })
}
export const tklKeys = position(keys.layout.tkl)
export const keypadKeys = position(keys.layout.keypad)
