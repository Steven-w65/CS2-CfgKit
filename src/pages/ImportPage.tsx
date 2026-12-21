import { notify } from '../app/notices'
import { useShallow } from 'zustand/react/shallow'
import { warmEditor } from './editorRoute'
import workerUrl from './import.worker.ts?worker&url'
import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, ArrowRight, FileCode2, X, LoaderCircle } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { DialogActions, Button, IconButton, Modal, PageHeader } from '../components/ui'
import { Pressable } from '../components/Pressable'
import { useLanguage } from '../app/language'
import { diagnostic } from '../app/diagnostics'
import { StateIcon } from '../components/StateIcon'
import { MotionDisclosure } from '../components/MotionDisclosure'
import { useMotionExit } from '../components/useMotionExit'
import { useApp } from '../app/store'
import { identify } from '../core/parse'
import type { InputFile, Workspace } from '../domain'
import { FilePicker, type EntryFile, type Entries } from './Entry'
function buildWorkspace(files: InputFile[], signal: AbortSignal) {
  return new Promise<Workspace>((resolve, reject) => {
    const worker = new Worker(workerUrl, { type: 'module' })
    signal.addEventListener(
      'abort',
      () => {
        worker.terminate()
        reject(signal.reason)
      },
      { once: true },
    )
    worker.onmessageerror = () => {
      worker.terminate()
      reject(new Error('Invalid worker result'))
    }
    worker.onmessage = (event: MessageEvent<{ workspace?: Workspace; error?: string }>) => {
      worker.terminate()
      if (event.data.workspace) resolve(event.data.workspace)
      else reject(new Error(event.data.error))
    }
    worker.onerror = (event) => {
      worker.terminate()
      reject(new Error(event.message))
    }
    try {
      worker.postMessage(files)
    } catch (error) {
      worker.terminate()
      reject(error)
    }
  })
}
type ImportRow = {
  file: EntryFile
  parsed?: Workspace['files'][number]
}

function ImportFileRow({
  row,
  remove,
  onExit,
  leaving,
  parsing,
}: {
  row: ImportRow
  remove: (id: string) => void
  onExit: (id: string) => void
  leaving: boolean
  parsing: boolean
}) {
  const { l, lang } = useLanguage()
  const { file, parsed } = row
  const element = useMotionExit(leaving, () => onExit(file.id))
  const error = file.error || parsed?.error
  const names = {
    user: l('User ConVars', '用户参数'),
    bindings: l('User Bindings', '用户键位'),
    machine: l('Machine ConVars', '机器参数'),
    cfg: l('Executable CFG', '可执行 CFG'),
    unknown: l('Unknown', '未知'),
  }
  return (
    <div className="motion-row import-file" ref={element} inert={leaving} data-visible={!leaving}>
      <div className="motion-row-clip">
        <div className="file-row">
          <div className="file-icon">
            <FileCode2 size={19} />
          </div>
          <div className="file-info">
            <strong title={file.name}>{file.name}</strong>
            <span className="subtle">
              {(file.size / 1024).toFixed(1)} KB <span>·</span>{' '}
              {names[parsed?.kind ?? identify(file.name)]}
            </span>
            {error && <span className="error-text">{diagnostic(error, lang)}</span>}
          </div>
          <span className={error ? 'error-text' : 'subtle import-file-status'}>
            {!error && parsed && <Check size={14} aria-hidden="true" />}
            {error
              ? l('Failed', '失败')
              : parsed
                ? l('Ready', '就绪')
                : parsing
                  ? l('Parsing…', '解析中…')
                  : l('Selected', '已选择')}
          </span>
          <IconButton
            label={`${l('Remove', '移除')} ${file.name}`}
            disabled={parsing}
            onClick={() => remove(file.id)}
          >
            <X size={16} />
          </IconButton>
        </div>
      </div>
    </div>
  )
}

