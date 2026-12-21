import { useLayoutEffect, useRef } from 'react'
import type { RefObject } from 'react'
import { getEffectiveMotion, motionTiming, useEffectiveMotion } from '../../app/motion'
import { rowId } from './bindingView'
import { bindingChanged } from './bindingEdits'
import type { Bindings } from './bindingEdits'
import type { KeyView } from './KeyToolbar'

interface Position {
  rect: DOMRect
  line: number
  label?: string
  modified?: string
}

interface CustomRow {
  parent: HTMLElement
  next: Element | null
  height: number
  title: string
  cap: string
  subtitle: string
}
interface Snapshot {
  custom: Map<string, CustomRow>
  next: Bindings
  recording?: { rect: DOMRect; text: string; opacity: string }
  captureOnly: boolean
  rows: Map<string, Map<string, Position>>
}

const rowSelector = '[data-key-motion-row]'
const itemSelector = '[data-key-motion-item]'

export function useBindingMotion(
  editor: RefObject<HTMLDivElement | null>,
  view: KeyView,
  bindings: Bindings,
  capturing: boolean,
) {
  const motion = useEffectiveMotion()
  const pending = useRef<Snapshot | null>(null)
  const running = useRef(new Map<Animation, HTMLElement | undefined>())

  useLayoutEffect(() => {
    const animations = running.current
    const cleanUp = () => {
      pending.current = null
      for (const [animation, ghost] of animations) {
        animation.cancel()
        ghost?.remove()
      }
      animations.clear()
    }
    const onHidden = () => {
      if (document.hidden) cleanUp()
    }
    document.addEventListener('visibilitychange', onHidden)
    return () => {
      document.removeEventListener('visibilitychange', onHidden)
      cleanUp()
    }
  }, [motion, view])

  useLayoutEffect(() => {
    const snapshot = pending.current
    const root = editor.current
    pending.current = null
    if (!root || !snapshot || snapshot.next !== bindings || motion === 'off') return

    const currentRows = new Map(
      [...root.querySelectorAll<HTMLElement>(rowSelector)].map((row) => [
        row.dataset.keyMotionRow!,
        row,
      ]),
    )
    const full = motion === 'full'
    const fastTiming = motionTiming('fast')
    const options = full ? motionTiming('normal') : fastTiming
    const rootRect = root.getBoundingClientRect()
    const departures: Position[] = []

    const play = (
      node: HTMLElement,
      frames: Keyframe[],
      exit = false,
      timing = exit ? fastTiming : options,
    ) => {
      const animation = node.animate(frames, timing)
      running.current.set(animation, exit ? node : undefined)
      animation.onfinish = () => {
        if (exit) node.remove()
        running.current.delete(animation)
      }
    }

    // Leave only a non-interactive label behind. Release the capture listener immediately.
    if (snapshot.recording && !capturing) {
      const { rect, text, opacity } = snapshot.recording
      const ghost = document.createElement('span')
      ghost.className = 'key-capture capture-exit'
      ghost.inert = true
      ghost.setAttribute('aria-hidden', 'true')
      ghost.textContent = text
      Object.assign(ghost.style, {
        left: rect.left - rootRect.left + 'px',
        top: rect.top - rootRect.top + 'px',
        width: rect.width + 'px',
      })
      root.append(ghost)
      play(ghost, [{ opacity }, { opacity: 0 }], true)
    }

    for (const [rowId, before] of snapshot.rows) {
      const row = currentRows.get(rowId)
      if (row?.closest('[inert]')) continue
      if (!snapshot.captureOnly && rowId.startsWith('custom:')) {
        const old = snapshot.custom.get(rowId)
        if (row && !old) {
          const height = row.getBoundingClientRect().height
          play(
            row,
            full
              ? [
                  { opacity: 0, height: '0px', minHeight: 0, paddingBlock: 0, overflow: 'clip' },
                  { opacity: 1, height: height + 'px', minHeight: 0, overflow: 'clip' },
                ]
              : [{ opacity: 0 }, { opacity: 1 }],
          )
        } else if (!row && old?.parent.isConnected) {
          // Paint the outgoing label without retaining any editable controls or selectors.
          const ghost = document.createElement('div')
          ghost.className = 'custom-row-exit'
          ghost.inert = true
          ghost.setAttribute('aria-hidden', 'true')
          const name = document.createElement('div')
          name.textContent = old.title
          const status = document.createElement('div')
          status.className = 'key-muted'
          status.textContent = old.subtitle
          name.append(status)
          const key = document.createElement('span')
          key.className = 'keycap'
          key.textContent = old.cap
          ghost.append(name, key)
          old.parent.insertBefore(ghost, old.next?.parentElement === old.parent ? old.next : null)
          ghost.style.height = old.height + 'px'
          if (!full) ghost.style.position = 'absolute'
          play(
            ghost,
            full ? [{ opacity: 1 }, { opacity: 0, height: '0px' }] : [{ opacity: 0.6 }, { opacity: 0 }],
            true,
          )
        }
        continue
      }
      const groupTop = row?.querySelector('.key-bindings')?.getBoundingClientRect().top ?? 0
      const nodes = [...(row?.querySelectorAll<HTMLElement>(itemSelector) ?? [])]
      const remaining = new Set(nodes.map((node) => node.dataset.keyMotionItem))
      const replacing = [...before.keys()].some((key) => key && !remaining.has(key))
      for (const node of nodes) {
        const id = node.dataset.keyMotionItem!
        const previous = before.get(id)
        if (!previous && node.classList.contains('keycap-wrap')) {
          play(node, [{ opacity: 0 }, { opacity: 1 }], false, replacing ? fastTiming : options)
        } else if (full && previous) {
          const after = node.getBoundingClientRect()
          const dx = previous.rect.left - after.left
          // A wrapped key settles in its new line immediately.
          if (Math.abs(previous.line - (after.top - groupTop)) < 1 && Math.abs(dx) > 1) {
            play(node, [{ translate: dx + 'px 0' }, { translate: '0 0' }])
          }
        }
        before.delete(id)
      }
      if (full) departures.push(...before.values())
    }

    for (const { rect, label, modified } of departures) {
      if (!label) continue
      const ghost = document.createElement('span')
      ghost.className = 'keycap keycap-exit'
      ghost.textContent = label
      ghost.inert = true
      ghost.setAttribute('aria-hidden', 'true')
      if (modified) ghost.dataset.modified = modified
      Object.assign(ghost.style, {
        left: rect.left - rootRect.left + 'px',
        top: rect.top - rootRect.top + 'px',
        width: rect.width + 'px',
        height: rect.height + 'px',
      })
      root.append(ghost)
      play(
        ghost,
        [
          { opacity: 1, scale: '1' },
          { opacity: 0, scale: '.9' },
        ],
        true,
      )
    }
  }, [bindings, capturing, editor, motion])

  return (next: Bindings, recordingRow?: string) => {
    // A successful edit already queued the complete before/after projection.
    if (recordingRow && pending.current) return
    const root = editor.current
    if (view !== 'action' || !root || document.hidden || getEffectiveMotion() === 'off') return
    const affected = new Set<string>(recordingRow ? [recordingRow] : [])
    if (!recordingRow) {
      for (const key of new Set([...Object.keys(bindings), ...Object.keys(next)])) {
        if (!bindingChanged(bindings[key], next[key])) continue
        const previous = bindings[key]?.command && rowId(bindings[key])
        const current = next[key]?.command && rowId(next[key])
        if (previous) affected.add(previous)
        if (current) affected.add(current)
      }
    }
    if (!affected.size) return

    const custom = new Map<string, CustomRow>()
    const rows = new Map([...affected].map((id) => [id, new Map<string, Position>()]))
    for (const row of root.querySelectorAll<HTMLElement>(rowSelector)) {
      const positions = rows.get(row.dataset.keyMotionRow!)
      if (!positions || row.closest('[inert]')) continue
      if (!recordingRow && row.classList.contains('key-custom-row')) {
        custom.set(row.dataset.keyMotionRow!, {
          parent: row.parentElement!,
          next: row.nextElementSibling,
          height: row.getBoundingClientRect().height,
          title: row.querySelector('strong')?.textContent ?? '',
          cap: row.querySelector('.keycap')?.textContent ?? '',
          subtitle: row.querySelector('.key-muted,.key-warning')?.textContent ?? '',
        })
        continue
      }
      const groupTop = row.querySelector('.key-bindings')?.getBoundingClientRect().top ?? 0
      for (const node of row.querySelectorAll<HTMLElement>(itemSelector)) {
        const button = node.querySelector<HTMLElement>('.keycap')
        const rect = node.getBoundingClientRect()
        positions.set(node.dataset.keyMotionItem!, {
          rect,
          line: rect.top - groupTop,
          label: button?.textContent ?? undefined,
          modified: button?.dataset.modified,
        })
      }
    }

    for (const [animation, ghost] of running.current) {
      animation.cancel()
      ghost?.remove()
    }
    running.current.clear()
    const recorder = root.querySelector<HTMLElement>('.key-capture-wrap button.key-capture')
    const recording = recorder
      ? {
          rect: recorder.getBoundingClientRect(),
          text: recorder.querySelector('[data-shown=true]')?.textContent ?? '',
          opacity: getComputedStyle(recorder.closest('.key-capture-wrap')!).opacity,
        }
      : undefined
    pending.current = { next, rows, custom, recording, captureOnly: !!recordingRow }
  }
}
