import { create } from 'zustand'
import { countChanges } from '../core/changes'
export { countChanges } from '../core/changes'
import type { Binding, BindingHistory, Category, ExportOptions, Workspace } from '../domain'
import { deleteDraft, DraftConflict, loadDraft, saveDraft, observeDraft, type Summary } from './draft'
import type { Language } from './language'
import {
  applyEffectiveMotion,
  reduceMotionQuery,
  resolveMotionPreference,
  type MotionPreference,
} from './motion'

export const initialOptions: ExportOptions = {
  mode: 'full',
  keys: 'merge',
  selected: [],
  exclude: [],
  includeDefaults: false,
  includeDefaultBindings: false,
  overwriteConfirmed: false,
  echo: false,
  writeConfig: false,
  filename: 'myconfig.cfg',
}
type Theme = 'light' | 'dark' | 'system'
interface Preferences {
  theme: Theme
  lang: Language
  technical: boolean
  autosave: boolean
  motionPreference: MotionPreference
}
const prefsKey = 'cfgkit-preferences'
const defaultPreferences: Preferences = {
  theme: 'system',
  lang: navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en',
  technical: false,
  autosave: true,
  motionPreference: 'system',
}
function readPreferences(): Preferences {
  try {
    const saved: Partial<Preferences> | null = JSON.parse(localStorage.getItem(prefsKey) || '{}')
    const motion = saved?.motionPreference
    return {
      ...defaultPreferences,
      lang: saved?.lang === 'en' || saved?.lang === 'zh' ? saved.lang : defaultPreferences.lang,
      theme: saved?.theme === 'dark' || saved?.theme === 'light' ? saved.theme : 'system',
      technical: typeof saved?.technical === 'boolean' ? saved.technical : defaultPreferences.technical,
      autosave: typeof saved?.autosave === 'boolean' ? saved.autosave : defaultPreferences.autosave,
      motionPreference:
        motion === 'full' || motion === 'reduced' || motion === 'off' ? motion : 'system',
    }
  } catch {
    return defaultPreferences
  }
}
interface State {
  workspace: Workspace | null
  options: ExportOptions
  preferences: Preferences
  name: string
  restored: boolean
  exported: boolean
  starting: boolean
  ready: boolean
  storageError: boolean
  restoreError: boolean
  summary?: Summary
  stale: boolean
  importEpoch: number
  hasSavedDraft: boolean
  saveState: 'idle' | 'saving' | 'saved' | 'error'
  savedAt?: number
  lastCategory: Category
  setLastCategory: (category: Category) => void
  markExported: () => void
  start: (workspace: Workspace) => void
  discard: (clearPreferences?: boolean) => Promise<boolean>
  update: (change: (old: Workspace) => Workspace) => void
  setValue: (name: string, value: string | undefined) => void
  setBindings: (bindings: Record<string, Binding>, bindingHistory?: BindingHistory) => void
  setOptions: (options: Partial<ExportOptions>) => void
  setName: (name: string) => void
  setPreferences: (preferences: Partial<Preferences>) => void
}
export const useApp = create<State>((set, get) => ({
  workspace: null,
  options: initialOptions,
  preferences: readPreferences(),
  name: '',
  starting: false,
  ready: false,
  restored: false,
  exported: false,
  storageError: false,
  restoreError: false,
  stale: false,
  importEpoch: 0,
  hasSavedDraft: false,
  saveState: 'idle',
  lastCategory: 'mouse',
  setLastCategory: (lastCategory) =>
    set((state) => (state.lastCategory === lastCategory ? state : { lastCategory })),
  markExported: () => set({ exported: true }),
  start: (workspace) =>
    set({
      summary: undefined,
      starting: false,
      importEpoch: get().importEpoch + 1,
      workspace,
      restored: false,
      exported: false,
      options: initialOptions,
      name: '',
      lastCategory: 'mouse',
      savedAt: undefined,
      restoreError: false,
      saveState: 'idle',
    }),
  discard: async (clearPreferences = false) => {
    cancelPendingDraft()
    restoreId++
    set({ ready: false, starting: false, importEpoch: get().importEpoch + 1 })
    try {
      await deleteDraft()
      set({
        workspace: null,
        summary: undefined,
        options: initialOptions,
        restored: false,
        exported: false,
        name: '',
        saveState: 'idle',
        savedAt: undefined,
        lastCategory: 'mouse',
        restoreError: false,
        hasSavedDraft: false,
        stale: false,
        ...(clearPreferences ? { preferences: defaultPreferences } : {}),
      })
      if (clearPreferences) {
        for (const key of Object.keys(localStorage)) {
          if (key === prefsKey || key === 'cfgkit-recent-parameters' || key.startsWith('cfgkit.output.'))
            localStorage.removeItem(key)
        }
      }
      return true
    } catch (error) {
      if (error instanceof DraftConflict) pauseWrites(true)
      else set({ storageError: true })
      return false
    } finally {
      set({ ready: true })
    }
  },
  update: (change) => {
    const workspace = get().workspace
    if (workspace) {
      const next = change(workspace)
      if (next !== workspace) set({ workspace: next, exported: false })
    }
  },
  setValue: (name, value) =>
    get().update((old) => {
      if (old.values[name] === value) return old
      const next = { ...old.values }
      if (value === undefined) delete next[name]
      else next[name] = value
      return { ...old, values: next }
    }),
  setBindings: (bindings, bindingHistory) =>
    get().update((old) => ({ ...old, bindings, bindingHistory })),
  setOptions: (options) =>
    set((old) =>
      Object.entries(options).every(([key, value]) => old.options[key as keyof ExportOptions] === value)
        ? old
        : { options: { ...old.options, ...options }, exported: false },
    ),
  setName: (name) => set({ name }),
  setPreferences: (preferences) =>
    set((old) => ({ preferences: { ...old.preferences, ...preferences } })),
}))
const media = window.matchMedia('(prefers-color-scheme: dark)')
const motionMedia = window.matchMedia(reduceMotionQuery)
function applyPreferences({ theme, lang, motionPreference }: Preferences) {
  applyEffectiveMotion(resolveMotionPreference(motionPreference, motionMedia.matches))
  document.documentElement.dataset.theme =
    theme === 'dark' || (theme === 'system' && media.matches) ? 'dark' : 'light'
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'
}
applyPreferences(useApp.getState().preferences)
const applySystemPreferences = () => applyPreferences(useApp.getState().preferences)
media.addEventListener('change', applySystemPreferences)
motionMedia.addEventListener('change', applySystemPreferences)
import.meta.hot?.dispose(() => {
  media.removeEventListener('change', applySystemPreferences)
  motionMedia.removeEventListener('change', applySystemPreferences)
})
let pendingDraft: number | undefined
let draftRevision = 0
function cancelPendingDraft() {
  clearTimeout(pendingDraft)
  pendingDraft = undefined
  draftRevision += 1
}
async function writeDraft() {
  clearTimeout(pendingDraft)
  pendingDraft = undefined
  const { workspace, options, name, exported, lastCategory, preferences } = useApp.getState()
  if (!workspace || !preferences.autosave || useApp.getState().stale) return
  const revision = draftRevision
  const savedAt = Date.now()
  try {
    await saveDraft(
      { workspace, options, name, exported, lastCategory, savedAt },
      countChanges(workspace),
    )
    if (revision === draftRevision) useApp.setState({ hasSavedDraft: true, saveState: 'saved', savedAt })
    else if (useApp.getState().workspace) useApp.setState({ hasSavedDraft: true })
  } catch (error) {
    if (error instanceof DraftConflict) {
      pauseWrites(true)
      return
    }
    if (revision === draftRevision) useApp.setState({ saveState: 'error', storageError: true })
  }
}
export function flushDraft() {
  if (pendingDraft !== undefined) void writeDraft()
}
window.addEventListener('pagehide', flushDraft)
function flushHidden() {
  if (document.hidden) flushDraft()
}
document.addEventListener('visibilitychange', flushHidden)
useApp.subscribe((state, previous) => {
  if (state.preferences !== previous.preferences) {
    applyPreferences(state.preferences)
    try {
      localStorage.setItem(prefsKey, JSON.stringify(state.preferences))
    } catch {
      useApp.setState({ storageError: true })
    }
  }
  if (!state.ready || !state.workspace || state.stale) return
  if (!state.preferences.autosave && previous.preferences.autosave) {
    cancelPendingDraft()
    useApp.setState({ saveState: 'idle' })
    return
  }
  if (
    state.preferences.autosave &&
    (state.workspace !== previous.workspace ||
      state.options !== previous.options ||
      state.exported !== previous.exported ||
      state.name !== previous.name ||
      state.lastCategory !== previous.lastCategory ||
      !previous.preferences.autosave)
  ) {
    cancelPendingDraft()
    useApp.setState({ saveState: 'saving' })
    if (
      state.workspace.initialBindings !== previous.workspace?.initialBindings ||
      state.exported ||
      !previous.preferences.autosave
    ) {
      void writeDraft()
    } else
      pendingDraft = window.setTimeout(
        () => void writeDraft(),
        state.options.filename !== previous.options.filename ? 320 : 180,
      )
  }
})
function pauseWrites(exists: boolean) {
  cancelPendingDraft()
  useApp.setState((state) => ({
    stale: true,
    hasSavedDraft: exists,
    saveState: 'idle',
    starting: false,
    importEpoch: state.importEpoch + 1,
  }))
}
let restoreId = 0
export async function restore(full = false) {
  const id = ++restoreId
  const { preferences } = useApp.getState()
  useApp.setState({ ready: false })
  try {
    const { draft, summary, exists } = await loadDraft(
      !preferences.autosave ? 'exists' : full ? 'full' : 'summary',
    )
    if (id !== restoreId) return
    useApp.setState({
      workspace: draft?.workspace ?? null,
      name: draft?.name ?? summary?.name ?? '',
      savedAt: draft?.savedAt ?? summary?.savedAt,
      options: draft?.options ?? initialOptions,
      exported: draft?.exported ?? false,
      summary,
      lastCategory: draft?.lastCategory ?? summary?.lastCategory ?? 'mouse',
      restored: !!draft,
      hasSavedDraft: exists,
      restoreError: false,
      saveState: draft ? 'saved' : 'idle',
    })
  } catch {
    if (id === restoreId)
      useApp.setState({ restoreError: true, summary: undefined, hasSavedDraft: true })
  } finally {
    if (id === restoreId) useApp.setState({ ready: true })
  }
}
const stopObserving = observeDraft((exists) => {
  if (useApp.getState().workspace) pauseWrites(exists)
  else {
    useApp.setState((state) => ({ starting: false, importEpoch: state.importEpoch + 1 }))
    void restore()
  }
})
import.meta.hot?.dispose(() => {
  stopObserving?.()
  window.removeEventListener('pagehide', flushDraft)
  document.removeEventListener('visibilitychange', flushHidden)
  cancelPendingDraft()
})
void restore(/^#\/(editor|export|preview)/.test(location.hash))
