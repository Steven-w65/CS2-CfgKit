import type { Parameter } from '../../domain'
import { previewFields } from '../../data/catalog'

export type Values = Record<string, string>
export type Simulation = 'static' | 'spread' | 'recoil'

export function calculateEdpi(dpi: string, sensitivity: string): number | null {
  const multiplier = Number(sensitivity)
  const mouseDpi = Number(dpi)
  const product = mouseDpi * multiplier
  return mouseDpi > 0 && multiplier > 0 && Number.isFinite(product) ? product : null
}

function parameterValue(values: Values, field?: Parameter): string {
  return field ? (values[field.name] ?? field.defaultValue ?? '') : ''
}

export function boundedValue(values: Values, field?: Parameter): number {
  const raw = parameterValue(values, field)
  const value = raw.trim() ? Number(raw) : NaN
  const nominal = Number(field?.defaultValue ?? field?.min ?? 0)
  return Math.max(
    field?.min ?? -Infinity,
    Math.min(field?.max ?? Infinity, Number.isFinite(value) ? value : nominal),
  )
}

export function enabled(values: Values, field?: Parameter): boolean {
  const value = parameterValue(values, field).trim().toLowerCase()
  return value === '1' || value === 'true'
}

export const rgbChannels = ['r', 'g', 'b'] as const

function visual(field: Parameter | undefined, value: number) {
  return field?.options?.find((o) => Number(o.value) === value)?.visual
}

export function crosshairGeometry(values: Values, mode: Simulation) {
  const fields = previewFields.crosshair
  const style = Math.round(boundedValue(values, fields.style))
  const appearance = visual(fields.style, style)
  const outline = boundedValue(values, fields.outline)
  const dynamic = appearance?.dynamic === true
  const simulatesSpread =
    (mode === 'spread' && dynamic) || (mode === 'recoil' && (dynamic || !!appearance?.shotFeedback))
  const spread = simulatesSpread ? Math.min(12, boundedValue(values, fields.spreadLimit)) : 0
  const followsRecoil = mode === 'recoil' && enabled(values, fields.followRecoil)
  const tint = (role: string) =>
    'rgb(' +
    rgbChannels.map((channel) => boundedValue(values, fields[role + '.' + channel])).join(' ') +
    ')'

  return {
    style,
    shape: appearance?.shape,
    margin: appearance?.margin,
    length: boundedValue(values, fields.length),
    thickness: Math.max(1, boundedValue(values, fields.thickness)),
    gap: boundedValue(values, fields.gap) + spread,
    hideTop: enabled(values, fields.hideTop),
    dot: appearance?.shape === 'dot' || enabled(values, fields.dot),
    offsetX: followsRecoil ? 5 : 0,
    offsetY: followsRecoil ? -9 : 0,
    color: tint('color'),
    alpha: boundedValue(values, fields['color.a']) / 255,
    outline,
    outlineWidth: visual(fields.outline, outline)?.width ?? 0,
    outlineColor: tint('outlineColor'),
    outlineAlpha: boundedValue(values, fields['outlineColor.a']) / 255,
    split: !!appearance?.split && simulatesSpread,
    splitDistance: boundedValue(values, fields.splitDistance),
    splitRatio: boundedValue(values, fields.splitRatio),
    innerAlpha: boundedValue(values, fields.innerAlpha),
    outerAlpha: boundedValue(values, fields.outerAlpha),
  }
}
