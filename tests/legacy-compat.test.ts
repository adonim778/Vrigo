import { describe, it, expect } from 'vitest'
import { migrateLegacyStorage } from '../src/shared/legacyStorage'

describe('preferences from earlier builds', () => {
  it('copies old keys without overwriting new ones', () => {
    const store: Record<string, string> = { prigo_theme: 'ivory', prigo_daily_goal: '900', vrigo_daily_goal: '500' }
    const storage = new Proxy(store, {
      get: (t, k: string) =>
        k === 'getItem' ? (key: string) => t[key] ?? null
          : k === 'setItem' ? (key: string, v: string) => void (t[key] = v)
          : t[k]
    }) as unknown as Storage
    migrateLegacyStorage(storage)
    expect(store.vrigo_theme).toBe('ivory')
    expect(store.vrigo_daily_goal).toBe('500')
  })
})
