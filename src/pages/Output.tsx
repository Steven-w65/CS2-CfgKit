import { MotionDisclosure } from '../components/MotionDisclosure'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Download,
  FileCode2,
  FileJson,
  Minus,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react'
import { Dialog } from 'radix-ui'
import { Link } from 'react-router-dom'
import { useLanguage } from '../app/language'
import { categoryInfo } from '../app/categories'
import { countChanges, flushDraft, useApp } from '../app/store'
import {
  DialogActions,
  Button,
  CheckLabel,
  IconButton,
  Modal,
  PageHeader,
  ignoreDialogTriggerPointerDown,
} from '../components/ui'
import { Pressable, PressPart } from '../components/Pressable'
import { SelectionRail } from '../components/SelectionRail'
import { CopyIcon, StateIcon } from '../components/StateIcon'
import { matchesExportParameter, resolveRecord } from '../core'
import { parameters } from '../data/catalog'
import { categories, type ExportOptions, type Mode, type Workspace } from '../domain'
import { Report } from './Report'
import { deferredView } from '../app/deferredView'

import { useCopyFeedback, useOutputActions } from './outputActions'
import {
  loadCommand,
  normalizedFilename,
  ReturnLink,
  useOutputScroll,
  useReturnContext,
} from './outputNavigation'
import { useOutputPreference } from './useOutputPreference'
import { useOutput, type Output } from './useOutput'
import { redactRecord } from '../core/privacy'
import './output.css'
const CodeViewer = deferredView(() => import('./CodeViewer').then((m) => m.CodeViewer))
function reportTitle(origin: Workspace['origin']): [string, string] {
  return origin === 'import'
    ? ['Conversion and export report', '转换与导出报告']
    : ['Configuration export report', '配置导出报告']
}

const scopeLabels: Record<Mode, [string, string]> = {
  full: ['Complete', '完整配置'],
  core: ['Core', '核心配置'],
  custom: ['Custom', '自定义'],
}

export function Preview({ workspace, editorLink }: { workspace: Workspace; editorLink: string }) {
  const output = useOutput(workspace)
  const { l } = useLanguage()
  const { copy } = useOutputActions()
  const { copied, handleCopy } = useCopyFeedback(() => copy(output.text))
  const { filename, mode } = useApp((state) => state.options)
  const returnContext = useReturnContext(l('Back to preview', '返回预览'))
  useOutputScroll()
  return (
    <main className="page-wide preview-page cfg-full-preview">
      <ReturnLink fallback={editorLink} />
      <PageHeader
        title={l('CFG source', 'CFG 源码')}
        actions={
          <>
            <Button disabled={!output.count} onClick={() => void handleCopy()}>
              <CopyIcon copied={copied} /> {l('Copy', '复制')}
            </Button>
            <Button asChild variant="default">
              <Link to="/export" state={returnContext}>
                <Download size={16} /> {l('Export', '导出')}
              </Link>
            </Button>
          </>
        }
      />
      <CodeViewer
        text={output.text}
        bindingLines={output.lineMap.bindings}
        searchEnabled
        toolbar={
          <div className="cfg-toolbar-title">
            <FileCode2 size={17} />
            <strong>{normalizedFilename(filename) ?? l('Invalid file name', '文件名无效')}</strong>
            <span className="subtle">
              {l(...scopeLabels[mode])} · {output.count} {l('commands', '条指令')} · UTF-8
            </span>
          </div>
        }
      />
    </main>
  )
}

