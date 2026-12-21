import { notify } from '../app/notices'
import { deferredView } from '../app/deferredView'
import { Pressable, PressPart } from '../components/Pressable'
import { memo, useMemo, useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  CircleHelp,
  Check,
  ChevronRight,
  Copy,
  Ellipsis,
  FileCode2,
  FilePlus2,
  Info,
  ListFilter,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  RotateCcw,
  TriangleAlert,
  Upload,
} from 'lucide-react'
import { Link, NavLink, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { categoryInfo } from '../app/categories'
import { useLanguage } from '../app/language'
import { motionTiming, useEffectiveMotion } from '../app/motion'
import { countChanges, flushDraft, useApp } from '../app/store'
import { ActionMenu, MenuCheckbox, MenuDivider, MenuItem } from '../components/ActionMenu'
import type { ChoiceSelect as ChoiceSelectType } from '../components/ChoiceSelect'
import { MotionDisclosure } from '../components/MotionDisclosure'
import { useDialogState } from '../components/useDialogState'
import { SelectionRail } from '../components/SelectionRail'
import {
  DialogActions,
  Button,
  FilterCount,
  IconButton,
  Modal,
  PageHeader,
  Toggle,
} from '../components/ui'
import { categories, type Category, type Parameter, type Workspace } from '../domain'
import { parameters, defaultBindings } from '../data/catalog'
import { consoleBuild, findConsoleConVar } from '../data/consoleCurated'
import { createWorkspace } from '../core/defaults'
import { normalizeValue, quote } from '../core/values'
import { CategoryVisual } from '../features/visuals/CategoryVisual'
import { useShallow } from 'zustand/react/shallow'
import { sourceIndex, isCommandRecord } from '../core/records'
import { appendHistory } from '../core/history'
import { bindingChanged } from '../core/history'
import { numericDisplay } from '../core/filename'
import { CfgPreviewDock } from './CfgPreviewDock'

import { colorChannels, settingSection } from './settingSections'
import { useOutputActions } from './outputActions'

const ChoiceSelect = deferredView<React.ComponentProps<typeof ChoiceSelectType>>(() =>
  import('../components/ChoiceSelect').then((m) => m.ChoiceSelect),
)
const ColorControl = deferredView(() =>
  import('../features/visuals/ColorControl').then((m) => m.ColorControl),
)
const KeyEditor = deferredView(() => import('../features/keys/KeyEditor').then((m) => m.KeyEditor))
const Advanced = deferredView(() => import('./Advanced').then((m) => m.Advanced))
function historyForReset(old: Workspace, next: Workspace['bindings']) {
  const keys = new Set([...Object.keys(old.bindings), ...Object.keys(next)])
  if (![...keys].some((key) => bindingChanged(old.bindings[key], next[key]))) return old.bindingHistory
  return appendHistory(old.bindingHistory ?? { past: [], future: [] }, old.bindings, next)
}
const scrollPositions = new WeakMap<Workspace['initialBindings'], Map<Category, number>>()

const ParamRow = memo(function ParamRow({
  parameter: p,
  value,
  initial,
  source,
}: {
  parameter: Parameter
  value?: string
  initial?: string
  source?: Workspace['records'][number]
}) {
  const { l, label } = useLanguage()
  const { setValue, setOptions } = useApp.getState()
  const technical = useApp((s) => s.preferences.technical)
  const exclude = useApp((s) => s.options.exclude)
  const { copy } = useOutputActions()
  const [menu, setMenu] = useState<boolean>()
  const [draft, setDraft] = useState<string>()
  const [settingBoolean, setSettingBoolean] = useState(false)
  const missing = value === undefined
  const changed = value !== initial
  const numeric = value === undefined ? NaN : Number(value)
  const outOfRange = (p.min !== undefined && numeric < p.min) || (p.max !== undefined && numeric > p.max)
  const fieldId = `field-${p.name}`
  const title = label(p.label)
  const units = p.unit
  const change = (raw: string) => setValue(p.name, raw === '' && p.type !== 'string' ? undefined : raw)
  const excluded = exclude.includes(p.name)
  const consoleValue = value === undefined ? null : normalizeValue(p, value)
  const reference = technical && menu ? findConsoleConVar(p.name) : undefined
  return (
    <div className="param-row" id={`parameter-${p.name}`} tabIndex={-1}>
      <div className="param-label">
        <label htmlFor={fieldId}>
          {title}
          <span
            className="modified-dot"
            aria-hidden="true"
            data-modified={changed}
            title={changed ? l('Modified', '已修改') : undefined}
          />
        </label>
        {p.description && <small>{label(p.description)}</small>}
        {units && <small>{p.zeroLabel && Number(value) === 0 ? label(p.zeroLabel) : units}</small>}
        {technical && <code className="subtle">{p.name}</code>}
        {technical && source && (
          <small title={source.fileName}>
            {source.fileName}:{source.line}
          </small>
        )}
        <MotionDisclosure open={outOfRange}>
          <small className="warning-text">
            <TriangleAlert size={13} />
            {l('Outside the game range. Original value retained.', '数值超出游戏范围，已保留原值。')}
          </small>
        </MotionDisclosure>
        <MotionDisclosure open={excluded}>
          <small>{l('Excluded from export', '已从导出中排除')}</small>
        </MotionDisclosure>
      </div>
      <div className="param-controls">
        {p.type === 'boolean' ? (
          <>
            {missing ? (
              settingBoolean ? (
                <div className="row-gap">
                  <Button
                    onClick={() => {
                      change('1')
                      setSettingBoolean(false)
                    }}
                  >
                    {l('On', '开启')}
                  </Button>
                  <Button
                    onClick={() => {
                      change('0')
                      setSettingBoolean(false)
                    }}
                  >
                    {l('Off', '关闭')}
                  </Button>
                </div>
              ) : (
                <>
                  <span className="subtle">{l('Unset', '未设置')}</span>
                  <IconButton
                    id={fieldId}
                    label={`${l('Set value for', '设置')}: ${title}`}
                    onClick={() => setSettingBoolean(true)}
                  >
                    <Plus size={15} />
                  </IconButton>
                </>
              )
            ) : (
              <Toggle
                id={fieldId}
                label={title}
                checked={value === '1' || value === 'true'}
                onChange={(on) => change(on ? '1' : '0')}
              />
            )}
          </>
        ) : p.type === 'enum' && p.options?.length ? (
          <ChoiceSelect
            id={fieldId}
            className="parameter-choice"
            value={value ?? ''}
            onChange={change}
            fitMenu
            options={[
              {
                value: '',
                label: p.defaultValue === undefined ? l('Unknown', '未知') : l('Unset', '未设置'),
              },
              ...(value && !p.options.some((option) => option.value === value)
                ? [{ value, label: value }]
                : []),
              ...p.options.map((option) => ({ ...option, label: label(option.label) })),
            ]}
          />
        ) : (
          <>
            {p.type === 'range' && p.min !== undefined && p.max !== undefined && (
              <input
                type="range"
                aria-label={`${title} — ${l('slider', '滑块')}`}
                min={p.min}
                max={p.max}
                step={p.step ?? 0.01}
                value={Number.isFinite(numeric) ? numeric : Number(p.defaultValue ?? p.min)}
                onChange={(e) => change(e.target.value)}
                onPointerUp={flushDraft}
                onBlur={flushDraft}
              />
            )}
            {p.type === 'color' && (
              <input
                type="color"
                aria-label={`${title} — ${l('color picker', '拾色器')}`}
                value={value ?? p.defaultValue ?? '#ffffff'}
                onChange={(e) => change(e.target.value)}
              />
            )}
            <input
              id={fieldId}
              className={p.type === 'string' ? 'text-value' : 'number-value'}
              type={['range', 'number'].includes(p.type) ? 'number' : 'text'}
              step="any"
              inputMode={['range', 'number'].includes(p.type) ? 'decimal' : undefined}
              value={
                draft ??
                (p.type === 'range' || p.type === 'number' ? numericDisplay(value ?? '') : (value ?? ''))
              }
              placeholder={l('Unset', '未设置')}
              onChange={(e) => {
                if (p.type === 'number' || p.type === 'range') {
                  const next = e.target.value
                  const valid = normalizeValue(p, next)
                  setDraft(valid === null ? next : undefined)
                  if (valid !== null) change(valid)
                } else change(e.target.value)
              }}
              onBlur={() => {
                setDraft(undefined)
                flushDraft()
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur()
              }}
              aria-invalid={outOfRange || (draft !== undefined && draft !== '')}
            />
          </>
        )}
        <span className="reset-slot" data-changed={changed}>
          <IconButton
            label={`${l('Restore initial value for', '恢复初始值')}: ${title}`}
            disabled={!changed}
            inert={!changed || undefined}
            onClick={() => {
              setValue(p.name, initial)
              notify(l('Initial value restored.', '已恢复初始值。'))
              requestAnimationFrame(() =>
                document.getElementById(fieldId)?.focus({ preventScroll: true }),
              )
            }}
          >
            <RotateCcw size={15} />
          </IconButton>
        </span>
        <ActionMenu
          trigger={
            <IconButton label={`${l('Options for', '设置选项')}: ${title}`}>
              <Ellipsis size={15} />
            </IconButton>
          }
        >
          <MenuItem
            disabled={consoleValue === null}
            onSelect={() => {
              if (consoleValue !== null) void copy(`${p.name} ${quote(consoleValue)}`, false)
            }}
          >
            <Copy size={15} />
            {l('Copy console command', '复制控制台指令')}
          </MenuItem>
          <MenuItem onSelect={() => setMenu(true)}>
            <Info size={15} />
            {l('View parameter details', '查看参数详情')}
          </MenuItem>
          <MenuDivider />
          <MenuItem
            disabled={!changed}
            onSelect={() => {
              setValue(p.name, initial)
              notify(l('Initial value restored.', '已恢复初始值。'))
            }}
          >
            <RotateCcw size={15} />
            {l('Restore initial value', '恢复初始值')}
          </MenuItem>
          <MenuItem
            disabled={p.defaultValue === undefined}
            onSelect={() => {
              setValue(p.name, p.defaultValue)
              notify(l('Local preset applied.', '已应用本地预设值。'))
            }}
          >
            <RotateCcw size={15} />
            {p.defaultValue === undefined
              ? l('No preset', '无预设值')
              : l('Restore local preset', '恢复本地预设值')}
          </MenuItem>
          <MenuDivider />
          <MenuCheckbox
            checked={excluded}
            onCheckedChange={(checked) =>
              setOptions({
                exclude: checked ? [...exclude, p.name] : exclude.filter((name) => name !== p.name),
              })
            }
          >
            <span className="menu-check" aria-hidden="true">
              <Check className="motion-check" size={15} />
            </span>
            {l('Exclude from export', '从导出中排除')}
          </MenuCheckbox>
        </ActionMenu>
      </div>
      {menu !== undefined && (
        <Modal title={title} open={menu} onOpenChange={setMenu}>
          <dl className="value-sources">
            <div>
              <dt>{l('Local preset', '本地预设值')}</dt>
              <dd>{p.defaultValue ?? l('Unknown', '未知')}</dd>
            </div>
            <div>
              <dt>{l('Initial value', '初始值')}</dt>
              <dd>{initial ?? l('Unset', '未设置')}</dd>
            </div>
            <div>
              <dt>{l('Current value', '当前值')}</dt>
              <dd>{value ?? l('Unset', '未设置')}</dd>
            </div>
            {source && (
              <div>
                <dt>{l('Imported value', '导入值')}</dt>
                <dd>{source.value}</dd>
              </div>
            )}
          </dl>
          {reference && (
            <details className="export-extra motion-details">
              <Pressable asChild feedback="subtle">
                <summary>
                  <ChevronRight size={14} className="motion-chevron" aria-hidden="true" />{' '}
                  {l('Console source data', '控制台来源数据')} · {consoleBuild.buildId}
                </summary>
              </Pressable>
              <dl className="value-sources">
                <div>
                  <dt>{l('Registered type', '注册类型')}</dt>
                  <dd>{reference.value_type}</dd>
                </div>
                <div>
                  <dt>{l('Engine default', '引擎原始默认值')}</dt>
                  <dd>
                    <code>{reference.default}</code>
                  </dd>
                </div>
                <div>
                  <dt>{l('Engine range', '引擎范围')}</dt>
                  <dd>
                    {reference.min ?? '—'} … {reference.max ?? '—'}
                  </dd>
                </div>
                <div>
                  <dt>{l('Flags', '标志')}</dt>
                  <dd>{reference.flags.join(', ') || '—'}</dd>
                </div>
              </dl>
              {reference.help && (
                <p className="subtle whitespace-pre-wrap wrap-anywhere">{reference.help}</p>
              )}
            </details>
          )}
        </Modal>
      )}
    </div>
  )
})
export function Editor({
  workspace,
  onCapture,
}: {
  workspace: Workspace
  onCapture: (active: boolean) => void
}) {
  const { l, label, t, lang } = useLanguage()
  const { category: segment } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const [query] = useSearchParams()
  const focus = query.get('focus')
  const category = categories.includes(segment as Category) ? (segment as Category) : 'mouse'
  const meta = categoryInfo[category]
  const { name, technical, importEpoch } = useApp(
    useShallow((s) => ({
      name: s.name,
      technical: s.preferences.technical,
      importEpoch: s.importEpoch,
    })),
  )
  const { setName, update, setValue, start } = useApp.getState()
  const { initial: baseline, records } = workspace
  const sources = useMemo(() => sourceIndex({ initial: baseline, records }), [baseline, records])
  const renderRow = (p: Parameter) => (
    <ParamRow
      key={p.name}
      parameter={p}
      value={workspace.values[p.name]}
      initial={baseline[p.name]}
      source={sources.get(p.name)}
    />
  )
  const scroll = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const previousCategory = useRef<Category | undefined>(undefined)
  const motion = useEffectiveMotion()
  const [sidebarClosed, setSidebarClosed] = useState(false)
  const hideSidebar = useRef<HTMLButtonElement>(null)
  const showSidebar = useRef<HTMLButtonElement>(null)
  const transferFocus = useRef(false)
  useLayoutEffect(() => {
    if (!transferFocus.current) return
    transferFocus.current = false
    const next = sidebarClosed ? showSidebar : hideSidebar
    next.current?.focus({ preventScroll: true })
  }, [sidebarClosed])
  function toggleSidebar() {
    transferFocus.current = true
    setSidebarClosed(!sidebarClosed)
  }
  const [modifiedOnly, setModifiedOnly] = useState(false)
  const restoreDialog = useDialogState<'category' | 'category-default' | 'all' | 'default' | 'new'>()
  const reset = restoreDialog.value
  const renameDialog = useDialogState<string>()
  const changed = countChanges(workspace)
  const source =
    workspace.origin === 'import'
      ? l('Imported configuration', '导入配置')
      : l('Local presets', '本地预设')
  const allRows = parameters.filter((p) => p.category === category)
  const fieldFocus = allRows.some((p) => p.name === focus)
  const current = workspace.values
  const initial = workspace.initial
  const shown = allRows.filter(
    (p) => !modifiedOnly || current[p.name] !== initial[p.name] || p.name === focus,
  )
  const grouped = new Map<string, Parameter[]>()
  const wide = ['crosshair', 'radar', 'viewmodel', 'keys', 'advanced'].includes(category)
  for (const p of shown) {
    const key = p.sectionId ?? p.name
    grouped.set(key, [...(grouped.get(key) ?? []), p])
  }
  useLayoutEffect(() => {
    const changedCategory = previousCategory.current !== category
    previousCategory.current = category
    const view = content.current
    if (!changedCategory || !view || motion === 'off' || document.hidden) return
    // Keep binding controls in the same scroll geometry as their sticky group navigation.
    const translate = motion === 'full' && category !== 'keys' && !focus
    const frames = translate
      ? [
          { opacity: 0.72, translate: '0 5px' },
          { opacity: 1, translate: '0 0' },
        ]
      : [{ opacity: 0.72 }, { opacity: 1 }]
    const transition = view.animate(frames, motionTiming('normal'))
    return () => transition.cancel()
  }, [category, focus, motion])
  useLayoutEffect(() => {
    useApp.getState().setLastCategory(category)
    const container = scroll.current
    if (!container) return
    container.scrollTop = scrollPositions.get(workspace.initialBindings)?.get(category) ?? 0
    if (!focus || (category === 'keys' && !fieldFocus)) return
    const target =
      document.getElementById(`parameter-${focus}`) ?? document.getElementById(`command-${focus}`)
    if (!target) return
    const disclosures: HTMLDetailsElement[] = []
    for (
      let parent = target.parentElement;
      parent && parent !== container;
      parent = parent.parentElement
    ) {
      if (parent instanceof HTMLDetailsElement && !parent.open) {
        parent.dataset.motionInstant = ''
        parent.open = true
        disclosures.push(parent)
      }
    }
    target.scrollIntoView({ block: 'center', behavior: 'instant' })
    target.focus({ preventScroll: true })
    target.classList.add('search-located')
    const clear = window.setTimeout(
      () => target.classList.remove('search-located'),
      Number(motionTiming('feedback').duration),
    )
    const resume = window.requestAnimationFrame(() => {
      disclosures.forEach((details) => delete details.dataset.motionInstant)
    })
    return () => {
      window.cancelAnimationFrame(resume)
      window.clearTimeout(clear)
      disclosures.forEach((details) => delete details.dataset.motionInstant)
      target.classList.remove('search-located')
    }
  }, [category, focus, fieldFocus, location.key, workspace.initialBindings])
  function restore() {
    if (reset === 'new') {
      start(createWorkspace())
      navigate('/editor/mouse')
      restoreDialog.close()
      return
    }
    update((old) => {
      if (reset === 'all')
        return {
          ...old,
          values: { ...old.initial },
          bindings: { ...old.initialBindings },
          bindingHistory: historyForReset(old, old.initialBindings),
          commands: old.records.flatMap((record) =>
            isCommandRecord(record) && record.normalized !== undefined
              ? [{ id: record.id, text: record.normalized, enabled: true }]
              : [],
          ),
        }
      if (reset === 'default') {
        const defaults = createWorkspace()
        return {
          ...old,
          values: { ...old.values, ...defaults.values },
          bindings: { ...defaultBindings },
          bindingHistory: historyForReset(old, defaultBindings),
        }
      }
      const values = { ...old.values }
      const categoryDefaults = reset === 'category-default' ? createWorkspace().values : undefined
      for (const p of allRows) {
        if (categoryDefaults) {
          if (categoryDefaults[p.name] !== undefined) values[p.name] = categoryDefaults[p.name]
        } else if (old.initial[p.name] === undefined) delete values[p.name]
        else values[p.name] = old.initial[p.name]
      }
      return { ...old, values }
    })
    notify(
      reset === 'default' || reset === 'category-default'
        ? l('Local presets applied.', '已应用本地预设值。')
        : l('Initial values restored.', '已恢复初始值。'),
    )
    restoreDialog.close()
  }
  const [inspect, setInspect] = useState<{ key: string }>()
  // The inspected key belongs to the mounted key editor, not the next visit.
  if (category !== 'keys' && inspect) setInspect(undefined)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const workspaceDetails = (
    <>
      {' '}
      <p className="subtle">
        {source} · {workspace.files.length} {l('files', '个文件')} ·{' '}
        {Object.keys(workspace.values).length} {l('recognized parameters', '个已识别参数')} · Steam Build{' '}
        {consoleBuild.buildId}
      </p>
      {technical && (
        <Pressable asChild feedback="subtle">
          <a
            className="back-link"
            href={`${import.meta.env.BASE_URL}data/console-snapshot.json`}
            download
          >
            {l('Console source snapshot', '控制台数据快照')}
          </a>
        </Pressable>
      )}
    </>
  )
  const workspaceMenu = (
    <ActionMenu
      trigger={
        <IconButton label={l('Workspace actions', '工作区更多操作')}>
          <Ellipsis size={16} />
        </IconButton>
      }
    >
      <MenuItem onSelect={() => setDetailsOpen(true)}>
        <Info size={15} />
        {l('View workspace details', '查看工作区详情')}
      </MenuItem>
      <MenuItem onSelect={() => renameDialog.show(name)}>
        <Pencil size={15} />
        {l('Rename workspace', '重命名工作区')}
      </MenuItem>
      <MenuItem onSelect={() => restoreDialog.show('new')}>
        <FilePlus2 size={15} />
        {l('New configuration', '新建配置')}
      </MenuItem>
      <MenuItem
        onSelect={() =>
          navigate('/import', { state: { returnTo: location.pathname + location.search } })
        }
      >
        <Upload size={15} />
        {l('Import files', '重新导入')}
      </MenuItem>
      <MenuDivider />
      <MenuItem onSelect={() => restoreDialog.show('all')}>
        <RotateCcw size={15} />
        {l('Restore all initial values', '恢复全部初始值')}
      </MenuItem>
      <MenuItem onSelect={() => restoreDialog.show('default')}>
        <RotateCcw size={15} />
        {l('Apply local presets', '应用本地预设值')}
      </MenuItem>
    </ActionMenu>
  )
  return (
    <main className={`editor ${sidebarClosed ? 'sidebar-closed' : ''}`}>
      <aside className="editor-sidebar">
        <div className="sidebar-workspace">
          <div className="sidebar-project-icon">
            <FileCode2 size={17} />
          </div>
          <div className="workspace-summary">
            <strong title={name}>{name || l('My configuration', '我的配置')}</strong>
            <small>{source}</small>
          </div>
          {workspaceMenu}
        </div>
        <div className="sidebar-heading">
          <div className="sidebar-toggle">
            <IconButton
              label={l('Hide configuration sidebar', '折叠配置侧栏')}
              ref={hideSidebar}
              onClick={toggleSidebar}
            >
              <PanelLeftClose size={16} />
            </IconButton>
          </div>
        </div>
        <nav aria-label={l('Configuration categories', '配置分类')}>
          <SelectionRail value={category} selector={'a[aria-current="page"]'} />
          {[
            { title: l('Core settings', '核心设置'), entries: categories.slice(0, 4) },
            { title: l('Game experience', '游戏体验'), entries: categories.slice(4, 10) },
            { title: l('Other settings', '其他设置'), entries: categories.slice(10) },
          ].map((group) => (
            <section key={group.title} className="sidebar-group">
              <p className="sidebar-label">{group.title}</p>
              {group.entries.map((id) => {
                const item = categoryInfo[id]
                const Icon = item.icon
                return (
                  <Pressable key={id} asChild feedback="subtle" split>
                    <NavLink to={`/editor/${id}`} end>
                      <PressPart>
                        <Icon size={16} strokeWidth={1.65} />
                      </PressPart>
                      <PressPart>
                        <span title={label(item.label)}>{label(item.label)}</span>
                      </PressPart>
                    </NavLink>
                  </Pressable>
                )
              })}
            </section>
          ))}
        </nav>
        <div className="sidebar-foot">
          <Pressable asChild feedback="subtle" split>
            <Link to="/guide" state={{ returnTo: location.pathname + location.search }}>
              <PressPart>
                <CircleHelp size={16} />
              </PressPart>
              <PressPart>{t('guide')}</PressPart>
              <PressPart className="press-end">
                <ArrowUpRight size={13} />
              </PressPart>
            </Link>
          </Pressable>
        </div>
      </aside>
      <div className="editor-body">
        <div className="category-mobile">
          <div className="sidebar-toggle">
            <IconButton
              label={l('Show configuration sidebar', '展开配置侧栏')}
              ref={showSidebar}
              onClick={toggleSidebar}
            >
              <PanelLeftOpen size={16} />
            </IconButton>
          </div>
          <ChoiceSelect
            aria-label={l('Configuration category', '配置分类')}
            value={category}
            fitMenu
            options={categories.map((id) => ({ value: id, label: label(categoryInfo[id].label) }))}
            onChange={(id) => navigate(`/editor/${id}`)}
          />
          {workspaceMenu}
        </div>
        <div
          className="editor-scroll"
          ref={scroll}
          onScroll={(event) => {
            const positions =
              scrollPositions.get(workspace.initialBindings) ?? new Map<Category, number>()
            positions.set(category, event.currentTarget.scrollTop)
            scrollPositions.set(workspace.initialBindings, positions)
          }}
        >
          <div ref={content} className={`editor-content ${wide ? 'editor-wide' : 'editor-ordinary'}`}>
            {category !== 'keys' && (
              <PageHeader
                title={label(meta.label)}
                description={label(meta.desc)}
                actions={
                  allRows.length > 0 && (
                    <div className="row-gap">
                      <ActionMenu
                        trigger={
                          <Button
                            variant={modifiedOnly ? 'outline' : 'ghost'}
                            aria-pressed={modifiedOnly}
                          >
                            <ListFilter size={15} />
                            {l('Filter', '筛选')}
                            <FilterCount count={Number(modifiedOnly)} />
                          </Button>
                        }
                      >
                        <MenuCheckbox
                          checked={modifiedOnly}
                          onCheckedChange={(value) => setModifiedOnly(!!value)}
                        >
                          <span className="menu-check" aria-hidden="true">
                            <Check className="motion-check" size={15} />
                          </span>
                          {l('Modified only', '仅显示修改项')}
                        </MenuCheckbox>
                      </ActionMenu>
                      <ActionMenu
                        trigger={
                          <IconButton label={l('Category actions', '分类更多操作')}>
                            <Ellipsis size={15} />
                          </IconButton>
                        }
                      >
                        <MenuItem onSelect={() => restoreDialog.show('category')}>
                          <RotateCcw size={15} />
                          {l('Restore category initial values', '恢复分类初始值')}
                        </MenuItem>
                        <MenuItem onSelect={() => restoreDialog.show('category-default')}>
                          <RotateCcw size={15} />
                          {l('Restore category presets', '恢复分类预设')}
                        </MenuItem>
                      </ActionMenu>
                    </div>
                  )
                }
              />
            )}
            {category === 'keys' && (
              <KeyEditor
                key={importEpoch}
                workspace={workspace}
                onBindings={useApp.getState().setBindings}
                onCapture={onCapture}
                technical={technical}
                lang={lang}
                focusKey={fieldFocus ? undefined : (focus ?? undefined)}
                focusToken={location.key}
                onInspect={setInspect}
              />
            )}
            {(category !== 'keys' || allRows.length > 0) && (
              <div
                className={
                  ['crosshair', 'radar', 'viewmodel'].includes(category) ? 'visual-workbench' : undefined
                }
              >
                <div className="category-visual">
                  <CategoryVisual
                    category={category}
                    values={current}
                    lang={lang}
                    onChange={(id, value) => setValue(id, value || undefined)}
                  />
                </div>
                <div className="category-fields">
                  {category === 'advanced' && (
                    <Advanced
                      key={focus ? location.key : 'advanced'}
                      workspace={workspace}
                      focus={fieldFocus ? null : focus}
                    />
                  )}
                  {allRows.map(
                    (p) =>
                      p.inactiveNotice && (
                        <MotionDisclosure key={p.name} open={['0', 'false'].includes(current[p.name])}>
                          <p className="feedback subtle">{label(p.inactiveNotice)}</p>
                        </MotionDisclosure>
                      ),
                  )}
                  {[...grouped].map(([sectionId, rows]) => {
                    const heading = label(settingSection(rows[0]))
                    const channels = colorChannels(rows)
                    const content = rows.flatMap((p) => {
                      if (!channels || !channels.includes(p)) return [renderRow(p)]
                      if (channels.find((channel) => rows.includes(channel)) !== p) return []
                      return [
                        <ColorControl
                          key={sectionId}
                          channels={channels}
                          label={heading}
                          values={current}
                          lang={lang}
                          focus={focus}
                          onChangeValues={(updates) =>
                            update((old) => ({ ...old, values: { ...old.values, ...updates } }))
                          }
                        >
                          {channels.filter((channel) => rows.includes(channel)).map(renderRow)}
                        </ColorControl>,
                      ]
                    })
                    return rows[0].section?.collapsed ? (
                      <details
                        className="param-group motion-details"
                        key={sectionId}
                        data-motion-instant={rows.some((p) => p.name === focus) ? '' : undefined}
                        open={rows.some((p) => p.name === focus) || undefined}
                      >
                        <Pressable asChild feedback="subtle">
                          <summary>
                            <ChevronRight size={14} className="motion-chevron" aria-hidden="true" />{' '}
                            {heading}
                          </summary>
                        </Pressable>
                        {content}
                      </details>
                    ) : (
                      <section className="param-group" key={sectionId}>
                        <h2>{heading}</h2>
                        {content}
                      </section>
                    )
                  })}
                  {modifiedOnly && !shown.length && (
                    <div className="feedback subtle">
                      {l('No modified parameters in this category.', '此分类暂无已修改参数。')}{' '}
                      <Button variant="ghost" onClick={() => setModifiedOnly(false)}>
                        {l('Clear filter', '清除筛选')}
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            )}
            {category !== 'keys' && (
              <details className="workspace-controls motion-details">
                <Pressable asChild feedback="subtle">
                  <summary>
                    <ChevronRight size={14} className="motion-chevron" aria-hidden="true" />{' '}
                    {l('Workspace details', '工作区详情')}
                  </summary>
                </Pressable>
                {workspaceDetails}
              </details>
            )}
          </div>
        </div>
        <CfgPreviewDock inspect={inspect} workspace={workspace} category={category} changed={changed} />
      </div>
      <Modal
        title={l('Workspace details', '工作区详情')}
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
      >
        {workspaceDetails}
      </Modal>
      <Modal
        title={
          reset === 'new'
            ? l('Start a new configuration?', '新建配置？')
            : l('Restore configuration?', '恢复配置？')
        }
        description={
          reset === 'new'
            ? l('Starting over replaces your current local draft.', '新建会替换当前本地草稿。')
            : reset === 'category-default'
              ? `${label(meta.label)} · ${l('Restore local presets.', '恢复本地预设值。')}`
              : reset === 'category'
                ? `${label(meta.label)} · ${l('Restore the initial workspace values.', '恢复此分类的初始值。')}`
                : reset === 'default'
                  ? l(
                      'Apply all local presets and replace the current key set.',
                      '应用预设参数，并替换当前键位集。',
                    )
                  : l(
                      'The selected settings will return to the initial workspace values.',
                      '所选设置将恢复到工作区的初始值。',
                    )
        }
        open={restoreDialog.open}
        contentProps={{ onCloseAutoFocus: restoreDialog.onCloseAutoFocus }}
        onOpenChange={(open) => {
          if (!open) restoreDialog.close()
        }}
      >
        <DialogActions onDismiss={restoreDialog.close}>
          <Button variant="default" onClick={restore}>
            {reset === 'new' ? l('Start editing', '直接开始编辑') : l('Confirm restore', '确认恢复')}
          </Button>
        </DialogActions>
      </Modal>
      <Modal
        title={l('Rename workspace', '重命名工作区')}
        open={renameDialog.open}
        contentProps={{ onCloseAutoFocus: renameDialog.onCloseAutoFocus }}
        onOpenChange={(open) => {
          if (!open) renameDialog.close()
        }}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault()
            setName(renameDialog.value?.trim() ?? '')
            renameDialog.close()
            notify(l('Workspace name saved.', '工作区名称已保存。'))
          }}
        >
          <input
            className="workspace-name-input"
            aria-label={l('Workspace name', '工作区名称')}
            value={renameDialog.value ?? ''}
            maxLength={70}
            onChange={(event) => renameDialog.show(event.target.value)}
          />
          <DialogActions onDismiss={renameDialog.close}>
            <Button type="submit" variant="default">
              {l('Save name', '保存名称')}
            </Button>
          </DialogActions>
        </form>
      </Modal>
    </main>
  )
}
