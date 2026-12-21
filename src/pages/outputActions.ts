import { copyWithNotice, notify } from '../app/notices'
import { useLanguage } from '../app/language'
import { useApp } from '../app/store'

export { useCopyFeedback } from '../components/useCopyFeedback'

export function downloadText(name: string, text: string | Blob, mime = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(typeof text === 'string' ? new Blob([text], { type: mime }) : text)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  try {
    link.click()
  } finally {
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}

export function useOutputActions() {
  const { l } = useLanguage()
  const markExported = useApp((state) => state.markExported)
  return {
    copy: async (text: string, isCfg = true) => {
      const success = await copyWithNotice(
        text,
        l('Copied to clipboard.', '已复制到剪贴板。'),
        l(
          'Clipboard access failed. Select the text and copy it manually.',
          '无法访问剪贴板。请选择文字并手动复制。',
        ),
      )
      if (success && isCfg) markExported()
      return success
    },
    download: (name: string, text: string | Blob, mime?: string, isCfg = false) => {
      try {
        downloadText(name, text, mime)
        notify(l('Download started.', '已开始下载。'))
        if (isCfg) markExported()
        return true
      } catch {
        notify(
          l(
            'Download could not start. Check your browser permissions.',
            '无法开始下载。请检查浏览器权限。',
          ),
          'error',
        )
        return false
      }
    },
  }
}
