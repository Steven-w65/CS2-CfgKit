import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from 'react'
import { flushSync } from 'react-dom'
import { Check, ChevronUp, Code2 } from 'lucide-react'
import { useLanguage } from '../app/language'
import { useApp } from '../app/store'
import { Button } from '../components/ui'
import type { Category, Workspace } from '../domain'
import { deferredView } from '../app/deferredView'
import './output.css'
import { useOutputPreference } from './useOutputPreference'

const DockSource = deferredView(() => import('./DockSource').then((m) => m.DockSource))
const defaultHeight = 280
const minimumHeight = 180
export function CfgPreviewDock({
  workspace,
  category,
  changed,
  inspect,
}: {
  workspace: Workspace
  category: Category
  changed: number
  inspect?: { key: string }
}) {
  const { l, t } = useLanguage()
  const [open, setOpen] = useOutputPreference('dock-open', false)
  const [hasOpened, setHasOpened] = useState(open)
  const [height, setHeight] = useOutputPreference('dock-height', defaultHeight)
  const [follow, setFollow] = useOutputPreference('dock-follow', true)
  const [searchOpen, setSearchOpen] = useState(false)
  const saveState = useApp((state) => state.saveState)
  const savedAt = useApp((state) => state.savedAt)
  const autosave = useApp((state) => state.preferences.autosave)
  const [maxHeight, setMaxHeight] = useState(() =>
    Math.max(minimumHeight, Math.floor(window.innerHeight * 0.6)),
  )
  const [missing, setMissing] = useState<string | null>(null)
  const panelId = useId()
  const docking = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const moveFocus = useRef(false)
  const drag = useRef<{ pointer: number; y: number; initial: number; height: number } | null>(null)
  const clamp = (value: number) => Math.min(maxHeight, Math.max(minimumHeight, value))
  const visibleHeight = clamp(height)

  useEffect(() => {
    const container = docking.current?.parentElement
    if (!container) return
    const resize = new ResizeObserver(([entry]) =>
      setMaxHeight(Math.max(minimumHeight, Math.floor(entry.contentRect.height * 0.6))),
    )
    resize.observe(container)
    return () => resize.disconnect()
  }, [])

  useLayoutEffect(() => {
    if (!moveFocus.current || open) return
    moveFocus.current = false
    trigger.current?.focus({ preventScroll: true })
  }, [open])

  function startResize(event: PointerEvent<HTMLDivElement>) {
    const element = panel.current
    if (event.button !== 0 || !event.isPrimary || !element) return
    const initial = element.getBoundingClientRect().height
    element.style.setProperty('--cfg-dock-drag-height', `${initial}px`)
    element.setAttribute('data-resizing', '')
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { pointer: event.pointerId, y: event.clientY, initial, height: initial }
  }
  function resize(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current
    if (!current || event.pointerId !== current.pointer || !panel.current) return
    current.height = Math.min(
      maxHeight,
      Math.max(Math.min(minimumHeight, current.initial), current.initial + current.y - event.clientY),
    )
    panel.current.style.setProperty('--cfg-dock-drag-height', `${current.height}px`)
    event.currentTarget.setAttribute('aria-valuenow', String(clamp(Math.round(current.height))))
  }
  function endResize(event?: PointerEvent<HTMLDivElement>) {
    const element = panel.current
    if (!drag.current || !element) return
    if (event && event.pointerId !== drag.current.pointer) return
    const finalHeight = clamp(Math.round(drag.current.height))
    drag.current = null
    flushSync(() => setHeight(finalHeight))
    element.style.removeProperty('--cfg-dock-drag-height')
    // Resolve the committed height before restoring the transition for the next toggle.
    element.getBoundingClientRect()
    element.removeAttribute('data-resizing')
  }

  return (
    <div className="cfg-dock" ref={docking}>
      <div
        id={panelId}
        ref={panel}
        className="cfg-dock-panel"
        data-open={open}
        inert={!open}
        style={{ '--cfg-dock-height': `${visibleHeight}px` } as CSSProperties}
      >
        <div
          className="cfg-resize-handle"
          role="separator"
          tabIndex={0}
          aria-label={l('Resize CFG preview', '调整 CFG 预览高度')}
          aria-orientation="horizontal"
          aria-valuemin={minimumHeight}
          aria-valuemax={maxHeight}
          aria-valuenow={visibleHeight}
          onPointerDown={startResize}
          onPointerMove={resize}
          onPointerUp={endResize}
          onPointerCancel={endResize}
          onLostPointerCapture={endResize}
          onDoubleClick={() => setHeight(defaultHeight)}
          onKeyDown={(event) => {
            const change = {
              ArrowUp: visibleHeight + 16,
              ArrowDown: visibleHeight - 16,
              Home: minimumHeight,
              End: maxHeight,
              Enter: defaultHeight,
            }[event.key]
            if (change !== undefined) {
              event.preventDefault()
              setHeight(clamp(change))
            }
          }}
        />
        <div className="cfg-dock-clip">
          {hasOpened && (
            <DockSource
              inspect={inspect}
              workspace={workspace}
              category={category}
              open={open}
              follow={follow}
              setFollow={setFollow}
              searchOpen={searchOpen}
              setSearchOpen={setSearchOpen}
              setMissing={setMissing}
              panelId={panelId}
              moveFocus={moveFocus}
              close={() => {
                endResize()
                moveFocus.current = true
                setOpen(false)
              }}
            />
          )}
        </div>
      </div>
      <footer className="cfg-dock-status">
        <span>
          {changed} {l('modified', '项已修改')}
        </span>
        {(!autosave || saveState !== 'idle') && (
          <span
            className={`cfg-draft-status${saveState === 'error' ? ' error-text' : ''}`}
            title={saveState === 'saved' && savedAt ? new Date(savedAt).toLocaleTimeString() : undefined}
            aria-live="polite"
          >
            {autosave && saveState === 'saved' && <Check size={13} aria-hidden="true" />}
            {!autosave
              ? l('Autosave off', '自动保存已关闭')
              : saveState === 'saving'
                ? l('Saving draft…', '正在保存草稿…')
                : saveState === 'error'
                  ? l('Draft save failed', '草稿保存失败')
                  : l('Draft saved locally', '草稿已保存在本机')}
          </span>
        )}
        {open ? (
          <>
            {follow && missing && !searchOpen && (
              <span className="cfg-follow-notice" role="status" title={missing}>
                {l('Outside the current export', '不在当前导出范围')}: {missing}
              </span>
            )}
            <span>UTF-8</span>
          </>
        ) : (
          <Button
            ref={trigger}
            onPointerEnter={() => void DockSource.preload().catch(() => {})}
            onFocus={() => void DockSource.preload().catch(() => {})}
            variant="ghost"
            aria-expanded={false}
            aria-controls={panelId}
            onClick={() => {
              moveFocus.current = true
              setHasOpened(true)
              setOpen(true)
            }}
          >
            <Code2 size={16} /> {t('preview')} <ChevronUp size={15} />
          </Button>
        )}
      </footer>
    </div>
  )
}
