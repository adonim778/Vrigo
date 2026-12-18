import { describe, it, expect, afterEach } from 'vitest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { findProjectManifest, getProjectMetadataPath, syncManifestCopies } from '../src/main/services/projectFiles'
import { migrateLegacyStorage } from '../src/shared/legacyStorage'

let dir = ''
const makeDir = (): string => (dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vrigo-compat-')))
afterEach(() => dir && fs.rmSync(dir, { recursive: true, force: true }))

describe('data from earlier builds', () => {
  it('opens books whose manifest has an old name', () => {
    for (const name of ['prigo.json', 'yazador.json', 'novelia.json']) {
      makeDir()
      fs.writeFileSync(path.join(dir, name), '{}')
      expect(getProjectMetadataPath(dir)).toBe(path.join(dir, name))
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('names new manifests vrigo.json and never adds copies', async () => {
    makeDir()
    expect(findProjectManifest(dir)).toBeNull()
    const primary = getProjectMetadataPath(dir)
    expect(path.basename(primary)).toBe('vrigo.json')
    fs.writeFileSync(primary, '{}')
    await syncManifestCopies(dir, primary, { title: 'x' })
    expect(fs.readdirSync(dir)).toEqual(['vrigo.json'])
  })

  it('copies old preference keys without overwriting new ones', () => {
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
