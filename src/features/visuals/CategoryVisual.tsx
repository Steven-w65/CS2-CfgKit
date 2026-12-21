import { deferredView } from '../../app/deferredView'
import { useState } from 'react'
import { numericDisplay } from '../../core/filename'
import { previewFields } from '../../data/catalog'
import type { Category, Parameter } from '../../domain'
import { calculateEdpi, type Values } from './previewGeometry'
import './visuals.css'
const Scenes = deferredView(() => import('./Scenes').then((m) => m.default))
interface VisualProps {
  category: Category
  values: Values
  lang: 'en' | 'zh'
  onChange: (name: string, value: string) => void
}

type PreviewProps = Omit<VisualProps, 'category'>
const multiplier = previewFields.mouse.edpi

function Edpi({ values, lang, onChange, field }: PreviewProps & { field: Parameter }) {
  const [dpi, setDpi] = useState('800')
  const [invalidEdit, setInvalidEdit] = useState<{ input: string; original: string } | null>(null)
  const storedSensitivity = values[field.name] ?? ''
  const pending = invalidEdit?.original === storedSensitivity ? invalidEdit : null
  const sensitivity = pending?.input ?? storedSensitivity
  const dpiInvalid = !!dpi && (!Number.isFinite(Number(dpi)) || Number(dpi) < 1)
  const sensitivityInvalid =
    !!pending ||
    (!!sensitivity &&
      (!Number.isFinite(Number(sensitivity)) ||
        Number(sensitivity) < (field.min ?? 0) ||
        Number(sensitivity) > (field.max ?? Infinity)))
  const edpi = dpiInvalid || sensitivityInvalid ? null : calculateEdpi(dpi, sensitivity)
  return (
    <section
      className="visual-panel visual-edpi"
      aria-label={lang === 'en' ? 'eDPI calculator' : 'eDPI 计算器'}
    >
      <div className="visual-edpi-heading">
        <h2>{lang === 'en' ? 'Effective sensitivity' : '有效灵敏度'}</h2>
        <span>{lang === 'en' ? 'eDPI calculator' : 'eDPI 计算器'}</span>
      </div>
      <label>
        {lang === 'en' ? 'Mouse DPI' : '鼠标 DPI'}
        <input
          className="mono"
          value={dpi}
          type="number"
          min="1"
          step="any"
          aria-invalid={dpiInvalid || undefined}
          onChange={(event) => setDpi(event.currentTarget.value)}
        />
      </label>
      <span className="visual-times" aria-hidden="true">
        ×
      </span>
      <label>
        {lang === 'en' ? 'Calculator sensitivity' : '计算器灵敏度'}
        <input
          className="mono"
          value={numericDisplay(sensitivity)}
          type="number"
          min={field.min}
          max={field.max}
          step="any"
          aria-invalid={sensitivityInvalid || undefined}
          onChange={(event) => {
            const { value, validity } = event.currentTarget
            if (!validity.valid) {
              setInvalidEdit({ input: value, original: storedSensitivity })
              return
            }
            setInvalidEdit(null)
            onChange(field.name, value)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setInvalidEdit(null)
          }}
        />
      </label>
      <span className="visual-times" aria-hidden="true">
        =
      </span>
      <div className="visual-total">
        <span>eDPI</span>
        <output className="mono" aria-label="eDPI">
          {edpi === null
            ? '—'
            : edpi.toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-US', { maximumFractionDigits: 6 })}
        </output>
      </div>
      <small className="visual-edpi-note">
        {lang === 'en' ? 'DPI is only used for this calculation.' : 'DPI 仅用于计算，不写入 CFG。'}
      </small>
    </section>
  )
}

export function CategoryVisual({ category, ...props }: VisualProps) {
  if (category === 'mouse') return multiplier ? <Edpi {...props} field={multiplier} /> : null
  if (!['crosshair', 'radar', 'viewmodel'].includes(category)) return null
  return <Scenes category={category} {...props} />
}
