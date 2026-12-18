import { create } from 'zustand'
import { Language } from '../types'
import { en } from './locales/en'
import { tr } from './locales/tr'
import { extraEn } from './locales/extra.en'
import { extraTr } from './locales/extra.tr'
import { uiEn } from './locales/ui.en'
import { uiTr } from './locales/ui.tr'
import { autoEn } from './locales/auto.en'
import { autoTr } from './locales/auto.tr'
import { isSupportedLanguage, languageInfo } from '../../../shared/i18n/languages'

// Every other language ships as a separate chunk that loads when it is chosen.
const coreLoaders = import.meta.glob('./locales/core/*.ts') as Record<string, () => Promise<{ default: Record<string, string> }>>
const coreCache: Record<string, Record<string, string>> = {}

async function loadCore(lang: string): Promise<void> {
  if (lang === 'en' || lang === 'tr' || coreCache[lang]) return
  const loader = coreLoaders[`./locales/core/${lang}.ts`]
  if (!loader) return
  try {
    coreCache[lang] = (await loader()).default
  } catch {
    /* a missing chunk just means English */
  }
}

function applyDocumentLanguage(lang: string) {
  const info = languageInfo(lang)
  const root = document.documentElement
  root.setAttribute('lang', lang)
  root.setAttribute('dir', info.rtl ? 'rtl' : 'ltr')
}

const dictionaries: Record<string, typeof en> = { en, tr }
const flatDictionaries: Record<string, Record<string, string>> = {
  en: { ...extraEn, ...uiEn, ...autoEn },
  tr: { ...extraTr, ...uiTr, ...autoTr }
}

interface I18nState {
  language: Language
  initLanguage: () => Promise<void>
  setLanguage: (lang: Language) => Promise<void>
  t: (
    key: string,
    fallbackOrParams?: string | Record<string, string | number>,
    maybeParams?: Record<string, string | number>
  ) => string
}

function getNestedValue(obj: any, path: string): string | undefined {
  const parts = path.split('.')
  let current = obj
  for (const part of parts) {
    if (current === undefined || current === null) return undefined
    current = current[part]
  }
  return typeof current === 'string' ? current : undefined
}

export const useI18nStore = create<I18nState>((set, get) => ({
  language: 'en',

  initLanguage: async () => {
    try {
      const api = (window as any).vrigoApi
      if (api?.getSettings) {
        const res = await api.getSettings()
        if (res.success && isSupportedLanguage(res.data?.language)) {
          await loadCore(res.data.language)
          applyDocumentLanguage(res.data.language)
          set({ language: res.data.language })
        }
      }
    } catch {
      // Fallback remains 'en'
    }
  },

  setLanguage: async (lang: Language) => {
    await loadCore(lang)
    applyDocumentLanguage(lang)
    set({ language: lang })
    try {
      const api = (window as any).vrigoApi
      if (api?.setLanguage) {
        await api.setLanguage(lang)
      }
    } catch {
      // ignore
    }
  },

  t: (
    key: string,
    fallbackOrParams?: string | Record<string, string | number>,
    maybeParams?: Record<string, string | number>
  ): string => {
    const currentLang = get().language
    // Other languages answer from their core set first and only then fall back to English below.
    const activeDict = dictionaries[currentLang]
    let val =
      (activeDict ? getNestedValue(activeDict, key) : undefined) ?? flatDictionaries[currentLang]?.[key] ?? coreCache[currentLang]?.[key]
    const fallback = typeof fallbackOrParams === 'string' ? fallbackOrParams : undefined
    const params = typeof fallbackOrParams === 'object' ? fallbackOrParams : maybeParams

    if (!val) {
      val = getNestedValue(en, key) || flatDictionaries.en[key] || fallback || key
    }

    if (params) {
      for (const [k, v] of Object.entries(params)) {
        val = val.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v))
      }
    }

    return val
  }
}))

export const useTranslation = () => {
  const { language, setLanguage, t } = useI18nStore()
  return { language, setLanguage, t }
}

/** Translate outside a hook. Components still re-render on a language change, so reading the store here is safe. */
export const tt = (key: string, fallback?: string, params?: Record<string, string | number>): string =>
  useI18nStore.getState().t(key, fallback as string, params)

/** A [tr, en] label pair whose two slots both answer in the current language (for module-level tables indexed by language). */
export const bt = (key: string): [string, string] => {
  const pair = [] as unknown as [string, string]
  Object.defineProperties(pair, {
    0: { get: () => tt(key), enumerable: true },
    1: { get: () => tt(key), enumerable: true }
  })
  return pair
}
