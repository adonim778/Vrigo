import type { ThemeSetting } from '../../../shared/themes'
import { create } from 'zustand'
import { VrigoSettings, EditorPreferences, AISettings, BackupPreferences, Language, WritingMacro } from '../types'
import { useI18nStore } from '../i18n/i18nStore'
import { useThemeStore } from './themeStore'

interface SettingsStoreState {
  settings: VrigoSettings | null
  isLoading: boolean
  isSettingsOpen: boolean
  activeTab: 'general' | 'editor' | 'theme' | 'ai' | 'storage' | 'shortcuts' | 'about' | 'writing' | 'backup'
  openSettings: (tab?: 'general' | 'editor' | 'theme' | 'ai' | 'storage' | 'shortcuts' | 'about' | 'writing' | 'backup') => void
  closeSettings: () => void
  loadSettings: () => Promise<void>
  setLanguage: (lang: Language) => Promise<void>
  setTheme: (theme: ThemeSetting) => Promise<void>
  updateEditorPreferences: (prefs: Partial<EditorPreferences>) => Promise<void>
  updateAi: (ai: Partial<AISettings>) => Promise<void>
  updateBackupPreferences: (prefs: Partial<BackupPreferences>) => Promise<void>
  updateShortcuts: (shortcuts: Record<string, string>) => Promise<void>
  updateWritingMacros: (macros: WritingMacro[]) => Promise<void>
  setAnimationsEnabled: (enabled: boolean) => Promise<void>
  setAuthorName: (name: string) => Promise<void>
  updateSettings: (newSettings: Partial<VrigoSettings>) => Promise<void>
}

const getApi = () => (window as any).vrigoApi

/** Writes just these settings on top of what is on disk now. */
async function saveOnly(patch: Partial<VrigoSettings>): Promise<void> {
  const api = getApi()
  const fresh = await api?.getSettings?.()
  if (fresh?.success && fresh.data) await api.saveSettings({ ...fresh.data, ...patch })
}

export const useSettingsStore = create<SettingsStoreState>((set, get) => ({
  settings: null,
  isLoading: false,
  isSettingsOpen: false,
  activeTab: 'general',

  openSettings: (tab = 'general') => set({ isSettingsOpen: true, activeTab: tab }),
  closeSettings: () => set({ isSettingsOpen: false }),

  loadSettings: async () => {
    set({ isLoading: true })
    try {
      const api = getApi()
      if (api?.getSettings) {
        const res = await api.getSettings()
        if (res.success && res.data) {
          set({ settings: res.data })
          if (res.data.language) {
            useI18nStore.getState().setLanguage(res.data.language)
          }
        }
      }
    } finally {
      set({ isLoading: false })
    }
  },

  setLanguage: async (lang: Language) => {
    const current = get().settings
    if (current) {
      set({ settings: { ...current, language: lang } })
    }
    useI18nStore.getState().setLanguage(lang)
    const api = getApi()
    if (api?.setLanguage) {
      await api.setLanguage(lang)
    }
  },

  setTheme: async (theme: ThemeSetting) => {
    const current = get().settings
    if (current) {
      set({ settings: { ...current, theme } })
    }
    useThemeStore.getState().setTheme(theme)
    const api = getApi()
    if (api?.setTheme) {
      await api.setTheme(theme)
    }
  },

  updateEditorPreferences: async (prefs: Partial<EditorPreferences>) => {
    const current = get().settings
    if (!current) return
    const updated = { ...current.editorPreferences, ...prefs }
    set({ settings: { ...current, editorPreferences: updated } })
    const api = getApi()
    if (api?.updateEditorPreferences) {
      await api.updateEditorPreferences(prefs)
    }
  },

  updateAi: async (ai: Partial<AISettings>) => {
    const current = get().settings
    if (!current) return
    const updated = { ...current.ai, ...ai }
    set({ settings: { ...current, ai: updated } })
    const api = getApi()
    if (api?.updateAi) {
      await api.updateAi(ai)
    }
  },

  updateBackupPreferences: async (prefs: Partial<BackupPreferences>) => {
    const current = get().settings
    if (!current) return
    const updated = { ...current.backupPreferences, ...prefs }
    set({ settings: { ...current, backupPreferences: updated } })
    const api = getApi()
    if (api?.updateBackupPreferences) {
      await api.updateBackupPreferences(prefs)
    }
  },

  updateShortcuts: async (shortcuts: Record<string, string>) => {
    const current = get().settings
    if (!current) return
    const updated = { ...current, shortcuts: { ...(current.shortcuts || {}), ...shortcuts } }
    set({ settings: updated })
    const api = getApi()
    if (api?.saveSettings) {
      await saveOnly({ shortcuts: updated.shortcuts })
    }
  },

  updateWritingMacros: async (macros: WritingMacro[]) => {
    const current = get().settings
    if (!current) return
    const updated = { ...current, writingMacros: macros }
    set({ settings: updated })
    const api = getApi()
    if (api?.saveSettings) {
      await saveOnly({ writingMacros: macros })
    }
  },

  setAnimationsEnabled: async (enabled: boolean) => {
    const current = get().settings
    if (!current) return
    const updated = { ...current, animationsEnabled: enabled }
    set({ settings: updated })
    const api = getApi()
    if (api?.saveSettings) {
      await saveOnly({ animationsEnabled: enabled })
    }
  },

  setAuthorName: async (name: string) => {
    const current = get().settings
    if (!current) return
    const updated = { ...current, authorName: name }
    set({ settings: updated })
    const api = getApi()
    if (api?.saveSettings) {
      await saveOnly({ authorName: name })
    }
  },

  updateSettings: async (newSettings: Partial<VrigoSettings>) => {
    const current = get().settings
    if (!current) return
    const updated = { ...current, ...newSettings }
    set({ settings: updated })
    const api = getApi()
    if (api?.saveSettings) {
      await saveOnly(newSettings)
    }
  }
}))
