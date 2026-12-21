import {
  Mouse,
  Crosshair,
  Move3d,
  Keyboard,
  Radar,
  PanelTop,
  Volume2,
  Gauge,
  Gamepad,
  Trophy,
  Gamepad2,
  Braces,
} from 'lucide-react'
import { categories, type Category, type Localized } from '../domain'
import { categoryConfig } from '../data/parameterRegistry'

const icons = {
  mouse: Mouse,
  crosshair: Crosshair,
  viewmodel: Move3d,
  keys: Keyboard,
  radar: Radar,
  hud: PanelTop,
  audio: Volume2,
  performance: Gauge,
  game: Gamepad,
  spectator: Trophy,
  controller: Gamepad2,
  advanced: Braces,
} satisfies Record<Category, typeof Mouse>

export const categoryInfo = Object.fromEntries(
  categories.map((id) => {
    const { label, desc } = categoryConfig[id]
    return [id, { label, desc, icon: icons[id] }]
  }),
) as Record<Category, { label: Localized; desc: Localized; icon: typeof Mouse }>
