import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  BookOpen,
  Download,
  GitFork,
  HardDrive,
  Languages,
  Layers3,
  Monitor,
  Moon,
  Settings2,
  Sun,
} from 'lucide-react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { ToastViewport } from '../components/ToastViewport'
import { notify } from './notices'
import { Button, IconButton } from '../components/ui'
import { Pressable } from '../components/Pressable'
import { StateIcon } from '../components/StateIcon'
import { useShallow } from 'zustand/react/shallow'
import { LoadBoundary } from './LoadBoundary'
import { useLanguage } from './language'
import { restore, useApp } from './store'
import { Home, useEntries } from '../pages/Entry'
import { Editor, Loading } from '../pages/editorRoute'
import { deferredView } from './deferredView'
const ConfigurationSearch = deferredView(() =>
  import('../components/ConfigurationSearch').then((m) => m.ConfigurationSearch),
)
const ImportPage = deferredView(
  () => import('../pages/ImportPage').then((m) => m.ImportPage),
  <Loading />,
)
const ExportPage = deferredView(() => import('../pages/Output').then((m) => m.ExportPage), <Loading />)
const Preview = deferredView(() => import('../pages/Output').then((m) => m.Preview), <Loading />)
const Guide = deferredView(() => import('../pages/Guide').then((m) => m.Guide), <Loading />)
const Settings = deferredView(() => import('../features/settings/Settings').then((m) => m.Settings))
export function App() {
  const { l, t } = useLanguage()
  const { setPreferences } = useApp.getState()
  const {
    workspace,
    ready,
    summary,
    starting,
    stale,
    preferences,
    name,
    storageError,
    restored,
    lastCategory,
  } = useApp(
    useShallow((s) => ({
      workspace: s.workspace,
      ready: s.ready,
      summary: s.summary,
      starting: s.starting,
      stale: s.stale,
      preferences: s.preferences,
      name: s.name,
      storageError: s.storageError,
      restored: s.restored,
      lastCategory: s.lastCategory,
    })),
  )
  const location = useLocation()
  const entries = useEntries()
  const [settings, setSettings] = useState<'open' | 'closed'>()
  const restoreNotice = useRef(false)
  const capturing = useRef(false)
  const onCapture = useCallback((active: boolean) => {
    capturing.current = active
  }, [])
  const editor = location.pathname.startsWith('/editor')
  const working = editor || ['/export', '/preview'].includes(location.pathname)
  const landing = location.pathname === '/'
  const showGuide = landing || editor || location.pathname === '/import'
  const from = { returnTo: location.pathname + location.search, returnScroll: window.scrollY }
  const repo = import.meta.env.VITE_GITHUB_URL
  useEffect(() => {
    if (working && !starting && ready && summary && !workspace) void restore(true)
  }, [working, starting, ready, summary, workspace])
  useEffect(() => {
    if (!restored) restoreNotice.current = false
    else if (editor && !restoreNotice.current) {
      restoreNotice.current = true
      notify(l('Draft restored.', '草稿已恢复。'), 'info')
    }
  }, [editor, l, restored])
  const loading = <Loading />
  const guarded = (content: React.ReactNode) =>
    !ready || summary || starting ? loading : workspace ? content : <Navigate to="/" replace />
  return (
    <div className={editor ? 'app-shell is-editor' : 'app-shell'}>
      <header className="topbar">
        <div className="topbar-inner">
          <Pressable asChild feedback="subtle">
            <Link to="/" className="brand" aria-label="CfgKit">
              <span className="brand-icon">
                <Layers3 size={19} strokeWidth={1.7} />
              </span>
              <span>CfgKit</span>
            </Link>
          </Pressable>
          {working && workspace && (
            <>
              <span className="top-slash">/</span>
              <span className="top-workspace" title={name || l('My configuration', '我的配置')}>
                {name || l('My configuration', '我的配置')}
              </span>
            </>
          )}
          <div className="spacer" />
          <nav className="top-actions" aria-label={l('Main navigation', '全局导航')}>
            {ready && workspace && !landing && (
              <LoadBoundary>
                <ConfigurationSearch workspace={workspace} capturing={capturing} />
              </LoadBoundary>
            )}
            {showGuide && (
              <Pressable asChild feedback="subtle">
                <Link
                  to="/guide"
                  state={from}
                  className={`top-guide ${editor ? 'editor-guide' : ''}`}
                  aria-label={t('guide')}
                  title={t('guide')}
                >
                  <BookOpen size={16} />
                  <span>{t('guide')}</span>
                </Link>
              </Pressable>
            )}
            {repo && landing && (
              <Pressable asChild feedback="icon">
                <a
                  className="icon-button"
                  href={repo}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="GitHub"
                  title="GitHub"
                >
                  <GitFork size={17} />
                </a>
              </Pressable>
            )}
            {landing && (
              <IconButton
                label={l('Switch language', '切换语言')}
                onClick={() => setPreferences({ lang: preferences.lang === 'en' ? 'zh' : 'en' })}
              >
                <Languages size={17} />
              </IconButton>
            )}
            <IconButton
              label={l('Switch theme', '切换主题')}
              tooltip
              title={`${l('Switch theme', '切换主题')} · ${{ light: l('Light', '浅色'), dark: l('Dark', '深色'), system: l('System', '跟随系统') }[preferences.theme]}`}
              onClick={() =>
                setPreferences({
                  theme:
                    preferences.theme === 'system'
                      ? 'light'
                      : preferences.theme === 'light'
                        ? 'dark'
                        : 'system',
                })
              }
            >
              <StateIcon
                value={preferences.theme}
                icons={{
                  system: <Monitor size={16} />,
                  dark: <Moon size={16} />,
                  light: <Sun size={16} />,
                }}
              />
            </IconButton>
            <IconButton label={t('settings')} tooltip onClick={() => setSettings('open')}>
              <Settings2 size={17} />
            </IconButton>
            {editor && workspace && (
              <Button asChild variant="default">
                <Link to="/export" state={from}>
                  <Download size={15} />
                  {t('export')}
                </Link>
              </Button>
            )}
          </nav>
        </div>
      </header>
      {stale && (
        <div role="alert" className="storage-warning">
          {l(
            'The draft was changed or deleted in another tab. Saving is paused. Export your changes before reloading.',
            '其他标签页已更改或清除草稿，自动保存已暂停。请导出修改后刷新。',
          )}
        </div>
      )}
      {storageError && (
        <div className="storage-warning">
          <HardDrive size={14} />
          {l(
            'Local storage is unavailable. The current workspace remains open in memory.',
            '本地存储不可用。当前工作区仍可在内存中编辑。',
          )}
        </div>
      )}
      <LoadBoundary key={editor ? 'editor' : location.pathname}>
        <Routes>
          <Route path="/" element={<Home entries={entries} />} />
          <Route path="/import" element={<ImportPage entries={entries} />} />
          <Route path="/editor" element={<Navigate to="/editor/mouse" replace />} />
          <Route path="/editor/video" element={<Navigate to="/editor/mouse" replace />} />
          <Route
            path="/editor/:category"
            element={guarded(workspace && <Editor workspace={workspace} onCapture={onCapture} />)}
          />
          <Route
            path="/preview"
            element={guarded(
              workspace && <Preview workspace={workspace} editorLink={`/editor/${lastCategory}`} />,
            )}
          />
          <Route
            path="/export"
            element={guarded(
              workspace && (
                <ExportPage
                  workspace={workspace}

                  editorLink={`/editor/${lastCategory}`}
                />
              ),
            )}
          />
          <Route
            path="/guide"
            element={<Guide editorLink={workspace || summary ? `/editor/${lastCategory}` : undefined} />}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </LoadBoundary>
      {settings && (
        <LoadBoundary>
          <Settings
            open={settings === 'open'}
            onOpenChange={(value) => setSettings(value ? 'open' : 'closed')}
          />
        </LoadBoundary>
      )}
      <ToastViewport />
      <a
        className="skip-link"
        href="#root"
        onClick={(event) => {
          event.preventDefault()
          const main = document.querySelector('main')
          main?.setAttribute('tabindex', '-1')
          main?.focus()
        }}
      >
        {l('Skip to content', '跳到内容')}
        <ArrowUpRight size={14} />
      </a>
    </div>
  )
}
