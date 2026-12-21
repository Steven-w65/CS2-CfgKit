import type { Binding, BindingHistory } from '../domain'
import { actionFor } from '../data/bindingActions'

type Bindings = Record<string, Binding>

// Project only live action caps. Object order supplies the existing stable baseline
// for imports, defaults and old snapshots with no presentation metadata.
export function keyOrder(bindings: Bindings, saved?: unknown): string[] {
  const remaining = new Set(Object.keys(bindings).filter((key) => actionFor(bindings[key].command)))
  const keys: string[] = []
  if (Array.isArray(saved)) {
    for (const key of saved) if (typeof key === 'string' && remaining.delete(key)) keys.push(key)
  }
  return [...keys, ...remaining]
}

export function appendHistory(
  history: BindingHistory,
  previous: Bindings,
  next?: Bindings,
  edit?: { key: string; replaceKey?: string },
): BindingHistory {
  const past = [...history.past.slice(-99), previous]
  if (!next) return { past, future: [] }
  const orders =
    history.keyOrder?.slice(Math.max(0, history.past.length - 99), history.past.length + 1) ??
    past.map((snapshot) => keyOrder(snapshot))
  const before = orders[orders.length - 1]
  const retained: string[] = []
  for (const key of before) {
    const action = actionFor(previous[key]?.command)
    if (action && action === actionFor(next[key]?.command)) retained.push(key)
    else if (
      edit?.replaceKey === key &&
      action &&
      action === actionFor(next[edit.key]?.command) &&
      action !== actionFor(previous[edit.key]?.command)
    ) {
      // A genuine replacement inherits its source slot. A same-action merge
      // simply keeps the existing destination and removes the released cap.
      retained.push(edit.key)
    }
  }
  return { past, future: [], keyOrder: [...orders, keyOrder(next, retained)] }
}

export function bindingChanged(initial?: Binding, current?: Binding): boolean {
  return initial?.command !== current?.command || initial?.note !== current?.note
}
