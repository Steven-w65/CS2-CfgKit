import { duplicateCount } from '../core/records'
import { Pressable } from '../components/Pressable'
import { useMemo, useState } from 'react'
import { ChevronRight, Search, TriangleAlert } from 'lucide-react'
import { useLanguage } from '../app/language'
import { ChoiceSelect } from '../components/ChoiceSelect'
import { diagnostic } from '../app/diagnostics'
import { Button } from '../components/ui'
import type { RecordStatus, SourceRecord, Workspace } from '../domain'
import './output.css'

const statuses: Record<RecordStatus, [string, string]> = {
  converted: ['Converted', '已转换'],
  preserved: ['Preserved', '已保留'],
  excluded: ['Excluded', '已排除'],
  unsupported: ['Unsupported', '不支持'],
  deprecated: ['Deprecated', '已废弃'],
  restricted: ['Restricted', '受限制'],
  conflict: ['Conflict', '冲突'],
  unknown: ['Unknown', '未知'],
  private: ['Private', '隐私过滤'],
}
const warningStatuses = new Set<RecordStatus>([
  'conflict',
  'unknown',
  'unsupported',
  'restricted',
  'deprecated',
])

export function Report({
  records,
  workspace,
  count,
  bindings,
  unbinds,
  exportDetails,
  resolve,
}: {
  records: SourceRecord[]
  workspace: Workspace
  count: number
  bindings: number
  unbinds: number
  exportDetails?: { filename?: string; scope: string; convars: number; userExcluded: number }
  resolve?: (id: string) => void
}) {
  const { l, lang } = useLanguage()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [source, setSource] = useState('all')
  const [limit, setLimit] = useState(80)
  const queryKey = query.trim().toLowerCase()
  const filtered = useMemo(
    () =>
      records.filter(
        (r) =>
          (status === 'all' || r.status === status) &&
          (source === 'all' || r.fileId === source) &&
          (!queryKey ||
            [r.key, r.status === 'private' ? '' : r.value, r.fileName, r.name, r.reason]
              .join(' ')
              .toLowerCase()
              .includes(queryKey)),
      ),
    [records, queryKey, status, source],
  )
  const { recognized, converted, duplicates } = useMemo(() => {
    let recognized = 0,
      converted = 0
    for (const row of workspace.records) {
      if (row.name && !['unknown', 'unsupported', 'private'].includes(row.status)) recognized++
      if (row.status === 'converted') converted++
    }
    return { recognized, converted, duplicates: duplicateCount(workspace.records) }
  }, [workspace.records])
  const counts = useMemo(() => {
    const totals = new Map<RecordStatus, number>()
    for (const row of records) totals.set(row.status, (totals.get(row.status) ?? 0) + 1)
    return totals
  }, [records])
  const imported = workspace.origin === 'import'
  const warnings = [...warningStatuses].reduce((sum, status) => sum + (counts.get(status) ?? 0), 0)
  const outcome = [
    ...(exportDetails
      ? [
          [l('File name', '文件名称'), exportDetails.filename ?? l('Invalid file name', '文件名无效')],
          [
            l('Source', '来源'),
            imported ? l('Imported configuration', '导入配置') : l('Local presets', '本地预设'),
          ],
          [l('Scope', '配置范围'), exportDetails.scope],
        ]
      : []),
    [l('CFG instructions', 'CFG 指令'), count],
    [l('Key bindings', '键位绑定'), bindings],
    ...(unbinds ? [[l('Explicit unbinds', '主动解绑'), unbinds]] : []),
    ...(exportDetails?.convars ? [[l('ConVars', 'ConVar 参数'), exportDetails.convars]] : []),
    ...(exportDetails?.userExcluded
      ? [[l('User exclusions', '用户排除'), exportDetails.userExcluded]]
      : []),
    ...(warnings ? [[l('Items to check', '需检查的记录'), warnings]] : []),
  ]
  const summaries = [
    ...(imported
      ? [
          [l('Files', '文件'), workspace.files.length],
          [l('Source entries', '原始记录'), workspace.records.length],
          [l('Recognized', '已识别'), recognized],
          [l('Converted', '已转换'), converted],
          [l('Duplicates', '重复'), duplicates],
        ]
      : []),
    ...(
      ['conflict', 'excluded', 'unsupported', 'restricted', 'deprecated', 'unknown', 'private'] as const
    ).map((key) => [l(...statuses[key]), counts.get(key) ?? 0]),
  ].filter(([, value]) => Number(value) > 0)
  return (
    <div className="report-body">
      <p className="subtle record-notice">
        {imported
          ? l(
              'Review the imported records, their source, and how each was handled.',
              '查看导入的记录、来源及处理结果。',
            )
          : l(
              'This workspace started with local presets. No files were converted.',
              '此工作区从本地预设创建，没有转换文件。',
            )}
      </p>
      <dl className="cfg-report-overview">
        {outcome.map(([key, value]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {!!summaries.length && (
        <details className="cfg-report-breakdown motion-details">
          <Pressable asChild feedback="subtle">
            <summary>
              <ChevronRight size={14} className="motion-chevron" aria-hidden="true" />
              {l('Record breakdown', '记录明细')}
            </summary>
          </Pressable>
          <dl className="report-stats">
            {summaries.map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      {workspace.files
        .filter((file) => file.error)
        .map((file) => (
          <p className="feedback error-text" key={file.id}>
            <TriangleAlert size={15} />
            {file.name} · {diagnostic(file.error ?? '', lang)}
          </p>
        ))}
      {!!records.length && (
        <>
          <div className="filters">
            <label className="search-field">
              <Search size={15} />
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setLimit(80)
                }}
                placeholder={l('Search source records…', '搜索原始记录…')}
                aria-label={l('Search source records', '搜索原始记录')}
              />
            </label>
            <ChoiceSelect
              value={status}
              onChange={(value) => {
                setStatus(value)
                setLimit(80)
              }}
              aria-label={l('Filter report by status', '按状态筛选报告')}
              fitMenu
              options={[
                { value: 'all', label: l('All statuses', '所有状态') },
                ...Object.entries(statuses).map(([value, words]) => ({ value, label: l(...words) })),
              ]}
            />
            {imported && (
              <ChoiceSelect
                value={source}
                onChange={(value) => {
                  setSource(value)
                  setLimit(80)
                }}
                aria-label={l('Filter report by source', '按来源筛选报告')}
                fitMenu
                options={[
                  { value: 'all', label: l('All sources', '所有来源') },
                  ...workspace.files.map((file) => ({ value: file.id, label: file.name })),
                ]}
              />
            )}
          </div>
          {filtered.length ? (
            <div className="report-scroll">
              <table className="report-table">
                <thead>
                  <tr>
                    <th>{l('Source entry', '原始参数')}</th>
                    <th>{l('Raw value', '原始值')}</th>
                    <th>{l('Source', '来源')}</th>
                    <th>{l('Conversion', '转换结果')}</th>
                    <th>{l('Status', '状态')}</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(0, limit).map((row) => (
                    <tr key={row.id}>
                      <td>
                        <code>{row.key}</code>
                      </td>
                      <td>
                        <code>{row.status === 'private' ? l('Redacted', '已脱敏') : row.value}</code>
                      </td>
                      <td title={row.fileName}>
                        {row.fileId ? `${row.fileName}:${row.line}` : l('Workspace', '工作区')}
                      </td>
                      <td>
                        <code>
                          {row.status === 'private' || row.normalized === undefined
                            ? '—'
                            : row.name
                              ? `${row.name} ${row.normalized}`
                              : row.normalized}
                        </code>
                        {row.reason && <small>{diagnostic(row.reason, lang)}</small>}
                      </td>
                      <td>
                        <span className={row.status === 'conflict' ? 'warning-text' : undefined}>
                          {l(...statuses[row.status])}
                        </span>
                        {resolve &&
                          row.name &&
                          row.normalized !== undefined &&
                          row.status === 'conflict' && (
                            <Button variant="ghost" onClick={() => resolve(row.id)}>
                              {l('Use value', '采用此值')}
                            </Button>
                          )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="feedback subtle">{l('No matching records.', '没有匹配的记录。')}</p>
          )}
          {filtered.length > limit && (
            <Button className="load-more" onClick={() => setLimit(limit + 80)}>
              {l('Show more', '显示更多')} · {limit}/{filtered.length}
            </Button>
          )}
        </>
      )}
    </div>
  )
}
