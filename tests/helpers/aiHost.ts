import { vi } from 'vitest'
import type { VrigoSettings } from '../../src/shared/types'
import { SettingsService as appSettings } from '../../src/renderer/src/ai/host'

// Requests made by the providers go to the test's own `fetch` instead of the Rust side.
vi.mock('../../src/renderer/src/ai/net', () => ({
  aiFetch: (url: string, init?: RequestInit) => globalThis.fetch(url, init)
}))

// Held globally so the setup file and a test importing this module share one copy.
const store = globalThis as unknown as { vrigoSettings: any }

export function resetSettings(): void {
  store.vrigoSettings = {
    language: 'tr',
    recentProjects: [],
    ai: {
      enabled: true, provider: 'ollama', model: 'qwen3.5:9b', apiKey: '', endpoint: 'http://localhost:11434',
      thinkingEnabled: true, thinkingLevel: 'medium', writingMode: 'standard', maxContextTokens: 8192, permissions: { allowDocumentEdit: true, allowAppControl: true }
    }
  }
}
resetSettings()

// The same object the AI code reads from, so a test can spy on it.
export const SettingsService = Object.assign(appSettings, {
  getDefaultSettings: (): VrigoSettings => { resetSettings(); return structuredClone(store.vrigoSettings) },
  updateSettings: async (patch: any): Promise<VrigoSettings> =>
    (store.vrigoSettings = { ...store.vrigoSettings, ...patch, ai: { ...store.vrigoSettings.ai, ...(patch.ai || {}) } }),
  updateAiSettings: async (ai: any) => (store.vrigoSettings.ai = { ...store.vrigoSettings.ai, ...ai }),
  setLanguage: async (language: string) => void (store.vrigoSettings.language = language)
})

;(globalThis as any).window = Object.assign((globalThis as any).window ?? {}, {
  vrigoApi: {
    getSettings: async () => ({ success: true, data: store.vrigoSettings }),
    openProject: async () => ({ success: false, error: 'no project in this test' })
  }
})
