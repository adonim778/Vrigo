import { LEGACY_STORAGE_PREFIXES } from './legacy'

/** Copies preferences saved by earlier builds to the `vrigo_` keys, never overwriting. */
export function migrateLegacyStorage(storage: {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}): void {
  for (const key of Object.keys(storage)) {
    const prefix = LEGACY_STORAGE_PREFIXES.find((p) => key.startsWith(p))
    if (!prefix) continue
    const next = 'vrigo_' + key.slice(prefix.length)
    const value = storage.getItem(key)
    if (value !== null && storage.getItem(next) === null) storage.setItem(next, value)
  }
}
