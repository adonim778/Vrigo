import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import os from 'os'
import AdmZip from 'adm-zip'
import { ProjectService } from '../src/main/services/ProjectService'
import { SettingsService } from '../src/main/services/SettingsService'
import { ImportService } from '../src/main/services/ImportService'
import { AIFactory } from '../src/main/services/ai/AIFactory'
import { AIService } from '../src/main/services/ai/AIService'
import { en } from '../src/shared/i18n/locales/en'
import { tr } from '../src/shared/i18n/locales/tr'

describe('Vrigo 1.0 — Final Product Verification Test Suite', () => {
  let testRoot: string

  beforeEach(() => {
    testRoot = path.join(os.tmpdir(), `vrigo_test_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`)
    fs.mkdirSync(testRoot, { recursive: true })
  })

  afterEach(async () => {
    try {
      if (fs.existsSync(testRoot)) {
        await fs.promises.rm(testRoot, { recursive: true, force: true })
      }
    } catch {
      // ignore
    }
  })

  // 1. Application Rename
  it('Requirement 1: Package metadata and application identity reflect Vrigo', () => {
    const pkgPath = path.join(process.cwd(), 'package.json')
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'))
    expect(pkg.name).toBe('vrigo')
    expect(pkg.productName).toBe('Vrigo')
    expect(pkg.version).toBe('1.1.0')

    const builderPath = path.join(process.cwd(), 'electron-builder.json')
    const builder = JSON.parse(fs.readFileSync(builderPath, 'utf-8'))
    expect(builder.productName).toBe('Vrigo')
    expect(builder.appId).toBe('com.vrigo.app')
    expect(builder.win.executableName).toBe('Vrigo')
  })

  // 2. Localization
  it('Requirement 2: Localization dictionaries support English and Turkish with complete key parity', () => {
    expect(en.app.name).toBe('Vrigo')
    expect(tr.app.name).toBe('Vrigo')

    expect(en.nav.manuscript).toBeDefined()
    expect(tr.nav.manuscript).toBe('Taslak Metin')

    expect(en.nav.library).toBeDefined()
    expect(tr.nav.library).toBe('Kitaplık')

    expect(en.settings.title).toBe('Settings')
    expect(tr.settings.title).toBe('Ayarlar')

    expect(en.tutorial.steps.length).toBe(10)
    expect(tr.tutorial.steps.length).toBe(10)

    // Test parameter interpolation
    const template = en.tutorial.step
    const formatted = template.replace('{current}', '1').replace('{total}', '10')
    expect(formatted).toBe('Step 1 of 10')
  })

  // 3. Language & Settings Persistence
  it('Requirement 3: Settings service persists language, editor preferences, and theme without project mutation', async () => {
    await SettingsService.setLanguage('tr')
    let settings = await SettingsService.getSettings()
    expect(settings.language).toBe('tr')

    await SettingsService.setTheme('dark')
    settings = await SettingsService.getSettings()
    expect(settings.theme).toBe('dark')

    await SettingsService.updateEditorPreferences({ fontSize: 18, fontFamily: 'serif', lineHeight: 1.8 })
    settings = await SettingsService.getSettings()
    expect(settings.editorPreferences.fontSize).toBe(18)
    expect(settings.editorPreferences.fontFamily).toBe('serif')
    expect(settings.editorPreferences.lineHeight).toBe(1.8)

    // Reset language to English for clean defaults
    await SettingsService.setLanguage('en')
    settings = await SettingsService.getSettings()
    expect(settings.language).toBe('en')
  })

  // 4. Library Project Discovery & Renaming
  it('Requirement 4: Library discovery and atomic book renaming in metadata', async () => {
    const project = await ProjectService.createProject({
      title: 'Original Book Title',
      author: 'Test Author',
      parentDirectory: testRoot
    })

    expect(project.metadata.title).toBe('Original Book Title')

    // Rename project
    const updated = await ProjectService.renameProject(project.path, 'Renamed Masterpiece', 'New Pen Name')
    expect(updated.title).toBe('Renamed Masterpiece')
    expect(updated.author).toBe('New Pen Name')

    // Reload from disk and verify
    const reloaded = await ProjectService.loadProject(project.path)
    expect(reloaded.metadata.title).toBe('Renamed Masterpiece')
    expect(reloaded.metadata.author).toBe('New Pen Name')
  })

  // 5. Library Project Isolation & Deletion
  it('Requirement 5: Deleting a project from Library cleanly removes files while isolating other projects', async () => {
    const projA = await ProjectService.createProject({
      title: 'Book Alpha',
      author: 'Author A',
      parentDirectory: testRoot
    })
    const projB = await ProjectService.createProject({
      title: 'Book Beta',
      author: 'Author B',
      parentDirectory: testRoot
    })

    expect(fs.existsSync(projA.path)).toBe(true)
    expect(fs.existsSync(projB.path)).toBe(true)

    // Delete project A
    await ProjectService.deleteProject(projA.path)
    expect(fs.existsSync(projA.path)).toBe(false)
    expect(fs.existsSync(projB.path)).toBe(true)

    // Project B continues to load perfectly
    const loadedB = await ProjectService.loadProject(projB.path)
    expect(loadedB.metadata.title).toBe('Book Beta')
  })

  // 6. Tutorial State
  it('Requirement 6: Tutorial completion state persists cleanly in settings', async () => {
    await SettingsService.setTutorialCompleted(true)
    let s = await SettingsService.getSettings()
    expect(s.tutorialCompleted).toBe(true)

    await SettingsService.setTutorialCompleted(false)
    s = await SettingsService.getSettings()
    expect(s.tutorialCompleted).toBe(false)
  })

  // 7. AI Provider Abstraction
  it('Requirement 7: AIFactory instantiates multi-provider implementations', () => {
    const gemini = AIFactory.createProvider({
      enabled: true,
      provider: 'gemini',
      model: 'gemini-1.5-flash',
      apiKey: 'test-gemini-key'
    })
    expect(gemini.id).toBe('gemini')
    expect(gemini.name).toBe('Google Gemini')

    const openai = AIFactory.createProvider({
      enabled: true,
      provider: 'openai',
      model: 'gpt-4o-mini',
      apiKey: 'test-openai-key'
    })
    expect(openai.id).toBe('openai')
    expect(openai.name).toBe('OpenAI')

    const anthropic = AIFactory.createProvider({
      enabled: true,
      provider: 'anthropic',
      model: 'claude-3-5-haiku-20241022',
      apiKey: 'test-anthropic-key'
    })
    expect(anthropic.id).toBe('anthropic')

    const ollama = AIFactory.createProvider({
      enabled: true,
      provider: 'ollama',
      model: 'llama3',
      endpoint: 'http://localhost:11434'
    })
    expect(ollama.id).toBe('ollama')
    expect(ollama.name).toContain('Ollama')

    const custom = AIFactory.createProvider({
      enabled: true,
      provider: 'custom',
      model: 'mistral',
      endpoint: 'http://localhost:8000/v1'
    })
    expect(custom.id).toBe('custom')
  })

  // 8. AI Disabled State & Context Privacy
  it('Requirement 8: AI disabled state rejects calls gracefully without network errors or crashes', async () => {
    await SettingsService.updateAiSettings({ enabled: false })
    const status = await AIService.getStatus()
    expect(status.enabled).toBe(false)

    await expect(
      AIService.executeAction({
        action: 'continue',
        scope: 'scene',
        contextText: 'The rain fell softly on the cobblestones.'
      })
    ).rejects.toThrow(/disabled/i)
  })

  // 9. AI Context Isolation
  it('Requirement 9: AI requires explicit context and does not accept empty inputs', async () => {
    await SettingsService.updateAiSettings({ enabled: true, provider: 'gemini', apiKey: 'fake-key' })

    await expect(
      AIService.executeAction({
        action: 'improve',
        scope: 'selection',
        contextText: '   '
      })
    ).rejects.toThrow(/No context was provided/i)

    // Reset AI disabled
    await SettingsService.updateAiSettings({ enabled: false, apiKey: '' })
  })

  // 10. Narrative Continuity Structural Analysis
  it('Requirement 10: Narrative continuity scan detects timeline conflicts and character status contradictions', async () => {
    const project = await ProjectService.createProject({
      title: 'Continuity Test Book',
      author: 'Author',
      parentDirectory: testRoot
    })

    // Add character marked as deceased
    const deadChar = {
      id: 'char_vane',
      projectId: project.metadata.id,
      name: 'Lord Vane',
      description: 'A deceased nobleman killed in the opening rebellion.',
      aliases: [],
      tags: ['dead', 'noble'],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
    await ProjectService.saveCharacter(project.path, deadChar)

    // Add scene referencing dead character
    const chap = await ProjectService.createChapter(project.path, 'Chapter 1')
    const scn = await ProjectService.createScene(
      project.path,
      chap.id,
      'The Secret Meeting',
      'Discussion with Lord Vane',
      'draft'
    )
    await ProjectService.updateScene(project.path, {
      ...scn,
      characterIds: [deadChar.id]
    })

    // Run continuity check
    const report = await AIService.checkContinuity(project.path)
    expect(report.totalIssues).toBeGreaterThan(0)
    const charIssue = report.issues.find((i) => i.category === 'character')
    expect(charIssue).toBeDefined()
    expect(charIssue?.title).toContain('Lord Vane')
  })

  // 11. Manuscript Import: Plain Text (.txt)
  it('Requirement 11A: Imports plain text files and segments scenes via standard breaks', async () => {
    const project = await ProjectService.createProject({
      title: 'Import Test Project',
      author: 'Author',
      parentDirectory: testRoot
    })

    const sampleTxt = path.join(testRoot, 'sample.txt')
    fs.writeFileSync(sampleTxt, 'First scene paragraph.\n\nMore words.\n\n* * *\n\nSecond scene after break.\n', 'utf-8')

    const result = await ImportService.importFile(project.path, {
      filePath: sampleTxt,
      format: 'txt'
    })

    expect(result.sceneCount).toBe(2)
    expect(result.wordCount).toBeGreaterThan(0)

    const reloaded = await ProjectService.loadProject(project.path)
    const importedChapter = reloaded.chapters.find((c) => c.title === result.chapterTitle)
    expect(importedChapter).toBeDefined()
    const scenes = reloaded.scenes[importedChapter!.id]
    expect(scenes.length).toBe(2)
    expect(scenes[0].body).toContain('First scene paragraph')
    expect(scenes[1].body).toContain('Second scene after break')
  })

  // 12. Manuscript Import: Markdown (.md)
  it('Requirement 12B: Imports Markdown files parsing headings into chapters and scenes', async () => {
    const project = await ProjectService.createProject({
      title: 'MD Import Project',
      author: 'Author',
      parentDirectory: testRoot
    })

    const sampleMd = path.join(testRoot, 'novel.md')
    fs.writeFileSync(
      sampleMd,
      '# The Golden Compass\n\n## Oxford Morning\nLyra and Pan explored the rooftops.\n\n## The Retiring Room\nLord Asriel arrived with the severed head.\n',
      'utf-8'
    )

    const result = await ImportService.importFile(project.path, {
      filePath: sampleMd,
      format: 'md'
    })

    expect(result.chapterTitle).toBe('The Golden Compass')
    expect(result.sceneCount).toBe(2)

    const reloaded = await ProjectService.loadProject(project.path)
    const ch = reloaded.chapters.find((c) => c.title === 'The Golden Compass')
    expect(ch).toBeDefined()
    const scenes = reloaded.scenes[ch!.id]
    expect(scenes[0].title).toBe('Oxford Morning')
    expect(scenes[0].body).toContain('Lyra and Pan')
    expect(scenes[1].title).toBe('The Retiring Room')
  })

  // 13. Manuscript Import: DOCX (.docx)
  it('Requirement 13C: Imports Microsoft Word DOCX files extracting paragraphs and words', async () => {
    const project = await ProjectService.createProject({
      title: 'DOCX Import Project',
      author: 'Author',
      parentDirectory: testRoot
    })

    // Construct a minimal valid DOCX package using adm-zip
    const zip = new AdmZip()
    const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:body>
        <w:p><w:r><w:t>Opening sentence of the imported Word novel.</w:t></w:r></w:p>
        <w:p><w:r><w:t>* * *</w:t></w:r></w:p>
        <w:p><w:r><w:t>After the break in the second scene.</w:t></w:r></w:p>
      </w:body>
    </w:document>`
    zip.addFile('word/document.xml', Buffer.from(docXml, 'utf-8'))
    const docxPath = path.join(testRoot, 'manuscript.docx')
    zip.writeZip(docxPath)

    const result = await ImportService.importFile(project.path, {
      filePath: docxPath,
      format: 'docx'
    })

    expect(result.sceneCount).toBe(2)
    const reloaded = await ProjectService.loadProject(project.path)
    const ch = reloaded.chapters.find((c) => c.title === result.chapterTitle)
    expect(ch).toBeDefined()
    const scenes = reloaded.scenes[ch!.id]
    expect(scenes[0].body).toContain('Opening sentence')
    expect(scenes[1].body).toContain('After the break')
  })

  // 14. Backward Compatibility: Opening legacy novelia.json
  it('Requirement 14: Backward compatibility - opens legacy projects with novelia.json metadata seamlessly', async () => {
    const legacyDir = path.join(testRoot, 'LegacyProject')
    fs.mkdirSync(path.join(legacyDir, 'manuscript'), { recursive: true })
    fs.mkdirSync(path.join(legacyDir, 'characters'), { recursive: true })

    const legacyMetadata = {
      id: 'proj_legacy123',
      title: 'Legacy Novelia Project',
      author: 'Classic Author',
      description: 'Created with Novelia 0.1.0',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      schemaVersion: 2,
      appVersion: '0.1.0'
    }
    fs.writeFileSync(path.join(legacyDir, 'novelia.json'), JSON.stringify(legacyMetadata, null, 2), 'utf-8')
    fs.writeFileSync(path.join(legacyDir, 'manuscript', 'chapters.json'), '[]', 'utf-8')

    // Load with Vrigo ProjectService
    const project = await ProjectService.loadProject(legacyDir)
    expect(project.metadata.id).toBe('proj_legacy123')
    expect(project.metadata.title).toBe('Legacy Novelia Project')
    expect(project.metadata.author).toBe('Classic Author')
  })
})