export function ImportPage({ entries }: { entries: Entries }) {
  const { l } = useLanguage()
  const navigate = useNavigate()
  const state = useLocation().state as { returnTo?: string } | null
  const returnTo = state?.returnTo?.startsWith('/editor/') ? state.returnTo : '/'
  const { start } = useApp.getState()
  const { workspace, summary, ready, restoreError } = useApp(
    useShallow((s) => ({
      workspace: s.workspace,
      summary: s.summary,
      ready: s.ready,
      restoreError: s.restoreError,
    })),
  )
  const controller = useRef<AbortController | null>(null)
  const { cancel } = entries
  const abort = useCallback(() => {
    controller.current?.abort()
    controller.current = null
    cancel()
  }, [cancel])
  useLayoutEffect(() => {
    const unsubscribe = useApp.subscribe((next, previous) => {
      if (next.importEpoch !== previous.importEpoch) {
        abort()
        setParsing(false)
        setResults(undefined)
        setLeaving([])
        setConfirm(false)
        setFailure('')
      }
    })
    return () => {
      unsubscribe()
      abort()
    }
  }, [abort])
  const [results, setResults] = useState<Workspace>()
  const [parsing, setParsing] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [failure, setFailure] = useState('')
  const [leaving, setLeaving] = useState<(ImportRow & { index: number })[]>([])
  const picker = useRef<HTMLButtonElement>(null)
  const finishExit = useCallback((id: string) => {
    setLeaving((rows) => rows.filter((row) => row.file.id !== id))
  }, [])
  const rows: (ImportRow & { index?: number })[] = entries.files.map((file) => ({
    file,
    parsed: results?.files.find((item) => item.id === file.id),
  }))
  for (const row of [...leaving].sort((a, b) => a.index - b.index)) rows.splice(row.index, 0, row)

  function remove(id?: string) {
    picker.current?.focus({ preventScroll: true })
    if (id === undefined || entries.files.length === 1) setLeaving([])
    else
      setLeaving(
        rows.flatMap((row, index) =>
          row.index !== undefined || row.file.id === id ? [{ ...row, index }] : [],
        ),
      )
    if (id === undefined) cancel()
    else entries.setFiles((items) => items.filter((item) => item.id !== id))
    setResults(undefined)
    setFailure('')
  }
  function enter(next: Workspace) {
    start(next)
    entries.setFiles([])
    navigate('/editor/mouse')
  }
  async function parse() {
    if (controller.current) return
    const task = new AbortController()
    controller.current = task
    warmEditor()
    setParsing(true)
    setFailure('')
    try {
      const next = await buildWorkspace(
        entries.files.filter((file) => !file.error),
        task.signal,
      )
      if (task.signal.aborted || location.hash.split('?')[0] !== '#/import') return
      const blocked = entries.files
        .filter((file) => file.error)
        .map((file) => ({ ...file, kind: 'unknown' as const }))
      next.files.push(...blocked)
      setResults(next)
      const failed = next.files.filter((file) => file.error).length
      if (failed === next.files.length)
        setFailure(
          l(
            'No file could be parsed. Review the errors and select a valid file.',
            '没有可解析的文件。请检查错误并选择有效文件。',
          ),
        )
      else if (failed === 0) enter(next)
      else
        notify(
          l(
            'Some files could not be parsed. You can continue with the valid files.',
            '部分文件解析失败，你可以使用有效文件继续。',
          ),
          'warning',
        )
    } catch {
      if (task.signal.aborted) return
      setFailure(
        l(
          'Import failed. Try removing a file and parsing again.',
          '导入失败。请尝试移除文件后重新解析。',
        ),
      )
    } finally {
      if (controller.current === task) {
        controller.current = null
        setParsing(false)
      }
    }
  }
  return (
    <main className="page-narrow import-page">
      <Pressable asChild feedback="subtle">
        <Link to={returnTo} onClick={abort} className="back-link">
          <ArrowLeft size={15} />
          {returnTo === '/' ? l('Back to home', '返回首页') : l('Back to editor', '返回编辑器')}
        </Link>
      </Pressable>
      <PageHeader
        title={l('Import configuration', '导入配置文件')}
        description={l(
          'Add one or more CS2 files. They are read and combined in your browser.',
          '添加一个或多个 CS2 文件。所有读取和合并都在浏览器内完成。',
        )}
      />
      <MotionDisclosure open={entries.files.length > 0}>
        <section
          className="file-list"
          aria-label={l('Selected files', '已选择文件')}
          aria-busy={parsing || entries.loading}
        >
          <div className="list-heading">
            <strong>{l('Selected files', '已选择文件')}</strong>
            <Button variant="ghost" disabled={parsing} onClick={() => remove()}>
              {l('Clear list', '清空列表')}
            </Button>
          </div>
          {rows.map((row) => (
            <ImportFileRow
              key={row.file.id}
              row={row}
              leaving={row.index !== undefined}
              remove={remove}
              onExit={finishExit}
              parsing={parsing}
            />
          ))}
        </section>
      </MotionDisclosure>
      <FilePicker
        buttonRef={picker}
        compact
        onChoose={(files) => {
          if (!parsing) {
            setResults(undefined)
            setFailure('')
            void entries.append(files)
          }
        }}
      />
      {(parsing || entries.loading) && (
        <span className="sr-only" role="status">
          {parsing ? l('Parsing files…', '正在解析文件…') : l('Reading files…', '正在读取文件…')}
        </span>
      )}
      <MotionDisclosure open={!!failure}>
        <p role="alert" className="feedback error-text">
          {failure}
        </p>
      </MotionDisclosure>
      <div className="form-actions">
        <span className="subtle">
          {entries.files.length} {l('selected', '个文件已选择')}
        </span>
        <Button asChild>
          <Link to={returnTo} onClick={abort}>
            {l('Cancel', '取消')}
          </Link>
        </Button>
        <Button
          variant="default"
          disabled={!ready || parsing || entries.loading || !entries.files.length}
          onClick={() => {
            if (results?.files.some((file) => !file.error)) {
              enter(results)
              return
            }
            if (workspace || summary || restoreError) setConfirm(true)
            else void parse()
          }}
        >
          {results?.files.some((file) => !file.error)
            ? l('Continue with valid files', '使用有效文件继续')
            : l('Parse and continue', '解析并继续')}
          <StateIcon
            value={parsing || entries.loading ? 'busy' : 'ready'}
            icons={{
              ready: <ArrowRight size={15} />,
              busy: (
                <LoaderCircle className={parsing || entries.loading ? 'spin' : undefined} size={15} />
              ),
            }}
          />
        </Button>
      </div>
      <Modal
        title={l('Replace current draft?', '替换当前草稿？')}
        description={l(
          'A successful import will replace the workspace currently on this browser.',
          '成功导入后会替换浏览器内的当前工作区。',
        )}
        open={confirm}
        onOpenChange={setConfirm}
      >
        <DialogActions onDismiss={() => setConfirm(false)}>
          <Button
            variant="default"
            onClick={() => {
              setConfirm(false)
              void parse()
            }}
          >
            {l('Import files', '导入文件')}
          </Button>
        </DialogActions>
      </Modal>
    </main>
  )
}
