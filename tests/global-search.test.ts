import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import os from 'os'
import { ProjectService } from '../src/main/services/ProjectService'
import { SearchIndexService } from '../src/shared/search/SearchService'
import { normalizeSearchText, createContextExcerpt } from '../src/shared/search/searchNormalizer'
import { Character, Location, Idea, Note, WorldEntity } from '../src/main/types'

describe('Phase 3B — Global Search & Project Navigation', () => {
  let tempDir: string

  beforeEach(async () => {
    tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'vrigo-search-test-'))
  })

  afterEach(async () => {
    try {
      await fs.promises.rm(tempDir, { recursive: true, force: true })
    } catch {
      // ignore
    }
  })

  it('Requirement 1: Unicode and Turkish normalization handles dotted/dotless I and case folding', () => {
    expect(normalizeSearchText('Ali')).toBe('ali')
    expect(normalizeSearchText('ALİ')).toBe('ali')
    expect(normalizeSearchText('IŞIK')).toBe('ısık')
    expect(normalizeSearchText('ışık')).toBe('ısık')
    expect(normalizeSearchText('İstanbul')).toBe('istanbul')
    expect(normalizeSearchText('İSTANBUL')).toBe('istanbul')
    expect(normalizeSearchText('Şeref')).toBe('seref')
    expect(normalizeSearchText('Özgür')).toBe('ozgur')
    expect(normalizeSearchText('Çalışkan')).toBe('calıskan')
  })

  it('Requirement 2: Contextual excerpt generation extracts clean snippet with highlighted match', () => {
    const prose = '<p>The rain had already stopped when <strong>Ali</strong> entered the dimly lit room and sighed.</p>'
    const excerpt = createContextExcerpt(prose, 'Ali', 20)

    expect(excerpt).not.toBeNull()
    expect(excerpt?.match).toBe('Ali')
    expect(excerpt?.prefix).toContain('stopped when')
    expect(excerpt?.suffix).toContain('entered')
  })

  it('Requirement 3: Search across manuscript (chapters, scenes, prose, and synopsis)', async () => {
    const project = await ProjectService.createProject({
      title: 'Searchable Novel',
      author: 'Tester',
      parentDirectory: tempDir
    })

    const chapterId = project.chapters[0].id
    const scene = project.scenes[chapterId][0]

    scene.title = 'The Confrontation'
    scene.synopsis = 'A tense meeting at dusk.'
    scene.body = '<p>Deep in the shadow of the cathedral, Marcus whispered the forbidden passphrase.</p>'
    await ProjectService.updateScene(project.path, scene)

    const reloaded = await ProjectService.loadProject(project.path)
    const searchService = new SearchIndexService()
    searchService.buildIndex(reloaded)

    // Match by scene title
    const res1 = searchService.search('Confrontation')
    expect(res1.length).toBeGreaterThanOrEqual(1)
    expect(res1[0].title).toBe('The Confrontation')
    expect(res1[0].category).toBe('manuscript')
    expect(res1[0].targetRef.sceneId).toBe(scene.id)

    // Match by manuscript prose body
    const res2 = searchService.search('forbidden passphrase')
    expect(res2.length).toBeGreaterThanOrEqual(1)
    expect(res2[0].title).toBe('The Confrontation')
    expect(res2[0].excerpt?.match).toBe('forbidden passphrase')

    // Match by synopsis
    const res3 = searchService.search('meeting at dusk')
    expect(res3.length).toBeGreaterThanOrEqual(1)
    expect(res3[0].title).toBe('The Confrontation')
  })

  it('Requirement 4: Search across Characters, Locations, Ideas, Notes, and World Lore', async () => {
    const project = await ProjectService.createProject({
      title: 'Knowledge Search Book',
      author: 'Author',
      parentDirectory: tempDir
    })

    const now = new Date().toISOString()

    // 1. Character
    const ali: Character = {
      id: 'char_ali',
      projectId: project.metadata.id,
      name: 'Ali Yılmaz',
      role: 'Protagonist',
      occupation: 'Architect',
      aliases: ['The Builder'],
      description: 'Visionary designing sustainable desert structures',
      tags: ['hero', 'architecture'],
      createdAt: now,
      updatedAt: now
    }
    await ProjectService.saveCharacter(project.path, ali)

    // 2. Location
    const apt: Location = {
      id: 'loc_apt',
      projectId: project.metadata.id,
      name: "Ali's Apartment",
      type: 'Penthouse',
      atmosphere: 'Rain-soaked glass, warm cedarwood',
      description: 'Top floor overlooking the Galata tower',
      tags: ['interior', 'istanbul'],
      createdAt: now,
      updatedAt: now
    }
    await ProjectService.saveLocation(project.path, apt)

    // 3. Idea
    const idea: Idea = {
      id: 'idea_betrayal',
      projectId: project.metadata.id,
      title: 'The architect was betrayed by his mentor',
      content: 'A blueprint stolen during the grand gala unveiling.',
      status: 'considering',
      tags: ['plot-twist'],
      relatedSceneIds: [],
      relatedCharacterIds: [],
      createdAt: now,
      updatedAt: now
    }
    await ProjectService.saveIdea(project.path, idea)

    // 4. Note
    const note: Note = {
      id: 'note_ali_father',
      projectId: project.metadata.id,
      title: "Ali's Relationship With His Father",
      content: 'Needs emotional resonance in chapter 3 flashback.',
      attachedTo: { entityType: 'character', entityId: ali.id },
      tags: ['backstory'],
      createdAt: now,
      updatedAt: now
    }
    await ProjectService.saveNote(project.path, note)

    // 5. World Entity
    const world: WorldEntity = {
      id: 'we_guild',
      projectId: project.metadata.id,
      name: 'Guild of Master Masons',
      category: 'Organization',
      description: 'Centuries-old guild holding monopoly over stonecraft',
      content: 'Secrets passed through oral apprenticeship rituals.',
      tags: ['guild', 'craft'],
      relatedEntityIds: [],
      createdAt: now,
      updatedAt: now
    }
    await ProjectService.saveWorldEntity(project.path, world)

    // Reload and index
    const reloaded = await ProjectService.loadProject(project.path)
    const searchService = new SearchIndexService()
    searchService.buildIndex(reloaded)

    // Search query "Ali" -> Should return character, location, and note
    const aliResults = searchService.search('Ali')
    expect(aliResults.length).toBeGreaterThanOrEqual(3)

    const charResult = aliResults.find((r) => r.category === 'characters')
    expect(charResult).toBeDefined()
    expect(charResult?.title).toBe('Ali Yılmaz')
    expect(charResult?.targetRef.entityId).toBe('char_ali')

    const locResult = aliResults.find((r) => r.category === 'locations')
    expect(locResult).toBeDefined()
    expect(locResult?.title).toBe("Ali's Apartment")
    expect(locResult?.targetRef.entityId).toBe('loc_apt')

    const noteResult = aliResults.find((r) => r.category === 'notes')
    expect(noteResult).toBeDefined()
    expect(noteResult?.title).toBe("Ali's Relationship With His Father")

    // Search by Turkish uppercase "ALİ" -> should also match "Ali Yılmaz"
    const turkishUpperResults = searchService.search('ALİ')
    expect(turkishUpperResults.some((r) => r.title === 'Ali Yılmaz')).toBe(true)

    // Search idea
    const ideaResults = searchService.search('blueprint stolen')
    expect(ideaResults.length).toBe(1)
    expect(ideaResults[0].category).toBe('ideas')
    expect(ideaResults[0].targetRef.entityId).toBe('idea_betrayal')

    // Search world entity
    const worldResults = searchService.search('oral apprenticeship')
    expect(worldResults.length).toBe(1)
    expect(worldResults[0].category).toBe('world')
    expect(worldResults[0].targetRef.entityId).toBe('we_guild')

    // Category filtering
    const onlyChars = searchService.search('Ali', 'characters')
    expect(onlyChars.every((r) => r.category === 'characters')).toBe(true)
    expect(onlyChars.length).toBe(1)
  })

  it('Requirement 5: Duplicate names with independent stable IDs remain distinct in search', async () => {
    const project = await ProjectService.createProject({
      title: 'Duplicates Test',
      author: 'Author',
      parentDirectory: tempDir
    })

    const now = new Date().toISOString()
    const char1: Character = {
      id: 'char_john_1',
      projectId: project.metadata.id,
      name: 'John Smith',
      role: 'Protagonist',
      occupation: 'Detective',
      aliases: [],
      description: 'The senior detective',
      tags: [],
      createdAt: now,
      updatedAt: now
    }

    const char2: Character = {
      id: 'char_john_2',
      projectId: project.metadata.id,
      name: 'John Smith',
      role: 'Minor',
      occupation: 'Blacksmith',
      aliases: [],
      description: 'The town blacksmith',
      tags: [],
      createdAt: now,
      updatedAt: now
    }

    await ProjectService.saveCharacter(project.path, char1)
    await ProjectService.saveCharacter(project.path, char2)

    const reloaded = await ProjectService.loadProject(project.path)
    const searchService = new SearchIndexService()
    searchService.buildIndex(reloaded)

    const results = searchService.search('John Smith')
    expect(results.length).toBe(2)
    expect(results.map((r) => r.targetRef.entityId)).toEqual(['char_john_1', 'char_john_2'])
  })

  it('Requirement 6: Project boundary isolation (Project A never returns Project B results)', async () => {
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

    const now = new Date().toISOString()
    const secretAgent: Character = {
      id: 'char_omega',
      projectId: projectA.metadata.id,
      name: 'Omega Secret Agent',
      aliases: [],
      description: 'Exclusive to Project A',
      tags: [],
      createdAt: now,
      updatedAt: now
    }
    await ProjectService.saveCharacter(projectA.path, secretAgent)

    const loadedA = await ProjectService.loadProject(projectA.path)
    const loadedB = await ProjectService.loadProject(projectB.path)

    const searchService = new SearchIndexService()

    // Build for Project B
    searchService.buildIndex(loadedB)
    expect(searchService.getProjectId()).toBe(loadedB.metadata.id)
    const searchB = searchService.search('Omega')
    expect(searchB.length).toBe(0) // Must NOT find anything from Project A

    // Switch to Project A
    searchService.buildIndex(loadedA)
    expect(searchService.getProjectId()).toBe(loadedA.metadata.id)
    const searchA = searchService.search('Omega')
    expect(searchA.length).toBe(1)
    expect(searchA[0].title).toBe('Omega Secret Agent')
  })
})
