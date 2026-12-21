import { symbols } from './generated/console-index.json'
export { findConsoleConVar, consoleBuild } from './consoleCurated'

const names = new Set(symbols.split('\n'))
export function hasConsoleSymbol(name: string): boolean {
  return names.has(name.toLowerCase())
}
