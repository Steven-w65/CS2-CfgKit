import {
  categories,
  type Category,
  type Localized,
  type Parameter,
  type ParameterSection,
} from '../domain.ts'
import type { ConsoleConVar } from './consoleTypes.ts'
import mouse from './categories/mouse.json' with { type: 'json' }
import crosshair from './categories/crosshair.json' with { type: 'json' }
import viewmodel from './categories/viewmodel.json' with { type: 'json' }
import keys from './categories/keys.json' with { type: 'json' }
import radar from './categories/radar.json' with { type: 'json' }
import hud from './categories/hud.json' with { type: 'json' }
import audio from './categories/audio.json' with { type: 'json' }
import performance from './categories/performance.json' with { type: 'json' }
import game from './categories/game.json' with { type: 'json' }
import spectator from './categories/spectator.json' with { type: 'json' }
import controller from './categories/controller.json' with { type: 'json' }
import advanced from './categories/advanced.json' with { type: 'json' }

interface CategoryFile {
  label: Localized
  desc: Localized
  heading: string
  sections: Record<string, ParameterSection>
  colorPresets?: (Localized & { hex: string })[]
  parameters: Record<string, unknown>[]
}
export const categoryConfig: Record<Category, CategoryFile> & {
  keys: Omit<typeof keys, keyof CategoryFile>
} = {
  mouse,
  crosshair,
  viewmodel,
  keys,
  radar,
  hud,
  audio,
  performance,
  game,
  spectator,
  controller,
  advanced,
}

const types = ['range', 'number', 'boolean', 'string', 'color', 'enum']
const keysAllowed = new Set([
  'name',
  'label',
  'section',
  'description',
  'type',
  'defaultValue',
  'min',
  'max',
  'step',
  'options',
  'core',
  'aliases',
  'storageKeys',
  'preview',
  'unit',
  'zeroLabel',
  'inactiveNotice',
  'suggested',
])
const text = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0
const localized = (value: unknown): value is Localized =>
  !!value &&
  typeof value === 'object' &&
  'en' in value &&
  'zh' in value &&
  text(value.en) &&
  text(value.zh)
const identifier = /^[a-z_][a-z0-9_.-]*$/
const selectionKeys = new Set<string>([...categories, 'commands'])

function check(condition: unknown, path: string, issue: string): asserts condition {
  if (!condition) throw new Error(path + ': ' + issue)
}

