import { keyOrder } from '../core/history'
import { countChanges } from '../core/changes'
import { redactRecord } from '../core/privacy'
import {
  categories,
  type Binding,
  type BindingHistory,
  type Category,
  type ExportOptions,
  type Workspace,
} from '../domain'

interface Draft {
  version: 2
  workspace: Workspace
  options: ExportOptions
  name: string
  exported: boolean
  savedAt?: number
  lastCategory?: Category
}

const retiredFields = new Set([
  'setting.defaultres',
  'setting.defaultresheight',
  'setting.aspectratiomode',
  'setting.refreshrate_numerator',
  'setting.refreshrate_denominator',
  'setting.fullscreen',
  'setting.nowindowborder',
  'setting.mat_vsync',
  'setting.msaa_samples',
  'setting.r_texturefilteringquality',
  'setting.videocfg_texture_detail',
  'setting.videocfg_shadow_quality',
  'setting.videocfg_dynamic_shadows',
  'setting.videocfg_particle_detail',
  'setting.r_csgo_cmaa_enable',
  'setting.shaderquality',
  'setting.videocfg_ao_detail',
  'setting.videocfg_hdr_detail',
  'setting.videocfg_fsr_detail',
  'setting.r_low_latency',
])
const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((entry: unknown) => typeof entry === 'string')
const isStringMap = (value: unknown): value is Record<string, string> =>
  isRecord(value) && Object.values(value).every((entry) => typeof entry === 'string')
const isBindingMap = (value: unknown): value is Record<string, Binding> =>
  isRecord(value) &&
  Object.entries(value).every(
    ([id, binding]) =>
      isRecord(binding) &&
      binding.key === id &&
      typeof binding.original === 'string' &&
      (binding.note === undefined || typeof binding.note === 'string') &&
      (binding.sourceFile === undefined || typeof binding.sourceFile === 'string') &&
      (binding.recordId === undefined || typeof binding.recordId === 'string') &&
      (typeof binding.command === 'string' || binding.command === null) &&
      (binding.source === 'default' || binding.source === 'imported' || binding.source === 'user'),
  )
const keepSetting = (value: string) => !retiredFields.has(value.toLowerCase())

function migrateBindingHistory(
  value: unknown,
  current: Workspace['bindings'],
): BindingHistory | undefined {
  if (!isRecord(value) || !Array.isArray(value.past) || !Array.isArray(value.future)) return
  const past = value.past.filter(isBindingMap).slice(-100)
  const future = value.future.filter(isBindingMap).slice(0, 100)
  const valid = past.length === value.past.length && future.length === value.future.length
  const saved = value.keyOrder
  if (valid && saved === undefined) return value as unknown as BindingHistory
  if (!valid || !Array.isArray(saved) || saved.length !== past.length + 1 + future.length)
    return { past, future }
  const orders = [...past, current, ...future].map((snapshot, i) => keyOrder(snapshot, saved[i]))
  if (
    orders.every((order, i) => {
      const ids: unknown = saved[i]
      return Array.isArray(ids) && ids.length === order.length && order.every((key, j) => ids[j] === key)
    })
  )
    return value as unknown as BindingHistory
  return { past, future, keyOrder: orders }
}

