import type { Binding, BindingHistory } from '../../domain'

export type Bindings = Record<string, Binding>

export interface RebindRequest {
  key: string
  original?: string
  command: string
  note?: string
  replaceKey?: string
  confirmOccupied?: boolean
}

type RebindResult =
  | { status: 'conflict'; existing: Binding }
  | { status: 'applied'; bindings: Bindings }
  | { status: 'unchanged' }

export { bindingChanged } from '../../core/history'

export function unbind(binding: Binding): Binding {
  return { key: binding.key, original: binding.original, command: null, source: 'user' }
}

export function rebind(
  bindings: Bindings,
  request: RebindRequest,
  confirmConflict = false,
): RebindResult {
  const existing = bindings[request.key]
  const old =
    request.replaceKey && request.replaceKey !== request.key ? bindings[request.replaceKey] : undefined
  const sameCommand = existing?.command === request.command
  const sameNote = existing?.note === request.note
  // Only identical action bindings can merge silently. Changing a note is a real edit.
  if (
    existing?.command &&
    (!sameCommand || !sameNote || request.confirmOccupied) &&
    request.replaceKey !== request.key &&
    !confirmConflict
  ) {
    return { status: 'conflict', existing }
  }
  if (sameCommand && sameNote && !old) return { status: 'unchanged' }

  const next = { ...bindings }
  if (old) next[old.key] = unbind(old)
  if (sameCommand && !sameNote && !old) {
    // A display-only annotation does not change the source of the actual instruction.
    const annotated = { ...existing }
    if (request.note) annotated.note = request.note
    else delete annotated.note
    next[request.key] = annotated
  } else if (!sameCommand || !sameNote) {
    next[request.key] = {
      key: request.key,
      original: existing?.original ?? request.original ?? request.key,
      command: request.command,
      source: 'user',
      ...(request.note ? { note: request.note } : {}),
    }
  }
  return { status: 'applied', bindings: next }
}

type HistoryResult = { history: BindingHistory; bindings: Bindings } | null

export { appendHistory } from '../../core/history'
export function undoHistory(history: BindingHistory, current: Bindings): HistoryResult {
  const bindings = history.past.at(-1)
  if (!bindings) return null
  return {
    bindings,
    history: { ...history, past: history.past.slice(0, -1), future: [current, ...history.future] },
  }
}

export function redoHistory(history: BindingHistory, current: Bindings): HistoryResult {
  const [bindings, ...future] = history.future
  if (!bindings) return null
  return { bindings, history: { ...history, past: [...history.past, current], future } }
}

export function restoreBindings(
  bindings: Bindings,
  baseline: Bindings,
  keys: Iterable<string>,
): Bindings {
  const next = { ...bindings }
  let changed = false
  for (const key of keys) {
    const before = bindings[key]
    const after = baseline[key]
    if (before === after) continue
    if (
      before?.command === after?.command &&
      before?.note === after?.note &&
      before?.original === after?.original &&
      before?.source === after?.source &&
      before?.sourceFile === after?.sourceFile
    )
      continue
    changed = true
    if (after) next[key] = after
    else delete next[key]
  }
  return changed ? next : bindings
}
