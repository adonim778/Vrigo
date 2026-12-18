import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import os from 'os'
import { ProjectService, CURRENT_SCHEMA_VERSION } from '../src/main/services/ProjectService'
import { AtomicFileService } from '../src/main/services/AtomicFileService'
import { Character, Location, Idea, Note, WorldEntity, CharacterRelationship } from '../src/main/types'

describe('Phase 3A — Story Bible & Project Knowledge Model', () => {
  let tempDir: string

  beforeEach(async () => {
    tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'vrigo-story-bible-test-'))
  })

  afterEach(async () => {
    try {
      await fs.promises.rm(tempDir, { recursive: true, force: true })
    } catch {
      // ignore
    }
  })

  it('Requirement 1: Characters CRUD, relationships, and safe deletion unlinking from scenes without modifying prose', async () => {
    const project = await ProjectService.createProject({
      title: 'Dune Chronicles',
      author: 'Frank Herbert',
      parentDirectory: tempDir
    })

    const chapterId = project.chapters[0].id
    const sceneId = project.scenes[chapterId][0].id

    // Create Characters
    const now = new Date().toISOString()
    const paul: Character = {
      id: 'char_paul',
      projectId: project.metadata.id,
      name: 'Paul Atreides',
      role: 'Protagonist',
      aliases: ['Muad\'\'Dib', 'Usul'],
      description: 'Duke of Arrakis',
      goals: 'Survive the desert and avenge his father',
      tags: ['atreides', 'fremen'],
      createdAt: now,
      updatedAt: now
    }

    const jessica: Character = {
      id: 'char_jessica',
      projectId: project.metadata.id,
      name: 'Lady Jessica',
      role: 'Supporting',
      aliases: ['Reverend Mother'],
      description: 'Bene Gesserit mother of Paul',
      tags: ['bene-gesserit'],
      createdAt: now,
      updatedAt: now
    }

    await ProjectService.saveCharacter(project.path, paul)
    await ProjectService.saveCharacter(project.path, jessica)

    // Save Relationship
    const rel: CharacterRelationship = {
      id: 'rel_paul_jessica',
      projectId: project.metadata.id,
      sourceCharacterId: paul.id,
      targetCharacterId: jessica.id,
      type: 'Mother & Son',
      description: 'Deep bond tested by prophecy',
      createdAt: now,
      updatedAt: now
    }
    await ProjectService.saveRelationship(project.path, rel)

    // Link character to scene
    const scene = project.scenes[chapterId][0]
    scene.characterIds = [paul.id, jessica.id]
    scene.body = '<p>Deep in the sietch, Paul looked upon his mother.</p>'
    await ProjectService.updateScene(project.path, scene)

    // Verify linkage in loaded project
    let loaded = await ProjectService.loadProject(project.path)
    expect(loaded.characters.length).toBe(2)
    expect(loaded.characterRelationships.length).toBe(1)
    expect(loaded.scenes[chapterId][0].characterIds).toEqual(['char_paul', 'char_jessica'])

    // Safe Deletion: Delete Paul
    // Deletion should unlink Paul from scenes and remove relationships, but NEVER alter manuscript text
    const delResult = await ProjectService.deleteCharacter(project.path, paul.id)
    expect(delResult.success).toBe(true)
    expect(delResult.unlinkedSceneCount).toBe(1)

    loaded = await ProjectService.loadProject(project.path)
    expect(loaded.characters.length).toBe(1)
    expect(loaded.characters[0].name).toBe('Lady Jessica')
    // Relationship removed
    expect(loaded.characterRelationships.length).toBe(0)
    // Scene still exists, Paul removed from characterIds, Jessica retained
    expect(loaded.scenes[chapterId][0].characterIds).toEqual(['char_jessica'])
    // CRITICAL: Prose text is strictly preserved untouched
    expect(loaded.scenes[chapterId][0].body).toBe('<p>Deep in the sietch, Paul looked upon his mother.</p>')
  })

  it('Requirement 2: Location CRUD, scene linkage, and safe deletion unlinking', async () => {
    const project = await ProjectService.createProject({
      title: 'Arrakis Geography',
      author: 'Frank Herbert',
      parentDirectory: tempDir
    })

    const chapterId = project.chapters[0].id
    const scene = project.scenes[chapterId][0]

    const now = new Date().toISOString()
    const arrakeen: Location = {
      id: 'loc_arrakeen',
      projectId: project.metadata.id,
      name: 'Arrakeen Palace',
      type: 'City / Palace',
      atmosphere: 'Dry heat, fortified stone, ancestral tension',
      description: 'Ancient capital of Arrakis with towering shield walls',
      tags: ['capital', 'desert'],
      createdAt: now,
      updatedAt: now
    }

    await ProjectService.saveLocation(project.path, arrakeen)

    // Link location to scene
    scene.locationIds = [arrakeen.id]
    scene.body = '<p>The sun rose blindingly over the shield wall.</p>'
    await ProjectService.updateScene(project.path, scene)

    let loaded = await ProjectService.loadProject(project.path)
    expect(loaded.locations.length).toBe(1)
    expect(loaded.scenes[chapterId][0].locationIds).toEqual(['loc_arrakeen'])

    // Safe deletion of location
    const delResult = await ProjectService.deleteLocation(project.path, arrakeen.id)
    expect(delResult.success).toBe(true)
    expect(delResult.unlinkedSceneCount).toBe(1)

    loaded = await ProjectService.loadProject(project.path)
    expect(loaded.locations.length).toBe(0)
    expect(loaded.scenes[chapterId][0].locationIds).toEqual([])
    expect(loaded.scenes[chapterId][0].body).toBe('<p>The sun rose blindingly over the shield wall.</p>')
  })

  it('Requirement 3: Ideas workflow (inbox -> considering -> accepted -> implemented)', async () => {
    const project = await ProjectService.createProject({
      title: 'Sci-Fi Brainstorming',
      author: 'Author',
      parentDirectory: tempDir
    })

    const now = new Date().toISOString()
    const idea: Idea = {
      id: 'idea_sandworms',
      projectId: project.metadata.id,
      title: 'Sandworm ecology produces the spice',
      content: 'The larval sandtrout encapsulate water, creating spice blows.',
      status: 'inbox',
      tags: ['ecology', 'spice'],
      relatedSceneIds: [],
      relatedCharacterIds: [],
      createdAt: now,
      updatedAt: now
    }

    await ProjectService.saveIdea(project.path, idea)

    let loaded = await ProjectService.loadProject(project.path)
    expect(loaded.ideas.length).toBe(1)
    expect(loaded.ideas[0].status).toBe('inbox')

    // Transition status
    idea.status = 'considering'
    await ProjectService.saveIdea(project.path, idea)

    loaded = await ProjectService.loadProject(project.path)
    expect(loaded.ideas[0].status).toBe('considering')

    // Delete idea
    await ProjectService.deleteIdea(project.path, idea.id)
    loaded = await ProjectService.loadProject(project.path)
    expect(loaded.ideas.length).toBe(0)
  })

  it('Requirement 4: Author Notes with polymorphic entity attachment', async () => {
    const project = await ProjectService.createProject({
      title: 'Notes Test',
      author: 'Author',
      parentDirectory: tempDir
    })

    const now = new Date().toISOString()
    const note1: Note = {
      id: 'note_pacing',
      projectId: project.metadata.id,
      title: 'Pacing Critique',
      content: 'Slow down the revelation of the traitor.',
      attachedTo: { entityType: 'chapter', entityId: project.chapters[0].id },
      tags: ['pacing', 'revision'],
      createdAt: now,
      updatedAt: now
    }

    const note2: Note = {
      id: 'note_lore',
      projectId: project.metadata.id,
      title: 'Butlerian Jihad Rules',
      content: 'Thou shalt not make a machine in the likeness of a human mind.',
      attachedTo: { entityType: 'world' },
      tags: ['history'],
      createdAt: now,
      updatedAt: now
    }

    await ProjectService.saveNote(project.path, note1)
    await ProjectService.saveNote(project.path, note2)

    const loaded = await ProjectService.loadProject(project.path)
    expect(loaded.notes.length).toBe(2)
    expect(loaded.notes.find((n) => n.id === 'note_pacing')?.attachedTo?.entityType).toBe('chapter')
    expect(loaded.notes.find((n) => n.id === 'note_lore')?.attachedTo?.entityType).toBe('world')
  })

  it('Requirement 5: World Bible entities across flexible categories', async () => {
    const project = await ProjectService.createProject({
      title: 'World Lore Test',
      author: 'Author',
      parentDirectory: tempDir
    })

    const now = new Date().toISOString()
    const guild: WorldEntity = {
      id: 'world_guild',
      projectId: project.metadata.id,
      name: 'Spacing Guild',
      category: 'Organization',
      description: 'Monopoly on interstellar travel and banking',
      content: 'Navigators consume immense spice gas to fold space.',
      tags: ['guild', 'space'],
      relatedEntityIds: [],
      createdAt: now,
      updatedAt: now
    }

    await ProjectService.saveWorldEntity(project.path, guild)

    let loaded = await ProjectService.loadProject(project.path)
    expect(loaded.worldEntities.length).toBe(1)
    expect(loaded.worldEntities[0].category).toBe('Organization')

    // Duplicate World Entity
    const dup = await ProjectService.duplicateWorldEntity(project.path, guild.id)
    expect(dup.name).toBe('Spacing Guild (Copy)')

    loaded = await ProjectService.loadProject(project.path)
    expect(loaded.worldEntities.length).toBe(2)
  })

  it('Requirement 6: Automatic migration from Schema Version 1 to Version 2', async () => {
    // Create project structure as schema v1
    const v1Path = path.join(tempDir, 'V1LegacyProject')
    await fs.promises.mkdir(path.join(v1Path, 'manuscript', 'chap_01', 'scenes'), { recursive: true })

    const v1Metadata = {
      id: 'proj_legacy_v1',
      title: 'Legacy V1 Book',
      author: 'Old Author',
      description: 'Written in Phase 1',
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-01-01T00:00:00.000Z',
      schemaVersion: 1
    }
    await AtomicFileService.writeJsonAtomic(path.join(v1Path, 'vrigo.json'), v1Metadata)

    const v1Chapter = {
      id: 'chap_01',
      title: 'Chapter 01',
      order: 0,
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-01-01T00:00:00.000Z'
    }
    await AtomicFileService.writeJsonAtomic(path.join(v1Path, 'manuscript', 'chap_01', 'chapter.json'), v1Chapter)

    const v1Scene = {
      id: 'scene_01',
      chapterId: 'chap_01',
      title: 'Scene 01',
      synopsis: 'Old synopsis',
      body: '<p>Old prose</p>',
      status: 'draft',
      order: 0,
      // No characterIds or locationIds in v1
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-01-01T00:00:00.000Z'
    }
    await AtomicFileService.writeJsonAtomic(path.join(v1Path, 'manuscript', 'chap_01', 'scenes', 'scene-01.json'), v1Scene)

    // Load with ProjectService -> should trigger migration to schemaVersion 2
    const loaded = await ProjectService.loadProject(v1Path)

    expect(loaded.metadata.schemaVersion).toBe(CURRENT_SCHEMA_VERSION)
    // Story Bible directories should have been initialized
    expect(await AtomicFileService.exists(path.join(v1Path, 'characters', 'characters.json'))).toBe(true)
    expect(await AtomicFileService.exists(path.join(v1Path, 'locations', 'locations.json'))).toBe(true)
    expect(await AtomicFileService.exists(path.join(v1Path, 'ideas', 'ideas.json'))).toBe(true)
    expect(await AtomicFileService.exists(path.join(v1Path, 'notes', 'notes.json'))).toBe(true)
    expect(await AtomicFileService.exists(path.join(v1Path, 'world', 'entities.json'))).toBe(true)

    // Scene should have normalized characterIds and locationIds
    const migratedScene = loaded.scenes['chap_01'][0]
    expect(migratedScene.characterIds).toEqual([])
    expect(migratedScene.locationIds).toEqual([])
    expect(migratedScene.body).toBe('<p>Old prose</p>')
  })
})
