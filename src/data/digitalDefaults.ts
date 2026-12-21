import keys from './categories/keys.json' with { type: 'json' }
import { normalizeKey } from '../core/keymap.ts'

// Preserve the game's original spelling, including punctuation and case.
const seen = new Set<string>()
export const digitalDefaults = keys.defaults.map((pair, index) => {
  const [key, command] = pair
  const id = typeof key === 'string' && normalizeKey(key)
  if (pair.length !== 2 || !id || !command?.trim() || seen.has(id)) {
    throw new Error('categories/keys.json: invalid or duplicate default #' + (index + 1))
  }
  seen.add(id)
  return [key, command] as const
})
