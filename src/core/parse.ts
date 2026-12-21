import type { Kind } from '../domain'

export const limits = {
  files: 16,
  bytes: 1024 * 1024,
  depth: 32,
  token: 16 * 1024,
  records: 20_000,
  expandedRecords: 40_000,
}

interface Token {
  kind: 'word' | 'open' | 'close' | 'separator'
  value: string
  line: number
  column: number
  start: number
  end: number
}

export interface RawEntry {
  key: string
  value: string
  path: string[]
  line: number
  column: number
  args?: string[]
  expression?: string
}

const whitespace = /\s/u
const unexpectedControl = /\p{Cc}/u

function syntax(message: string, line: number, column: number): never {
  throw new Error(`${message} at line ${line}, column ${column}.`)
}

function* tokenize(text: string, cfg: boolean): Generator<Token> {
  let index = text.startsWith('\uFEFF') ? 1 : 0
  let line = 1
  let column = 1

  function advance(): string {
    const char = text[index++]
    if (char === '\r' || char === '\n') {
      if (char === '\r' && text[index] === '\n') index++
      line++
      column = 1
      return '\n'
    }
    column++
    return char
  }

  while (index < text.length) {
    const location = { line, column, start: index }
    const char = text[index]
    if (
      (cfg && (char === '\n' || char === '\r' || char === ';')) ||
      (!cfg && (char === '{' || char === '}'))
    ) {
      const kind = cfg ? 'separator' : char === '{' ? 'open' : 'close'
      yield { ...location, kind, value: advance(), end: index }
    } else if (whitespace.test(char)) {
      advance()
    } else if (text.startsWith('//', index)) {
      while (index < text.length && text[index] !== '\r' && text[index] !== '\n') advance()
    } else if (!cfg && text.startsWith('/*', index)) {
      advance()
      advance()
      while (index < text.length && !text.startsWith('*/', index)) advance()
      if (index === text.length) syntax('Unterminated block comment', location.line, location.column)
      advance()
      advance()
    } else {
      let value = ''
      if (char === '"') {
        advance()
        while (index < text.length && text[index] !== '"') {
          const next = advance()
          if (next === '\n') syntax('Unterminated quote', location.line, location.column)
          if (unexpectedControl.test(next) && next !== '\t') {
            syntax('Unexpected control character', line, column - 1)
          }
          if (next === '\\') {
            const escape = text[index]
            if (escape === '"' || escape === '\\') {
              value += advance()
              continue
            }
            if (!cfg && (escape === 'n' || escape === 'r' || escape === 't')) {
              const escapes = { n: '\n', r: '\r', t: '\t' }
              value += escapes[escape]
              advance()
              continue
            }
          }
          value += next
        }
        if (index === text.length) syntax('Unterminated quote', location.line, location.column)
        advance()
      } else {
        while (index < text.length) {
          const next = text[index]
          if (
            whitespace.test(next) ||
            next === '"' ||
            (cfg ? next === ';' : next === '{' || next === '}')
          )
            break
          if (unexpectedControl.test(next)) syntax('Unexpected control character', line, column)
          value += advance()
        }
      }
      if (value.length > limits.token)
        syntax('Token exceeds the length limit', location.line, location.column)
      yield { ...location, kind: 'word', value, end: index }
    }
  }
}

export function parseKeyValues(text: string): RawEntry[] {
  const tokens = tokenize(text, false)
  const entries: RawEntry[] = []
  const stack: Token[] = []

  for (const token of tokens) {
    if (token.kind === 'close' && stack.length) {
      stack.pop()
      continue
    }
    if (token.kind !== 'word') syntax('Expected a KeyValues key', token.line, token.column)
    if (token.value.startsWith('#')) {
      syntax('External KeyValues directives are unsupported', token.line, token.column)
    }
    const value = tokens.next().value
    if (value?.kind === 'open') {
      if (stack.length === limits.depth)
        syntax('Nesting exceeds the depth limit', token.line, token.column)
      stack.push(token)
    } else if (value?.kind === 'word') {
      if (entries.length === limits.records) syntax('Too many records', token.line, token.column)
      entries.push({
        key: token.value,
        value: value.value,
        path: stack.map((parent) => parent.value),
        line: token.line,
        column: token.column,
      })
    } else {
      syntax('Expected a KeyValues value', token.line, token.column)
    }
  }
  const open = stack.at(-1)
  if (open) syntax('Unclosed KeyValues block', open.line, open.column)
  return entries
}

/** Resolve only the command name, even when invoked from its arguments. */
export function commandAtCaret(
  text: string,
  caret: number,
  end = caret,
  trigger: 'auto' | 'manual' = 'auto',
) {
  if (caret < 0 || end < caret || end > text.length || text.length > limits.token) return
  let name: Token | undefined
  try {
    for (const token of tokenize(text, true)) {
      if (token.kind === 'separator') {
        if (token.start >= end) break
        if (token.end > caret) return // A selection across commands has no single target.
        name = undefined
      } else {
        name ??= token
        if (token.end >= end) break
      }
    }
  } catch {
    // An unfinished argument doesn't invalidate the name on the same line.
    if (!name || /[\r\n]/.test(text.slice(name.end, end))) return
  }
  if (!name || /["\\]/.test(text.slice(name.start, name.end + 1))) return
  const typingName = caret === end && caret > name.start && caret <= name.end
  if (trigger === 'auto' && !typingName) return
  return {
    start: name.start,
    end: name.end,
    query: typingName ? text.slice(name.start, caret) : name.value,
  }
}

export function parseCfg(text: string): RawEntry[] {
  const entries: RawEntry[] = []
  let words: Token[] = []

  function flush() {
    const first = words[0]
    const last = words.at(-1)
    if (!first || !last) return
    if (entries.length === limits.records) syntax('Too many commands', first.line, first.column)
    entries.push({
      key: first.value,
      value: text.slice(first.end, last.end).trim(),
      expression: text.slice(first.start, last.end),
      args: words.slice(1).map(({ value }) => value),
      path: [],
      line: first.line,
      column: first.column,
    })
    words = []
  }

  for (const token of tokenize(text, true)) {
    if (token.kind === 'separator') flush()
    else words.push(token)
  }
  flush()
  return entries
}

export function identify(name: string, text?: string): Kind {
  if (/\.cfg$/i.test(name)) return 'cfg'
  if (!/\.vcfg$/i.test(name)) return 'unknown'
  if (/^cs2_machine_convars.*\.vcfg$/i.test(name)) return 'machine'
  if (/^cs2_user_keys.*\.vcfg$/i.test(name)) return 'bindings'
  if (/^cs2_user_convars.*\.vcfg$/i.test(name)) return 'user'
  if (text && text.length <= limits.bytes) {
    try {
      return detectStructure(parseKeyValues(text))
    } catch {
      // The importer records the exact syntax error.
    }
  }
  return 'unknown'
}

export const isConfigFilename = (name: string) => /\.(?:cfg|vcfg)$/i.test(name)

export function detectStructure(entries: RawEntry[]): Kind {
  if (entries.some(({ path }) => path.some((key) => /^(?:bindings|analogbindings)$/i.test(key)))) {
    return 'bindings'
  }
  if (entries.some(({ path }) => path.some((key) => /^convars$/i.test(key)))) return 'user'
  return 'unknown'
}
