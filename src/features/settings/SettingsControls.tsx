import type { ReactNode } from 'react'

export function SettingsRow({
  label,
  id,
  htmlFor,
  help,
  description,
  children,
}: {
  label: string
  id?: string
  htmlFor?: string
  help?: ReactNode
  description?: string
  children: ReactNode
}) {
  return (
    <div className="settings-row">
      <div className="settings-row-copy">
        {htmlFor ? (
          <label id={id} htmlFor={htmlFor}>
            {label}
          </label>
        ) : help ? (
          <span className="settings-label-with-help">
            <span id={id}>{label}</span>
            {help}
          </span>
        ) : (
          <span id={id}>{label}</span>
        )}
        {description && <p id={id && `${id}-description`}>{description}</p>}
      </div>
      <div className="settings-row-control">{children}</div>
    </div>
  )
}
