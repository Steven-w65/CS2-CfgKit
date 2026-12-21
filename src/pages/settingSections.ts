import type { Localized, Parameter } from '../domain'
import { previewFields } from '../data/catalog'
import { rgbChannels } from '../features/visuals/previewGeometry'

export function settingSection(p: Parameter): Localized {
  return p.section?.label ?? p.group ?? p.label
}

// Incomplete color groups remain editable as independent numeric controls.
export function colorChannels(rows: Parameter[]) {
  const { section, category } = rows[0]
  if (!section?.rgb) return
  const channels = rgbChannels.map((channel) => previewFields[category][section.rgb + '.' + channel])
  if (channels.every((p): p is Parameter => !!p && p.section === section)) return channels
}
