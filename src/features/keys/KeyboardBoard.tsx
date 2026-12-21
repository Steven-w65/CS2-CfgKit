import { memo, useState, type KeyboardEvent } from 'react'
import { SelectionRail } from '../../components/SelectionRail'
import { Pressable } from '../../components/Pressable'
import { keyDefinition, mouseKeys, tklKeys, keypadKeys, type PositionedKey } from '../../core/keymap'
import { bindingState, bindingName } from './bindingView'
import { KeyTooltip, type KeyInfo } from './Keycap'
import { keycapLabel, localizedKeyName, translator, type Lang } from './labels'

const tklCodes = new Set([...mouseKeys, ...tklKeys.map(({ key }) => key)])
const keypadCodes = new Set(keypadKeys.map(({ key }) => key))

export function isVisiblePhysicalKey(key: string, full: boolean) {
  return tklCodes.has(key) || (full && keypadCodes.has(key))
}

// The pad starts after the navigation cluster, in the same quarter-key units.
const allPositions = [...tklKeys, ...keypadKeys.map((item) => ({ ...item, column: item.column + 76 }))]
function moveFocus(event: KeyboardEvent<HTMLDivElement>, full: boolean) {
  if (
    !(event.target instanceof HTMLButtonElement) ||
    event.nativeEvent.isComposing ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey
  )
    return
  const code = event.target.dataset.keyFocus?.slice(4)
  if (!code || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key))
    return
  const backwards = event.key === 'ArrowLeft' || event.key === 'ArrowUp'
  const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight'
  let next: string | undefined
  if (mouseKeys.includes(code)) {
    const index = mouseKeys.indexOf(code)
    next =
      event.key === 'Home'
        ? mouseKeys[0]
        : event.key === 'End'
          ? mouseKeys.at(-1)
          : mouseKeys[index + (backwards ? -1 : 1)]
  } else {
    const keys = full ? allPositions : tklKeys
    const from = keys.find((k) => k.key === code)
    if (!from) return
    const sameRow = keys
      .filter((k) => k.row <= from.row && k.row + k.height > from.row)
      .sort((a, b) => a.column - b.column)
    if (event.key === 'Home') next = sameRow[0]?.key
    else if (event.key === 'End') next = sameRow.at(-1)?.key
    else if (horizontal) {
      const index = sameRow.indexOf(from)
      next = sameRow[index + (backwards ? -1 : 1)]?.key
    } else {
      // Pick the nearest key on the next physical row, including tall and wide caps.
      const row = backwards ? from.row - 1 : from.row + from.height
      const x = from.column + from.width / 2
      let distance = Infinity
      for (const k of keys) {
        if (k.row > row || k.row + k.height <= row) continue
        const delta = Math.abs(k.column + k.width / 2 - x)
        if (delta < distance) {
          distance = delta
          next = k.key
        }
      }
    }
  }
  event.preventDefault()
  if (!next) return
  const target = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('.physical-key')].find(
    (n) => n.dataset.keyFocus === 'key:' + next,
  )
  target?.focus({ preventScroll: true })
  target?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
}

interface BoardProps {
  infoFor: (key: string) => KeyInfo
  selected: string | null
  onSelect: (key: string) => void
  onEdit: (key: string, trigger: HTMLElement) => void
  lang: Lang
  full: boolean
  onLayout: (value: boolean) => void
  shown: (key: string) => boolean
}

const PhysicalKey = memo(function PhysicalKey({
  position,
  code,
  lang,
  binding,
  conflict,
  changed,
  technical,
  dim,
  selected,
  tabStop,
  onSelect,
  onEdit,
}: KeyInfo & {
  position?: PositionedKey
  dim: boolean
  selected: boolean
  tabStop: boolean
  onSelect: BoardProps['onSelect']
  onEdit: BoardProps['onEdit']
}) {
  const label = keycapLabel(code)
  const t = translator(lang)
  const description = [
    localizedKeyName(code, lang),
    t(bindingState(binding)),
    binding?.command && bindingName(binding, lang, t),
    changed && t('modified'),
    conflict && t('warning'),
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <KeyTooltip info={{ code, lang, binding, conflict, changed, technical }}>
      <Pressable
        className="physical-key"
        tabIndex={tabStop ? 0 : -1}
        type="button"
        feedback="keycap"
        data-key-focus={'key:' + code}
        data-state={bindingState(binding)}
        data-conflict={conflict}
        data-modified={changed}
        data-dim={dim}
        data-mouse={position ? undefined : code}
        aria-pressed={selected}
        aria-label={label}
        aria-description={description}
        onClick={() => onSelect(code)}
        onDoubleClick={(event) => onEdit(code, event.currentTarget)}
        onKeyDown={(event) => {
          if (
            event.key === 'Enter' &&
            !event.nativeEvent.isComposing &&
            event.nativeEvent.keyCode !== 229
          ) {
            event.preventDefault()
            if (!event.repeat) onEdit(code, event.currentTarget)
          }
        }}
        style={
          position
            ? {
                gridColumn: position.column + ' / span ' + position.width,
                gridRow: position.row + ' / span ' + position.height,
              }
            : undefined
        }
      >
        {position ? (position.short ?? label) : (keyDefinition(code)?.symbol ?? label)}
      </Pressable>
    </KeyTooltip>
  )
})

