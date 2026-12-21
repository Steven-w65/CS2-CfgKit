import { memo, useRef, useEffect, useState, type RefObject } from 'react'
import { Code2, ChevronUp, Maximize2, Navigation, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { categoryInfo } from '../app/categories'
import { useLanguage } from '../app/language'
import { CopyIcon } from '../components/StateIcon'
import { IconButton } from '../components/ui'
import { Pressable } from '../components/Pressable'
import { parameters } from '../data/catalog'
import type { Category, Workspace } from '../domain'
import { bindingChanged } from '../core/history'
import { useOutput } from './useOutput'
import { CodeViewer, type FollowTarget } from './CodeViewer'
import { useCopyFeedback, useOutputActions } from './outputActions'
import { useReturnContext } from './outputNavigation'
const byCategory = new Map(parameters.map(({ name, category }) => [name, category]))

type FollowItem = { kind: 'workspaceParameters' | 'bindings' | 'commands'; id: string; group?: boolean }

function editedItem(
  category: Category,
  old: Workspace,
  workspace: Workspace,
  lines: Record<string, number>,
): FollowItem | undefined {
  if (category === 'keys' && old.bindings !== workspace.bindings) {
    const ids = new Set([...Object.keys(old.bindings), ...Object.keys(workspace.bindings)])
    const keys = [...ids].filter((id) => bindingChanged(old.bindings[id], workspace.bindings[id]))
    const id = keys.find((key) => workspace.bindings[key]?.command) ?? keys[0]
    return id ? { kind: 'bindings', id } : undefined
  }
  if (category === 'advanced' && old.commands !== workspace.commands) {
    const command = workspace.commands.find(
      (item, index) => item.enabled && item !== old.commands[index],
    )
    return command ? { kind: 'commands', id: command.id } : undefined
  }
  const names = new Set([...Object.keys(old.values), ...Object.keys(workspace.values)])
  const changed = [...names].filter(
    (name) => byCategory.get(name) === category && old.values[name] !== workspace.values[name],
  )
  // Color controls and resets can change several channels, some excluded from export.
  const emitted = changed.filter((name) => lines[name]).sort((a, b) => lines[a] - lines[b])
  const id = emitted[0] ?? changed[0]
  return id ? { kind: 'workspaceParameters', id, group: emitted.length > 1 } : undefined
}

interface Props {
  inspect?: { key: string }
  workspace: Workspace
  category: Category
  open: boolean
  follow: boolean
  setFollow: (value: boolean) => void
  searchOpen: boolean
  setSearchOpen: (value: boolean) => void
  setMissing: (text: string | null) => void
  panelId: string
  moveFocus: RefObject<boolean>
  close: () => void
}
export const DockSource = memo(
  function DockSource({
    workspace,
    inspect,
    category,
    open,
    follow,
    setFollow,
    searchOpen,
    setSearchOpen,
    setMissing,
    panelId,
    moveFocus,
    close,
  }: Props) {
    const output = useOutput(workspace)
    const { l, t, label } = useLanguage()
    const { copy } = useOutputActions()
    const { copied, handleCopy } = useCopyFeedback(() => copy(output.text))
    const returnContext = useReturnContext(t('editor'))

    const [followed, setFollowed] = useState<FollowTarget>()

    const prior = useRef<
      | {
          workspace: Workspace
          category: Category
          inspect?: { key: string }
          item?: FollowItem
          line?: number
        }
      | undefined
    >(undefined)
    const categoryLabel = label(categoryInfo[category].label)
    const commandLabel = l('Custom command', '自定义指令')

    useEffect(() => {
      // Remember a category change even when the dock is collapsed.
      if (!follow || prior.current?.category !== category) prior.current = undefined
      if (!open || !follow) return
      const previous = prior.current
      const map = output.lineMap
      let item = previous?.item
      if (category === 'keys' && inspect && inspect !== previous?.inspect) {
        item = { kind: 'bindings', id: inspect.key }
      } else if (previous && previous.workspace !== workspace) {
        item = editedItem(category, previous.workspace, workspace, map.workspaceParameters)
      }

      // Keep the logical target across export scope changes and resolve it against the current CFG.
      const line = !item
        ? map.categories[category]
        : item.kind === 'bindings' && !workspace.bindings[item.id]
          ? undefined
          : map[item.kind][item.id]
      const name = !item ? categoryLabel : item.kind === 'commands' ? commandLabel : item.id
      prior.current = { workspace, category, inspect, item, line }
      setMissing(line ? null : name)
      if (!previous || previous.item !== item || previous.line !== line) {
        const kind = !item ? 'category' : item.group ? 'group' : 'item'
        setFollowed(line ? { line, kind } : undefined)
      }
    }, [
      category,
      workspace,
      open,
      follow,
      output.lineMap,
      inspect,
      categoryLabel,
      commandLabel,
      setMissing,
    ])

    return (
      <CodeViewer
        text={output.text}
        bindingLines={output.lineMap.bindings}
        visible={open}
        searchEnabled={searchOpen}
        focusSearch={searchOpen}
        target={follow ? followed : undefined}
        toolbar={
          <div className="cfg-toolbar-title">
            <Code2 size={16} />
            <strong>{t('preview')}</strong>
            <span className="subtle">
              {output.count} {l('commands', '条指令')}
            </span>
          </div>
        }
        actions={
          <>
            <IconButton
              label={l('Follow current category', '跟随当前分类')}
              aria-pressed={follow}
              onClick={() => setFollow(!follow)}
            >
              <Navigation size={16} />
            </IconButton>
            <IconButton
              label={l('Find in preview', '在预览中搜索')}
              aria-expanded={searchOpen}
              onClick={() => setSearchOpen(!searchOpen)}
            >
              <Search size={16} />
            </IconButton>
            <IconButton
              label={l('Copy CFG', '复制 CFG')}
              disabled={!output.count}
              onClick={() => void handleCopy()}
            >
              <CopyIcon copied={copied} />
            </IconButton>
            <Pressable asChild feedback="icon">
              <Link
                to="/preview"
                state={returnContext}
                className="icon-button"
                aria-label={l('Full preview', '完整预览')}
                title={l('Full preview', '完整预览')}
              >
                <Maximize2 size={16} />
              </Link>
            </Pressable>
            <IconButton
              ref={(node) => {
                if (node && moveFocus.current && open) {
                  moveFocus.current = false
                  node.focus({ preventScroll: true })
                }
              }}
              label={l('Collapse CFG preview', '收起 CFG 预览')}
              aria-expanded={open}
              aria-controls={panelId}
              onClick={close}
            >
              <ChevronUp size={16} className="motion-rotate cfg-dock-chevron" aria-hidden="true" />
            </IconButton>
          </>
        }
      />
    )
  },
  (prev, next) => !prev.open && !next.open && prev.category === next.category,
)
