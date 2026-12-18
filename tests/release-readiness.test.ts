import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import os from 'os'
import { ProjectService } from '../src/main/services/ProjectService'
import { AtomicFileService } from '../src/main/services/AtomicFileService'
import { ExportService } from '../src/main/services/ExportService'
import { Scene, migratePlainTextToDoc } from '../src/main/types'

describe('Vrigo Release Readiness, Regression & Safety Suite', () => {
  let tempDir: string

  beforeEach(async () => {
    tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'vrigo-release-test-'))
  })

  afterEach(async () => {
    try {
      await fs.promises.rm(tempDir, { recursive: true, force: true })
    } catch {
      // ignore
    }
  })

  // ── 1. SAVE SAFETY & CONCURRENCY INTEGRITY ──
  it('guarantees sequential FIFO write execution during rapid concurrent scene updates', async () => {
    const project = await ProjectService.createProject({
      title: 'Concurrency Test Project',
      author: 'Test Author',
      parentDirectory: tempDir
    })

    const chapterId = project.chapters[0].id
    const scene = project.scenes[chapterId][0]

    // Simulate 12 rapid consecutive updates fired without awaiting each individually
    const writeCount = 12
    const updatePromises: Promise<Scene>[] = []

    for (let i = 1; i <= writeCount; i++) {
      const updatedScene: Scene = {
        ...scene,
        title: `Scene 01 - Revision ${i}`,
        body: `Continuous typing line iteration ${i}. The hero steps forward into the misty courtyard.`,
        content: migratePlainTextToDoc(`Continuous typing line iteration ${i}. The hero steps forward into the misty courtyard.`),
        updatedAt: new Date().toISOString()
      }
      updatePromises.push(ProjectService.updateScene(project.path, updatedScene))
    }

    const results = await Promise.all(updatePromises)
    expect(results.length).toBe(writeCount)

    // The in-memory return of the final promise must match the final revision
    const lastResult = results[results.length - 1]
    expect(lastResult.title).toBe(`Scene 01 - Revision ${writeCount}`)
    expect(lastResult.body).toContain(`iteration ${writeCount}`)

    // Read directly from disk to confirm disk integrity matches the final revision
    const sceneOnDisk = await AtomicFileService.readJson<Scene>(
      path.join(project.path, 'manuscript', chapterId, 'scenes', `${scene.id}.json`)
    )
    expect(sceneOnDisk.title).toBe(`Scene 01 - Revision ${writeCount}`)
    expect(sceneOnDisk.body).toContain(`iteration ${writeCount}`)
  })

  // ── 2. CRASH RECOVERY & TEMP FILE CLEANUP ──
  it('automatically cleans up orphaned .tmp files left by simulated power cuts or crashes', async () => {
    const project = await ProjectService.createProject({
      title: 'Crash Cleanup Test',
      author: 'Test Author',
      parentDirectory: tempDir
    })

    // Create orphaned .tmp files simulating interrupted writes
    const chapterId = project.chapters[0].id
    const scenesDir = path.join(project.path, 'manuscript', chapterId, 'scenes')
    const orphanedTmp1 = path.join(scenesDir, 'scene_test.123456789.abc.tmp')
    const orphanedTmp2 = path.join(project.path, 'characters', 'char_test.987654321.xyz.tmp')

    await fs.promises.writeFile(orphanedTmp1, 'incomplete json', 'utf-8')
    await fs.promises.writeFile(orphanedTmp2, 'partial character', 'utf-8')

    expect(await AtomicFileService.exists(orphanedTmp1)).toBe(true)
    expect(await AtomicFileService.exists(orphanedTmp2)).toBe(true)

    // loadProject executes cleanupTempFiles as part of loading
    const loaded = await ProjectService.loadProject(project.path)
    expect(loaded).toBeDefined()

    // Verify temp files were safely removed
    expect(await AtomicFileService.exists(orphanedTmp1)).toBe(false)
    expect(await AtomicFileService.exists(orphanedTmp2)).toBe(false)
  })

  // ── 3. BACKWARD COMPATIBILITY & MISSING METADATA NORMALIZATION ──
  it('gracefully normalizes legacy projects missing projectType to "novel"', async () => {
    const project = await ProjectService.createProject({
      title: 'Legacy Novel Project',
      author: 'Classic Writer',
      parentDirectory: tempDir
    })

    // Manually strip projectType from metadata to simulate older v1/v2 schema
    const metaPath = path.join(project.path, 'vrigo.json')
    const rawMeta = await AtomicFileService.readJson<any>(metaPath)
    delete rawMeta.projectType
    await AtomicFileService.writeJsonAtomic(metaPath, rawMeta)

    // Load project and verify projectType was normalized to 'novel'
    const loaded = await ProjectService.loadProject(project.path)
    expect(loaded.metadata.projectType).toBe('novel')
  })

  // ── 4. RESILIENT MANUSCRIPT INDEX RECOVERY ──
  it('reconstructs chapters and scenes from disk hierarchy when index files are missing', async () => {
    const project = await ProjectService.createProject({
      title: 'Index Resilience Test',
      author: 'Test Author',
      parentDirectory: tempDir
    })

    const chapterId = project.chapters[0].id
    const scenesIndexPath = path.join(project.path, 'manuscript', chapterId, 'scenes', 'scenes.json')
    const chaptersIndexPath = path.join(project.path, 'manuscript', 'chapters.json')

    // Delete both index files
    await fs.promises.unlink(scenesIndexPath)
    await fs.promises.unlink(chaptersIndexPath)

    expect(await AtomicFileService.exists(scenesIndexPath)).toBe(false)
    expect(await AtomicFileService.exists(chaptersIndexPath)).toBe(false)

    // Loading must recover hierarchy from directory scanning
    const loaded = await ProjectService.loadProject(project.path)
    expect(loaded.chapters.length).toBe(1)
    expect(loaded.chapters[0].id).toBe(chapterId)
    expect(loaded.scenes[chapterId].length).toBe(1)
  })

  // ── 5. NOVEL MANUSCRIPT & MULTI-PROJECT ISOLATION ──
  it('maintains strict isolation between independent novel manuscript workflows', async () => {
    // 1. Create Novel A
    const novelA = await ProjectService.createProject({
      title: 'A Tale of Two Cities',
      author: 'Charles Dickens',
      projectType: 'novel',
      parentDirectory: tempDir
    })

    const novelChapId = novelA.chapters[0].id
    const novelScene = novelA.scenes[novelChapId][0]

    await ProjectService.updateScene(novelA.path, {
      ...novelScene,
      title: 'The Period',
      body: 'It was the best of times, it was the worst of times...',
      content: migratePlainTextToDoc('It was the best of times, it was the worst of times...')
    })

    // Reload novel A from disk to ensure full persistence
    const reloadedNovelA = await ProjectService.loadProject(novelA.path)

    // Export Novel A to DOCX
    const docxPath = path.join(tempDir, 'two_cities.docx')
    const docxRes = await ExportService.exportManuscript(reloadedNovelA, {
      format: 'docx',
      outputPath: docxPath,
      includeAllChapters: true,
      includeChapterTitles: true
    })
    expect(docxRes.success).toBe(true)
    expect(docxRes.sizeBytes).toBeGreaterThan(100)

    // 2. Create Novel B
    const novelB = await ProjectService.createProject({
      title: 'War and Peace',
      author: 'Leo Tolstoy',
      projectType: 'novel',
      parentDirectory: tempDir
    })

    expect(novelB.metadata.projectType).toBe('novel')
    expect(novelB.chapters.length).toBe(1)
    expect(novelB.metadata.title).toBe('War and Peace')

    // Verify Project B is isolated from Project A prose
    const reloadedNovelB = await ProjectService.loadProject(novelB.path)
    const sceneB = reloadedNovelB.scenes[reloadedNovelB.chapters[0].id][0]
    expect(sceneB.body).not.toContain('best of times')

    // Export Novel B to EPUB
    const epubPath = path.join(tempDir, 'war_and_peace.epub')
    const epubRes = await ExportService.exportManuscript(reloadedNovelB, {
      format: 'epub',
      outputPath: epubPath,
      includeAllChapters: true
    })
    expect(epubRes.success).toBe(true)
    expect(await AtomicFileService.exists(epubPath)).toBe(true)
  })
  // ── 6. DATA RECOVERY: CORRUPTED CHAPTERS.JSON WITH BACKUP SAFETY ──
  it('creates timestamped .bak copy and recovers chapters when chapters.json is corrupted', async () => {
    const project = await ProjectService.createProject({
      title: 'Corrupt Chapters Test',
      author: 'Author',
      parentDirectory: tempDir
    })

    const chaptersIndexPath = path.join(project.path, 'manuscript', 'chapters.json')
    const originalChapterId = project.chapters[0].id

    // Write malformed/corrupted json into chapters.json
    await fs.promises.writeFile(chaptersIndexPath, '{"corrupt": [truncated json...', 'utf-8')

    // Load project: must not fail silently, must create .bak and recover the chapter folder
    const loaded = await ProjectService.loadProject(project.path)
    expect(loaded.chapters.length).toBe(1)
    expect(loaded.chapters[0].id).toBe(originalChapterId)

    // Verify .bak file exists preserving the corrupted original
    const manuscriptFiles = await fs.promises.readdir(path.join(project.path, 'manuscript'))
    const backupFile = manuscriptFiles.find((f) => f.startsWith('chapters.json.corrupt.') && f.endsWith('.bak'))
    expect(backupFile).toBeDefined()

    const backupContent = await fs.promises.readFile(path.join(project.path, 'manuscript', backupFile!), 'utf-8')
    expect(backupContent).toContain('truncated json')
  })

  // ── 7. DATA RECOVERY: UNRECOVERABLE CORRUPTED CHAPTERS FAILS EXPLICITLY ──
  it('throws an explicit descriptive error and does not silently create an empty project when chapters are unrecoverable', async () => {
    const project = await ProjectService.createProject({
      title: 'Unrecoverable Chapters Test',
      author: 'Author',
      parentDirectory: tempDir
    })

    const manuscriptDir = path.join(project.path, 'manuscript')
    const chaptersIndexPath = path.join(manuscriptDir, 'chapters.json')

    // Remove the chapter folder so recovery is impossible
    const chapterId = project.chapters[0].id
    await fs.promises.rm(path.join(manuscriptDir, chapterId), { recursive: true, force: true })

    // Corrupt chapters.json
    await fs.promises.writeFile(chaptersIndexPath, '{ bad json }', 'utf-8')

    // Must throw an explicit descriptive error, NOT silently produce an empty project
    await expect(ProjectService.loadProject(project.path)).rejects.toThrow(
      /Project chapters index \(chapters\.json\) is corrupt or incomplete/
    )

    // Verify safety backup was still created before throwing
    const manuscriptFiles = await fs.promises.readdir(manuscriptDir)
    const backupFile = manuscriptFiles.find((f) => f.startsWith('chapters.json.corrupt.') && f.endsWith('.bak'))
    expect(backupFile).toBeDefined()
  })

  // ── 8. DATA RECOVERY: CORRUPTED SCENES.JSON WITH BACKUP SAFETY ──
  it('creates timestamped .bak copy and recovers scenes when scenes.json is corrupted or empty', async () => {
    const project = await ProjectService.createProject({
      title: 'Corrupt Scenes Test',
      author: 'Author',
      parentDirectory: tempDir
    })

    const chapterId = project.chapters[0].id
    const scenesDir = path.join(project.path, 'manuscript', chapterId, 'scenes')
    const scenesIndexPath = path.join(scenesDir, 'scenes.json')
    const scene = project.scenes[chapterId][0]

    // Corrupt scenes.json with empty or invalid content
    await fs.promises.writeFile(scenesIndexPath, '', 'utf-8')

    const loaded = await ProjectService.loadProject(project.path)
    expect(loaded.scenes[chapterId].length).toBe(1)
    expect(loaded.scenes[chapterId][0].id).toBe(scene.id)
    expect(loaded.scenes[chapterId][0].title).toBe('Scene 01')

    // Verify .bak file was created
    const sceneFiles = await fs.promises.readdir(scenesDir)
    const backupFile = sceneFiles.find((f) => f.startsWith('scenes.json.corrupt.') && f.endsWith('.bak'))
    expect(backupFile).toBeDefined()
  })

  // ── 9. DATA RECOVERY: UNRECOVERABLE CORRUPTED SCENES.JSON FAILS EXPLICITLY ──
  it('throws an explicit error when scenes.json is corrupted and no scene files exist to recover', async () => {
    const project = await ProjectService.createProject({
      title: 'Unrecoverable Scenes Test',
      author: 'Author',
      parentDirectory: tempDir
    })

    const chapterId = project.chapters[0].id
    const scenesDir = path.join(project.path, 'manuscript', chapterId, 'scenes')
    const scene = project.scenes[chapterId][0]

    // Delete the scene file on disk
    await fs.promises.unlink(path.join(scenesDir, scene.id + '.json'))

    // Corrupt scenes.json
    await fs.promises.writeFile(path.join(scenesDir, 'scenes.json'), '{"corrupted": true', 'utf-8')

    await expect(ProjectService.loadProject(project.path)).rejects.toThrow(
      /Project scenes index \(scenes\.json\) in chapter .* is corrupt or incomplete/
    )
  })

  // ── 10. CONTROLLED SHUTDOWN: WAIT FOR PENDING WRITES DRAINS QUEUE ──
  it('waitForPendingWrites safely blocks until all asynchronous queued writes complete', async () => {
    const project = await ProjectService.createProject({
      title: 'Controlled Shutdown Test',
      author: 'Author',
      parentDirectory: tempDir
    })

    const chapterId = project.chapters[0].id
    const scene = project.scenes[chapterId][0]

    // Fire 5 asynchronous scene updates without awaiting
    for (let i = 1; i <= 5; i++) {
      ProjectService.updateScene(project.path, {
        ...scene,
        title: 'Rapid Close Scene ' + i,
        body: 'Closing content revision ' + i
      })
    }

    // Call waitForPendingWrites before shutdown
    await ProjectService.waitForPendingWrites(project.path)

    // Verify the latest revision is safely on disk
    const onDisk = await AtomicFileService.readJson<Scene>(
      path.join(project.path, 'manuscript', chapterId, 'scenes', scene.id + '.json')
    )
    expect(onDisk.title).toBe('Rapid Close Scene 5')
    expect(onDisk.body).toBe('Closing content revision 5')
  })
  // ── 11. CONTROLLED SHUTDOWN: WAIT FOR PENDING WRITES SURFACES ERRORS ──
  it('waitForPendingWrites surfaces errors and reports success: false when queued writes reject', async () => {
    const project = await ProjectService.createProject({
      title: 'Pending Writes Error Test',
      author: 'Author',
      parentDirectory: tempDir
    })

    const chapterId = project.chapters[0].id
    const scene = project.scenes[chapterId][0]

    // Delete the scene file on disk to trigger an intentional write failure
    const scenePath = path.join(project.path, 'manuscript', chapterId, 'scenes', scene.id + '.json')
    await fs.promises.unlink(scenePath)

    // Fire an updateScene that will reject
    const writePromise = ProjectService.updateScene(project.path, {
      ...scene,
      title: 'Will Fail'
    }).catch(() => {})

    // waitForPendingWrites must report success: false and capture the error message
    const res = await ProjectService.waitForPendingWrites(project.path)
    expect(res.success).toBe(false)
    expect(res.errors).toBeDefined()
    expect(res.errors!.length).toBeGreaterThan(0)
    expect(res.errors![0]).toContain('Scene not found')
  })

  // ── 12. BACKUP COLLISION PROTECTION: MULTIPLE RAPID CORRUPTIONS ──
  it('generates collision-proof unique backup files when multiple rapid corruptions occur', async () => {
    const project = await ProjectService.createProject({
      title: 'Backup Collision Test',
      author: 'Author',
      parentDirectory: tempDir
    })

    const manuscriptDir = path.join(project.path, 'manuscript')
    const chaptersIndexPath = path.join(manuscriptDir, 'chapters.json')

    // Corrupt chapters.json 3 times in rapid succession
    for (let c = 1; c <= 3; c++) {
      await fs.promises.writeFile(chaptersIndexPath, `corrupt data iteration ${c}`, 'utf-8')
      await ProjectService.loadProject(project.path)
    }

    const files = await fs.promises.readdir(manuscriptDir)
    const backupFiles = files.filter((f) => f.startsWith('chapters.json.corrupt.') && f.endsWith('.bak'))

    // All 3 corrupt backups must exist with distinct filenames
    expect(backupFiles.length).toBe(3)
    const uniqueNames = new Set(backupFiles)
    expect(uniqueNames.size).toBe(3)
  })

  // ── 13. DATA RECOVERY: PRESERVE AND RECONSTRUCT CANONICAL SCENE ORDER ──
  it('reconstructs scenes.json in true canonical sorted order from individual scene metadata', async () => {
    const project = await ProjectService.createProject({
      title: 'Scene Order Recovery Test',
      author: 'Author',
      parentDirectory: tempDir
    })

    const chapterId = project.chapters[0].id
    const scenesDir = path.join(project.path, 'manuscript', chapterId, 'scenes')

    // Add 2 more scenes with distinct order values
    const now = new Date().toISOString()
    const scene2Id = 'scene_order_test_2'
    const scene3Id = 'scene_order_test_3'

    const scene2: Scene = {
      id: scene2Id,
      chapterId,
      title: 'Scene 02 (Order 1)',
      body: 'Second scene',
      content: migratePlainTextToDoc('Second scene'),
      synopsis: '',
      status: 'draft',
      order: 1,
      characterIds: [],
      locationIds: [],
      createdAt: now,
      updatedAt: now
    }
    const scene3: Scene = {
      id: scene3Id,
      chapterId,
      title: 'Scene 03 (Order 2)',
      body: 'Third scene',
      content: migratePlainTextToDoc('Third scene'),
      synopsis: '',
      status: 'draft',
      order: 2,
      characterIds: [],
      locationIds: [],
      createdAt: now,
      updatedAt: now
    }

    await AtomicFileService.writeJsonAtomic(path.join(scenesDir, `${scene2Id}.json`), scene2)
    await AtomicFileService.writeJsonAtomic(path.join(scenesDir, `${scene3Id}.json`), scene3)

    // Delete scenes.json to simulate corruption/loss
    const scenesIndexPath = path.join(scenesDir, 'scenes.json')
    await fs.promises.unlink(scenesIndexPath)

    // Load project - must reconstruct scenes.json and preserve order: [scene1, scene2, scene3]
    const loaded = await ProjectService.loadProject(project.path)
    const chapterScenes = loaded.scenes[chapterId]
    expect(chapterScenes.length).toBe(3)
    expect(chapterScenes[0].order).toBe(0)
    expect(chapterScenes[1].order).toBe(1)
    expect(chapterScenes[2].order).toBe(2)

    // Verify scenes.json on disk was written with canonical order
    const restoredIndex = await AtomicFileService.readJson<string[]>(scenesIndexPath)
    expect(restoredIndex).toEqual([chapterScenes[0].id, scene2Id, scene3Id])
  })

  // ── 14. DATA RECOVERY: SAFETY BACKUP OF CORRUPT SCENE FILE ──
  it('creates safety backup when individual scene file has corrupt JSON', async () => {
    const project = await ProjectService.createProject({
      title: 'Corrupt Scene File Test',
      author: 'Author',
      parentDirectory: tempDir
    })

    const chapterId = project.chapters[0].id
    const scenesDir = path.join(project.path, 'manuscript', chapterId, 'scenes')
    const scene = project.scenes[chapterId][0]
    const scenePath = path.join(scenesDir, `${scene.id}.json`)

    // Write corrupted JSON into the scene file
    await fs.promises.writeFile(scenePath, 'INVALID JSON {[[[', 'utf-8')

    // Load project
    await ProjectService.loadProject(project.path)

    // Check that a .bak copy was created for the corrupt scene file
    const files = await fs.promises.readdir(scenesDir)
    const corruptBak = files.find((f) => f.startsWith(`${scene.id}.json.corrupt.`) && f.endsWith('.bak'))
    expect(corruptBak).toBeDefined()
    const content = await fs.promises.readFile(path.join(scenesDir, corruptBak!), 'utf-8')
    expect(content).toBe('INVALID JSON {[[[')
  })
});