export function migrateDraft(input: unknown): Draft {
  if (
    !isRecord(input) ||
    (input.version !== 1 && input.version !== 2) ||
    !isRecord(input.workspace) ||
    !isRecord(input.options) ||
    typeof input.name !== 'string' ||
    typeof input.exported !== 'boolean'
  )
    throw new Error('Unsupported local draft schema.')
  const { workspace, options } = input
  if (
    (workspace.origin !== 'import' && workspace.origin !== 'defaults') ||
    !Array.isArray(workspace.files) ||
    !workspace.files.every(
      (file: unknown) => isRecord(file) && typeof file.id === 'string' && typeof file.name === 'string',
    ) ||
    !Array.isArray(workspace.records) ||
    !workspace.records.every(
      (record: unknown) =>
        isRecord(record) &&
        typeof record.id === 'string' &&
        typeof record.fileId === 'string' &&
        typeof record.key === 'string' &&
        typeof record.value === 'string' &&
        isStringList(record.path),
    ) ||
    (workspace.declaredAliases !== undefined && !isStringList(workspace.declaredAliases)) ||
    !Array.isArray(workspace.commands) ||
    !workspace.commands.every(
      (command: unknown) =>
        isRecord(command) &&
        typeof command.id === 'string' &&
        typeof command.text === 'string' &&
        typeof command.enabled === 'boolean',
    ) ||
    !isStringMap(workspace.values) ||
    !isStringMap(workspace.initial) ||
    !isBindingMap(workspace.bindings) ||
    !isBindingMap(workspace.initialBindings) ||
    !isStringList(options.selected) ||
    !isStringList(options.exclude) ||
    typeof options.filename !== 'string' ||
    (options.mode !== 'full' && options.mode !== 'core' && options.mode !== 'custom') ||
    (options.keys !== 'merge' && options.keys !== 'changed' && options.keys !== 'overwrite') ||
    typeof options.includeDefaults !== 'boolean' ||
    (options.includeDefaultBindings !== undefined &&
      typeof options.includeDefaultBindings !== 'boolean') ||
    typeof options.overwriteConfirmed !== 'boolean' ||
    typeof options.echo !== 'boolean' ||
    typeof options.writeConfig !== 'boolean'
  )
    throw new Error('Unsupported local draft schema.')

  if (input.version === 2) {
    const draft = input as unknown as Draft
    const ws = draft.workspace
    const {
      mode,
      keys,
      selected,
      exclude,
      filename,
      includeDefaults,
      includeDefaultBindings,
      overwriteConfirmed,
      echo,
      writeConfig,
    } = draft.options
    const currentOptions = {
      mode,
      keys,
      selected,
      exclude,
      filename,
      includeDefaults,
      includeDefaultBindings,
      overwriteConfirmed,
      echo,
      writeConfig,
    }

    const kinds = ['machine', 'user', 'bindings', 'cfg', 'unknown']
    const statuses = [
      'converted',
      'preserved',
      'excluded',
      'unsupported',
      'deprecated',
      'restricted',
      'conflict',
      'unknown',
      'private',
    ]
    if (
      ws.files.some(
        (f) =>
          !kinds.includes(f.kind) ||
          typeof f.text !== 'string' ||
          typeof f.size !== 'number' ||
          (f.error !== undefined && typeof f.error !== 'string'),
      ) ||
      ws.records.some(
        (r) =>
          !statuses.includes(r.status) ||
          !kinds.includes(r.kind) ||
          typeof r.fileName !== 'string' ||
          ![r.line, r.column, r.order].every(Number.isSafeInteger) ||
          [r.rule, r.reason, r.normalized, r.name].some((v) => v !== undefined && typeof v !== 'string'),
      )
    )
      throw new Error('Unsupported local draft schema.')
    const history = migrateBindingHistory(ws.bindingHistory, ws.bindings)
    const lastCategory = categories.find((c) => c === draft.lastCategory) ?? 'mouse'
    const records = ws.records.map(redactRecord)
    const savedAt =
      typeof draft.savedAt === 'number' && Number.isFinite(draft.savedAt) ? draft.savedAt : undefined
    if (
      Object.keys(options).every((key) => Object.hasOwn(currentOptions, key)) &&
      lastCategory === draft.lastCategory &&
      savedAt === draft.savedAt &&
      history === ws.bindingHistory &&
      records.every((row, i) => row === ws.records[i])
    )
      return draft
    return {
      ...draft,
      options: currentOptions,
      lastCategory,
      savedAt,
      workspace: { ...ws, records, bindingHistory: history },
    }
  }

  const removed = new Set(
    workspace.files
      .filter((file) => file.kind === 'video' || /^cs2_video\.txt$/i.test(file.name))
      .map((file) => file.id),
  )
  const {
    mode,
    keys,
    selected,
    exclude,
    filename,
    includeDefaults,
    overwriteConfirmed,
    echo,
    writeConfig,
  } = options
  const selection = (value: string) => value.toLowerCase() !== 'video' && keepSetting(value)
  const lastCategory = categories.find((category) => category === input.lastCategory) ?? 'mouse'
  return migrateDraft({
    version: 2,
    name: input.name,
    exported: input.exported,
    savedAt: typeof input.savedAt === 'number' ? input.savedAt : undefined,
    lastCategory,
    workspace: {
      origin: workspace.origin,
      files: workspace.files.filter((file) => !removed.has(file.id)),
      records: workspace.records
        .filter(
          (record) =>
            !removed.has(record.fileId) && record.status !== 'video' && record.kind !== 'video',
        )
        .map(redactRecord),
      initial: Object.fromEntries(
        Object.entries(workspace.initial).filter(([name]) => keepSetting(name)),
      ),
      values: Object.fromEntries(Object.entries(workspace.values).filter(([name]) => keepSetting(name))),
      initialBindings: workspace.initialBindings,
      bindings: workspace.bindings,
      commands: workspace.commands,
      bindingHistory: migrateBindingHistory(
        workspace.bindingHistory ?? input.bindingHistory,
        workspace.bindings,
      ),
    } as Workspace,
    options: {
      mode,
      keys,
      selected: selected.filter(selection),
      exclude: exclude.filter(selection),
      filename,
      includeDefaults,
      overwriteConfirmed,
      echo,
      writeConfig,
    },
  })
}
function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('cfgkit-local', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('drafts')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
}