function ExportSelection({ workspace }: { workspace: Workspace }) {
  const { l, label } = useLanguage()
  const options = useApp((state) => state.options)
  const setOptions = useApp((state) => state.setOptions)
  const [query, setQuery] = useState('')
  const visible = parameters.filter(
    (parameter) =>
      Object.hasOwn(workspace.values, parameter.name) ||
      (options.includeDefaults && parameter.defaultValue !== undefined),
  )
  const secondary = [
    ['keys', label(categoryInfo.keys.label)],
    ['commands', l('Custom commands', '自定义指令')],
  ]
  const all = [...visible.map(({ name }) => name), ...secondary.map(([id]) => id)]
  const choices = new Set(options.selected)
  const selected = new Set([
    ...parameters
      .filter((parameter) => matchesExportParameter(parameter, choices))
      .map(({ name }) => name),
    ...secondary.map(([id]) => id).filter((id) => choices.has(id)),
  ])
  const excluded = new Set(options.exclude)
  const term = query.trim().toLowerCase()
  const matches = (parts: string[]) => parts.join(' ').toLowerCase().includes(term)
  const filtered = visible.filter((parameter) =>
    matches([
      parameter.name,
      parameter.label.en,
      parameter.label.zh,
      label(categoryInfo[parameter.category].label),
      parameter.group ? label(parameter.group) : '',
    ]),
  )
  const filteredSecondary = secondary.filter((entry) => matches(entry))

  function check(names: string[], title: string, excludedFromExport = false) {
    const picked = names.filter((name) => selected.has(name)).length
    const partial = picked > 0 && picked < names.length
    return (
      <label className="check-label">
        <input
          type="checkbox"
          checked={picked === names.length}
          ref={(element) => {
            if (element) element.indeterminate = partial
          }}
          onChange={(event) =>
            setOptions({
              selected: event.currentTarget.checked
                ? [...new Set([...selected, ...names])]
                : [...selected].filter((name) => !names.includes(name)),
            })
          }
        />
        <span className="check-indicator" aria-hidden="true">
          <StateIcon
            value={partial ? 'partial' : 'all'}
            icons={{ partial: <Minus size={12} />, all: <Check size={12} /> }}
          />
        </span>
        <span>{title}</span>
        {excludedFromExport && <small>{l('Excluded', '已排除')}</small>}
      </label>
    )
  }

  return (
    <div className="custom-selection cfg-export-selection">
      <div className="list-heading">
        <label className="search-field">
          <Search size={15} />
          <input
            type="search"
            aria-label={l('Search export settings', '搜索导出设置')}
            placeholder={l('Find a setting', '查找设置')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <span>
          {all.filter((name) => selected.has(name)).length} {l('selected', '项已选')}
        </span>
        <div className="row-gap">
          <Button variant="ghost" onClick={() => setOptions({ selected: all })}>
            {l('Select all', '全选')}
          </Button>
          <Button variant="ghost" onClick={() => setOptions({ selected: [] })}>
            {l('Clear', '清空')}
          </Button>
        </div>
      </div>
      <div className="selection-scroll">
        {!filtered.length && !filteredSecondary.length && (
          <p className="cfg-selection-empty subtle">{l('No matching settings.', '没有匹配的设置。')}</p>
        )}
        {categories.map((category) => {
          const members = filtered.filter((parameter) => parameter.category === category)
          if (!members.length) return null
          const groups = new Map<string, typeof members>()
          for (const row of members) {
            const key = row.group ? label(row.group) : ''
            groups.set(key, [...(groups.get(key) ?? []), row])
          }
          return (
            <details
              className="cfg-selection-category motion-details"
              data-motion-instant={term ? '' : undefined}
              key={category}
              open={term ? true : undefined}
            >
              <Pressable asChild feedback="subtle" split>
                <summary>
                  <PressPart>
                    <ChevronRight size={14} className="motion-chevron" aria-hidden="true" />
                  </PressPart>
                  <PressPart>{label(categoryInfo[category].label)}</PressPart>
                  <PressPart className="press-end">
                    <small>
                      {members.filter(({ name }) => selected.has(name)).length}/{members.length}
                    </small>
                  </PressPart>
                </summary>
              </Pressable>
              {check(
                members.map(({ name }) => name),
                term
                  ? l('Matching settings in category', '分类中符合条件的设置')
                  : l('Entire category', '整个分类'),
              )}
              {[...groups].map(([key, rows]) => (
                <div key={key} className="selection-group">
                  {key &&
                    check(
                      rows.map(({ name }) => name),
                      key,
                    )}
                  {rows.map((row) => (
                    <div key={row.name} className="selection-item">
                      {check([row.name], label(row.label), matchesExportParameter(row, excluded))}
                    </div>
                  ))}
                </div>
              ))}
            </details>
          )
        })}
        {filteredSecondary.map(([id, title]) => (
          <div className="selection-special" key={id}>
            {check([id], title, excluded.has(id))}
          </div>
        ))}
      </div>
    </div>
  )
}

function ExportPanel({
  output,
  changes,
  filename,
  mode,
  report,
  downloaded,
  onCopy,
  onDownload,
  onCopyLoad,
}: {
  output: Output
  changes: number
  filename?: string
  mode: Mode
  report: ReactNode
  downloaded?: string
  onCopy: () => Promise<boolean>
  onDownload: () => void
  onCopyLoad: (filename: string) => void
}) {
  const { l } = useLanguage()
  const confirmation = useRef<HTMLDivElement>(null)
  const { copied, handleCopy } = useCopyFeedback(onCopy)
  const returnContext = useReturnContext(l('Back to export', '返回导出'))
  const stats = [
    [l('Scope', '配置范围'), l(...scopeLabels[mode])],
    [l('CFG instructions', 'CFG 指令'), output.count],
    [l('Key bindings', '键位绑定'), output.bindings],
    [l('Workspace changes', '工作区修改'), changes],
  ]

  useLayoutEffect(() => {
    const panel = confirmation.current
    if (!panel) return
    const nav = panel.closest('.app-shell')?.querySelector<HTMLElement>('.topbar')
    function measure() {
      if (!panel) return
      const position = nav ? getComputedStyle(nav).position : ''
      const inset = position === 'sticky' || position === 'fixed' ? (nav?.offsetHeight ?? 0) : 0
      const top = inset + 24
      panel.style.setProperty('--cfg-export-sticky-top', `${top}px`)
      panel.toggleAttribute('data-sticky', panel.offsetHeight + top + 24 <= window.innerHeight)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(panel)
    if (nav) observer.observe(nav)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [])

  return (
    <div className="cfg-export-confirmation" ref={confirmation}>
      <aside className="cfg-export-summary" aria-labelledby="cfg-export-summary-title">
        <h2 id="cfg-export-summary-title">{l('Export summary', '导出摘要')}</h2>
        <div className="cfg-summary-file">
          <FileCode2 size={18} aria-hidden="true" />
          <div>
            <code title={filename}>{filename ?? l('Invalid file name', '文件名无效')}</code>
            <span className="subtle">CFG · UTF-8</span>
          </div>
        </div>
        <dl className="cfg-summary-primary">
          {stats.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {report}
        <p className="cfg-export-note subtle">
          <ShieldAlert size={16} aria-hidden="true" />
          {l(
            'Running a CFG can permanently change game settings. Back up your configuration first.',
            '执行 CFG 可能持久修改游戏设置，建议提前备份。',
          )}
        </p>
        <MotionDisclosure open={!output.count}>
          <p className="subtle" id="cfg-no-export">
            {l('Select an exportable setting or binding.', '请选择可导出的参数或键位。')}
          </p>
        </MotionDisclosure>
        <div className="cfg-panel-actions">
          <Button
            variant="default"
            split
            disabled={!filename || !output.count}
            aria-describedby={
              !filename ? 'cfg-filename-error' : !output.count ? 'cfg-no-export' : undefined
            }
            onClick={onDownload}
          >
            <PressPart>
              <Download size={17} />
            </PressPart>
            <PressPart>{l('Download CFG', '下载 CFG')}</PressPart>
          </Button>
          <Button asChild split>
            <Link to="/preview" state={returnContext}>
              <PressPart>
                <FileCode2 size={16} />
              </PressPart>
              <PressPart>{l('Preview', '预览')}</PressPart>
            </Link>
          </Button>
          <Button
            split
            disabled={!output.count}
            aria-describedby={!output.count ? 'cfg-no-export' : undefined}
            onClick={() => void handleCopy()}
          >
            <PressPart>
              <CopyIcon copied={copied} />
            </PressPart>
            <PressPart>{l('Copy CFG', '复制 CFG')}</PressPart>
          </Button>
        </div>
        <MotionDisclosure open={!!downloaded}>
          {downloaded && (
            <div className="cfg-download-feedback">
              <p role="status">
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>
                  {l('Download requested for', '已发起下载')} <code>{downloaded}</code>
                </span>
              </p>
              <Button variant="ghost" onClick={() => onCopyLoad(downloaded)}>
                <Copy size={15} /> {l('Copy loading command', '复制加载命令')}
              </Button>
            </div>
          )}
        </MotionDisclosure>
      </aside>
      <Pressable asChild feedback="subtle">
        <Link className="cfg-load-help" to="/guide#load" state={returnContext}>
          {l('How do I load this CFG?', '如何加载这个 CFG？')} <ChevronRight size={15} />
        </Link>
      </Pressable>
    </div>
  )
}

function BindingStrategy({
  options,
  allowed,
  overwrites,
  setOptions,
  confirm,
}: {
  options: ExportOptions
  allowed: boolean
  overwrites: boolean
  setOptions: (options: Partial<ExportOptions>) => void
  confirm: () => void
}) {
  const { l } = useLanguage()
  const shown =
    (options.mode !== 'custom' || options.selected.includes('keys')) && !options.exclude.includes('keys')
  const strategy = options.keys === 'overwrite' && !overwrites ? 'merge' : options.keys
  const strategies = [
    [
      'merge',
      l('Merge', '合并键位'),
      l(
        'Applies explicit binds and unbinds. Other target bindings are retained.',
        '应用明确绑定和解绑，保留目标端其他键位。',
      ),
    ],
    [
      'changed',
      l('Changes only', '仅修改项'),
      l('Only changes from the initial snapshot are included.', '只包含与初始快照相比发生的修改。'),
    ],
    [
      'overwrite',
      l('Overwrite', '完全覆盖'),
      l(
        'Clears existing bindings before applying the workspace bindings.',
        '先清除所有绑定，再应用工作区键位。',
      ),
    ],
  ] as const
  return (
    <MotionDisclosure open={shown}>
      <section className="export-section">
        <h2>{l('Key binding strategy', '键位导出策略')}</h2>
        <div className="segmented" role="group" aria-label={l('Key binding strategy', '键位导出策略')}>
          <SelectionRail value={strategy} />
          {strategies.map(([value, title]) => (
            <Pressable
              feedback="subtle"
              type="button"
              key={value}
              disabled={value === 'overwrite' && !allowed}
              aria-describedby={
                value === 'overwrite' && !allowed ? 'cfg-overwrite-unavailable' : undefined
              }
              aria-pressed={strategy === value}
              onClick={() => {
                if (value === 'overwrite') {
                  if (!overwrites) confirm()
                } else setOptions({ keys: value, overwriteConfirmed: false })
              }}
            >
              {title}
            </Pressable>
          ))}
        </div>
        <p className="subtle motion-crossfade">
          {strategies.map(([value, , description]) => (
            <span key={value} data-shown={strategy === value} aria-hidden={strategy !== value}>
              {description}
            </span>
          ))}
        </p>
        {!allowed && (
          <p className="subtle" id="cfg-overwrite-unavailable">
            {l('Overwrite requires a complete key set.', '完全覆盖需要完整的键位集。')}
          </p>
        )}
        <MotionDisclosure open={overwrites}>
          <p className="cfg-overwrite-warning warning-text">
            <ShieldAlert size={16} aria-hidden="true" />
            {l('This CFG clears all target bindings.', '此 CFG 会清除目标端的所有键位。')}
          </p>
        </MotionDisclosure>
      </section>
    </MotionDisclosure>
  )
}

function ExportReport({
  filename,
  mode,
  output,
  workspace,
}: {
  filename?: string
  mode: Mode
  output: Output
  workspace: Workspace
}) {
  const { l } = useLanguage()
  const [open, setOpen] = useState(false)
  const update = useApp((state) => state.update)
  const { download } = useOutputActions()
  const reportTrigger = useRef<HTMLButtonElement>(null)
  const reportClose = useRef<HTMLButtonElement>(null)
  const wasOpen = useRef(false)
  const title = l(...reportTitle(workspace.origin))
  const sourceFiles = workspace.files.filter((file) => file.original && file.kind !== 'unknown')

  useLayoutEffect(() => {
    if (open) reportClose.current?.focus({ preventScroll: true })
    else if (wasOpen.current) reportTrigger.current?.focus({ preventScroll: true })
    wasOpen.current = open
  }, [open])

  function downloadReport() {
    download(
      'cfgkit-report.json',
      JSON.stringify(
        {
          origin: workspace.origin,
          filename: filename ?? null,
          scope: mode,
          commands: output.count,
          convars: output.convars,
          binds: output.bindings,
          unbinds: output.unbinds,
          userExcluded: output.userExcluded,
          files: workspace.files.map(({ name, kind, error }) => ({ name, kind, error })),
          records: output.report.map(redactRecord),
        },
        null,
        2,
      ),
      'application/json;charset=utf-8',
    )
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button ref={reportTrigger} variant="ghost" className="cfg-report-trigger" split>
          <PressPart>{l('View export report', '查看导出报告')}</PressPart>
          <PressPart>
            <ChevronRight size={16} />
          </PressPart>
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content
          className="modal cfg-export-report"
          aria-describedby={undefined}
          inert={!open}
          onPointerDownOutside={(event) => ignoreDialogTriggerPointerDown(event, reportTrigger.current)}
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          <div className="modal-heading">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close asChild>
              <IconButton ref={reportClose} label={l('Close report', '关闭报告')}>
                <X size={17} />
              </IconButton>
            </Dialog.Close>
          </div>
          <div className="cfg-report-content" data-menu-boundary>
            <Report
              records={output.report}
              workspace={workspace}
              count={output.count}
              bindings={output.bindings}
              unbinds={output.unbinds}
              exportDetails={{
                filename,
                scope: l(...scopeLabels[mode]),
                convars: output.convars,
                userExcluded: output.userExcluded,
              }}
              resolve={(id) => update((old) => resolveRecord(old, id))}
            />
            {sourceFiles.length > 0 && (
              <details className="cfg-source-backups motion-details">
                <Pressable asChild feedback="subtle">
                  <summary>
                    <ChevronRight size={14} className="motion-chevron" aria-hidden="true" />
                    {l('Original file backups', '原始文件备份')}
                  </summary>
                </Pressable>
                <p className="subtle">
                  {l(
                    'Original files can contain account or hardware identifiers. Keep them private.',
                    '原始文件可能包含账号或硬件标识，请妥善保管。',
                  )}
                </p>
                {sourceFiles.map((file) => (
                  <div className="backup-row" key={file.id}>
                    <span>{file.name}</span>
                    <IconButton
                      label={l('Download', '下载') + ' ' + file.name}
                      onClick={() => download(file.name, file.original ?? file.text)}
                    >
                      <Download size={16} />
                    </IconButton>
                  </div>
                ))}
              </details>
            )}
          </div>
          <div className="dialog-actions">
            <Button onClick={downloadReport}>
              <FileJson size={16} /> {l('Download report', '下载报告')}
            </Button>
            <Dialog.Close asChild>
              <Button>{l('Close', '关闭')}</Button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export function ExportPage({ workspace, editorLink }: { workspace: Workspace; editorLink: string }) {
  const output = useOutput(workspace)
  const { l } = useLanguage()
  const options = useApp((state) => state.options)
  const setOptions = useApp((state) => state.setOptions)
  const { copy, download } = useOutputActions()
  const [confirm, setConfirm] = useState(false)
  const [downloaded, setDownloaded] = useState<string>()
  const [advancedOpen, setAdvancedOpen] = useOutputPreference('export-advanced-open', false)
  useOutputScroll()
  const safeName = normalizedFilename(options.filename)

  return (
    <main className="page-wide export-page cfg-export-page">
      <ReturnLink fallback={editorLink} />
      <PageHeader
        title={l('Export configuration', '导出配置')}
        description={l(
          'Choose which settings to write to your CFG.',
          '选择需要写入 CFG 文件的配置内容。',
        )}
      />
      <div className="cfg-export-grid">
        <div className="cfg-export-settings">
          <fieldset className="export-section cfg-export-scope">
            <legend>{l('Configuration scope', '配置范围')}</legend>
            <div className="cfg-export-modes">
              {(
                [
                  ['full', l('All supported portable settings.', '全部受支持的可移植配置。')],
                  [
                    'core',
                    l('Common settings for aim, movement and play.', '灵敏度、准星和键位等常用设置。'),
                  ],
                  ['custom', l('Choose categories or individual settings.', '自行选择分类和参数。')],
                ] as const
              ).map(([value, description]) => (
                <label key={value}>
                  <span className="cfg-scope-radio">
                    <input
                      type="radio"
                      name="cfg-export-mode"
                      value={value}
                      checked={options.mode === value}
                      onChange={() => {
                        setOptions({ mode: value })
                      }}
                    />
                    <span className="cfg-scope-indicator" aria-hidden="true" />
                  </span>
                  <span>
                    <strong>{l(...scopeLabels[value])}</strong>
                    <span className="subtle">{description}</span>
                  </span>
                </label>
              ))}
            </div>
            <MotionDisclosure open={options.mode === 'custom'}>
              <ExportSelection workspace={workspace} />
            </MotionDisclosure>
          </fieldset>
          <BindingStrategy
            options={options}
            setOptions={setOptions}
            allowed={output.overwriteAllowed}
            overwrites={output.overwrite}
            confirm={() => setConfirm(true)}
          />
          <section className="export-section">
            <label className="section-label" htmlFor="cfg-filename">
              {l('File name', '文件名称')}
            </label>
            <div className="filename-control cfg-filename-control">
              <input
                id="cfg-filename"
                value={options.filename.replace(/(?:\.cfg)+$/i, '')}
                onChange={(event) => setOptions({ filename: event.target.value })}
                onBlur={() => {
                  if (safeName && safeName !== options.filename) setOptions({ filename: safeName })
                  flushDraft()
                }}
                aria-invalid={!safeName}
                aria-describedby={!safeName ? 'cfg-filename-error' : undefined}
              />
              <span aria-hidden="true">.cfg</span>
            </div>
            <MotionDisclosure open={!safeName}>
              <p className="error-text" role="alert" id="cfg-filename-error">
                {l(
                  'Enter a valid file name without paths or reserved characters.',
                  '请输入不含路径或保留字符的有效文件名。',
                )}
              </p>
            </MotionDisclosure>
          </section>
          <details
            className="export-section cfg-export-advanced motion-details"
            open={advancedOpen}
            onToggle={(event) => setAdvancedOpen(event.currentTarget.open)}
          >
            <Pressable asChild feedback="subtle">
              <summary>
                <ChevronRight size={16} className="motion-chevron" aria-hidden="true" />
                {l('Advanced export options', '高级导出选项')}
              </summary>
            </Pressable>
            {workspace.origin === 'import' && (
              <CheckLabel
                label={l('Include local presets for missing parameters', '为缺失参数包含预设值')}
                checked={options.includeDefaults}
                onChange={(includeDefaults) => setOptions({ includeDefaults })}
              />
            )}
            <MotionDisclosure
              open={
                workspace.origin === 'import' &&
                options.keys === 'merge' &&
                !options.exclude.includes('keys') &&
                (options.mode !== 'custom' || options.selected.includes('keys'))
              }
            >
              <CheckLabel
                label={l(
                  'Fill missing keys with local presets (may replace existing game bindings)',
                  '用预设绑定补全缺失键位（可能覆盖游戏内现有键位）',
                )}
                checked={!!options.includeDefaultBindings}
                onChange={(includeDefaultBindings) => setOptions({ includeDefaultBindings })}
              />
            </MotionDisclosure>
            <CheckLabel
              label={l('Add a console confirmation message', '加入控制台确认消息')}
              checked={options.echo}
              onChange={(echo) => setOptions({ echo })}
            />
            <CheckLabel
              label={l(
                'Run host_writeconfig after applying the CFG',
                '应用 CFG 后运行 host_writeconfig',
              )}
              checked={options.writeConfig}
              onChange={(writeConfig) => setOptions({ writeConfig })}
            />
            <p className="subtle">
              {l(
                'CS2 can persist settings applied with exec even when host_writeconfig is off.',
                '即使关闭 host_writeconfig，CS2 也可能保存通过 exec 应用的设置。',
              )}
            </p>
          </details>
        </div>
        <ExportPanel
          output={output}
          changes={countChanges(workspace)}
          filename={safeName}
          mode={options.mode}
          report={
            <ExportReport
              filename={safeName}
              mode={options.mode}
              output={output}
              workspace={workspace}
            />
          }
          downloaded={downloaded}
          onCopy={() => copy(output.text)}
          onDownload={() => {
            if (safeName && output.count && download(safeName, output.text, undefined, true)) {
              setDownloaded(safeName)
            }
          }}
          onCopyLoad={(filename) => void copy(loadCommand(filename), false)}
        />
      </div>
      <Modal
        title={l('Overwrite existing key bindings?', '覆盖现有键位？')}
        description={l(
          'Running this CFG will remove all bindings on the target before applying the current key set.',
          '运行此 CFG 会先清除目标端所有键位，再应用当前键位集。',
        )}
        open={confirm}
        onOpenChange={setConfirm}
      >
        <DialogActions onDismiss={() => setConfirm(false)}>
          <Button
            variant="danger"
            disabled={!output.overwriteAllowed}
            onClick={() => {
              setOptions({ keys: 'overwrite', overwriteConfirmed: true })
              setConfirm(false)
            }}
          >
            {l('Confirm overwrite', '确认覆盖')}
          </Button>
        </DialogActions>
      </Modal>
    </main>
  )
}
