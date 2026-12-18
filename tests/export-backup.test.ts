import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import os from 'os'
import AdmZip from 'adm-zip'
import { ProjectService } from '../src/main/services/ProjectService'
import { ExportService } from '../src/main/services/ExportService'
import { AtomicFileService } from '../src/main/services/AtomicFileService'
import { Scene, ExportOptions } from '../src/main/types'

describe('Phase 3F/4A/4B — Manuscript Export, Backup & Recovery', () => {
  let tempDir: string

  beforeEach(async () => {
    tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'vrigo-finalization-test-'))
  })

  afterEach(async () => {
    try {
      await fs.promises.rm(tempDir, { recursive: true, force: true })
    } catch {
      // ignore cleanup errors
    }
  })

  // ==================== EXPORT TESTS ====================

  it('Requirement 1: Export strictly respects canonical Book -> Chapters -> Scenes order', async () => {
    const project = await ProjectService.createProject({
      title: 'Kürk Mantolu Madonna',
      author: 'Sabahattin Ali',
      parentDirectory: tempDir
    })

    const ch1 = project.chapters[0]
    const ch2 = await ProjectService.createChapter(project.path, 'Bölüm 2: Pansiyon Günleri')

    const sc1 = project.scenes[ch1.id][0]
    const sc2 = await ProjectService.createScene(project.path, ch1.id, 'Sahne 2: Tablo')
    const sc3 = await ProjectService.createScene(project.path, ch2.id, 'Sahne 1: Berlin')

    // Add prose with Turkish characters and rich text
    const updatedSc1: Scene = {
      ...sc1,
      title: 'Giriş',
      body: 'Şimdiye kadar tesadüf ettiğim insanlardan bir tanesi benim üzerimde fevkalade bir tesir bırakmıştır.'
    }
    const updatedSc2: Scene = {
      ...sc2,
      body: 'Sergideki tabloya ilk baktığım an, içimde garip bir sarsıntı hissettim.'
    }
    const updatedSc3: Scene = {
      ...sc3,
      body: 'Berlin sokakları soğuk ve sisliydi.'
    }

    await ProjectService.updateScene(project.path, updatedSc1)
    await ProjectService.updateScene(project.path, updatedSc2)
    await ProjectService.updateScene(project.path, updatedSc3)

    const freshProject = await ProjectService.loadProject(project.path)
    const exportFile = path.join(tempDir, 'madonna.epub')

    const options: ExportOptions = {
      format: 'epub',
      outputPath: exportFile,
      includeAllChapters: true,
      includeChapterTitles: true
    }

    const res = await ExportService.exportManuscript(freshProject, options)
    expect(res.success).toBe(true)
    expect(fs.existsSync(exportFile)).toBe(true)
    expect(res.sizeBytes).toBeGreaterThan(500)

    // Inspect EPUB archive contents
    const zip = new AdmZip(exportFile)
    const entries = zip.getEntries().map((e) => e.entryName)
    expect(entries).toContain('mimetype')
    expect(entries).toContain('META-INF/container.xml')
    expect(entries).toContain('OEBPS/content.opf')
    expect(entries).toContain('OEBPS/nav.xhtml')
    expect(entries).toContain('OEBPS/chapter_1.xhtml')
    expect(entries).toContain('OEBPS/chapter_2.xhtml')

    // Read chapter 1 HTML and verify Turkish text and scene ordering
    const ch1Html = zip.readAsText('OEBPS/chapter_1.xhtml')
    expect(ch1Html).toContain('Şimdiye kadar tesadüf ettiğim insanlardan')
    expect(ch1Html).toContain('Sergideki tabloya ilk baktığım an')
    // Scene 1 must appear before Scene 2 in HTML string
    const idx1 = ch1Html.indexOf('Şimdiye kadar')
    const idx2 = ch1Html.indexOf('Sergideki tabloya')
    expect(idx1).toBeLessThan(idx2)
  })

  it('Requirement 2: DOCX export creates valid Word OpenXML structure and preserves semantic breaks', async () => {
    const project = await ProjectService.createProject({
      title: 'Saatleri Ayarlama Enstitüsü',
      author: 'Ahmet Hamdi Tanpınar',
      parentDirectory: tempDir
    })

    const ch1 = project.chapters[0]
    const sc1 = project.scenes[ch1.id][0]

    const updatedSc1: Scene = {
      ...sc1,
      title: 'Büyük Saat',
      content: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'Hayri İrdal saatlerin sırrını çözmüştü.' }]
          },
          {
            type: 'sceneBreak'
          },
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'Halit Ayarcı gülümseyerek içeri girdi.' }]
          }
        ]
      }
    }
    await ProjectService.updateScene(project.path, updatedSc1)

    const freshProject = await ProjectService.loadProject(project.path)
    const docxFile = path.join(tempDir, 'saatler.docx')

    const res = await ExportService.exportManuscript(freshProject, {
      format: 'docx',
      outputPath: docxFile,
      includeAllChapters: true
    })

    expect(res.success).toBe(true)
    expect(fs.existsSync(docxFile)).toBe(true)

    // Verify OpenXML entries
    const zip = new AdmZip(docxFile)
    const entries = zip.getEntries().map((e) => e.entryName)
    expect(entries).toContain('[Content_Types].xml')
    expect(entries).toContain('_rels/.rels')
    expect(entries).toContain('word/document.xml')
    expect(entries).toContain('word/styles.xml')
    expect(entries).toContain('docProps/core.xml')

    const docXml = zip.readAsText('word/document.xml')
    expect(docXml).toContain('Hayri İrdal saatlerin sırrını çözmüştü.')
    expect(docXml).toContain('* * *')
    expect(docXml).toContain('Halit Ayarcı gülümseyerek içeri girdi.')
  })

  it('Requirement 3: Print / PDF HTML export generates clean standalone book document', async () => {
    const project = await ProjectService.createProject({
      title: 'Huzur',
      author: 'Ahmet Hamdi Tanpınar',
      parentDirectory: tempDir
    })

    const ch1 = project.chapters[0]
    const sc1 = project.scenes[ch1.id][0]
    await ProjectService.updateScene(project.path, {
      ...sc1,
      body: 'Mümtaz Boğaz\'ın kıyısında yürüyordu.'
    })

    const fresh = await ProjectService.loadProject(project.path)
    const printHtmlPath = path.join(tempDir, 'huzur_print.html')

    const res = await ExportService.exportManuscript(fresh, {
      format: 'pdf',
      outputPath: printHtmlPath,
      includeAllChapters: true,
      fontFamily: 'serif'
    })

    expect(res.success).toBe(true)
    expect(fs.existsSync(printHtmlPath)).toBe(true)

    const htmlContent = await fs.promises.readFile(printHtmlPath, 'utf-8')
    expect(htmlContent).toContain('<!DOCTYPE html>')
    expect(htmlContent).toContain('<h1 class="book-title">Huzur</h1>')
    expect(htmlContent).toContain('Mümtaz Boğaz&apos;ın kıyısında yürüyordu.')
  })

  it('Requirement 4: Export never mutates project or manuscript files', async () => {
    const project = await ProjectService.createProject({
      title: 'İnce Memed',
      author: 'Yaşar Kemal',
      parentDirectory: tempDir
    })

    const metadataBefore = await fs.promises.readFile(path.join(project.path, 'vrigo.json'), 'utf-8')
    const chaptersBefore = await fs.promises.readFile(path.join(project.path, 'manuscript', 'chapters.json'), 'utf-8')

    const outEpub = path.join(tempDir, 'memed.epub')
    await ExportService.exportManuscript(project, {
      format: 'epub',
      outputPath: outEpub,
      includeAllChapters: true
    })

    const metadataAfter = await fs.promises.readFile(path.join(project.path, 'vrigo.json'), 'utf-8')
    const chaptersAfter = await fs.promises.readFile(path.join(project.path, 'manuscript', 'chapters.json'), 'utf-8')

    expect(metadataBefore).toBe(metadataAfter)
    expect(chaptersBefore).toBe(chaptersAfter)
  })

  // ==================== BACKUP & RECOVERY TESTS ====================

  it('Requirement 5: Transparent ZIP backup creation packages project data and updates index', async () => {
    const project = await ProjectService.createProject({
      title: 'Tutunamayanlar',
      author: 'Oğuz Atay',
      parentDirectory: tempDir
    })

    const backup = await ProjectService.createBackup(project.path, 'manual')
    expect(backup.id).toMatch(/^backup_[a-f0-9]+$/)
    expect(backup.trigger).toBe('manual')
    expect(backup.filename).toContain('.zip')
    expect(fs.existsSync(backup.filepath)).toBe(true)

    const backupsList = await ProjectService.listBackups(project.path)
    expect(backupsList).toHaveLength(1)
    expect(backupsList[0].id).toBe(backup.id)

    // Verify backup zip contains actual project files
    const zip = new AdmZip(backup.filepath)
    const entryNames = zip.getEntries().map((e) => e.entryName)
    expect(entryNames.some((n) => n.includes('vrigo.json'))).toBe(true)
    expect(entryNames.some((n) => n.includes('manuscript'))).toBe(true)
    // Backups directory must NEVER be nested inside another backup zip
    expect(entryNames.some((n) => n.startsWith('backups/'))).toBe(false)
  })

  it('Requirement 6: Safe backup restoration creates automatic safety snapshot before restoring', { timeout: 20000 }, async () => {
    const project = await ProjectService.createProject({
      title: 'Aylak Adam',
      author: 'Yusuf Atılgan',
      parentDirectory: tempDir
    })

    const ch1 = project.chapters[0]
    const sc = project.scenes[ch1.id][0]

    await ProjectService.updateScene(project.path, {
      ...sc,
      body: 'C. her zamanki gibi pastanede oturmuş düşünüyordu.'
    })

    // Take initial backup
    const initialBackup = await ProjectService.createBackup(project.path, 'manual')

    // Make dangerous alterations
    await ProjectService.updateScene(project.path, {
      ...sc,
      body: 'Altered corrupt text that author regrets.'
    })
    await ProjectService.createScene(project.path, ch1.id, 'Accidental extra scene')

    // Verify altered state
    const alteredProject = await ProjectService.loadProject(project.path)
    expect(alteredProject.scenes[ch1.id]).toHaveLength(2)

    // Restore from initial backup
    const restoredProject = await ProjectService.restoreBackup(project.path, initialBackup.id)

    // 1. Live project is restored to original state
    expect(restoredProject.scenes[ch1.id]).toHaveLength(1)
    expect(restoredProject.scenes[ch1.id][0].body).toBe('C. her zamanki gibi pastanede oturmuş düşünüyordu.')

    // 2. An automatic safety snapshot was taken before restore
    const snapshots = await ProjectService.listSnapshots(project.path)
    const safetySnapshot = snapshots.find((s) => s.trigger === 'auto_restore_safety')
    expect(safetySnapshot).toBeDefined()
    expect(safetySnapshot!.label).toContain('Safety snapshot before restoring backup')

    // 3. The altered state was preserved inside the safety snapshot
    const snapData = await ProjectService.getSnapshot(project.path, safetySnapshot!.id)
    expect(snapData!.scenes[ch1.id]).toHaveLength(2)
  })

  it('Requirement 7: Backup auto-rotation cleans up oldest backups when exceeding max limit', { timeout: 20000 }, async () => {
    const project = await ProjectService.createProject({
      title: 'Puslu Kıtalar Atlası',
      author: 'İhsan Oktay Anar',
      parentDirectory: tempDir
    })

    // Create 5 backups with maxBackups = 3
    const maxBackups = 3
    for (let i = 1; i <= 5; i++) {
      await ProjectService.createBackup(project.path, 'manual', maxBackups)
      // Small pause to ensure distinct filenames and timestamps
      await new Promise((r) => setTimeout(r, 20))
    }

    const backups = await ProjectService.listBackups(project.path)
    expect(backups).toHaveLength(maxBackups)

    // Verify only 3 zip files exist in backups folder
    const files = await fs.promises.readdir(path.join(project.path, 'backups'))
    const zipFiles = files.filter((f) => f.endsWith('.zip'))
    expect(zipFiles).toHaveLength(maxBackups)
  })

  it('Requirement 8: AtomicFileService cleans up interrupted write temp files on load', async () => {
    const project = await ProjectService.createProject({
      title: 'Kara Kitap',
      author: 'Orhan Pamuk',
      parentDirectory: tempDir
    })

    // Simulate an interrupted write / crash leaving .tmp files
    const tmp1 = path.join(project.path, 'manuscript', 'corrupt.12345.tmp')
    const tmp2 = path.join(project.path, 'characters', 'corrupt.67890.tmp')
    await fs.promises.writeFile(tmp1, 'incomplete write data', 'utf-8')
    await fs.promises.writeFile(tmp2, 'incomplete write data', 'utf-8')

    expect(fs.existsSync(tmp1)).toBe(true)
    expect(fs.existsSync(tmp2)).toBe(true)

    // Loading project should run AtomicFileService.cleanupTempFiles
    const loaded = await ProjectService.loadProject(project.path)
    expect(loaded).toBeDefined()

    // Verify temp files were cleanly deleted
    expect(fs.existsSync(tmp1)).toBe(false)
    expect(fs.existsSync(tmp2)).toBe(false)
  })
})
