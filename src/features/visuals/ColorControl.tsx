import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { MotionDisclosure } from '../../components/MotionDisclosure'
import { Pressable } from '../../components/Pressable'
import type { Parameter } from '../../domain'
import { categoryConfig } from '../../data/parameterRegistry'
import { boundedValue } from './previewGeometry'
import type { Values } from './previewGeometry'
import './visuals.css'

function checkColor(hex: string) {
  const [red, green, blue] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return 0.299 * red + 0.587 * green + 0.114 * blue < 128 ? '#fff' : '#171717'
}

interface ColorControlProps {
  channels: Parameter[]
  label: string
  values: Values
  lang: 'en' | 'zh'
  onChangeValues: (updates: Values) => void
  focus?: string | null
  children: ReactNode
}

export function ColorControl({
  channels,
  label,
  values,
  lang,
  onChangeValues,
  focus,
  children,
}: ColorControlProps) {
  const presets = categoryConfig[channels[0].category].colorPresets ?? []
  const names = channels.map((p) => p.name)
  const hex =
    '#' +
    channels
      .map((p) => Math.round(boundedValue(values, p)).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  const details = useRef<HTMLDetailsElement>(null)
  const [draft, setDraft] = useState<{ value: string; original: string; invalid: boolean } | null>(null)
  const activeDraft = draft?.original === hex ? draft : null
  const expandForFocus = !!focus && names.includes(focus)

  useLayoutEffect(() => {
    if (!expandForFocus || !details.current) return
    const disclosure = details.current
    disclosure.dataset.motionInstant = ''
    disclosure.open = true
    // The color group can mount after the route's focus effect.
    const row = document.getElementById('parameter-' + focus)
    if (row && document.activeElement !== row) {
      row.scrollIntoView({ block: 'center', behavior: 'instant' })
      row.focus({ preventScroll: true })
    }
    const frame = requestAnimationFrame(() => {
      delete disclosure.dataset.motionInstant
    })
    return () => {
      cancelAnimationFrame(frame)
      delete disclosure.dataset.motionInstant
    }
  }, [focus, expandForFocus])

  function apply(nextHex: string) {
    const digits = nextHex.replace(/^#/, '')
    const full = digits.length === 3 ? [...digits].map((digit) => digit.repeat(2)).join('') : digits
    const updates = Object.fromEntries(
      names.flatMap((name, index) => {
        const channel = Number.parseInt(full.slice(index * 2, index * 2 + 2), 16)
        const previous = values[name]?.trim()
        return previous && Number(previous) === channel ? [] : [[name, String(channel)]]
      }),
    )
    if (Object.keys(updates).length) onChangeValues(updates)
    setDraft(null)
  }

  function finish(raw: string) {
    const value = raw.trim()
    if (/^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)) apply(value)
    else setDraft({ value: raw, original: hex, invalid: true })
  }

  return (
    <div className="visual-color-control" role="group" aria-label={label}>
      <div className="visual-color-inputs">
        <input
          type="color"
          className="visual-color-picker"
          aria-label={lang === 'en' ? 'Color picker' : '拾色器'}
          value={hex.toLowerCase()}
          onChange={(event) => apply(event.currentTarget.value)}
        />
        <input
          className="visual-color-hex mono"
          type="text"
          spellCheck={false}
          aria-label={lang === 'en' ? 'HEX color' : 'HEX 颜色'}
          aria-invalid={activeDraft?.invalid || undefined}
          value={activeDraft?.value ?? hex}
          onChange={(event) => {
            const raw = event.currentTarget.value
            if (/^#?[0-9a-f]{6}$/i.test(raw)) apply(raw)
            else setDraft({ value: raw, original: hex, invalid: !/^#?[0-9a-f]{0,6}$/i.test(raw) })
          }}
          onBlur={(event) => {
            if (activeDraft) finish(event.currentTarget.value)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') finish(event.currentTarget.value)
            if (event.key === 'Escape') setDraft(null)
          }}
        />
      </div>
      <MotionDisclosure open={!!activeDraft?.invalid}>
        <small className="visual-color-error" role="status">
          {lang === 'en' ? 'Enter 3 or 6 hexadecimal digits.' : '请输入 3 位或 6 位十六进制数字。'}
        </small>
      </MotionDisclosure>
      {presets.length > 0 && (
        <div
          className="visual-color-presets"
          role="group"
          aria-label={lang === 'en' ? 'Color presets' : '颜色预设'}
        >
          {presets.map((preset) => (
            <Pressable
              feedback="subtle"
              key={preset.hex}
              type="button"
              aria-pressed={hex === preset.hex}
              onClick={() => apply(preset.hex)}
            >
              <span
                className="visual-color-chip"
                style={{ backgroundColor: preset.hex }}
                aria-hidden="true"
              >
                <Check size={11} className="motion-check" color={checkColor(preset.hex)} />
              </span>
              {preset[lang]}
            </Pressable>
          ))}
        </div>
      )}
      <details ref={details} className="visual-color-details motion-details">
        <Pressable asChild feedback="subtle">
          <summary>
            <ChevronDown size={13} className="motion-rotate" aria-hidden="true" />
            {lang === 'en' ? 'RGB precision' : 'RGB 精确调整'}
          </summary>
        </Pressable>
        {children}
      </details>
    </div>
  )
}
