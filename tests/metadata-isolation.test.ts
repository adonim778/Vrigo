import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import os from 'os'
import { ProjectService } from '../src/main/services/ProjectService'
import { AtomicFileService } from '../src/main/services/AtomicFileService'

describe('Metadata Isolation & Pure vrigo.json Support', () => {
  let tempDir: string

  beforeEach(async () => {
    tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'vrigo-meta-test-'))
  })

  afterEach(async () => {
    try {
      await fs.promises.rm(tempDir, { recursive: true, force: true })
    } catch {
      // ignore
    }
  })

  it('handles all manuscript and project mutations when only vrigo.json exists on disk', async () => {
    const project = await ProjectService.createProject({
      title: 'Pure Vrigo Manifest Project',
      author: 'Author',
      parentDirectory: tempDir
    })

    // Only the one manifest is written
    const manifestPath = path.join(project.path, 'vrigo.json')
    expect(await AtomicFileService.exists(manifestPath)).toBe(true)

    // 1. Create a new chapter
    const newChap = await ProjectService.createChapter(project.path, 'Chapter Two')
    expect(newChap.title).toBe('Chapter Two')

    // 2. Update chapter
    const updatedChap = await ProjectService.updateChapter(project.path, newChap.id, 'Chapter Two - Revised')
    expect(updatedChap.title).toBe('Chapter Two - Revised')

    // 3. Create scene
    const newScene = await ProjectService.createScene(project.path, newChap.id, 'Scene Alpha')
    expect(newScene.title).toBe('Scene Alpha')

    // 4. Duplicate scene
    const dupScene = await ProjectService.duplicateScene(project.path, newChap.id, newScene.id)
    expect(dupScene.title).toContain('Copy')

    // 5. Delete scene
    const remainingScenes = await ProjectService.deleteScene(project.path, newChap.id, dupScene.id)
    expect(remainingScenes.some((s) => s.id === dupScene.id)).toBe(false)

    // 6. Duplicate chapter
    const dupChapResult = await ProjectService.duplicateChapter(project.path, newChap.id)
    expect(dupChapResult.chapter.title).toContain('Copy')

    // 7. Delete chapter
    const remainingChapters = await ProjectService.deleteChapter(project.path, dupChapResult.chapter.id)
    expect(remainingChapters.some((c) => c.id === dupChapResult.chapter.id)).toBe(false)

    // 8. Delete project
    await ProjectService.deleteProject(project.path)
    expect(await AtomicFileService.exists(project.path)).toBe(false)
  })

  it('safely restores backup archives that only contain vrigo.json', async () => {
    const project = await ProjectService.createProject({
      title: 'Backup Restoration',
      author: 'Author',
      parentDirectory: tempDir
    })

    // Create a backup
    const backupRes = await ProjectService.createBackup(project.path, 'manual')
    expect(backupRes).toBeDefined()

    // Verify restore works cleanly
    const restored = await ProjectService.restoreBackup(project.path, backupRes.id)
    expect(restored).toBeDefined()
    expect(restored.metadata.title).toBe('Backup Restoration')
  })
})
