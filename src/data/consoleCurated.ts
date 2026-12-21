import index from './generated/console-curated.json' with { type: 'json' }
import type { ConsoleIndex } from './consoleTypes'
import metadata from './generated/console-meta.json' with { type: 'json' }
export const consoleBuild = metadata.build

export const curated = index as ConsoleIndex['curated']
export function findConsoleConVar(name: string) {
  const key = name.toLowerCase()
  return Object.hasOwn(curated, key) ? curated[key] : undefined
}
