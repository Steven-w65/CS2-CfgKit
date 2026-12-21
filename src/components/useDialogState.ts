import { useState } from 'react'

// Dismiss immediately, but keep the last title, values and button labels painted
// while Radix retains the inert dialog. A rapid reopen owns its new draft.
export function useDialogState<T>(initial?: T) {
  const [state, setState] = useState({ open: initial !== undefined, value: initial })
  return {
    ...state,
    show: (value: T) => setState({ value, open: true }),
    close: () => setState((current) => ({ ...current, open: false })),
    onCloseAutoFocus: () =>
      setState((current) => (current.open ? current : { open: false, value: undefined })),
  }
}
