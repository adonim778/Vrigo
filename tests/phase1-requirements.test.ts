import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import os from 'os'
import { ProjectService, CURRENT_SCHEMA_VERSION } from '../src/main/services/ProjectService'

describe('Phase 1 Verification Requirements (Tests 1 - 7)', () => {
  let workspaceDir: string

  beforeEach(async () => {
    workspaceDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'vrigo-reqs-'))
  })

  afterEach(async () => {
    try {
      await fs.promises.rm(workspaceDir, { recursive: true, force: true })
    } catch {
      // ignore
    }
  })

  // Test 1: Create a new book. Close the application. Reopen it. The project still exists.
  it('Requirement Test 1: Create a new book, simulate restart, project still exists', async () => {
    const created = await ProjectService.createProject({
      title: 'A Tale of Two Cities',
      author: 'Charles Dickens',
      description: 'A historical novel set in London and Paris',
      parentDirectory: workspaceDir
    })

    const projectPath = created.path

    // Simulate app shutdown: in-memory state abandoned
    // Simulate reopen: load purely from disk
    const reopened = await ProjectService.loadProject(projectPath)

    expect(reopened).toBeDefined()
    expect(reopened.metadata.id).toBe(created.metadata.id)
    expect(reopened.metadata.title).toBe('A Tale of Two Cities')
    expect(reopened.metadata.author).toBe('Charles Dickens')
    expect(reopened.metadata.description).toBe('A historical novel set in London and Paris')
    expect(reopened.metadata.schemaVersion).toBe(CURRENT_SCHEMA_VERSION)
    expect(reopened.chapters.length).toBe(1)
    expect(reopened.chapters[0].title).toBe('Chapter 01')
  })

  // Test 2: Create a chapter. Close application. Reopen. Chapter exists.
  it('Requirement Test 2: Create a chapter, simulate restart, chapter exists', async () => {
    const project = await ProjectService.createProject({
      title: 'The Great Expedition',
      author: 'Explorer',
      parentDirectory: workspaceDir
    })

    // Create chapter
    const newChapter = await ProjectService.createChapter(project.path, 'Chapter 02: Into the Wild')
    expect(newChapter.title).toBe('Chapter 02: Into the Wild')

    // Simulate restart
    const reopened = await ProjectService.loadProject(project.path)
    expect(reopened.chapters.length).toBe(2)
    expect(reopened.chapters[1].id).toBe(newChapter.id)
    expect(reopened.chapters[1].title).toBe('Chapter 02: Into the Wild')
    expect(reopened.chapters[1].order).toBe(1)
  })

  // Test 3: Create multiple scenes. Close application. Reopen. All scenes remain.
  it('Requirement Test 3: Create multiple scenes, simulate restart, all scenes remain', async () => {
    const project = await ProjectService.createProject({
      title: 'Echoes of the Past',
      author: 'Historian',
      parentDirectory: workspaceDir
    })

    const chapterId = project.chapters[0].id

    // Add 3 scenes to chapter
    const s1 = await ProjectService.createScene(
      project.path,
      chapterId,
      'Campfire Whispers',
      'The party gathers by the fire',
      'draft'
    )
    const s2 = await ProjectService.createScene(
      project.path,
      chapterId,
      'The Midnight Scout',
      'A scout spots strange footprints',
      'in_progress'
    )
    const s3 = await ProjectService.createScene(
      project.path,
      chapterId,
      'Ambush at Dawn',
      'Surprise attack at sunrise',
      'needs_revision'
    )

    // Simulate restart
    const reopened = await ProjectService.loadProject(project.path)
    const scenes = reopened.scenes[chapterId]

    // Default Scene 01 + the 3 new scenes = 4 scenes
    expect(scenes.length).toBe(4)
    expect(scenes[1].id).toBe(s1.id)
    expect(scenes[1].title).toBe('Campfire Whispers')
    expect(scenes[1].status).toBe('draft')

    expect(scenes[2].id).toBe(s2.id)
    expect(scenes[2].title).toBe('The Midnight Scout')
    expect(scenes[2].status).toBe('in_progress')

    expect(scenes[3].id).toBe(s3.id)
    expect(scenes[3].title).toBe('Ambush at Dawn')
    expect(scenes[3].status).toBe('needs_revision')
  })

  // Test 4: Open an existing project. Verify all data loads.
  it('Requirement Test 4: Open an existing project and verify all data loads faithfully', async () => {
    const project = await ProjectService.createProject({
      title: 'The Cartographer',
      author: 'Elena Fisher',
      description: 'Mapping the uncharted archipelago',
      parentDirectory: workspaceDir
    })

    const chap1 = project.chapters[0]
    const chap2 = await ProjectService.createChapter(project.path, 'Chapter 02: The Eastern Reef')
    await ProjectService.createScene(project.path, chap2.id, 'Storm Warning', 'Barometer drops sharply', 'final')

    // Open from disk as existing project
    const loaded = await ProjectService.loadProject(project.path)

    expect(loaded.metadata.title).toBe('The Cartographer')
    expect(loaded.metadata.author).toBe('Elena Fisher')
    expect(loaded.chapters.length).toBe(2)
    expect(loaded.scenes[chap1.id].length).toBe(1)
    expect(loaded.scenes[chap2.id].length).toBe(1)
    expect(loaded.scenes[chap2.id][0].title).toBe('Storm Warning')
    expect(loaded.scenes[chap2.id][0].status).toBe('final')
  })

  // Test 5: Attempt to open an invalid project. Application should show a useful error.
  it('Requirement Test 5: Attempt to open an invalid project, verify useful error is returned', async () => {
    // 5a. Non-existent directory
    await expect(ProjectService.loadProject(path.join(workspaceDir, 'non-existent-book'))).rejects.toThrow(
      'Project directory was not found'
    )

    // 5b. Empty folder without a second copy
    const emptyDir = path.join(workspaceDir, 'not-a-book')
    await fs.promises.mkdir(emptyDir)
    await expect(ProjectService.loadProject(emptyDir)).rejects.toThrow(
      'missing "vrigo.json"'
    )

    // 5c. Corrupted JSON file
    const corruptDir = path.join(workspaceDir, 'corrupt-book')
    await fs.promises.mkdir(corruptDir)
    await fs.promises.writeFile(path.join(corruptDir, 'vrigo.json'), '{ broken-json !!!', 'utf-8')
    await expect(ProjectService.loadProject(corruptDir)).rejects.toThrow(
      'Project metadata is corrupt or invalid'
    )
  })

  // Test 6: Attempt to save to an inaccessible location. Application should fail gracefully.
  it('Requirement Test 6: Attempt to save to an inaccessible location, verify graceful failure', async () => {
    // Attempting to create a project in a non-existent parent directory
    const inaccessibleParent = path.join(workspaceDir, 'does-not-exist', 'nested')
    await expect(
      ProjectService.createProject({
        title: 'Forbidden Book',
        author: 'Ghost',
        parentDirectory: inaccessibleParent
      })
    ).rejects.toThrow(/The selected directory does not exist/)

    // Empty title validation
    await expect(
      ProjectService.createProject({
        title: '',
        author: 'Ghost',
        parentDirectory: workspaceDir
      })
    ).rejects.toThrow('Project title cannot be empty')
  })

  // Test 7: Create multiple projects. Verify they remain independent.
  it('Requirement Test 7: Create multiple projects and verify complete isolation', async () => {
    const book1 = await ProjectService.createProject({
      title: 'The Silent Mountain',
      author: 'Author One',
      parentDirectory: workspaceDir
    })

    const book2 = await ProjectService.createProject({
      title: 'Ocean of Stars',
      author: 'Author Two',
      parentDirectory: workspaceDir
    })

    // Modify Book 1
    const b1Chap2 = await ProjectService.createChapter(book1.path, 'Mountain Summit')
    await ProjectService.createScene(book1.path, b1Chap2.id, 'Snowstorm', 'Freezing winds', 'in_progress')

    // Reload both independently
    const reloadedBook1 = await ProjectService.loadProject(book1.path)
    const reloadedBook2 = await ProjectService.loadProject(book2.path)

    expect(reloadedBook1.metadata.title).toBe('The Silent Mountain')
    expect(reloadedBook1.chapters.length).toBe(2)
    expect(reloadedBook1.scenes[b1Chap2.id].length).toBe(1)

    // Book 2 must be untouched
    expect(reloadedBook2.metadata.title).toBe('Ocean of Stars')
    expect(reloadedBook2.chapters.length).toBe(1)
    expect(reloadedBook2.scenes[reloadedBook2.chapters[0].id].length).toBe(1)
    expect(reloadedBook2.scenes[b1Chap2.id]).toBeUndefined()
  })
})