function withoutOriginal(file: Workspace['files'][number]) {
  return { ...file, text: '', original: undefined }
}
export type Summary = Pick<Draft, 'name' | 'savedAt' | 'lastCategory'> & {
  filename: string
  changes: number
}
interface Head {
  revision: string
  summary?: Summary
}
type Stored = { draft?: Draft; summary?: Summary; exists: boolean }
export class DraftConflict extends Error {}
let revision: string | undefined
let writes = Promise.resolve<unknown>(undefined)
function openChannel() {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return
  try {
    return new BroadcastChannel('cfgkit-local-draft')
  } catch {
    // IndexedDB still checks the revision when notifications are unavailable.
    return
  }
}
const channel = openChannel()
export function observeDraft(listener: (exists: boolean) => void) {
  if (!channel) return
  channel.onmessage = ({ data }: MessageEvent<{ revision: string; exists: boolean }>) => {
    if (data?.revision && data.revision !== revision) listener(data.exists)
  }
  return () => channel.close()
}

// The version check and both writes share the same transaction, even across tabs.
async function transact<T>(
  operation: (store: IDBObjectStore, head: Head | undefined, done: (value: T) => void) => void,
): Promise<T> {
  const db = await openDatabase()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction('drafts', 'readwrite')
      const store = tx.objectStore('drafts')
      const read = store.get('head')
      let result: T
      tx.oncomplete = () => resolve(result)
      tx.onabort = () => reject(tx.error)
      tx.onerror = () => reject(tx.error)
      read.onsuccess = () => {
        try {
          operation(store, read.result, (value) => {
            result = value
          })
        } catch (error) {
          reject(error)
          tx.abort()
        }
      }
    })
  } finally {
    db.close()
  }
}

export function loadDraft(mode: 'full' | 'summary' | 'exists' = 'full') {
  return transact<Stored>((store, head, done) => {
    revision = head?.revision
    if (mode === 'exists') {
      const count = store.count('active')
      count.onsuccess = () => done({ exists: count.result > 0 })
      return
    }
    const summary = head?.summary
    if (
      mode === 'summary' &&
      summary &&
      typeof summary.name === 'string' &&
      typeof summary.filename === 'string' &&
      Number.isSafeInteger(summary.changes) &&
      categories.some((c) => c === summary.lastCategory) &&
      Number.isFinite(summary.savedAt)
    ) {
      done({ summary, exists: true })
      return
    }
    const read = store.get('active')
    read.onsuccess = () => {
      if (read.result === undefined) {
        done({ exists: false })
        return
      }
      try {
        let draft = migrateDraft(read.result)
        if (draft.workspace.files.some((f) => f.original || f.text))
          draft = {
            ...draft,
            workspace: { ...draft.workspace, files: draft.workspace.files.map(withoutOriginal) },
          }
        if (draft !== read.result) store.put(draft, 'active')
        if (!head?.summary || draft !== read.result) {
          const { name, savedAt, lastCategory, workspace, options } = draft
          const summary: Summary = {
            name,
            savedAt: savedAt ?? 0,
            lastCategory,
            filename: options.filename,
            changes: countChanges(workspace),
          }
          revision = head?.revision ?? crypto.randomUUID()
          store.put({ revision, summary }, 'head')
        }
        done({ draft, exists: true })
      } catch {
        store.transaction.abort()
      }
    }
  })
}
function commit(draft?: Draft, summary?: Summary) {
  const head: Head = { revision: crypto.randomUUID(), summary }
  const pending = writes
    .catch(() => undefined)
    .then(() =>
      transact<void>((store, current, done) => {
        if (current?.revision !== revision) throw new DraftConflict()
        if (draft) store.put(draft, 'active')
        else store.delete('active')
        store.put(head, 'head')
        done()
      }),
    )
    .then(() => {
      revision = head.revision
      channel?.postMessage({ revision: head.revision, exists: !!draft })
    })
  writes = pending
  return pending
}
const sanitized = new WeakMap<Workspace['records'], Workspace['records']>()
export function saveDraft(draft: Omit<Draft, 'version'>, changes: number) {
  const ws = draft.workspace
  let records = sanitized.get(ws.records)
  if (!records) {
    records = ws.records.map(redactRecord)
    sanitized.set(ws.records, records)
  }
  const workspace = { ...ws, files: ws.files.map(withoutOriginal), records }
  const { name, savedAt, lastCategory, options } = draft
  return commit(
    { ...draft, version: 2, workspace },
    { name, savedAt, lastCategory, filename: options.filename, changes },
  )
}
export function deleteDraft() {
  return commit()
}