export function KeyboardBoard({
  infoFor,
  lang,
  selected,
  onSelect,
  onEdit,
  shown,
  full,
  onLayout,
}: BoardProps) {
  const t = translator(lang)
  const [cursor, setCursor] = useState(selected)
  const keyboardStop =
    cursor && !mouseKeys.includes(cursor) && isVisiblePhysicalKey(cursor, full)
      ? cursor
      : tklKeys[0]?.key
  const [mouseStop, setMouseStop] = useState(
    selected && mouseKeys.includes(selected) ? selected : mouseKeys[0],
  )
  const button = (key: string, position?: PositionedKey) => (
    <PhysicalKey
      key={key}
      {...infoFor(key)}
      selected={selected === key}
      tabStop={key === (position ? keyboardStop : mouseStop)}
      dim={!shown(key)}
      position={position}
      onSelect={onSelect}
      onEdit={onEdit}
    />
  )
  const positioned = (item: PositionedKey) => button(item.key, item)
  return (
    <section className="key-physical-panel" aria-label={t('physical')}>
      <div className="key-layout-header">
        <div>
          <h2>{t('physical')}</h2>
          <span className="key-muted">{t('ansi')}</span>
        </div>
        <div className="keys-segment motion-segmented" role="group" aria-label={t('keyboardLayout')}>
          <SelectionRail value={full ? 'full' : 'tkl'} />
          <Pressable
            type="button"
            feedback="subtle"
            aria-pressed={!full}
            onClick={() => onLayout(false)}
          >
            TKL 87
          </Pressable>
          <Pressable type="button" feedback="subtle" aria-pressed={full} onClick={() => onLayout(true)}>
            Full-size 104
          </Pressable>
        </div>
      </div>

      <div
        className="device-layout"
        role="group"
        aria-label={t('physical')}
        aria-description={t('keyboardNavigation')}
        onKeyDown={(event) => moveFocus(event, full)}
        onFocus={(event) => {
          const key = event.target.dataset.keyFocus?.slice(4)
          if (key) {
            if (mouseKeys.includes(key)) setMouseStop(key)
            else setCursor(key)
          }
        }}
      >
        <div className="physical-scroll" role="region" aria-label={t('keyboard')} tabIndex={-1}>
          <div className="physical-board" data-full={full}>
            {tklKeys.map(positioned)}
            <div className="physical-keypad" inert={!full} aria-hidden={!full}>
              {keypadKeys.map(positioned)}
            </div>
          </div>
        </div>
        <section className="key-mouse" aria-label={t('mouse')}>
          <h2>{t('mouse')}</h2>
          <div className="key-mouse-body">
            <svg viewBox="0 0 112 176" aria-hidden="true" focusable="false" fill="none">
              <path d="M56 2C88 2 105 23 106 60L110 111C112 151 92 174 56 174S0 151 2 111L6 60C7 23 24 2 56 2Z" />
              <path className="key-mouse-seam" d="M5 70H40 M72 70H107 M47 122Q56 128 65 122" />
            </svg>
            {mouseKeys.map((key) => button(key))}
          </div>
        </section>
      </div>
      <div className="keys-legend">
        {(['bound', 'unbound', 'unspecified', 'selected', 'modified', 'warning'] as const).map(
          (state) => (
            <span key={state}>
              <i data-state={state} />
              {t(state)}
            </span>
          ),
        )}
      </div>
    </section>
  )
}
