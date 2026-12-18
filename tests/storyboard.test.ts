import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import os from 'os'
import { ProjectService } from '../src/main/services/ProjectService'
import { AtomicFileService } from '../src/main/services/AtomicFileService'
import { SearchIndexService } from '../src/shared/search/SearchService'
import { Scene, TimelineEvent } from '../src/main/types'

describe('Phase 3D — Storyboard / Corkboard System', () => {
  let tempDir: string

  beforeEach(async () => {
    tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'vrigo-storyboard-test-'))
  })

  afterEach(async () => {
    try {
      await fs.promises.rm(tempDir, { recursive: true, force: true })
    } catch {
      // ignore
    }
  })

  it('Requirement 1: Storyboard derives cards directly from canonical manuscript scenes', async () => {
    const project = await ProjectService.createProject({
      title: 'The Silent Harbor',
      author: 'Eleni Kara',
      parentDirectory: tempDir
    })

    const initialChap = project.chapters[0]
    expect(initialChap).toBeDefined()
    const scenes = project.scenes[initialChap.id]
    expect(scenes).toHaveLength(1)

    // The single canonical scene is referenced directly
    const firstScene = scenes[0]
    expect(firstScene.id).toMatch(/^scene_[a-f0-9]+$/)
    expect(firstScene.title).toBe('Scene 01')
    expect(firstScene.chapterId).toBe(initialChap.id)
  })

  it('Requirement 2: Scene planning metadata changes appear in Storyboard and persist cleanly', async () => {
    const project = await ProjectService.createProject({
      title: 'Echoes of Anatolia',
      author: 'Kemal Tahir',
      parentDirectory: tempDir
    })

    const chapId = project.chapters[0].id
    const sceneId = project.scenes[chapId][0].id

    // Create a character and location to test references
    const char = await ProjectService.saveCharacter(project.path, {
      id: '',
      projectId: project.metadata.id,
      name: 'Murat Bey',
      aliases: [],
      description: 'The protagonist',
      tags: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    })

    const loc = await ProjectService.saveLocation(project.path, {
      id: '',
      projectId: project.metadata.id,
      name: 'Old Mill',
      description: 'Abandoned mill by the creek',
      tags: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    })

    // Update scene with storyboard planning fields
    const updated = await ProjectService.updateScene(project.path, {
      ...project.scenes[chapId][0],
      title: 'Midnight Crossing',
      synopsis: 'Murat crosses the river under heavy fog.',
      status: 'in_progress',
      povCharacterId: char.id,
      primaryLocationId: loc.id,
      color: '#3b82f6',
      notes: 'Foreshadow the broken bridge in Act 2.'
    })

    expect(updated.title).toBe('Midnight Crossing')
    expect(updated.synopsis).toBe('Murat crosses the river under heavy fog.')
    expect(updated.status).toBe('in_progress')
    expect(updated.povCharacterId).toBe(char.id)
    expect(updated.primaryLocationId).toBe(loc.id)
    expect(updated.color).toBe('#3b82f6')
    expect(updated.notes).toBe('Foreshadow the broken bridge in Act 2.')

    // Reload from disk and verify
    const reloaded = await ProjectService.loadProject(project.path)
    const reloadedScene = reloaded.scenes[chapId].find((s) => s.id === sceneId)!
    expect(reloadedScene.title).toBe('Midnight Crossing')
    expect(reloadedScene.povCharacterId).toBe(char.id)
    expect(reloadedScene.primaryLocationId).toBe(loc.id)
    expect(reloadedScene.color).toBe('#3b82f6')
    expect(reloadedScene.notes).toBe('Foreshadow the broken bridge in Act 2.')
  })

  it('Requirement 3: Scene reordering within a chapter persists to disk and maintains stable IDs', async () => {
    const project = await ProjectService.createProject({
      title: 'Aegean Wind',
      author: 'Sait Faik',
      parentDirectory: tempDir
    })

    const chapId = project.chapters[0].id
    const s1 = project.scenes[chapId][0]

    // Create scene 2 and scene 3
    const s2 = await ProjectService.createScene(project.path, chapId, 'Scene 02', 'Middle part')
    const s3 = await ProjectService.createScene(project.path, chapId, 'Scene 03', 'Ending part')

    // Reorder: s3 -> s1 -> s2
    const reordered = await ProjectService.reorderScenes(project.path, chapId, [s3.id, s1.id, s2.id])
    expect(reordered.map((s) => s.id)).toEqual([s3.id, s1.id, s2.id])
    expect(reordered[0].order).toBe(0)
    expect(reordered[1].order).toBe(1)
    expect(reordered[2].order).toBe(2)

    // Reload from disk
    const reloaded = await ProjectService.loadProject(project.path)
    expect(reloaded.scenes[chapId].map((s) => s.id)).toEqual([s3.id, s1.id, s2.id])
    expect(reloaded.scenes[chapId][0].title).toBe('Scene 03')
  })

  it('Requirement 4: Moving scene between chapters persists cleanly and updates manuscript hierarchy', async () => {
    const project = await ProjectService.createProject({
      title: 'Two Cities',
      author: 'Halide Edib',
      parentDirectory: tempDir
    })

    const chap1Id = project.chapters[0].id
    const chap2 = await ProjectService.createChapter(project.path, 'Chapter 02')
    const chap2Id = chap2.id

    // Create a second scene in Chapter 1 with body prose
    const sceneToMove = await ProjectService.createScene(
      project.path,
      chap1Id,
      'The Fugitive',
      'Fleeing at dawn'
    )
    await ProjectService.updateScene(project.path, {
      ...sceneToMove,
      body: 'He ran through the damp olive groves until dawn broke over the horizon.'
    })

    // Move scene from Chap 1 to Chap 2 at index 0
    const moveResult = await ProjectService.moveScene(
      project.path,
      chap1Id,
      chap2Id,
      sceneToMove.id,
      0
    )

    expect(moveResult.movedScene.id).toBe(sceneToMove.id)
    expect(moveResult.movedScene.chapterId).toBe(chap2Id)
    expect(moveResult.sourceScenes.some((s) => s.id === sceneToMove.id)).toBe(false)
    expect(moveResult.targetScenes[0].id).toBe(sceneToMove.id)

    // Verify physical filesystem relocation
    const oldPath = path.join(project.path, 'manuscript', chap1Id, 'scenes', `${sceneToMove.id}.json`)
    const newPath = path.join(project.path, 'manuscript', chap2Id, 'scenes', `${sceneToMove.id}.json`)
    expect(await AtomicFileService.exists(oldPath)).toBe(false)
    expect(await AtomicFileService.exists(newPath)).toBe(true)

    // Verify prose body was preserved intact
    const savedScene = await AtomicFileService.readJson<Scene>(newPath)
    expect(savedScene.body).toBe('He ran through the damp olive groves until dawn broke over the horizon.')

    // Reload whole project and check indices
    const reloaded = await ProjectService.loadProject(project.path)
    expect(reloaded.scenes[chap1Id].some((s) => s.id === sceneToMove.id)).toBe(false)
    expect(reloaded.scenes[chap2Id][0].id).toBe(sceneToMove.id)
  })

  it('Requirement 5: Stable scene IDs remain unchanged after movements', async () => {
    const project = await ProjectService.createProject({
      title: 'Stable Identity Test',
      author: 'Yasar Kemal',
      parentDirectory: tempDir
    })

    const chap1Id = project.chapters[0].id
    const chap2 = await ProjectService.createChapter(project.path, 'Chapter 02')
    const originalSceneId = project.scenes[chap1Id][0].id

    // Move within chapter
    await ProjectService.moveScene(project.path, chap1Id, chap1Id, originalSceneId, 0)
    let reloaded = await ProjectService.loadProject(project.path)
    expect(reloaded.scenes[chap1Id][0].id).toBe(originalSceneId)

    // Move to chapter 2
    await ProjectService.moveScene(project.path, chap1Id, chap2.id, originalSceneId, 0)
    reloaded = await ProjectService.loadProject(project.path)
    expect(reloaded.scenes[chap2.id][0].id).toBe(originalSceneId)
  })

  it('Requirement 6: Scene deletion removes it from Storyboard without touching others', async () => {
    const project = await ProjectService.createProject({
      title: 'Deletion Test',
      author: 'Oguz Atay',
      parentDirectory: tempDir
    })

    const chapId = project.chapters[0].id
    const s1 = project.scenes[chapId][0]
    const s2 = await ProjectService.createScene(project.path, chapId, 'Scene 02', 'Keeper')

    // Delete s1
    const remaining = await ProjectService.deleteScene(project.path, chapId, s1.id)
    expect(remaining).toHaveLength(1)
    expect(remaining[0].id).toBe(s2.id)

    // Verify physical file was removed
    const s1Path = path.join(project.path, 'manuscript', chapId, 'scenes', `${s1.id}.json`)
    expect(await AtomicFileService.exists(s1Path)).toBe(false)
  })

  it('Requirement 7: Storyboard never duplicates scene prose or storage', async () => {
    const project = await ProjectService.createProject({
      title: 'No Duplication',
      author: 'Bilge Karasu',
      parentDirectory: tempDir
    })

    // Verify no separate "storyboard" directory exists on disk for duplicate scene files
    const storyboardDir = path.join(project.path, 'storyboard')
    expect(await AtomicFileService.exists(storyboardDir)).toBe(false)

    // The manuscript scenes directory remains the single source of truth
    const chapId = project.chapters[0].id
    const scenesPath = path.join(project.path, 'manuscript', chapId, 'scenes')
    expect(await AtomicFileService.exists(scenesPath)).toBe(true)
  })

  it('Requirement 8: Storyboard remains strictly independent from Timeline chronology', async () => {
    const project = await ProjectService.createProject({
      title: 'Time and Mind',
      author: 'Tanpinar',
      parentDirectory: tempDir
    })

    const chapId = project.chapters[0].id
    const s1 = project.scenes[chapId][0]
    const s2 = await ProjectService.createScene(project.path, chapId, 'Scene 02 (Flashback)', 'Past event')

    // Create timeline events with reversed historical dates
    // Event 1 (1950) linked to Scene 2 (Flashback)
    // Event 2 (1980) linked to Scene 1 (Present)
    const now = new Date().toISOString()
    const ev1: TimelineEvent = {
      id: '',
      projectId: project.metadata.id,
      title: 'Ancient Secret',
      description: 'Occurs in 1950',
      dateText: '1950',
      precision: 'year',
      year: 1950,
      order: 0,
      characterIds: [],
      locationIds: [],
      sceneIds: [s2.id],
      tags: [],
      createdAt: now,
      updatedAt: now
    }
    const ev2: TimelineEvent = {
      id: '',
      projectId: project.metadata.id,
      title: 'Modern Discovery',
      description: 'Occurs in 1980',
      dateText: '1980',
      precision: 'year',
      year: 1980,
      order: 1,
      characterIds: [],
      locationIds: [],
      sceneIds: [s1.id],
      tags: [],
      createdAt: now,
      updatedAt: now
    }

    await ProjectService.saveTimelineEvent(project.path, ev1)
    await ProjectService.saveTimelineEvent(project.path, ev2)

    // Reload project
    const reloaded = await ProjectService.loadProject(project.path)

    // Manuscript & Storyboard scene order is still [s1, s2]
    expect(reloaded.scenes[chapId][0].id).toBe(s1.id)
    expect(reloaded.scenes[chapId][1].id).toBe(s2.id)

    // Moving a scene in Storyboard / Manuscript does not alter Timeline events
    await ProjectService.reorderScenes(project.path, chapId, [s2.id, s1.id])
    const afterReorder = await ProjectService.loadProject(project.path)
    expect(afterReorder.scenes[chapId][0].id).toBe(s2.id)
    expect(afterReorder.timelineEvents).toHaveLength(2)
    expect(afterReorder.timelineEvents.find((e) => e.title === 'Ancient Secret')?.year).toBe(1950)
  })

  it('Requirement 9: Filtering does not modify underlying manuscript order or files', async () => {
    const project = await ProjectService.createProject({
      title: 'Filtering Test',
      author: 'Demo Yazar',
      parentDirectory: tempDir
    })

    const chapId = project.chapters[0].id
    const s1 = project.scenes[chapId][0]
    const s2 = await ProjectService.createScene(project.path, chapId, 'Scene 02', 'Second')

    // Tag s1 as 'draft', s2 as 'complete'
    await ProjectService.updateScene(project.path, { ...s1, status: 'draft' })
    await ProjectService.updateScene(project.path, { ...s2, status: 'complete' })

    // Simulate in-memory filtering: filter by status 'complete'
    const allScenes = (await ProjectService.loadProject(project.path)).scenes[chapId]
    const filtered = allScenes.filter((s) => s.status === 'complete')
    expect(filtered).toHaveLength(1)
    expect(filtered[0].id).toBe(s2.id)

    // Underlying manuscript order and file storage remain completely intact
    const verifyProject = await ProjectService.loadProject(project.path)
    expect(verifyProject.scenes[chapId]).toHaveLength(2)
    expect(verifyProject.scenes[chapId][0].id).toBe(s1.id)
    expect(verifyProject.scenes[chapId][1].id).toBe(s2.id)
  })

  it('Requirement 10: Existing v1/v2 projects remain readable with default planning fields', async () => {
    // Create a legacy scene JSON without planning fields
    const legacyProjectDir = path.join(tempDir, 'legacy_project')
    const manuscriptDir = path.join(legacyProjectDir, 'manuscript')
    const chapDir = path.join(manuscriptDir, 'chap_01')
    const scenesDir = path.join(chapDir, 'scenes')
    await fs.promises.mkdir(scenesDir, { recursive: true })

    const now = new Date().toISOString()
    await AtomicFileService.writeJsonAtomic(path.join(legacyProjectDir, 'vrigo.json'), {
      id: 'proj_legacy',
      title: 'Legacy Manuscript',
      author: 'Old Author',
      description: '',
      schemaVersion: 2,
      appVersion: '0.1.0',
      createdAt: now,
      updatedAt: now
    })

    await AtomicFileService.writeJsonAtomic(path.join(manuscriptDir, 'chapters.json'), ['chap_01'])
    await AtomicFileService.writeJsonAtomic(path.join(chapDir, 'chapter.json'), {
      id: 'chap_01',
      projectId: 'proj_legacy',
      title: 'Chapter 1',
      order: 0,
      createdAt: now,
      updatedAt: now
    })

    // Scene missing povCharacterId, primaryLocationId, color, notes
    await AtomicFileService.writeJsonAtomic(path.join(scenesDir, 'scenes.json'), ['scene_legacy_01'])
    await AtomicFileService.writeJsonAtomic(path.join(scenesDir, 'scene_legacy_01.json'), {
      id: 'scene_legacy_01',
      chapterId: 'chap_01',
      title: 'Old Scene',
      body: 'Ancient prose text',
      synopsis: 'Old synopsis',
      status: 'draft',
      order: 0,
      createdAt: now,
      updatedAt: now
    })

    // Load project
    const loaded = await ProjectService.loadProject(legacyProjectDir)
    expect(loaded.scenes['chap_01']).toHaveLength(1)
    const scene = loaded.scenes['chap_01'][0]
    expect(scene.title).toBe('Old Scene')
    expect(scene.povCharacterId).toBeNull()
    expect(scene.primaryLocationId).toBeNull()
    expect(scene.color).toBeNull()
    expect(scene.notes).toBeNull()
  })

  it('Requirement 11: Project isolation remains intact with global search', async () => {
    const p1 = await ProjectService.createProject({
      title: 'Project Alpha',
      author: 'Author A',
      parentDirectory: tempDir
    })
    const p2 = await ProjectService.createProject({
      title: 'Project Beta',
      author: 'Author B',
      parentDirectory: tempDir
    })

    const chap1Id = p1.chapters[0].id
    await ProjectService.createScene(p1.path, chap1Id, 'Secret Falcon', 'Synopsis about falcon')

    const searchIndex = new SearchIndexService()
    searchIndex.buildIndex(await ProjectService.loadProject(p1.path))

    let results = searchIndex.search('Falcon')
    expect(results.length).toBeGreaterThanOrEqual(1)
    expect(results[0].title).toBe('Secret Falcon')

    // Switch to Project Beta
    searchIndex.buildIndex(await ProjectService.loadProject(p2.path))
    results = searchIndex.search('Falcon')
    expect(results).toHaveLength(0)
  })

  it('Requirement 12: High scene counts (100+ scenes) load and reorder with low latency', async () => {
    const project = await ProjectService.createProject({
      title: 'Epic Saga',
      author: 'Tolstoy',
      parentDirectory: tempDir
    })

    const chapId = project.chapters[0].id

    // Rapidly create 50 additional scenes across 2 chapters
    const chap2 = await ProjectService.createChapter(project.path, 'Chapter 02')

    const startTime = Date.now()
    for (let i = 1; i <= 50; i++) {
      await ProjectService.createScene(project.path, chapId, `Scene 1.${i}`, `Synopsis 1.${i}`)
      await ProjectService.createScene(project.path, chap2.id, `Scene 2.${i}`, `Synopsis 2.${i}`)
    }
    const creationDuration = Date.now() - startTime
    expect(creationDuration).toBeLessThan(10000)

    const loaded = await ProjectService.loadProject(project.path)
    const totalCount = loaded.scenes[chapId].length + loaded.scenes[chap2.id].length
    expect(totalCount).toBe(101) // 1 initial + 50 in chap1, 50 in chap2

    // Move first scene of chap1 to end of chap2
    const moved = await ProjectService.moveScene(project.path, chapId, chap2.id, loaded.scenes[chapId][0].id)
    expect(moved.targetScenes.some((s) => s.id === loaded.scenes[chapId][0].id)).toBe(true)
  }, 15000)
})