function validateField(raw: Record<string, unknown>, path: string) {
  for (const key of Object.keys(raw)) check(keysAllowed.has(key), path, 'unknown property ' + key)
  check(
    text(raw.name) &&
      identifier.test(raw.name) &&
      !Object.hasOwn(Object.prototype, raw.name) &&
      !selectionKeys.has(raw.name),
    path,
    'invalid or reserved name',
  )
  check(text(raw.type) && types.includes(raw.type), path, 'invalid type')
  check(localized(raw.label), path, 'missing bilingual label')
  for (const key of ['suggested', 'core'])
    if (key in raw) check(typeof raw[key] === 'boolean', path, 'invalid ' + key)
  for (const key of ['unit', 'preview']) if (key in raw) check(text(raw[key]), path, 'invalid ' + key)
  for (const key of ['description', 'zeroLabel', 'inactiveNotice'])
    if (key in raw) check(localized(raw[key]), path, 'invalid ' + key)
  for (const key of ['min', 'max', 'step'])
    if (key in raw) check(Number.isFinite(raw[key]), path, 'invalid ' + key)
  for (const key of ['aliases', 'storageKeys'])
    if (key in raw) {
      const entries = raw[key]
      check(
        Array.isArray(entries) && entries.every((x) => text(x) && /^[a-z_][a-z0-9_.$-]*$/i.test(x)),
        path,
        'invalid ' + key,
      )
    }
  const field = raw as unknown as Omit<Parameter, 'category' | 'section' | 'group' | 'order'>
  const { type, min, max, step, options, defaultValue } = field
  if (type === 'range')
    check(min !== undefined && max !== undefined && min < max, path, 'range requires min < max')
  if (min !== undefined && max !== undefined) check(min <= max, path, 'inverted bounds')
  if (step !== undefined) check(step > 0, path, 'step must be positive')
  if (type === 'enum') {
    check(Array.isArray(options) && options.length, path, 'enum requires options')
    const values = new Set<string>()
    for (const option of options) {
      check(
        option && text(option.value) && localized(option.label) && !values.has(option.value),
        path,
        'invalid or duplicate option',
      )
      values.add(option.value)
      const v = option.visual
      if (v !== undefined) {
        check(v && typeof v === 'object', path, 'invalid option visual')
        if (v.shape !== undefined)
          check(['circle', 'square', 'dot', 'quad'].includes(v.shape), path, 'invalid preview shape')
        if (v.width !== undefined)
          check(Number.isFinite(v.width) && v.width >= 0, path, 'invalid outline width')
        for (const key of ['dynamic', 'split', 'shotFeedback', 'margin'] as const) {
          if (key in v) check(typeof v[key] === 'boolean', path, 'invalid visual flag ' + key)
        }
      }
    }
    if (defaultValue !== undefined)
      check(values.has(defaultValue), path, 'defaultValue missing from options')
  } else check(options === undefined, path, 'only enums accept options')
  if (defaultValue !== undefined) {
    check(
      typeof defaultValue === 'string' && !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(defaultValue),
      path,
      'defaultValue must be a string',
    )
    if (type === 'boolean')
      check(/^(true|false|1|0)$/.test(defaultValue), path, 'invalid boolean default')
    if (type === 'color')
      check(/^#[\da-f]{6}(?:[\da-f]{2})?$/i.test(defaultValue), path, 'invalid color default')
    if (type === 'number' || type === 'range') {
      const n = Number(defaultValue)
      check(
        /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(defaultValue) &&
          Number.isFinite(n) &&
          n >= (min ?? -Infinity) &&
          n <= (max ?? Infinity),
        path,
        'invalid numeric default',
      )
    }
  }
  return field
}

// An authored value wins even when the engine uses a different registration default.
function withCatalogDefaults(raw: Record<string, unknown>, entry?: ConsoleConVar) {
  if (!entry) return raw
  const numeric = /^(?:Float|U?Int)\d+$/.test(entry.value_type)
  const type = raw.type ?? (entry.value_type === 'Bool' ? 'boolean' : numeric ? 'number' : 'string')
  const inherited: Record<string, unknown> = { type, defaultValue: entry.default }
  if (type === 'enum' && Array.isArray(raw.options)) {
    const match = raw.options.find(
      (o) => o?.value === entry.default || (numeric && Number(o?.value) === Number(entry.default)),
    )
    if (match) inherited.defaultValue = match.value
  }
  if (numeric && (type === 'number' || type === 'range' || type === 'enum' || type === 'boolean')) {
    if (entry.min !== null) inherited.min = entry.min
    if (entry.max !== null) inherited.max = entry.max
  }
  return { ...inherited, ...raw }
}

// The data preparation script and the app use the same ordered, React-free registry.
export function readRegistry(
  files: Record<Category, CategoryFile>,
  catalog: Record<string, ConsoleConVar>,
): Parameter[] {
  const names = new Map<string, string>()
  return categories.flatMap((category) => {
    const file = files[category]
    const path = 'categories/' + category + '.json'
    check(
      localized(file.label) &&
        localized(file.desc) &&
        text(file.heading) &&
        !/[\r\n]/.test(file.heading),
      path,
      'invalid category metadata',
    )
    check(
      Array.isArray(file.parameters) && file.sections && typeof file.sections === 'object',
      path,
      'missing sections or parameters',
    )
    if (file.colorPresets !== undefined) {
      check(Array.isArray(file.colorPresets), path, 'invalid colorPresets')
      const seen = new Set<string>()
      for (const preset of file.colorPresets) {
        check(
          localized(preset) && /^#[\dA-F]{6}$/.test(preset.hex) && !seen.has(preset.hex),
          path,
          'invalid or duplicate color preset',
        )
        seen.add(preset.hex)
      }
    }
    const roles = new Set<string>()
    for (const [id, section] of Object.entries(file.sections)) {
      check(section && localized(section.label), path, 'invalid section ' + id)
      for (const flag of ['collapsed', 'exportGroup'] as const) {
        if (flag in section)
          check(typeof section[flag] === 'boolean', path, 'invalid ' + id + '.' + flag)
      }
      if (section.rgb !== undefined) check(text(section.rgb), path, 'invalid color group ' + id)
    }
    return file.parameters.map((raw, order) => {
      const at = path + ' #' + (order + 1) + ' ' + String(raw?.name ?? '')
      check(raw && typeof raw === 'object', at, 'invalid parameter')
      const name = String(raw.name)
      const field = validateField(
        withCatalogDefaults(raw, Object.hasOwn(catalog, name) ? catalog[name] : undefined),
        at,
      )
      check(text(raw.section) && Object.hasOwn(file.sections, raw.section), at, 'unknown section')
      const section = file.sections[raw.section]
      for (const id of [field.name, ...(field.aliases ?? []), ...(field.storageKeys ?? [])]) {
        const key = id.toLowerCase()
        check(!names.has(key), at, 'duplicate ' + id + ' in ' + names.get(key))
        names.set(key, at)
      }
      if (field.preview) {
        check(!roles.has(field.preview), at, 'duplicate preview role ' + field.preview)
        roles.add(field.preview)
      }
      return {
        ...field,
        core: field.core ?? false,
        category,
        order,
        section,
        sectionId: raw.section,
        ...(section.exportGroup ? { group: section.label } : {}),
      }
    })
  })
}
