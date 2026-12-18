import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import os from 'os'
import { ProjectService, CURRENT_SCHEMA_VERSION } from '../src/main/services/ProjectService'
import { AtomicFileService } from '../src/main/services/AtomicFileService'
import { Scene } from '../src/main/types'

describe('Vrigo Local-First Project Service', () => {
  let tempDir: string

  beforeEach(async () => {
    tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'vrigo-test-'))
  })

  afterEach(async () => {
    try {
      await fs.promises.rm(tempDir, { recursive: true, force: true })
    } catch {
      // ignore cleanup errors
    }
  })

  it('creates a new book project with transparent folder structure', async () => {
    const project = await ProjectService.createProject({
      title: 'The Whispering Pines',
      author: 'A. Author',
      description: 'A dark mystery in the mountains',
      parentDirectory: tempDir
    })

    expect(project).toBeDefined()
    expect(project.metadata.title).toBe('The Whispering Pines')
    expect(project.metadata.author).toBe('A. Author')
    expect(project.metadata.schemaVersion).toBe(CURRENT_SCHEMA_VERSION)
    expect(project.metadata.id).toMatch(/^proj_/)
    expect(project.chapters.length).toBe(1)
    expect(project.chapters[0].title).toBe('Chapter 01')

    const initialChapId = project.chapters[0].id
    expect(project.scenes[initialChapId].length).toBe(1)
    expect(project.scenes[initialChapId][0].title).toBe('Scene 01')
    expect(project.scenes[initialChapId][0].status).toBe('draft')

    // Verify folder structure on disk
    const projectPath = project.path
    expect(await AtomicFileService.exists(path.join(projectPath, 'vrigo.json'))).toBe(true)
    expect(await AtomicFileService.exists(path.join(projectPath, 'manuscript'))).toBe(true)
    expect(await AtomicFileService.exists(path.join(projectPath, 'characters'))).toBe(true)
    expect(await AtomicFileService.exists(path.join(projectPath, 'locations'))).toBe(true)
    expect(await AtomicFileService.exists(path.join(projectPath, 'world'))).toBe(true)
    expect(await AtomicFileService.exists(path.join(projectPath, 'notes'))).toBe(true)
    expect(await AtomicFileService.exists(path.join(projectPath, 'research'))).toBe(true)
    expect(await AtomicFileService.exists(path.join(projectPath, 'assets'))).toBe(true)
    expect(await AtomicFileService.exists(path.join(projectPath, 'snapshots'))).toBe(true)
  })

  it('loads an existing project faithfully from disk', async () => {
    const created = await ProjectService.createProject({
      title: 'Silent Tide',
      author: 'Jane Doe',
      parentDirectory: tempDir
    })

    const loaded = await ProjectService.loadProject(created.path)

    expect(loaded.metadata.id).toBe(created.metadata.id)
    expect(loaded.metadata.title).toBe('Silent Tide')
    expect(loaded.metadata.author).toBe('Jane Doe')
    expect(loaded.chapters.length).toBe(1)
    expect(loaded.scenes[loaded.chapters[0].id].length).toBe(1)
  })

  it('creates chapters and persists them', async () => {
    const project = await ProjectService.createProject({
      title: 'Chronicles',
      author: 'Writer',
      parentDirectory: tempDir
    })

    const chapter2 = await ProjectService.createChapter(project.path, 'Chapter 02: The Ascent')
    expect(chapter2.id).toMatch(/^chap_/)
    expect(chapter2.title).toBe('Chapter 02: The Ascent')
    expect(chapter2.order).toBe(1)

    const reloaded = await ProjectService.loadProject(project.path)
    expect(reloaded.chapters.length).toBe(2)
    expect(reloaded.chapters[1].title).toBe('Chapter 02: The Ascent')
    expect(reloaded.chapters[1].order).toBe(1)
  })

  it('creates scenes and persists them under the correct chapter', async () => {
    const project = await ProjectService.createProject({
      title: 'Starfall',
      author: 'Writer',
      parentDirectory: tempDir
    })

    const chapId = project.chapters[0].id
    const newScene = await ProjectService.createScene(
      project.path,
      chapId,
      'Night Sky',
      'Observing comets from the watchtower',
      'in_progress'
    )

    expect(newScene.id).toMatch(/^scene_/)
    expect(newScene.chapterId).toBe(chapId)
    expect(newScene.title).toBe('Night Sky')
    expect(newScene.synopsis).toBe('Observing comets from the watchtower')
    expect(newScene.status).toBe('in_progress')
    expect(newScene.order).toBe(1)

    const reloaded = await ProjectService.loadProject(project.path)
    expect(reloaded.scenes[chapId].length).toBe(2)
    expect(reloaded.scenes[chapId][1].title).toBe('Night Sky')
    expect(reloaded.scenes[chapId][1].status).toBe('in_progress')
  })

  it('reorders chapters and scenes reliably', async () => {
    const project = await ProjectService.createProject({
      title: 'Order Test',
      author: 'Writer',
      parentDirectory: tempDir
    })

    const chap1 = project.chapters[0]
    const chap2 = await ProjectService.createChapter(project.path, 'Chapter 02')
    const chap3 = await ProjectService.createChapter(project.path, 'Chapter 03')

    // Swap chap1 and chap3
    const newChapterOrder = [chap3.id, chap2.id, chap1.id]
    await ProjectService.reorderChapters(project.path, newChapterOrder)

    const reloaded = await ProjectService.loadProject(project.path)
    expect(reloaded.chapters[0].id).toBe(chap3.id)
    expect(reloaded.chapters[0].order).toBe(0)
    expect(reloaded.chapters[1].id).toBe(chap2.id)
    expect(reloaded.chapters[1].order).toBe(1)
    expect(reloaded.chapters[2].id).toBe(chap1.id)
    expect(reloaded.chapters[2].order).toBe(2)
  })

  it('updates scene content and status atomically', async () => {
    const project = await ProjectService.createProject({
      title: 'Update Test',
      author: 'Writer',
      parentDirectory: tempDir
    })

    const scene = project.scenes[project.chapters[0].id][0]
    const updated: Scene = {
      ...scene,
      title: 'Revised Opening',
      body: 'The sun broke over the horizon, casting sharp shadows across the valley.',
      synopsis: 'Revised synopsis',
      status: 'complete'
    }

    await ProjectService.updateScene(project.path, updated)

    const reloaded = await ProjectService.loadProject(project.path)
    const savedScene = reloaded.scenes[project.chapters[0].id][0]
    expect(savedScene.title).toBe('Revised Opening')
    expect(savedScene.body).toContain('The sun broke over the horizon')
    expect(savedScene.status).toBe('complete')
  })

  it('handles invalid or corrupted project gracefully', async () => {
    // 1. Non-existent path
    await expect(ProjectService.loadProject(path.join(tempDir, 'does-not-exist'))).rejects.toThrow(
      /Project directory was not found/
    )

    // 2. Empty directory (missing vrigo.json)
    const emptyDir = path.join(tempDir, 'empty-dir')
    await fs.promises.mkdir(emptyDir)
    await expect(ProjectService.loadProject(emptyDir)).rejects.toThrow(
      /missing "vrigo\.json"/
    )

    // 3. Corrupted vrigo.json
    const corruptDir = path.join(tempDir, 'corrupt-dir')
    await fs.promises.mkdir(corruptDir)
    await fs.promises.writeFile(path.join(corruptDir, 'vrigo.json'), '{ invalid json ...', 'utf-8')
    await expect(ProjectService.loadProject(corruptDir)).rejects.toThrow(
      /Project metadata is corrupt/
    )
  })

  it('maintains complete isolation between multiple projects', async () => {
    const projectA = await ProjectService.createProject({
      title: 'Project Alpha',
      author: 'Author A',
      parentDirectory: tempDir
    })

    const projectB = await ProjectService.createProject({
      title: 'Project Beta',
      author: 'Author B',
      parentDirectory: tempDir
    })

    await ProjectService.createChapter(projectA.path, 'Alpha Exclusive Chapter')

    const loadedA = await ProjectService.loadProject(projectA.path)
    const loadedB = await ProjectService.loadProject(projectB.path)

    expect(loadedA.chapters.length).toBe(2)
    expect(loadedB.chapters.length).toBe(1)
    expect(loadedA.metadata.title).toBe('Project Alpha')
    expect(loadedB.metadata.title).toBe('Project Beta')
  })
})
