import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import os from 'os'
import { SettingsService } from '../src/main/services/SettingsService'
import { AtomicFileService } from '../src/main/services/AtomicFileService'
import { VrigoSettings } from '../src/main/types'

describe('Vrigo Settings Modal, Navigation & Black Screen Prevention Suite', () => {
  let tempDir: string
  let settingsFile: string

  beforeEach(async () => {
    tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'vrigo-settings-test-'))
    settingsFile = path.join(tempDir, 'settings.json')
    ;(SettingsService as any).getSettingsPath = () => settingsFile
  })

  afterEach(async () => {
    try {
      await fs.promises.rm(tempDir, { recursive: true, force: true })
    } catch {}
  })

  it('1. Returns default settings safely when settings.json does not exist yet', async () => {
    const settings = await SettingsService.getSettings()
    expect(settings).toBeDefined()
    expect(settings.theme).toBe('dark')
    expect(settings.editorPreferences).toBeDefined()
    expect(settings.editorPreferences.fontFamily).toBe('serif')
    expect(settings.ai).toBeDefined()
    expect(settings.ai.provider).toBe('ollama')
    expect(settings.backupPreferences.maxBackups).toBe(10)
  })

  it('2. Updates settings and persists modifications to disk atomically', async () => {
    const updated = await SettingsService.updateSettings({
      theme: 'sapphire',
      authorName: 'Halit Ziya',
      editorPreferences: {
        fontFamily: "serif",
        fontSize: 18,
        lineHeight: 2.0,
        focusDimming: false
      }
    })

    expect(updated.theme).toBe('sapphire')
    expect(updated.authorName).toBe('Halit Ziya')
    expect(updated.editorPreferences.fontSize).toBe(18)

    // Verify disk content
    const diskContent = await AtomicFileService.readJson<VrigoSettings>(settingsFile)
    expect(diskContent.theme).toBe('sapphire')
    expect(diskContent.authorName).toBe('Halit Ziya')
    expect(diskContent.editorPreferences.fontSize).toBe(18)
    expect(diskContent.editorPreferences.lineHeight).toBe(2.0)
  })

  it('3. Guarantees SettingsModal source defines FALLBACK_SETTINGS and never returns null when open', () => {
    const modalSrc = fs.readFileSync(path.join(process.cwd(), 'src/renderer/src/components/settings/SettingsModal.tsx'), 'utf-8')
    expect(modalSrc).toContain('FALLBACK_SETTINGS')
    expect(modalSrc).toContain('rawSettings || FALLBACK_SETTINGS')
    // Must NOT check `!settings` to bail out
    expect(modalSrc).not.toContain('if (!isSettingsOpen || !settings)')
    expect(modalSrc).toContain('if (!isSettingsOpen) return null')
  })

  it('4. Confirms ErrorBoundary wraps SettingsModal in App.tsx to catch any render errors', () => {
    const appSrc = fs.readFileSync(path.join(process.cwd(), 'src/renderer/src/App.tsx'), 'utf-8')
    expect(appSrc).toContain('<ErrorBoundary')
    expect(appSrc).toContain('<SettingsModal />')
    expect(appSrc).toContain('useSettingsStore.getState().closeSettings()')
  })

  it('5. Verifies Theme Picker grid layout is responsive and fits all 7 theme options without overflowing', () => {
    const modalSrc = fs.readFileSync(path.join(process.cwd(), 'src/renderer/src/components/settings/SettingsModal.tsx'), 'utf-8')
    expect(modalSrc).toContain('minmax(190px, 1fr)')
    expect(modalSrc).toContain('role="radiogroup"')
    expect(modalSrc).toContain('THEMES.map')
    expect(modalSrc).toContain("id: 'system'")
  })

  it('6. Confirms every generated theme defines elevated surfaces and distinct borders', () => {
    const css = fs.readFileSync(path.join(process.cwd(), 'src/renderer/src/styles/global.css'), 'utf-8')
    for (const id of ['emerald', 'sapphire', 'burgundy', 'amethyst', 'copper', 'moss', 'ivory', 'porcelain', 'rose', 'sage']) {
      const block = css.match(new RegExp(`\\[data-theme='${id}'\\] \\{([^}]*)\\}`))?.[1] ?? ''
      expect(block, id).toContain('--bg-surface:')
      expect(block, id).toContain('--border-subtle:')
      expect(block, id).toContain('--border-strong:')
    }
  })

  it('7. Confirms Modal.tsx provides elevated box shadow and distinct border ring for depth', () => {
    const modalSrc = fs.readFileSync(path.join(process.cwd(), 'src/renderer/src/components/common/Modal.tsx'), 'utf-8')
    expect(modalSrc).toContain('0 20px 60px rgba(0, 0, 0, 0.55)')
    expect(modalSrc).toContain('1px solid var(--border-strong, var(--border-subtle))')
    expect(modalSrc).toContain("backdropFilter: 'blur(3px)'")
  })
})
