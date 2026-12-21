import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useApp } from '../app/store'
import { serialize } from '../core/serialize'
import { shallow } from 'zustand/shallow'
import type { Workspace, ExportOptions } from '../domain'
export type Output = ReturnType<typeof serialize>
// The dock and visible page can request the same immutable snapshot.
const latest = new WeakMap<Workspace, { options: ExportOptions; output: Output }>()
function outputFor(workspace: Workspace, options: ExportOptions) {
  const cached = latest.get(workspace)
  if (cached && shallow(cached.options, options)) return cached.output
  const output = serialize(workspace, options)
  latest.set(workspace, { options, output })
  return output
}
export function useOutput(workspace: Workspace) {
  const options = useApp(useShallow(({ options }) => ({ ...options, filename: '' })))
  return useMemo(() => outputFor(workspace, options), [workspace, options])
}
