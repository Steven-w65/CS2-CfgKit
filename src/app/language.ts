import { useApp } from './store'
import type { Localized } from '../domain'

export type Language = 'en' | 'zh'
export const commandAliasLabel: Localized = { en: 'Alias', zh: '指令别名' }

const languageHelpers: Record<
  Language,
  {
    l: (en: string, zh: string) => string
    label: (value: Localized) => string
  }
> = {
  en: { l: (en) => en, label: (value) => value.en },
  zh: { l: (_en, zh) => zh, label: (value) => value.zh },
}

const messages = {
  en: {
    guide: 'Guide',
    settings: 'Settings',
    export: 'Export CFG',
    preview: 'CFG preview',
    editor: 'Back to editor',
  },
  zh: {
    guide: '使用指南',
    settings: '设置',
    export: '导出 CFG',
    preview: 'CFG 预览',
    editor: '返回编辑器',
  },
} satisfies Record<Language, Record<string, string>>

export function useLanguage() {
  const lang = useApp((state) => state.preferences.lang)
  return {
    lang,
    ...languageHelpers[lang],
    t: (key: keyof typeof messages.en) => messages[lang][key],
  } as const
}
