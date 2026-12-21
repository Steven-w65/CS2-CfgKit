import { MotionDisclosure } from '../components/MotionDisclosure'
import { motionTiming } from '../app/motion'
import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, Search, SlidersHorizontal } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../app/language'
import { DataLicenseLink } from '../components/DataLicenseLink'
import { ChoiceSelect } from '../components/ChoiceSelect'
import { CopyIcon } from '../components/StateIcon'
import { Button, FilterCount, Modal } from '../components/ui'
import { Pressable } from '../components/Pressable'
import { inspectCommand, isPrivate, normalizeValue } from '../core/policy'
import { quote } from '../core'
import { databaseRows, registeredConVar, type CatalogRow } from '../data/consoleRows'
import { fetchConsoleSnapshot } from '../data/consoleSnapshot'
import type { ConsoleSnapshot } from '../data/consoleTypes'
import type { Workspace } from '../domain'
import type { Output } from './useOutput'
import { useOutputActions } from './outputActions'
import './advanced.css'

const pageSize = 35
function DatabaseDetails({
  row,
  snapshot,
  workspace,
  output,
  open,
  close,
  editCommand,
}: {
  row: CatalogRow
  snapshot: ConsoleSnapshot
  workspace: Workspace
  output: Output
  open: boolean
  close: () => void
  editCommand: (name: string) => void
}) {
  const { l, label } = useLanguage()
  const { copy } = useOutputActions()
  const [copied, setCopied] = useState<{ kind: 'name' | 'command' }>()
  useEffect(() => {
    if (!copied) return
    const timeout = window.setTimeout(() => setCopied(undefined), 1400)
    return () => clearTimeout(timeout)
  }, [copied])

  async function copyDetail(kind: 'name' | 'command', text: string) {
    if (await copy(text, false)) setCopied({ kind })
  }
  const definition = row.definition
  const convar = registeredConVar(row)
  const current = isPrivate(row.key) ? undefined : workspace.values[row.key]
  const preset = definition?.defaultValue
  const candidate = current ?? preset ?? convar?.default
  const value = definition && candidate !== undefined ? normalizeValue(definition, candidate) : candidate
  const consoleCommand =
    row.kind === 'command' ? row.name : value == null ? undefined : row.name + ' ' + quote(value)
  const canCopyCommand = !isPrivate(row.key) && consoleCommand && !inspectCommand(consoleCommand)
  const source = `https://github.com/${snapshot.source.repository}/blob/${snapshot.source.commit}/docs/generated/data/${row.kind === 'convar' ? 'convars' : 'commands'}.json`
  const included =
    output.emittedCommands.has(row.key) ||
    (row.kind === 'convar' && Object.hasOwn(output.lineMap.parameters, row.key))
  const missing = l('Unavailable', '未提供')
  const empty = l('Empty string', '空字符串')
  return (
    <Modal
      title={row.name}
      open={open}
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <dl className="database-detail-fields">
        <dt>{l('Entry type', '条目类型')}</dt>
        <dd>{row.kind === 'convar' ? 'ConVar' : 'Command'}</dd>
        <dt>{l('Engine default', '引擎注册默认值')}</dt>
        <dd>{convar ? <code>{convar.default === '' ? empty : convar.default}</code> : missing}</dd>
        <dt>{l('Editor preset', '编辑器预设')}</dt>
        <dd>{preset === undefined ? missing : <code>{preset === '' ? empty : preset}</code>}</dd>
        <dt>{l('Workspace value', '当前工作区值')}</dt>
        <dd>{current === undefined ? missing : <code>{current === '' ? empty : current}</code>}</dd>
        <dt>{l('Parameter type', '参数类型')}</dt>
        <dd>{convar?.value_type ?? definition?.type ?? missing}</dd>
        <dt>{l('Minimum', '最小值')}</dt>
        <dd>{convar?.min ?? missing}</dd>
        <dt>{l('Maximum', '最大值')}</dt>
        <dd>{convar?.max ?? missing}</dd>
        <dt>{l('Flags', '标志')}</dt>
        <dd>{row.flags.join(', ') || l('None', '无')}</dd>
        <dt>{l('Original description', '原始说明')}</dt>
        <dd lang={row.raw.help ? 'en' : undefined}>{row.raw.help || missing}</dd>
        <dt>{l('Localized description', '本地化说明')}</dt>
        <dd>{definition ? label(definition.description ?? definition.label) : missing}</dd>
        <dt>{l('Source', '来源')}</dt>
        <dd>
          <a className="data-source-link" href={source} target="_blank" rel="noreferrer">
            {snapshot.source.repository}
          </a>
        </dd>
        <dt>{l('Pinned commit', '固定提交')}</dt>
        <dd>
          <code>{snapshot.source.commit}</code>
        </dd>
        <dt>{l('Current CFG', '当前 CFG')}</dt>
        <dd>
          {included
            ? l('Included in export', '已纳入导出')
            : l('Excluded from current export', '未纳入当前导出')}
        </dd>
      </dl>
      <div className="dialog-actions database-detail-actions">
        <Button onClick={() => void copyDetail('name', row.name)}>
          <CopyIcon copied={copied?.kind === 'name'} size={15} />
          {l('Copy console name', '复制指令名称')}
        </Button>
        {canCopyCommand && (
          <Button onClick={() => void copyDetail('command', consoleCommand)}>
            <CopyIcon copied={copied?.kind === 'command'} size={15} />
            {l('Copy console command', '复制控制台指令')}
          </Button>
        )}
        {definition && (
          <Button asChild variant="outline">
            <Link to={`/editor/${definition.category}?focus=${encodeURIComponent(row.key)}`}>
              {l('Open in editor', '在编辑器中打开')} <ArrowUpRight size={14} />
            </Link>
          </Button>
        )}
        {!isPrivate(row.key) && (
          <Button variant="default" onClick={() => editCommand(row.name)}>
            {l('Use in custom commands', '用于自定义指令')}
          </Button>
        )}
      </div>
    </Modal>
  )
}

