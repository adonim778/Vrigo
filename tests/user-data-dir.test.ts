import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import os from 'os'
import path from 'path'

const state = { appData: '', userData: '', switches: new Set<string>() }
vi.mock('electron', () => ({
  app: {
    getPath: (name: string) => (name === 'appData' ? state.appData : state.userData),
    setPath: (_name: string, value: string) => void (state.userData = value),
    commandLine: { hasSwitch: (s: string) => state.switches.has(s) }
  }
}))

const writeSettings = (folder: string): void => {
  fs.mkdirSync(path.join(state.appData, folder), { recursive: true })
  fs.writeFileSync(path.join(state.appData, folder, 'settings.json'), '{}')
}
const run = async (): Promise<string> => {
  vi.resetModules()
  await import('../src/main/userDataDir')
  return path.basename(state.userData)
}

describe('which settings folder the app uses', () => {
  beforeEach(() => {
    state.appData = fs.mkdtempSync(path.join(os.tmpdir(), 'vrigo-appdata-'))
    state.userData = path.join(state.appData, 'Vrigo')
    state.switches.clear()
  })
  afterEach(() => fs.rmSync(state.appData, { recursive: true, force: true }))

  it('is Vrigo on a fresh computer', async () => {
    expect(await run()).toBe('Vrigo')
  })

  it('keeps the earlier folder when only that one has settings', async () => {
    writeSettings('Prigo')
    expect(await run()).toBe('Prigo')
  })

  it('prefers Vrigo once it has its own settings', async () => {
    writeSettings('Prigo')
    writeSettings('Vrigo')
    expect(await run()).toBe('Vrigo')
  })

  it('respects an explicit --user-data-dir', async () => {
    writeSettings('Prigo')
    state.switches.add('user-data-dir')
    expect(await run()).toBe('Vrigo')
  })
})
