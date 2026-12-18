import { useSettingsStore } from '../store/settingsStore'

/** One switch for every AI surface. Writing tools never depend on it. */
export function useAiEnabled(): boolean {
  return useSettingsStore((s) => s.settings?.ai?.enabled !== false)
}
