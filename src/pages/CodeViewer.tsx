import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, ChevronUp, Search, WrapText, X } from 'lucide-react'
import { useLanguage } from '../app/language'
import { getEffectiveMotion, motionTiming, useEffectiveMotion } from '../app/motion'
import { MotionDisclosure } from '../components/MotionDisclosure'
import { IconButton } from '../components/ui'
import { useOutputPreference } from './useOutputPreference'

type Match = { line: number; start: number; end: number; index: number }
type Line = { text: string; ending: string; matches: Match[] }
const noMatches: Match[] = []
const browsePauseMs = 1200

function syntax(text: string, start: number, end: number) {
  if (text.trimStart().startsWith('//')) {
    return <span className="code-comment">{text.slice(start, end)}</span>
  }
  const commandEnd = text.search(/\s/)
  const split = commandEnd < 0 ? end : commandEnd
  const argumentStyle = /^\s*"?[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?"?$/i.test(text.slice(split))
    ? 'cfg-code-number'
    : 'code-value'
  return (
    <>
      {start < split && <span className="code-command">{text.slice(start, Math.min(split, end))}</span>}
      {end > split && <span className={argumentStyle}>{text.slice(Math.max(start, split), end)}</span>}
    </>
  )
}

function sourceIndex(text: string, query: string) {
  const matches: Match[] = []
  const pattern = query ? new RegExp(query.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&'), 'giu') : null
  const parts = text.split(/(\r\n|\r|\n)/)
  const lines: Line[] = []
  for (let offset = 0; offset < parts.length; offset += 2) {
    const line = parts[offset]
    const ending = parts[offset + 1] ?? ''
    if (!line && !ending) continue
    const positions: Match[] = []
    if (pattern) {
      for (const value of line.matchAll(pattern)) {
        const start = value.index
        const match = {
          line: lines.length + 1,
          start,
          end: start + value[0].length,
          index: matches.length,
        }
        matches.push(match)
        positions.push(match)
      }
    }
    lines.push({ text: line, ending, matches: positions.length ? positions : noMatches })
  }
  return { lines, matches }
}

const SourceLine = memo(function SourceLine({
  text,
  ending,
  matches,
  number,
  bindingKey,
  active,
}: {
  text: string
  ending: string
  matches: Match[]
  number: number
  bindingKey?: string
  active: number
}) {
  let offset = 0
  const content = (
    <>
      <span data-line={number} className="line-number" aria-hidden="true" />
      {matches.map((match) => {
        const before = syntax(text, offset, match.start)
        offset = match.end
        return (
          <span key={match.index}>
            {before}
            <mark data-match={match.index} aria-current={match.index === active ? 'true' : undefined}>
              {syntax(text, match.start, match.end)}
            </mark>
          </span>
        )
      })}
      {syntax(text, offset, text.length)}
      {ending}
    </>
  )
  return bindingKey ? (
    <Link
      className="code-line cfg-binding-link"
      data-source-line={number}
      data-binding-key={bindingKey}
      onClick={(event) => {
        if (!window.getSelection()?.isCollapsed) event.preventDefault()
      }}
      to={'/editor/keys?focus=' + encodeURIComponent(bindingKey)}
    >
      {content}
    </Link>
  ) : (
    <span className="code-line" data-source-line={number}>
      {content}
    </span>
  )
})

function reveal(
  box: HTMLPreElement,
  selector: string,
  locate: boolean,
  horizontal = false,
  behavior: ScrollBehavior = 'instant',
) {
  const destination = box.querySelector<HTMLElement>(selector)
  if (!destination) return
  const documentBox = box.getBoundingClientRect()
  const lineBox = destination.getBoundingClientRect()
  const offset = lineBox.top - documentBox.top
  const outside = offset < 0 || offset > box.clientHeight - destination.offsetHeight
  const top =
    locate || outside ? box.scrollTop + offset - Math.min(24, box.clientHeight / 6) : box.scrollTop
  // An edit also interrupts an unfinished category scroll when its line is already visible.
  box.scrollTo({ top, left: horizontal ? box.scrollLeft : 0, behavior })
  if (horizontal) {
    const offsetX = lineBox.left - documentBox.left
    if (offsetX < 0 || offsetX + destination.offsetWidth > box.clientWidth) {
      box.scrollLeft += offsetX - 60
    }
  }
  return top
}

export type FollowTarget = { line: number; kind: 'category' | 'group' | 'item' }
type Highlight = { text: string; animation?: Animation; timeout?: number }

function stopHighlight(node: HTMLElement, highlight: Highlight) {
  highlight.animation?.cancel()
  window.clearTimeout(highlight.timeout)
  node.classList.remove('cfg-line-followed')
}

export const CodeViewer = memo(
  function CodeViewer({
    text,
    bindingLines,
    toolbar,
    actions,
    searchEnabled = false,
    focusSearch = false,
    visible = true,
    target,
  }: {
    text: string
    bindingLines?: Record<string, number>
    toolbar?: ReactNode
    actions?: ReactNode
    searchEnabled?: boolean
    focusSearch?: boolean
    visible?: boolean
    target?: FollowTarget
  }) {
    const { l } = useLanguage()
    const [query, setQuery] = useState('')
    const [position, setPosition] = useState(0)
    const [wrap, setWrap] = useOutputPreference('wrap', false)
    const input = useRef<HTMLInputElement>(null)
    const source = useRef<HTMLPreElement>(null)
    const lastBrowse = useRef(0)
    const motion = useEffectiveMotion()
    const term = searchEnabled ? query.trim() : ''
    const { lines, matches } = useMemo(() => sourceIndex(text, term), [text, term])
    const keyAt = useMemo(
      () => new Map(Object.entries(bindingLines ?? {}).map(([key, line]) => [line, key])),
      [bindingLines],
    )
    const active = Math.min(position, matches.length - 1)
    const previousSource = useRef({ text, lines, visible, motion })
    const previousTarget = useRef(target)
    const highlights = useRef(new Map<HTMLElement, Highlight>())

    function step(delta: number) {
      if (matches.length) setPosition((active + matches.length + delta) % matches.length)
    }

    function browse() {
      const box = source.current
      if (box && Date.now() - lastBrowse.current >= browsePauseMs) {
        // Stop a pending follow scroll as soon as the user takes over.
        box.scrollTo({ top: box.scrollTop, behavior: 'instant' })
      }
      lastBrowse.current = Date.now()
    }

    useLayoutEffect(() => {
      const { current: running } = highlights
      return () => {
        for (const [node, highlight] of running) stopHighlight(node, highlight)
        running.clear()
      }
    }, [])

    useLayoutEffect(() => {
      const targetChanged = previousTarget.current !== target
      const selected =
        targetChanged && target?.kind === 'item' && keyAt.has(target.line) ? target.line : undefined
      previousTarget.current = target
      const previous = previousSource.current
      previousSource.current = { text, lines, visible, motion }
      const box = source.current
      const running = highlights.current
      if (
        !box ||
        !visible ||
        motion !== previous.motion ||
        (targetChanged && target?.kind === 'category')
      ) {
        for (const [node, highlight] of running) stopHighlight(node, highlight)
        running.clear()
      }
      if (
        !box ||
        !visible ||
        !previous.visible ||
        (previous.text === text && !selected) ||
        document.hidden
      )
        return

      // Match existing instructions by text so insertions do not flash the lines that moved.
      const changes = new Map<number, string>()
      if (selected && lines[selected - 1]) changes.set(selected, lines[selected - 1].text)
      if (previous.text !== text) {
        const oldCounts = new Map<string, number>()
        for (const line of previous.lines) {
          oldCounts.set(line.text, (oldCounts.get(line.text) ?? 0) + 1)
        }
        lines.forEach((line, index) => {
          const remaining = oldCounts.get(line.text) ?? 0
          if (remaining) oldCounts.set(line.text, remaining - 1)
          else if (line.text.trim() && !line.text.trimStart().startsWith('//'))
            changes.set(index + 1, line.text)
        })
      }

      for (const [node, highlight] of running) {
        const number = Number(node.dataset.sourceLine)
        if (node.isConnected && (highlight.text === lines[number - 1]?.text || changes.has(number)))
          continue
        stopHighlight(node, highlight)
        running.delete(node)
      }
      if (!changes.size) return
      const lifetime = Number(motionTiming('feedback').duration)
      const fade = motionTiming(motion === 'full' ? 'smooth' : 'fast')
      for (const [line, changedText] of changes) {
        const node = box.querySelector<HTMLElement>(`[data-source-line="${line}"]`)
        if (!node) continue
        const highlight: Highlight = running.get(node) ?? { text: changedText }
        highlight.text = changedText
        if (highlight.animation) {
          highlight.animation.currentTime = 0
          highlight.animation.play()
          continue
        }

        node.classList.add('cfg-line-followed')
        running.set(node, highlight)
        const clear = () => {
          if (running.get(node) !== highlight) return
          running.delete(node)
          stopHighlight(node, highlight)
        }
        // Keep the edited line readable for the same interval in all motion modes.
        if (motion === 'off') {
          window.clearTimeout(highlight.timeout)
          highlight.timeout = window.setTimeout(clear, lifetime)
        } else {
          const animation = node.animate([{ backgroundColor: 'transparent', offset: 1 }], {
            ...fade,
            delay: Math.max(0, lifetime - Number(fade.duration)),
            fill: 'forwards',
          })
          highlight.animation = animation
          animation.onfinish = () => {
            if (animation.playState === 'finished') clear()
          }
        }
      }
    }, [text, lines, visible, motion, target, keyAt])

    useEffect(() => {
      if (searchEnabled && focusSearch) input.current?.focus()
    }, [searchEnabled, focusSearch])

    useEffect(() => {
      const box = source.current
      if (box && active >= 0) reveal(box, `[data-match="${active}"]`, false, !wrap)
    }, [active, matches, wrap])

    useEffect(() => {
      const box = source.current
      if (!box || !target || term) return
      const pausedUntil = lastBrowse.current + browsePauseMs
      const browsing = Date.now() < pausedUntil
      if (browsing && target.kind !== 'category' && box.contains(document.activeElement)) return
      lastBrowse.current = 0
      // Reveal edits immediately so their highlight is visible even across a long CFG.
      const top = reveal(
        box,
        `[data-source-line="${target.line}"]`,
        target.kind !== 'item',
        false,
        target.kind === 'category' && getEffectiveMotion() === 'full' ? 'smooth' : 'instant',
      )
      if (!browsing || top === undefined) return

      // Native keyboard or momentum scrolling may outlive a follow request.
      // Only correct that gesture, and yield immediately to further user input.
      const settle = () => {
        if (lastBrowse.current || Date.now() >= pausedUntil || !previousSource.current.visible) return
        const destination = Math.max(0, Math.min(top, box.scrollHeight - box.clientHeight))
        if (Math.abs(box.scrollTop - destination) > 1 || box.scrollLeft) {
          box.scrollTo({ top: destination, left: 0, behavior: 'instant' })
        }
      }
      box.addEventListener('scrollend', settle)
      return () => box.removeEventListener('scrollend', settle)
    }, [target, term])

    const search = (
      <div className="cfg-source-search">
        <label className="search-field">
          <Search size={15} />
          <input
            ref={input}
            type="search"
            aria-label={l('Search source', '搜索源码')}
            placeholder={l('Find in source', '查找源码')}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setPosition(0)
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return
              if (event.key === 'Enter') {
                event.preventDefault()
                step(event.shiftKey ? -1 : 1)
              }
              if (event.key === 'Escape') {
                event.stopPropagation()
                setQuery('')
                setPosition(0)
              }
            }}
          />
        </label>
        <span className="cfg-search-count subtle" aria-live="polite">
          {term && (matches.length ? `${active + 1} / ${matches.length}` : l('No matches', '无匹配项'))}
        </span>
        <IconButton
          label={l('Previous match', '上一个匹配项')}
          onClick={() => step(-1)}
          disabled={!matches.length}
        >
          <ChevronUp size={16} />
        </IconButton>
        <IconButton
          label={l('Next match', '下一个匹配项')}
          onClick={() => step(1)}
          disabled={!matches.length}
        >
          <ChevronDown size={16} />
        </IconButton>
        <IconButton
          label={l('Clear search', '清除搜索')}
          disabled={!query}
          onClick={() => {
            setQuery('')
            setPosition(0)
            input.current?.focus()
          }}
        >
          <X size={16} />
        </IconButton>
      </div>
    )
    const wrapButton = (
      <IconButton label={l('Wrap lines', '自动换行')} aria-pressed={wrap} onClick={() => setWrap(!wrap)}>
        <WrapText size={16} />
      </IconButton>
    )
    return (
      <div className="cfg-code-viewer code-frame">
        <div className="cfg-code-controls">
          {toolbar}
          {actions ? (
            <>
              <div className="cfg-toolbar-actions">
                {actions}
                {wrapButton}
              </div>
              <MotionDisclosure open={searchEnabled} className="cfg-search-panel">
                {search}
              </MotionDisclosure>
            </>
          ) : (
            <>
              {searchEnabled && search}
              {wrapButton}
            </>
          )}
        </div>
        {text ? (
          <pre
            className={`code-view${wrap ? ' cfg-code-wrap' : ''}`}
            ref={source}
            tabIndex={0}
            aria-label={l('Generated CFG source', '生成的 CFG 源码')}
            onWheel={browse}
            onTouchMove={browse}
            onPointerDown={browse}
            onKeyDown={(event) => {
              browse()
              if (!event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return
              if (event.key !== 'Home' && event.key !== 'End') return
              // Chromium can drop a second jump while an earlier native scroll is settling.
              event.preventDefault()
              const box = event.currentTarget
              box.scrollTo({ top: event.key === 'Home' ? 0 : box.scrollHeight, behavior: 'instant' })
            }}
          >
            <code>
              {lines.map((line, index) => (
                <SourceLine
                  key={index}
                  {...line}
                  number={index + 1}
                  bindingKey={keyAt.get(index + 1)}
                  active={matches[active]?.line === index + 1 ? active : -1}
                />
              ))}
            </code>
          </pre>
        ) : (
          <div className="code-empty subtle">
            {l('No exportable commands in the current selection.', '当前范围没有可导出的指令。')}
          </div>
        )}
      </div>
    )
  },
  (a, b) => a.visible === false && b.visible === false,
)