export default function Database({
  focus,
  active,
  workspace,
  output,
  editCommand,
}: {
  focus: string | null
  active: boolean
  workspace: Workspace
  output: Output
  editCommand: (name: string) => void
}) {
  const { l, label, lang } = useLanguage()
  const [snapshot, setSnapshot] = useState<ConsoleSnapshot>()
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [detail, setDetail] = useState<{ row: CatalogRow; open: boolean; key: number }>()
  const [filter, setFilter] = useState({
    kind: '',
    flag: '',
    query: focus ?? '',
  })
  const [page, setPage] = useState(0)
  useEffect(() => {
    let current = true
    void fetchConsoleSnapshot().then(
      (data) => {
        if (current) setSnapshot(data)
      },
      () => {
        if (current) setError(true)
      },
    )
    return () => {
      current = false
    }
  }, [attempt])
  function change(key: keyof typeof filter, value: string) {
    setFilter((old) => ({ ...old, [key]: value }))
    setPage(0)
  }

  const rows = useMemo(() => (snapshot ? databaseRows(snapshot) : []), [snapshot])
  const flags = useMemo(() => Array.from(new Set(rows.flatMap((row) => row.flags))).sort(), [rows])
  const query = filter.query.toLowerCase().trim()
  const filtered = useMemo(
    () =>
      rows.filter(
        (row) =>
          (!filter.kind || row.kind === filter.kind) &&
          (!filter.flag || row.flags.includes(filter.flag)) &&
          (!query || row.searchText.includes(query)),
      ),
    [rows, filter, query],
  )
  useEffect(() => {
    if (!active || !snapshot || !focus) return
    const target = document.getElementById(`parameter-${focus.toLowerCase()}`)
    target?.scrollIntoView({ block: 'nearest' })
    target?.focus({ preventScroll: true })
    target?.classList.add('search-located')
    const timer = window.setTimeout(
      () => target?.classList.remove('search-located'),
      Number(motionTiming('feedback').duration),
    )
    return () => {
      clearTimeout(timer)
      target?.classList.remove('search-located')
    }
  }, [active, snapshot, focus])

  if (error)
    return (
      <p className="feedback error-text" role="alert">
        {l('Could not open the local console snapshot.', '无法打开本地控制台快照。')}{' '}
        <Button
          onClick={() => {
            setError(false)
            setAttempt((i) => i + 1)
          }}
        >
          {l('Retry', '重试')}
        </Button>
      </p>
    )
  if (!snapshot)
    return (
      <p role="status" className="feedback subtle">
        {l('Loading console catalog…', '正在读取控制台数据库…')}
      </p>
    )
  const format = new Intl.NumberFormat(lang === 'zh' ? 'zh-CN' : 'en-US')
  const snapshotTotal = snapshot.convars.convars.length + snapshot.commands.commands.length
  const activeFilters = Object.entries(filter).filter(([key, value]) => key !== 'query' && value).length
  return (
    <section className="console-database">
      <div className="database-meta">
        <span>
          {format.format(snapshotTotal)} {l('snapshot entries', '条快照记录')}
        </span>
        <span>Steam Build {snapshot.meta.build_id}</span>
        <DataLicenseLink />
      </div>
      <div className="filters database-filters database-search">
        <label className="search-field">
          <Search size={16} />
          <input
            type="search"
            aria-label={l('Search console database', '搜索参数数据库')}
            placeholder={l('Name, label or description…', '名称、标签或说明…')}
            value={filter.query}
            onChange={(e) => change('query', e.target.value)}
          />
        </label>
        <Button
          type="button"
          className="database-filter-toggle"
          aria-expanded={filtersOpen}
          aria-controls="console-database-filters"
          onClick={() => setFiltersOpen((open) => !open)}
        >
          <SlidersHorizontal size={15} /> {l('Filters', '筛选')}
          <FilterCount count={activeFilters} announce />
        </Button>
      </div>
      <MotionDisclosure open={filtersOpen} id="console-database-filters">
        <div className="filters database-filters database-filter-options">
          {(
            [
              [
                'kind',
                l('Entry type', '条目类型'),
                [
                  ['', l('All types', '所有类型')],
                  ['convar', 'ConVar'],
                  ['command', 'Command'],
                ],
              ],
              [
                'flag',
                l('Flags', '标志'),
                [['', l('All flags', '所有标志')], ...flags.map((flag) => [flag, flag] as const)],
              ],
            ] as const
          ).map(([key, name, choices]) => (
            <ChoiceSelect
              key={key}
              aria-label={name}
              value={filter[key]}
              onChange={(value) => change(key, value)}
              fitMenu
              options={choices.map(([value, label]) => ({ value, label }))}
            />
          ))}
          <Button
            variant="ghost"
            onClick={() => {
              setFilter({ ...filter, kind: '', flag: '' })
              setPage(0)
            }}
            disabled={!activeFilters}
          >
            {l('Reset filters', '重置筛选')}
          </Button>
        </div>
      </MotionDisclosure>
      {filtered.length === 0 ? (
        <p className="feedback subtle database-empty" role="status">
          {l('No matching entries.', '没有匹配的条目。')}
        </p>
      ) : (
        <div className="report-scroll">
          <table className="report-table database-table">
            <thead>
              <tr>
                <th scope="col">{l('Console name', '控制台名称')}</th>
                <th scope="col">{l('Type', '类型')}</th>
                <th scope="col">{l('Engine default', '引擎注册默认值')}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(page * pageSize, (page + 1) * pageSize).map((row) => {
                const convar = registeredConVar(row)
                return (
                  <tr
                    key={`${row.kind}:${row.key}`}
                    id={row.definition?.category !== 'advanced' ? `parameter-${row.key}` : undefined}
                    data-detail-selected={detail?.open && detail.row === row ? '' : undefined}
                    tabIndex={-1}
                  >
                    <td>
                      <Pressable
                        type="button"
                        feedback="subtle"
                        className="database-entry"
                        aria-haspopup="dialog"
                        onClick={() =>
                          setDetail((old) => ({ row, open: true, key: (old?.key ?? 0) + 1 }))
                        }
                      >
                        <code>{row.name}</code>
                      </Pressable>
                      {row.definition && <small>{label(row.definition.label)}</small>}
                    </td>
                    <td>{row.kind === 'command' ? 'Command' : 'ConVar'}</td>
                    <td>
                      <code>
                        {convar?.default === ''
                          ? l('Empty string', '空字符串')
                          : (convar?.default ?? '—')}
                      </code>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="database-page">
        <span className="subtle">
          {format.format(filtered.length)} {l('matches', '条匹配记录')}
        </span>
        <div className="row-gap">
          <Button disabled={page === 0} onClick={() => setPage((i) => i - 1)}>
            {l('Previous', '上一页')}
          </Button>
          <Button
            disabled={(page + 1) * pageSize >= filtered.length}
            onClick={() => setPage((i) => i + 1)}
          >
            {l('Next', '下一页')}
          </Button>
        </div>
      </div>
      {detail && (
        <DatabaseDetails
          key={detail.key}
          row={detail.row}
          snapshot={snapshot}
          workspace={workspace}
          output={output}
          open={detail.open && active}
          editCommand={(name) => {
            setDetail({ ...detail, open: false })
            editCommand(name)
          }}
          close={() => setDetail({ ...detail, open: false })}
        />
      )}
    </section>
  )
}
