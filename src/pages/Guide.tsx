import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  ChevronRight,
  FileCode2,
  FolderOpen,
  ShieldCheck,
  Terminal,
  UploadCloud,
} from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useLanguage } from '../app/language'
import { getEffectiveMotion } from '../app/motion'
import { useApp } from '../app/store'
import { CopyIcon } from '../components/StateIcon'
import { IconButton, PageHeader } from '../components/ui'
import { Pressable, PressPart } from '../components/Pressable'
import { useOutputActions } from './outputActions'
import { loadCommand, normalizedFilename, ReturnLink, useReturnContext } from './outputNavigation'
import './guide.css'

const userFiles = 'Steam\\userdata\\<account ID>\\730\\local\\cfg\\'
const gameFiles = 'Steam\\steamapps\\common\\Counter-Strike Global Offensive\\game\\csgo\\cfg\\'
const sectionIds = ['files', 'create', 'load', 'backup', 'faq'] as const
type GuideSection = (typeof sectionIds)[number]
const guideScrollPositions = new Map<string, number>()

function guideSection(fragment: string | null): GuideSection | undefined {
  if (fragment === 'import') return 'create'
  if (fragment === 'persistence') return 'load'
  return sectionIds.find((id) => id === fragment)
}

function guideScrollEnd() {
  return document.documentElement.scrollHeight - window.innerHeight
}

function sectionAtScroll(sections: HTMLElement[]): GuideSection {
  const bottom = guideScrollEnd()
  if (bottom > 0 && window.scrollY >= bottom - 2) return 'faq'
  const edge = Number.parseFloat(getComputedStyle(sections[0]).scrollMarginTop) + 2
  const section = sections.findLast((item) => item.getBoundingClientRect().top <= edge)
  return guideSection(section?.id ?? null) ?? 'files'
}

function useGuideNavigation(target: GuideSection | undefined, historyKey: string) {
  const article = useRef<HTMLElement>(null)
  const anchor = useRef<{ top: number; section: GuideSection; settled: boolean } | null>(null)
  const requestedSection = useRef<GuideSection | null>(null)
  const history = useRef(historyKey)
  const [active, setActive] = useState<GuideSection>(target ?? 'files')

  useLayoutEffect(() => {
    history.current = historyKey
    const fromContents = requestedSection.current === target
    requestedSection.current = null
    const remembered = guideScrollPositions.get(historyKey)
    if (remembered !== undefined || !target) {
      anchor.current = null
      window.scrollTo({ top: remembered ?? 0, behavior: 'instant' })
      if (article.current)
        setActive(sectionAtScroll(Array.from(article.current.querySelectorAll('section'))))
      return
    }
    const section = document.getElementById(target)
    if (!section) return
    const offset = Number.parseFloat(getComputedStyle(section).scrollMarginTop)
    const top = window.scrollY + section.getBoundingClientRect().top - offset
    // Leave room to scroll into the FAQ when a preceding anchor is near the end.
    const limit = target === 'faq' ? guideScrollEnd() : Math.max(0, guideScrollEnd() - 16)
    const destination = Math.min(Math.max(0, top), limit)
    const smooth =
      fromContents && getEffectiveMotion() === 'full' && Math.abs(window.scrollY - destination) <= 500
    window.scrollTo({ top: destination, behavior: smooth ? 'smooth' : 'instant' })
    anchor.current = {
      top: smooth ? Math.round(destination) : window.scrollY,
      section: target,
      settled: !smooth,
    }
    if (!smooth) {
      guideScrollPositions.set(historyKey, window.scrollY)
      setActive(target)
    }
  }, [historyKey, target])

  useEffect(() => {
    const content = article.current
    if (!content) return
    const sections = Array.from(content.querySelectorAll('section'))
    let frame = 0
    function update() {
      frame = 0
      const top = window.scrollY
      guideScrollPositions.set(history.current, top)
      if (anchor.current && Math.abs(anchor.current.top - top) < 1) {
        anchor.current.settled = true
        setActive(anchor.current.section)
        return
      }
      if (anchor.current?.settled) anchor.current = null
      setActive(sectionAtScroll(sections))
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(update)
    }
    function resize() {
      anchor.current = null
      schedule()
    }
    function interrupt() {
      if (anchor.current && !anchor.current.settled) {
        anchor.current = null
        window.scrollTo({ top: window.scrollY, behavior: 'instant' })
      }
    }
    const observer = new ResizeObserver(schedule)
    observer.observe(content)
    window.addEventListener('resize', resize)
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('wheel', interrupt, { passive: true })
    window.addEventListener('touchstart', interrupt, { passive: true })
    schedule()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', resize)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('wheel', interrupt)
      window.removeEventListener('touchstart', interrupt)
      cancelAnimationFrame(frame)
    }
  }, [])

  return { active, article, requestedSection }
}

