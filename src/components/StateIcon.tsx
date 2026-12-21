import type { ReactNode } from 'react'
import { Check, Copy } from 'lucide-react'

export function StateIcon({ value, icons }: { value: string; icons: Record<string, ReactNode> }) {
  return (
    <span className="state-icon" aria-hidden="true">
      {Object.entries(icons).map(([state, icon]) => (
        <span key={state} data-icon-state={state} data-shown={state === value}>
          {icon}
        </span>
      ))}
    </span>
  )
}

export function CopyIcon({ copied, size = 16 }: { copied: boolean; size?: number }) {
  return (
    <StateIcon
      value={copied ? 'copied' : 'copy'}
      icons={{ copy: <Copy size={size} />, copied: <Check size={size} /> }}
    />
  )
}
