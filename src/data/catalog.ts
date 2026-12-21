import { categories, type Category, type Binding, type Parameter } from '../domain'
import { digitalDefaults } from './digitalDefaults'
import { categoryConfig, readRegistry } from './parameterRegistry'
import { curated } from './consoleCurated'

export const parameters = readRegistry(categoryConfig, curated)
export const versionRules: Record<string, string> = Object.fromEntries(
  parameters.flatMap((p) => (p.storageKeys ?? []).map((key) => [key.toLowerCase(), p.name])),
)

// A preview consumes semantic inputs, independent of the underlying console names.
export const previewFields = Object.fromEntries(
  categories.map((id) => [id, Object.create(null)]),
) as Record<Category, Record<string, Parameter | undefined>>
for (const field of parameters) {
  if (field.preview) previewFields[field.category][field.preview] = field
}

export const defaultBindings: Record<string, Binding> = Object.fromEntries(
  digitalDefaults.map(([original, command]) => {
    const key = original.toLowerCase()
    return [key, { key, original, command, source: 'default' }]
  }),
)
