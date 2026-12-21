import { useLayoutEffect } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useLanguage } from '../app/language'
import { Pressable } from '../components/Pressable'
import { validateFilename } from '../core/filename'

const internalRoute = /^\/(?:editor(?:\/[a-z-]+)?|export|preview|import|guide)?(?:\?[^#\r\n]*)?$/
const scrollPositions = new Map<string, number>()

interface ReturnContext {
  returnTo?: string
  returnLabel?: string
}

export function useReturnContext(returnLabel: string): ReturnContext {
  const { pathname, search } = useLocation()
  return { returnTo: pathname + search, returnLabel }
}

export function ReturnLink({ fallback }: { fallback: string }) {
  const { l, t } = useLanguage()
  const location = useLocation()
  const navigate = useNavigate()
  const state = location.state as ReturnContext | null
  const source =
    typeof state?.returnTo === 'string' &&
    internalRoute.test(state.returnTo) &&
    state.returnTo !== location.pathname + location.search
      ? state.returnTo
      : undefined
  const to = source ?? fallback
  const pathname = to.split('?')[0]
  const labels: Record<string, string> = {
    '/': l('Back to home', '返回首页'),
    '/import': l('Back to import', '返回导入'),
    '/export': l('Back to export', '返回导出'),
    '/preview': l('Back to preview', '返回预览'),
    '/guide': l('Back to guide', '返回指南'),
  }
  return (
    <Pressable asChild feedback="subtle">
      <Link
        className="back-link"
        to={to}
        onClick={(event) => {
          if (
            !source ||
            !window.history.state?.idx ||
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
          )
            return
          event.preventDefault()
          navigate(-1)
        }}
      >
        <ArrowLeft size={15} />
        {labels[pathname] ??
          (pathname.startsWith('/editor') ? t('editor') : state?.returnLabel || t('editor'))}
      </Link>
    </Pressable>
  )
}

export function useOutputScroll() {
  const { pathname, search } = useLocation()
  const route = pathname + search
  useLayoutEffect(() => {
    window.scrollTo({ top: scrollPositions.get(route) ?? 0, behavior: 'instant' })
    function recordPosition() {
      scrollPositions.set(route, window.scrollY)
    }
    window.addEventListener('scroll', recordPosition, { passive: true })
    return () => window.removeEventListener('scroll', recordPosition)
  }, [route])
}

export function normalizedFilename(filename: string): string | undefined {
  try {
    return validateFilename(filename)
  } catch {
    return undefined
  }
}

export function loadCommand(filename: string, launch = false): string {
  // The validated filename excludes quotes and backslashes. Quote punctuation and spaces.
  const argument = /^[a-z0-9_-]+\.cfg$/i.test(filename) ? filename : `"${filename}"`
  return `${launch ? '+' : ''}exec ${argument}`
}
