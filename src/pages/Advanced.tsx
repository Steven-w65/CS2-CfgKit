import { lazy, Suspense, useState } from 'react'
import { Tabs } from 'radix-ui'
import { useLanguage } from '../app/language'
import { useApp } from '../app/store'
import { SelectionRail } from '../components/SelectionRail'
import { Pressable } from '../components/Pressable'
import { resolveRecord } from '../core/workspace'
import { hasConsoleSymbol } from '../data/consoleSource'
import type { Workspace } from '../domain'
import { useOutput } from './useOutput'
import { Commands } from './Commands'
import './advanced.css'
const Database = lazy(() => import('./Database'))
const Report = lazy(() => import('./Report').then((m) => ({ default: m.Report })))
export function Advanced({ workspace, focus }: { workspace: Workspace; focus: string | null }) {
  const { l } = useLanguage()
  const output = useOutput(workspace)
  const update = useApp((s) => s.update)
  const [view, setView] = useState(() => (focus && hasConsoleSymbol(focus) ? 'database' : 'commands'))
  const [visited, setVisited] = useState(() => new Set([view]))
  const [draft, setDraft] = useState<{ name: string; key: number }>()
  function show(value: string) {
    setView(value)
    if (!visited.has(value)) setVisited(new Set([...visited, value]))
  }
  return (
    <Tabs.Root value={view} onValueChange={show}>
      <Tabs.List className="advanced-tabs segmented" aria-label={l('Advanced views', '高级配置视图')}>
        <SelectionRail value={view} />
        <Pressable asChild feedback="subtle">
          <Tabs.Trigger value="commands">{l('Custom commands', '自定义指令')}</Tabs.Trigger>
        </Pressable>
        <Pressable asChild feedback="subtle">
          <Tabs.Trigger value="database">{l('Parameter database', '参数数据库')}</Tabs.Trigger>
        </Pressable>
        <Pressable asChild feedback="subtle">
          <Tabs.Trigger value="records">{l('Conversion records', '转换记录')}</Tabs.Trigger>
        </Pressable>
      </Tabs.List>
      <Tabs.Content
        className="advanced-tab-panel"
        value="commands"
        forceMount={visited.has('commands') || undefined}
        hidden={view !== 'commands'}
      >
        <Commands focus={focus} key={draft?.key} workspace={workspace} draft={draft?.name} />
      </Tabs.Content>
      <Tabs.Content
        className="advanced-tab-panel"
        value="database"
        forceMount={visited.has('database') || undefined}
        hidden={view !== 'database'}
      >
        <Suspense fallback={null}>
          <Database
            active={view === 'database'}
            focus={focus}
            workspace={workspace}
            output={output}
            editCommand={(name) => {
              setDraft((old) => ({ name, key: (old?.key ?? 0) + 1 }))
              show('commands')
            }}
          />
        </Suspense>
      </Tabs.Content>
      <Tabs.Content
        className="advanced-tab-panel"
        value="records"
        forceMount={visited.has('records') || undefined}
        hidden={view !== 'records'}
      >
        <Suspense fallback={null}>
          <Report
            records={output.report}
            workspace={workspace}
            count={output.count}
            bindings={output.bindings}
            unbinds={output.unbinds}
            resolve={(id) => update((old) => resolveRecord(old, id))}
          />
        </Suspense>
      </Tabs.Content>
    </Tabs.Root>
  )
}
