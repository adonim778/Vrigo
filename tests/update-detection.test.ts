import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { UpdateService } from '../src/main/services/UpdateService'

/**
 * Installs made by earlier builds (Programs\\Prigo) must still be detected,
 * as well as current ones.
 */

const svc = UpdateService as unknown as { cachedDetection: unknown; queryRegistry: { mock: { returnValue: Promise<string | null> } } }

async function makeTemp(): Promise<string> {
  return fs.promises.mkdtemp(path.join(os.tmpdir(), 'vrigo-detect-'))
}

describe('UpdateService file-system detection covers legacy AND Vrigo installs', () => {
  let temp: string

  beforeEach(() => {
    vi.spyOn(UpdateService as any, 'queryRegistry').mockResolvedValue(null)
    svc.cachedDetection = null
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    if (temp) void fs.promises.rm(temp, { recursive: true, force: true }).catch(() => undefined)
  })

  it('detects a legacy Prigo.exe install under Programs\\Prigo', async () => {
    temp = await makeTemp()
    await fs.promises.mkdir(path.join(temp, 'Programs', 'Prigo'), { recursive: true })
    await fs.promises.writeFile(path.join(temp, 'Programs', 'Prigo', 'Prigo.exe'), 'exe')
    vi.stubEnv('LOCALAPPDATA', temp)
    vi.stubEnv('ProgramFiles', path.join(temp, 'ProgramFiles'))
    vi.stubEnv('ProgramFiles(x86)', path.join(temp, 'ProgramFilesx86'))

    const detection = await UpdateService.detectExistingInstallation()
    expect(detection.isInstalled).toBe(true)
    expect(detection.installedPath).toContain('Prigo')
  })

  it('detects the new Vrigo.exe install under Programs\\Vrigo', async () => {
    temp = await makeTemp()
    await fs.promises.mkdir(path.join(temp, 'Programs', 'Vrigo'), { recursive: true })
    await fs.promises.writeFile(path.join(temp, 'Programs', 'Vrigo', 'Vrigo.exe'), 'exe')
    vi.stubEnv('LOCALAPPDATA', temp)
    vi.stubEnv('ProgramFiles', path.join(temp, 'ProgramFiles'))
    vi.stubEnv('ProgramFiles(x86)', path.join(temp, 'ProgramFilesx86'))

    const detection = await UpdateService.detectExistingInstallation()
    expect(detection.isInstalled).toBe(true)
    expect(detection.installedPath).toContain('Vrigo')
  })

  it('detects a Vrigo.exe lying in the legacy Programs\\Prigo dir (mixed upgrade state)', async () => {
    temp = await makeTemp()
    await fs.promises.mkdir(path.join(temp, 'Programs', 'Prigo'), { recursive: true })
    await fs.promises.writeFile(path.join(temp, 'Programs', 'Prigo', 'Vrigo.exe'), 'exe')
    vi.stubEnv('LOCALAPPDATA', temp)
    vi.stubEnv('ProgramFiles', path.join(temp, 'ProgramFiles'))
    vi.stubEnv('ProgramFiles(x86)', path.join(temp, 'ProgramFilesx86'))

    const detection = await UpdateService.detectExistingInstallation()
    expect(detection.isInstalled).toBe(true)
    expect(detection.installedPath).toContain('Prigo')
  })

  it('reads the version from a Vrigo install resources/app/package.json', async () => {
    temp = await makeTemp()
    await fs.promises.mkdir(path.join(temp, 'Programs', 'Vrigo'), { recursive: true })
    await fs.promises.writeFile(path.join(temp, 'Programs', 'Vrigo', 'Vrigo.exe'), 'exe')
    const appDir = path.join(temp, 'Programs', 'Vrigo', 'resources', 'app')
    await fs.promises.mkdir(appDir, { recursive: true })
    await fs.promises.writeFile(
      path.join(appDir, 'package.json'),
      JSON.stringify({ version: '1.2.0-beta.3' })
    )
    vi.stubEnv('LOCALAPPDATA', temp)
    vi.stubEnv('ProgramFiles', path.join(temp, 'ProgramFiles'))
    vi.stubEnv('ProgramFiles(x86)', path.join(temp, 'ProgramFilesx86'))

    const detection = await UpdateService.detectExistingInstallation()
    expect(detection.isInstalled).toBe(true)
    expect(detection.installedPath).toContain('Vrigo')
    expect(detection.installedVersion).toBe('1.2.0-beta.3')
    expect(detection.isUpdate).toBe(true) // 1.2.0-beta.3 != currentVersion 1.1.0
  })

  it('reports not-installed when neither legacy nor Vrigo layouts exist', async () => {
    temp = await makeTemp()
    vi.stubEnv('LOCALAPPDATA', temp)
    vi.stubEnv('ProgramFiles', path.join(temp, 'ProgramFiles'))
    vi.stubEnv('ProgramFiles(x86)', path.join(temp, 'ProgramFilesx86'))

    const detection = await UpdateService.detectExistingInstallation()
    expect(detection.isInstalled).toBe(false)
  })
})
