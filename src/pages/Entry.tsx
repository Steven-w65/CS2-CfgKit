import { notify } from '../app/notices'
import { useShallow } from 'zustand/react/shallow'
import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type Ref,
  type SetStateAction,
} from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  CloudUpload,
  History,
  Layers3,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { DialogActions, Button, Modal } from '../components/ui'
import { Pressable, PressPart } from '../components/Pressable'
import { useLanguage } from '../app/language'
import { getEffectiveMotion, useEffectiveMotion } from '../app/motion'
import { countChanges, useApp } from '../app/store'
import { isConfigFilename, limits } from '../core/parse'
import { validateFilename } from '../core/filename'
import type { InputFile } from '../domain'
import { warmEditor } from './editorRoute'
import { version } from '../../package.json'
import './entry.css'

const { files: maxFiles, bytes: maxSize } = limits

function warmDefaults() {
  warmEditor()
  void import('../core/defaults').catch(() => {})
}
export type EntryFile = InputFile & { error?: string }
let enteredHome = false

export function FilePicker({
  onChoose,
  buttonRef,
  compact = false,
}: {
  onChoose: (files: File[]) => void
  buttonRef?: Ref<HTMLButtonElement>
  compact?: boolean
}) {
  const { l } = useLanguage()
  const input = useRef<HTMLInputElement>(null)
  const entered = useRef(0)
  const [dragging, setDragging] = useState(false)
  return (
    <div
      className={`drop-area ${compact ? 'drop-compact' : ''} ${dragging ? 'is-dragging' : ''}`}
      onDragEnter={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return
        event.preventDefault()
        entered.current += 1
        if (entered.current === 1) setDragging(true)
      }}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'copy'
      }}
      onDragLeave={() => {
        entered.current = Math.max(0, entered.current - 1)
        if (entered.current === 0) setDragging(false)
      }}
      onDrop={(event) => {
        event.preventDefault()
        entered.current = 0
        setDragging(false)
        onChoose(Array.from(event.dataTransfer.files))
      }}
    >
      <input
        ref={input}
        type="file"
        multiple
        accept=".vcfg,.cfg"
        hidden
        aria-label={l('Configuration files', '配置文件')}
        onChange={(e) => {
          onChoose(Array.from(e.target.files ?? []))
          e.target.value = ''
        }}
      />
      {!compact && (
        <>
          <div className="upload-icon">
            <CloudUpload size={25} strokeWidth={1.55} />
          </div>
          <strong>{l('Drag and drop your config files', '拖放配置文件到这里')}</strong>
          <span className="subtle">{l('Supports .vcfg and .cfg files', '支持 .vcfg 和 .cfg 文件')}</span>
        </>
      )}
      <Button
        ref={buttonRef}
        type="button"
        variant={compact ? 'outline' : 'default'}
        onClick={() => input.current?.click()}
      >
        {compact && <Plus size={16} />}{' '}
        {compact ? l('Add files', '追加文件') : l('Choose files', '选择文件')}
      </Button>
      <span className="subtle">
        {compact
          ? l('or drag files here', '或将文件拖到这里')
          : l('You can select multiple files', '可同时导入多个文件')}
      </span>
    </div>
  )
}
export function useEntries() {
  const [files, setSelectedFiles] = useState<EntryFile[]>([])
  const currentFiles = useRef(files)
  const [loading, setLoading] = useState(false)
  const reading = useRef<symbol | null>(null)
  const cancel = useCallback(() => {
    if (!reading.current && !currentFiles.current.length) return
    reading.current = null
    currentFiles.current = []
    setSelectedFiles([])
    setLoading(false)
  }, [])
  useLayoutEffect(
    () =>
      useApp.subscribe((state, prev) => {
        if (state.importEpoch !== prev.importEpoch) cancel()
      }),
    [cancel],
  )
  const { l } = useLanguage()
  function setFiles(change: SetStateAction<EntryFile[]>) {
    const next = typeof change === 'function' ? change(currentFiles.current) : change
    currentFiles.current = next
    setSelectedFiles(next)
  }
  async function append(picked: File[]) {
    if (!picked.length || reading.current) return
    const token = Symbol()
    reading.current = token
    setLoading(true)
    try {
      const items = await Promise.all(
        picked.slice(0, maxFiles).map(async (file): Promise<EntryFile> => {
          const entry = {
            id: crypto.randomUUID(),
            name: file.name,
            size: file.size,
            text: '',
            original: file,
          }
          if (!isConfigFilename(file.name))
            return {
              ...entry,
              original: undefined,
              error: l('This file type is not supported.', '此文件类型不受支持。'),
            }
          if (file.size > maxSize)
            return {
              ...entry,
              error: l(
                'File exceeds ' + maxSize / 1048576 + ' MiB. Remove it or select a smaller file.',
                '文件超过 ' + maxSize / 1048576 + ' MiB。请移除或选择更小的文件。',
              ),
            }
          try {
            return { ...entry, text: await file.text() }
          } catch {
            return {
              ...entry,
              error: l(
                'Could not read this file. Try selecting it again.',
                '无法读取此文件。请重新选择。',
              ),
            }
          }
        }),
      )
      if (reading.current !== token) return
      const next = [...currentFiles.current]
      let duplicate = false,
        overflow = picked.length > maxFiles
      for (const file of items) {
        if (
          next.some(
            (v) =>
              v.name.toLowerCase() === file.name.toLowerCase() &&
              v.text === file.text &&
              v.size === file.size,
          )
        )
          duplicate = true
        else if (next.length >= maxFiles) overflow = true
        else next.push(file)
      }
      setFiles(next)
      if (overflow)
        notify(
          l(
            'Up to ' + maxFiles + ' files can be selected. Remove a file before adding another.',
            '最多选择 ' + maxFiles + ' 个文件。请先移除文件。',
          ),
          'warning',
        )
      if (duplicate)
        notify(
          l('Duplicate files already in the list were skipped.', '已跳过列表中的重复文件。'),
          'warning',
        )
    } finally {
      if (reading.current === token) {
        reading.current = null
        setLoading(false)
      }
    }
  }
  return { files, setFiles, append, loading, cancel }
}
export type Entries = ReturnType<typeof useEntries>
function StartCard({
  icon,
  title,
  description,
  to,
  onClick,
  disabled,
}: {
  icon: ReactNode
  title: string
  description: string
  to?: string
  onClick?: () => void
  disabled?: boolean
}) {
  const content = (
    <>
      <PressPart>
        <span className="start-icon">{icon}</span>
      </PressPart>
      <PressPart>
        <span>
          <strong>{title}</strong>
          <small>{description}</small>
        </span>
      </PressPart>
      <PressPart className="press-end">
        <ArrowRight size={17} className="start-arrow" />
      </PressPart>
    </>
  )
  return to ? (
    <Pressable asChild feedback="subtle" split>
      <Link onPointerEnter={warmEditor} onFocus={warmEditor} className="start-card resume-card" to={to}>
        {content}
      </Link>
    </Pressable>
  ) : (
    <Pressable
      feedback="subtle"
      split
      onPointerEnter={warmDefaults}
      onFocus={warmDefaults}
      className="start-card"
      type="button"
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
    >
      {content}
    </Pressable>
  )
}
export function Home({ entries }: { entries: Entries }) {
  const { l, lang } = useLanguage()
  const navigate = useNavigate()
  const { start } = useApp.getState()
  const { workspace, summary, ready, opening, savedAt, lastCategory, options, name, restoreError } =
    useApp(
      useShallow((s) => ({
        workspace: s.workspace,
        summary: s.summary,
        ready: s.ready,
        opening: s.starting,
        savedAt: s.savedAt,
        lastCategory: s.lastCategory,
        options: s.options,
        name: s.name,
        restoreError: s.restoreError,
      })),
    )
  const [confirm, setConfirm] = useState(false)
  const [entrance, setEntrance] = useState(() => !enteredHome && getEffectiveMotion() === 'full')
  const motion = useEffectiveMotion()
  if (entrance && motion !== 'full') setEntrance(false)
  useLayoutEffect(() => {
    enteredHome = true
  }, [])
  const changed = workspace ? countChanges(workspace) : (summary?.changes ?? 0)
  let filename = summary?.filename ?? options.filename
  try {
    filename = validateFilename(filename)
  } catch {
    /* The export page reports invalid names. */
  }
  const minutes = savedAt ? Math.max(0, Math.floor((Date.now() - savedAt) / 60000)) : undefined
  const elapsed =
    minutes === undefined
      ? undefined
      : new Intl.RelativeTimeFormat(lang === 'zh' ? 'zh-CN' : 'en', { numeric: 'auto' }).format(
          minutes < 60
            ? -minutes
            : minutes < 1440
              ? -Math.floor(minutes / 60)
              : -Math.floor(minutes / 1440),
          minutes < 60 ? 'minute' : minutes < 1440 ? 'hour' : 'day',
        )
  async function openDefaults() {
    const { importEpoch } = useApp.getState()
    useApp.setState({ starting: true })
    warmEditor()
    navigate('/editor/mouse')
    try {
      const { createWorkspace } = await import('../core/defaults')
      if (
        importEpoch !== useApp.getState().importEpoch ||
        !/^#\/(editor|preview|export)/.test(location.hash)
      )
        return
      start(createWorkspace())
    } catch {
      notify(
        l('Loading failed. Reload the page and try again.', '加载失败，请刷新页面后重试。'),
        'error',
      )
    } finally {
      if (importEpoch === useApp.getState().importEpoch) useApp.setState({ starting: false })
    }
  }
  return (
    <div
      className="home-page"
      data-first-entrance={entrance || undefined}
      onAnimationEnd={(event) => {
        if (event.animationName === 'home-entrance' && (event.target as Element).matches('.or-divider'))
          setEntrance(false)
      }}
    >
      <main className="home-content">
        <div className="home-hero">
          <p className="home-kicker">
            <Layers3 size={13} /> COUNTER-STRIKE 2 CONFIGURATION
          </p>
          <h1>{l('Your config. Anywhere.', '你的配置，自由迁移。')}</h1>
          <p className="home-subtitle">
            {l(
              'Convert, edit and generate your Counter-Strike 2 configs.',
              '转换、编辑和生成你的 CS2 配置文件。',
            )}
          </p>
        </div>
        {(workspace || summary) && (
          <StartCard
            to={`/editor/${lastCategory}`}
            icon={<History size={20} />}
            title={l('Continue editing', '继续上次编辑')}
            description={`${name || filename} · ${changed} ${l('modified', '项修改')}${elapsed ? ` · ${elapsed}` : ''}`}
          />
        )}
        {restoreError && (
          <p className="feedback error-text" role="alert">
            {l(
              'The local draft could not be opened. You can clear it in Settings.',
              '无法恢复本地草稿，可在设置中清除。',
            )}
          </p>
        )}
        <FilePicker
          onChoose={(files) => {
            if (files.length) {
              void entries.append(files)
              navigate('/import')
            }
          }}
        />
        <div className="or-divider">
          <span>{l('or', '或者')}</span>
        </div>
        <StartCard
          title={l('Start editing', '直接开始编辑')}
          icon={<SlidersHorizontal size={20} strokeWidth={1.65} />}
          description={l('Use local presets without uploading a file.', '使用本地预设，无需上传文件')}
          disabled={!ready || opening}
          onClick={() => {
            if (workspace || summary || restoreError) setConfirm(true)
            else openDefaults()
          }}
        />
        <Pressable asChild feedback="subtle">
          <Link className="where-link" to="/guide?section=files">
            {l('Where are my config files?', '如何找到我的配置文件？')}
            <ArrowUpRight size={14} />
          </Link>
        </Pressable>
      </main>
      <footer className="home-footer">
        <div className="home-footer-inner">
          <span>
            <ShieldCheck size={15} />
            {l('Processed locally', '本地处理')}
          </span>
          <i />
          <span>{l('Open source', '开源')}</span>
          <i />
          <span>{l('No account', '无需账号')}</span>
          <span className="footer-spacer" />
          <span>{l('Independent of Valve', '非 Valve 官方项目')}</span>
          <span className="mono">v{version}</span>
        </div>
      </footer>
      <Modal
        title={l('Start a new configuration?', '新建配置？')}
        description={l('Starting over replaces your current local draft.', '新建会替换当前本地草稿。')}
        open={confirm}
        onOpenChange={setConfirm}
      >
        <DialogActions onDismiss={() => setConfirm(false)}>
          <Button variant="default" disabled={opening} onClick={openDefaults}>
            {l('Start new', '开始新建')}
          </Button>
        </DialogActions>
      </Modal>
    </div>
  )
}
