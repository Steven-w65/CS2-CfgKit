import { create } from 'zustand'

export type NoticeKind = 'info' | 'success' | 'warning' | 'error'
export type NoticeAction = { label: string; accessibleName?: string; run: () => void }
type NoticeOptions = {
  detail?: string
  scope?: 'binding'
  actions?: NoticeAction[]
}
export type Notice = NoticeOptions & {
  id: number
  message: string
  kind: NoticeKind
  closing?: boolean
}

// These messages and callbacks live only for the lifetime of the view, never in a draft.
export const useNotices = create<Notice[]>(() => [])
let nextId = 0
export function notify(message: string, kind: NoticeKind = 'success', options: NoticeOptions = {}) {
  useNotices.setState((items) => {
    const same = items.find(
      (item) =>
        item.scope === options.scope &&
        item.message === message &&
        item.kind === kind &&
        item.detail === options.detail,
    )
    const rest = items.filter(
      (item) => item !== same && (!options.scope || options.scope !== item.scope) && !item.closing,
    )
    return [...rest.slice(-2), { id: same?.id ?? ++nextId, message, kind, ...options }]
  }, true)
}
export function dismissBindingNotice() {
  useNotices.setState((items) => items.filter((item) => item.scope !== 'binding'), true)
}
export function closeNotice(notice: Notice) {
  useNotices.setState(
    (items) => items.map((item) => (item === notice ? { ...item, closing: true } : item)),
    true,
  )
}
export function removeNotice(notice: Notice) {
  useNotices.setState((items) => items.filter((item) => item !== notice), true)
}

export async function copyWithNotice(text: string, success: string, failure: string) {
  try {
    await navigator.clipboard.writeText(text)
    notify(success)
    return true
  } catch {
    notify(failure, 'error')
    return false
  }
}
