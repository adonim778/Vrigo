import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import os from 'os'
import { ProjectService } from '../src/main/services/ProjectService'
import { SettingsService } from '../src/main/services/SettingsService'
import { AtomicFileService } from '../src/main/services/AtomicFileService'
import { calculateWordCount } from '../src/main/types'

describe('Vrigo Phase 2B — Writer UX & Manuscript Workflow', () => {
  let tempDir: string

  beforeEach(async () => {
    tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'vrigo-ux-test-'))
  })

  afterEach(async () => {
    try {
      await fs.promises.rm(tempDir, { recursive: true, force: true })
    } catch {
      // ignore
    }
  })

  it('accurately calculates literary word count across edge cases', () => {
    expect(calculateWordCount('')).toBe(0)
    expect(calculateWordCount('   \n\t  ')).toBe(0)
    expect(calculateWordCount('The quiet harbor rested under the moonlight.')).toBe(7)
    // Multiline and excessive whitespace
    expect(calculateWordCount('First paragraph.\n\nSecond paragraph with more words.')).toBe(7)
    // Hyphenated words and contractions
    expect(calculateWordCount("It's a state-of-the-art literary environment.")).toBe(5)
    // Turkish / Unicode support
    expect(calculateWordCount('Gözlerini karanlığa dikti, yağmur fısıltıyla yağıyordu.')).toBe(6)
  })

  it('duplicates a scene with a new ID, deep copied AST, and adjacent order', async () => {
    const project = await ProjectService.createProject({
      title: 'Echoes of the Past',
      author: 'E. Author',
      parentDirectory: tempDir
    })

    const chapterId = project.chapters[0].id
    const originalSceneId = project.scenes[chapterId][0].id

    // Update original scene with rich content
    const originalScene = project.scenes[chapterId][0]
    originalScene.title = 'The Opening Gate'
    originalScene.synopsis = 'Hero arrives at the gate.'
    originalScene.body = 'The massive iron gates groaned under centuries of rust.'
    originalScene.content = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: originalScene.body }]
        }
      ]
    }
    await ProjectService.updateScene(project.path, originalScene)

    // Duplicate the scene
    const duplicated = await ProjectService.duplicateScene(project.path, chapterId, originalSceneId)

    expect(duplicated).toBeDefined()
    expect(duplicated.id).not.toBe(originalSceneId)
    expect(duplicated.id).toMatch(/^scene_/)
    expect(duplicated.title).toBe('The Opening Gate (Copy)')
    expect(duplicated.synopsis).toBe('Hero arrives at the gate.')
    expect(duplicated.body).toBe(originalScene.body)
    expect(duplicated.content).toEqual(originalScene.content)

    // Reload project and verify order and disk presence
    const reloaded = await ProjectService.loadProject(project.path)
    const chapterScenes = reloaded.scenes[chapterId]
    expect(chapterScenes.length).toBe(2)
    expect(chapterScenes[0].id).toBe(originalSceneId)
    expect(chapterScenes[1].id).toBe(duplicated.id)

    // Both scene files must exist separately on disk
    const originalFile = path.join(project.path, 'manuscript', chapterId, 'scenes', `${originalSceneId}.json`)
    const duplicatedFile = path.join(project.path, 'manuscript', chapterId, 'scenes', `${duplicated.id}.json`)
    expect(await AtomicFileService.exists(originalFile)).toBe(true)
    expect(await AtomicFileService.exists(duplicatedFile)).toBe(true)
  })

  it('safely deletes a scene and re-indexes remaining scenes', async () => {
    const project = await ProjectService.createProject({
      title: 'The Solitary Spire',
      author: 'S. Author',
      parentDirectory: tempDir
    })

    const chapterId = project.chapters[0].id
    const firstScene = project.scenes[chapterId][0]

    // Create a second scene
    const secondScene = await ProjectService.createScene(
      project.path,
      chapterId,
      'Second Encounter'
    )

    let reloaded = await ProjectService.loadProject(project.path)
    expect(reloaded.scenes[chapterId].length).toBe(2)

    // Delete the first scene
    const remainingScenes = await ProjectService.deleteScene(project.path, chapterId, firstScene.id)
    expect(Array.isArray(remainingScenes)).toBe(true)
    expect(remainingScenes.length).toBe(1)

    // Deleted file should no longer exist on disk
    const deletedFile = path.join(project.path, 'manuscript', chapterId, 'scenes', `${firstScene.id}.json`)
    expect(await AtomicFileService.exists(deletedFile)).toBe(false)

    // Reload and check remaining scene
    reloaded = await ProjectService.loadProject(project.path)
    expect(reloaded.scenes[chapterId].length).toBe(1)
    expect(reloaded.scenes[chapterId][0].id).toBe(secondScene.id)
  })

  it('duplicates an entire chapter including all its child scenes with isolated IDs', async () => {
    const project = await ProjectService.createProject({
      title: 'Chronicles of Valen',
      author: 'V. Author',
      parentDirectory: tempDir
    })

    const sourceChapterId = project.chapters[0].id
    // Add second scene to source chapter
    await ProjectService.createScene(project.path, sourceChapterId, 'Arrival in Haven')

    // Duplicate the chapter
    const result = await ProjectService.duplicateChapter(project.path, sourceChapterId)
    expect(result).toBeDefined()
    expect(result.chapter.id).not.toBe(sourceChapterId)
    expect(result.chapter.id).toMatch(/^chap_/)
    expect(result.chapter.title).toBe('Chapter 01 (Copy)')
    expect(result.scenes.length).toBe(2)

    // Reload and inspect
    const reloaded = await ProjectService.loadProject(project.path)
    expect(reloaded.chapters.length).toBe(2)
    expect(reloaded.chapters[1].id).toBe(result.chapter.id)

    const dupScenes = reloaded.scenes[result.chapter.id]
    expect(dupScenes.length).toBe(2)
    expect(dupScenes[0].chapterId).toBe(result.chapter.id)
    expect(dupScenes[1].chapterId).toBe(result.chapter.id)
    expect(dupScenes[0].id).not.toBe(reloaded.scenes[sourceChapterId][0].id)
    expect(dupScenes[1].id).not.toBe(reloaded.scenes[sourceChapterId][1].id)
  })

  it('safely deletes a chapter and removes its folder and references', async () => {
    const project = await ProjectService.createProject({
      title: 'Lost City',
      author: 'L. Author',
      parentDirectory: tempDir
    })

    // Create a second chapter
    const chapter2 = await ProjectService.createChapter(project.path, 'Chapter 02')

    let reloaded = await ProjectService.loadProject(project.path)
    expect(reloaded.chapters.length).toBe(2)

    // Delete chapter 1
    const chap1Id = project.chapters[0].id
    const remainingChapters = await ProjectService.deleteChapter(project.path, chap1Id)
    expect(Array.isArray(remainingChapters)).toBe(true)
    expect(remainingChapters.length).toBe(1)

    // Directory for chap 1 should be gone
    const chap1Dir = path.join(project.path, 'manuscript', chap1Id)
    expect(await AtomicFileService.exists(chap1Dir)).toBe(false)

    // Reload project
    reloaded = await ProjectService.loadProject(project.path)
    expect(reloaded.chapters.length).toBe(1)
    expect(reloaded.chapters[0].id).toBe(chapter2.id)
    expect(reloaded.scenes[chap1Id]).toBeUndefined()
  })

  it('aggregates word counts correctly across chapters and scenes', async () => {
    const project = await ProjectService.createProject({
      title: 'Word Count Test',
      author: 'W. Author',
      parentDirectory: tempDir
    })

    const chapterId = project.chapters[0].id
    const scene1 = project.scenes[chapterId][0]
    scene1.body = 'One two three four five.' // 5 words
    await ProjectService.updateScene(project.path, scene1)

    const scene2 = await ProjectService.createScene(project.path, chapterId, 'Scene Two')
    scene2.body = 'Six seven eight nine ten eleven twelve.' // 7 words
    await ProjectService.updateScene(project.path, scene2)

    const reloaded = await ProjectService.loadProject(project.path)
    const scenes = reloaded.scenes[chapterId]
    const chapterTotalWords = scenes.reduce((acc, s) => acc + calculateWordCount(s.body || ''), 0)
    expect(chapterTotalWords).toBe(12)
  })

  it('updates recent session data for seamless Continue Writing resume', async () => {
    const projectPath = path.join(tempDir, 'TestBook')
    await SettingsService.addRecentProject({
      id: 'proj_test',
      path: projectPath,
      title: 'Test Book',
      author: 'Test Author'
    })

    await SettingsService.updateRecentSession(projectPath, {
      lastChapterId: 'chap_123',
      lastChapterTitle: 'Chapter IV',
      lastSceneId: 'scene_456',
      lastSceneTitle: 'The Midnight Ride',
      lastSceneWords: 1450
    })

    const settings = await SettingsService.getSettings()
    const found = settings.recentProjects.find((r) => r.path === projectPath)
    expect(found).toBeDefined()
    expect(found?.lastChapterId).toBe('chap_123')
    expect(found?.lastChapterTitle).toBe('Chapter IV')
    expect(found?.lastSceneId).toBe('scene_456')
    expect(found?.lastSceneTitle).toBe('The Midnight Ride')
    expect(found?.lastSceneWords).toBe(1450)
  })
})