function CopySnippet({ text, label }: { text: string; label: string }) {
  const { copy } = useOutputActions()
  const content = useRef<HTMLElement>(null)
  const [copiedAt, setCopiedAt] = useState(0)
  useEffect(() => {
    if (!copiedAt) return
    const timeout = window.setTimeout(() => setCopiedAt(0), 1400)
    return () => clearTimeout(timeout)
  }, [copiedAt])
  return (
    <div className="cfg-guide-snippet">
      <pre tabIndex={0}>
        <code ref={content}>{text}</code>
      </pre>
      <IconButton
        label={label}
        onClick={async () => {
          if (await copy(text, false)) {
            setCopiedAt(Date.now())
            return
          }
          if (!content.current) return
          const selection = window.getSelection()
          const range = document.createRange()
          range.selectNodeContents(content.current)
          selection?.removeAllRanges()
          selection?.addRange(range)
        }}
      >
        <CopyIcon copied={Boolean(copiedAt)} />
      </IconButton>
    </div>
  )
}

export function Guide({ editorLink }: { editorLink?: string }) {
  const { l } = useLanguage()
  const { search, hash, state, key } = useLocation()
  const workspace = useApp((state) => state.workspace)
  const filename = useApp((state) => state.options.filename)
  const actualFilename = workspace ? normalizedFilename(filename) : undefined
  const guideFilename = actualFilename ?? 'myconfig.cfg'
  const returnContext = useReturnContext(l('Back to guide', '返回指南'))
  const legacySection = new URLSearchParams(search).get('section')
  const target = guideSection(hash.slice(1) || legacySection)
  const { active, article, requestedSection } = useGuideNavigation(target, key)
  const titles = {
    files: l('Find configuration files', '查找配置文件'),
    create: l('Create a configuration', '创建配置'),
    load: l('Load a CFG', '加载 CFG'),
    backup: l('Backup and recovery', '备份与恢复'),
    faq: l('Frequently asked questions', '常见问题'),
  }
  const faq = [
    [
      l('Can I start without files?', '可以不导入文件直接开始吗？'),
      l(
        'Start editing creates a workspace using local presets. You can adjust the values and download a CFG immediately.',
        '选择直接编辑即可使用本地预设创建工作区。你可以修改数值并直接下载 CFG。',
      ),
    ],
    [
      l('Do I need to run the CFG on every launch?', '每次启动都要执行 CFG 吗？'),
      l(
        'CS2 retains many settings between launches. Use the Steam launch option to reapply your CFG each time you launch the game.',
        '游戏会保存许多配置。若希望每次启动时重新应用指定的 CFG，可使用 Steam 启动项。',
      ),
    ],
    [
      l('Why might a command fail in game?', '为什么某条指令在游戏中不能执行？'),
      l(
        'Server authority, command flags, and input restrictions affect which commands CS2 accepts. See the raw flags in the parameter database.',
        '服务器权限、指令标志和输入限制会影响可执行性。可在参数数据库中查看游戏标记。',
      ),
    ],
    [
      l('Does deleting a CFG restore my original settings?', '删除 CFG 会恢复原有设置吗？'),
      l(
        'Changes that CS2 already saved remain in effect. Follow the backup and recovery steps to restore your earlier configuration.',
        'CS2 已保存的修改会继续生效。请按备份与恢复步骤恢复原有配置。',
      ),
    ],
    [
      l('Are my files uploaded?', '我的文件会被上传吗？'),
      l(
        'File reads, parsing, editing, and downloads happen locally in your browser. Auto-save stores a structured draft on this device.',
        '文件读取、解析、编辑及下载均在本地浏览器中完成。自动保存将结构化草稿保存于本机。',
      ),
    ],
  ]
  return (
    <main className="page-wide guide-page cfg-guide-page">
      <ReturnLink
        fallback={legacySection === 'files' || target === 'files' ? '/' : (editorLink ?? '/')}
      />
      <PageHeader
        title={l('Configuration guide', '配置使用指南')}
        description={l(
          'Find your CS2 files, apply an export, and keep a restorable backup.',
          '查找 CS2 文件、应用导出配置，并保留可恢复的备份。',
        )}
      />
      <div className="cfg-guide-layout">
        <nav aria-label={l('Guide sections', '指南目录')} className="cfg-guide-nav">
          {sectionIds.map((id) => (
            <Pressable key={id} asChild feedback="subtle">
              <Link
                to={{ pathname: '/guide', search, hash: id }}
                replace
                state={state}
                aria-current={active === id ? 'location' : undefined}
                onClick={(event) => {
                  if (
                    !event.defaultPrevented &&
                    !event.altKey &&
                    !event.ctrlKey &&
                    !event.metaKey &&
                    !event.shiftKey
                  )
                    requestedSection.current = id
                }}
              >
                {titles[id]}
              </Link>
            </Pressable>
          ))}
        </nav>
        <article className="cfg-guide-article" ref={article}>
          <section id="files">
            <h2>
              <FolderOpen size={19} /> {titles.files}
            </h2>
            <p>
              {l(
                'Open your Steam install folder. Replace the account ID with the numeric folder for your account.',
                '打开 Steam 安装目录，将账号 ID 替换为你自己的数字账号目录。',
              )}
            </p>
            <CopySnippet
              text={userFiles}
              label={l('Copy local configuration path', '复制本地配置路径')}
            />
            <p>
              {l(
                'Common file names vary by account and game version.',
                '常见文件名因账号及游戏版本而异。',
              )}
            </p>
            <ul>
              {[
                ['cs2_user_convars_0_slot0.vcfg', l('Personal game settings', '个人游戏设置')],
                ['cs2_user_keys_0_slot0.vcfg', l('Key bindings', '按键绑定')],
                ['cs2_machine_convars.vcfg', l('Machine-level settings', '机器级设置')],
              ].map(([file, description]) => (
                <li key={file}>
                  <code>{file}</code> · {description}
                </li>
              ))}
            </ul>
          </section>
          <section id="create">
            <h2>
              <UploadCloud size={19} /> {titles.create}
            </h2>
            <p>
              {l(
                'Import an existing VCFG or CFG, or start editing from local presets. When you finish editing, use Export CFG to generate your file.',
                '可以导入现有的 VCFG 或 CFG，也可以从本地预设直接开始编辑。修改完成后，选择导出 CFG 来生成文件。',
              )}
            </p>
            <Pressable asChild feedback="subtle">
              <Link className="back-link" to="/import" state={returnContext}>
                {l('Import files', '导入配置文件')} <ArrowUpRight size={15} />
              </Link>
            </Pressable>
          </section>
          <section id="load">
            <h2>
              <Terminal size={19} /> {titles.load}
            </h2>
            <p>
              {l(
                'Place the downloaded file in the game’s cfg folder. Your Steam library may be in a different location. Enable the developer console in CS2, then open it and run the command below.',
                '将下载的文件放进游戏 cfg 目录。你的 Steam 库可能位于其他位置。在 CS2 中启用并打开开发者控制台，再执行下方指令。',
              )}
            </p>
            <CopySnippet
              text={gameFiles}
              label={l('Copy game configuration path', '复制游戏配置路径')}
            />
            <p>
              {actualFilename
                ? l('Console command for your current export', '当前导出文件的控制台指令')
                : l('Example using myconfig.cfg', '使用 myconfig.cfg 的示例')}
            </p>
            <CopySnippet
              text={loadCommand(guideFilename)}
              label={l('Copy console command', '复制控制台指令')}
            />
            <p>
              {l(
                'To apply the file every time CS2 starts, add this command to your Steam launch options.',
                '如需在每次启动 CS2 时应用此文件，请将下方指令加入 Steam 启动项。',
              )}
            </p>
            <CopySnippet
              text={loadCommand(guideFilename, true)}
              label={l('Copy launch option', '复制启动项')}
            />
            <p>
              {l(
                'Running exec changes current game settings and CS2 may automatically save many of those changes. Removing the file or launch option leaves saved settings in place. This also applies when host_writeconfig is omitted.',
                '运行 exec 会修改当前设置，CS2 可能会自动保存其中许多修改。删除文件或启动项不会撤销已有设置。不运行 host_writeconfig 时同样如此。',
              )}
            </p>
          </section>
          <section id="backup">
            <h2>
              <ShieldCheck size={19} /> {titles.backup}
            </h2>
            <ol>
              <li>
                {l(
                  'Back up the original cfg directory before applying a different configuration.',
                  '应用其他配置前，备份原始 cfg 目录。',
                )}
              </li>
              <li>{l('Fully exit CS2 before restoring the backup.', '恢复前完全退出 CS2。')}</li>
              <li>
                {l(
                  'Check whether Steam Cloud has overwritten any files.',
                  '检查 Steam 云同步是否覆盖文件。',
                )}
              </li>
              <li>
                {l(
                  'Launch CS2 and verify the resulting game settings.',
                  '启动 CS2 后核对实际游戏设置。',
                )}
              </li>
            </ol>
          </section>
          <section id="faq">
            <h2>
              <FileCode2 size={19} /> {titles.faq}
            </h2>
            {faq.map(([question, answer]) => (
              <details className="motion-details" key={question}>
                <Pressable asChild feedback="subtle" split>
                  <summary>
                    <PressPart>{question}</PressPart>
                    <PressPart>
                      <ChevronRight className="motion-chevron" size={16} aria-hidden="true" />
                    </PressPart>
                  </summary>
                </Pressable>
                <p>{answer}</p>
              </details>
            ))}
          </section>
        </article>
      </div>
    </main>
  )
}
