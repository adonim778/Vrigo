import { create } from 'zustand'

import { normalizeTheme, isLightTheme, type ThemeId, type ThemeSetting } from '../../../shared/themes'

export type ThemeMode = ThemeSetting
export type EffectiveTheme = ThemeId

interface ThemeState {
  theme: ThemeMode
  effectiveTheme: EffectiveTheme
  setTheme: (theme: ThemeMode) => void
  initTheme: () => Promise<void>
}

/** Sets data-theme (palette) and data-mode (light/dark) on <html>. */
function applyTheme(id: EffectiveTheme): void {
  const root = document.documentElement
  root.dataset.theme = id
  root.dataset.mode = isLightTheme(id) ? 'light' : 'dark'
  root.style.colorScheme = isLightTheme(id) ? 'light' : 'dark'
}

export const useThemeStore = create<ThemeState>((set, get) => {
  const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')

  const updateEffectiveTheme = (theme: ThemeMode) => {
    const resolved = normalizeTheme(theme)
    const effective: EffectiveTheme = resolved === 'system' ? (mediaQuery.matches ? 'dark' : 'ivory') : resolved
    applyTheme(effective)
    try {
      localStorage.setItem('vrigo_theme', resolved)
    } catch (_) {}
    set({ effectiveTheme: effective, theme: resolved })
  }

  // Listen to OS theme changes
  mediaQuery.addEventListener('change', () => {
    if (get().theme === 'system') {
      updateEffectiveTheme('system')
    }
  })

  // Initial immediate restore from localStorage to avoid flash
  const cachedTheme = (typeof localStorage !== 'undefined' ? localStorage.getItem('vrigo_theme') : null) as ThemeMode | null
  const initialTheme: ThemeMode = normalizeTheme(cachedTheme)
  const initialEffective: EffectiveTheme =
    initialTheme === 'system' ? (mediaQuery.matches ? 'dark' : 'ivory') : initialTheme
  if (typeof document !== 'undefined') applyTheme(initialEffective)

  return {
    theme: initialTheme,
    effectiveTheme: initialEffective,
    initTheme: async () => {
      try {
        const api = (window as any).vrigoApi
        const result = await api?.getSettings?.()
        if (result?.success && result.data?.theme) {
          updateEffectiveTheme(result.data.theme)
        } else if (cachedTheme) {
          updateEffectiveTheme(cachedTheme)
        } else {
          updateEffectiveTheme('dark')
        }
      } catch {
        if (cachedTheme) {
          updateEffectiveTheme(cachedTheme)
        } else {
          updateEffectiveTheme('dark')
        }
      }
    },
    setTheme: (theme: ThemeMode) => {
      updateEffectiveTheme(theme)
      const api = (window as any).vrigoApi
      api?.setTheme?.(theme).catch(() => {})
    }
  }
})
