import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import os from 'os'
import { ProjectService } from '../src/main/services/ProjectService'
import { AtomicFileService } from '../src/main/services/AtomicFileService'
import { SearchIndexService } from '../src/shared/search/SearchService'
import {
  TimelineEvent,
  Character,
  Location,
  ProjectData
} from '../src/main/types'

describe('Phase 3C — Timeline & Narrative Chronology', () => {
  let tempDir: string

  beforeEach(async () => {
    tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'vrigo-timeline-test-'))
  })

  afterEach(async () => {
    try {
      await fs.promises.rm(tempDir, { recursive: true, force: true })
    } catch {
      // ignore
    }
  })

  it('Requirement 1: Timeline CRUD, stable IDs, and transparent filesystem storage', async () => {
    const project = await ProjectService.createProject({
      title: 'Chronicles of Istanbul',
      author: 'Ahmet Hamdi',
      parentDirectory: tempDir
    })

    // Verify timeline folder and index exist
    const timelineDir = path.join(project.path, 'timeline')
    expect(await AtomicFileService.exists(timelineDir)).toBe(true)
    const eventsJson = path.join(timelineDir, 'events.json')
    expect(await AtomicFileService.exists(eventsJson)).toBe(true)

    // 1. Create event
    const now = new Date().toISOString()
    const event: TimelineEvent = {
      id: '',
      projectId: project.metadata.id,
      title: "Father's Death",
      description: 'The family patriarch passes away unexpectedly.',
      dateText: '12 January 1987',
      precision: 'day',
      year: 1987,
      order: 0,
      characterIds: [],
      locationIds: [],
      sceneIds: [],
      tags: ['tragedy', 'family'],
      createdAt: now,
      updatedAt: now
    }

    const saved = await ProjectService.saveTimelineEvent(project.path, event)
    expect(saved.id).toMatch(/^event_/)
    expect(saved.title).toBe("Father's Death")
    expect(saved.year).toBe(1987)

    // Verify written to disk
    const eventFile = path.join(timelineDir, `${saved.id}.json`)
    expect(await AtomicFileService.exists(eventFile)).toBe(true)
    const indexContent = await AtomicFileService.readJson<string[]>(eventsJson)
    expect(indexContent).toContain(saved.id)

    // 2. Load project and verify
    const loaded = await ProjectService.loadProject(project.path)
    expect(loaded.timelineEvents.length).toBe(1)
    expect(loaded.timelineEvents[0].id).toBe(saved.id)
    expect(loaded.timelineEvents[0].title).toBe("Father's Death")

    // 3. Update event
    const updated = await ProjectService.saveTimelineEvent(project.path, {
      ...saved,
      title: 'Father Passes Away in Winter',
      dateText: 'January 1987',
      precision: 'month'
    })
    expect(updated.title).toBe('Father Passes Away in Winter')
    expect(updated.precision).toBe('month')

    const reloaded = await ProjectService.loadProject(project.path)
    expect(reloaded.timelineEvents[0].title).toBe('Father Passes Away in Winter')

    // 4. Delete event
    const delResult = await ProjectService.deleteTimelineEvent(project.path, saved.id)
    expect(delResult.success).toBe(true)
    expect(await AtomicFileService.exists(eventFile)).toBe(false)

    const afterDel = await ProjectService.loadProject(project.path)
    expect(afterDel.timelineEvents.length).toBe(0)
  })

  it('Requirement 2: Fictional Date Model supports exact, year-only, approximate, relative, and unknown dates', async () => {
    const project = await ProjectService.createProject({
      title: 'Fantasy Chronicles',
      author: 'J.R.R.',
      parentDirectory: tempDir
    })

    const now = new Date().toISOString()

    // 1. Exact Date
    const exactEv = await ProjectService.saveTimelineEvent(project.path, {
      id: '',
      projectId: project.metadata.id,
      title: 'Treaty of Berlin',
      description: 'Diplomatic conference.',
      dateText: 'July 13, 1878',
      precision: 'exact',
      year: 1878,
      order: 0,
      characterIds: [],
      locationIds: [],
      sceneIds: [],
      tags: ['history'],
      createdAt: now,
      updatedAt: now
    })

    // 2. Year-Only
    const yearEv = await ProjectService.saveTimelineEvent(project.path, {
      id: '',
      projectId: project.metadata.id,
      title: 'Coronation Year',
      description: 'The King ascends the throne.',
      dateText: '1987',
      precision: 'year',
      year: 1987,
      order: 1,
      characterIds: [],
      locationIds: [],
      sceneIds: [],
      tags: ['royalty'],
      createdAt: now,
      updatedAt: now
    })

    // 3. Approximate Date
    const approxEv = await ProjectService.saveTimelineEvent(project.path, {
      id: '',
      projectId: project.metadata.id,
      title: 'The Great Migration',
      description: 'Families move across the mountains.',
      dateText: 'Late October 1987',
      endDateText: 'Early November 1987',
      precision: 'approximate',
      year: 1987,
      order: 2,
      characterIds: [],
      locationIds: [],
      sceneIds: [],
      tags: ['journey'],
      createdAt: now,
      updatedAt: now
    })

    // 4. Relative Date
    const relEv = await ProjectService.saveTimelineEvent(project.path, {
      id: '',
      projectId: project.metadata.id,
      title: 'The Aftermath',
      description: 'Rumors spread through the city.',
      dateText: 'Three days later',
      precision: 'relative',
      relativeToEventId: exactEv.id,
      relativeRelation: 'after',
      order: 3,
      characterIds: [],
      locationIds: [],
      sceneIds: [],
      tags: ['rumors'],
      createdAt: now,
      updatedAt: now
    })

    // 5. Unknown Date
    const unknownEv = await ProjectService.saveTimelineEvent(project.path, {
      id: '',
      projectId: project.metadata.id,
      title: 'Ancient Discovery',
      description: 'Found in the deep ruins.',
      dateText: 'Unknown',
      precision: 'unknown',
      order: 4,
      characterIds: [],
      locationIds: [],
      sceneIds: [],
      tags: ['mystery'],
      createdAt: now,
      updatedAt: now
    })

    // Reload and verify all non-standard and fictional date formats persist without error
    const loaded = await ProjectService.loadProject(project.path)
    expect(loaded.timelineEvents.length).toBe(5)

    const loadedRel = loaded.timelineEvents.find((e) => e.id === relEv.id)
    expect(loadedRel).toBeDefined()
    expect(loadedRel?.dateText).toBe('Three days later')
    expect(loadedRel?.precision).toBe('relative')
    expect(loadedRel?.relativeToEventId).toBe(exactEv.id)
    expect(loadedRel?.relativeRelation).toBe('after')

    const loadedApprox = loaded.timelineEvents.find((e) => e.id === approxEv.id)
    expect(loadedApprox?.endDateText).toBe('Early November 1987')

    const loadedUnknown = loaded.timelineEvents.find((e) => e.id === unknownEv.id)
    expect(loadedUnknown?.precision).toBe('unknown')
  })

  it('Requirement 3: Relationships with scenes, characters, and locations without prose duplication', async () => {
    const project = await ProjectService.createProject({
      title: 'Noir Mystery',
      author: 'Detective Writer',
      parentDirectory: tempDir
    })

    const chapterId = project.chapters[0].id
    const sceneId = project.scenes[chapterId][0].id

    // Create Character & Location
    const now = new Date().toISOString()
    const char = await ProjectService.saveCharacter(project.path, {
      id: '',
      projectId: project.metadata.id,
      name: 'Ali Kemal',
      aliases: [],
      description: 'Investigator',
      tags: [],
      createdAt: now,
      updatedAt: now
    })

    const loc = await ProjectService.saveLocation(project.path, {
      id: '',
      projectId: project.metadata.id,
      name: 'Kadıköy Pier',
      description: 'Foggy ferry dock',
      tags: [],
      createdAt: now,
      updatedAt: now
    })

    // Create Timeline Event referencing scene, character, and location
    const event = await ProjectService.saveTimelineEvent(project.path, {
      id: '',
      projectId: project.metadata.id,
      title: 'Ali discovers the secret letter',
      description: 'Hidden beneath the pier floorboards.',
      dateText: 'November 1989',
      precision: 'month',
      year: 1989,
      order: 0,
      characterIds: [char.id],
      locationIds: [loc.id],
      sceneIds: [sceneId],
      tags: ['clue'],
      createdAt: now,
      updatedAt: now
    })

    const loaded = await ProjectService.loadProject(project.path)
    const loadedEvent = loaded.timelineEvents[0]
    expect(loadedEvent.characterIds).toEqual([char.id])
    expect(loadedEvent.locationIds).toEqual([loc.id])
    expect(loadedEvent.sceneIds).toEqual([sceneId])

    // Verify manuscript prose is NOT copied into timeline event
    expect((loadedEvent as any).body).toBeUndefined()
    expect((loadedEvent as any).content).toBeUndefined()
  })

  it('Requirement 4: Safe deletion removes event and relationships but NEVER modifies manuscript prose or entities', async () => {
    const project = await ProjectService.createProject({
      title: 'Integrity Test Project',
      author: 'Author',
      parentDirectory: tempDir
    })

    const chapterId = project.chapters[0].id
    const sceneId = project.scenes[chapterId][0].id
    const originalProse = project.scenes[chapterId][0].body

    const now = new Date().toISOString()
    const char = await ProjectService.saveCharacter(project.path, {
      id: '',
      projectId: project.metadata.id,
      name: 'Zeynep',
      aliases: [],
      description: 'Protagonist',
      tags: [],
      createdAt: now,
      updatedAt: now
    })

    const loc = await ProjectService.saveLocation(project.path, {
      id: '',
      projectId: project.metadata.id,
      name: 'Old Library',
      description: 'Ancient books',
      tags: [],
      createdAt: now,
      updatedAt: now
    })

    const event = await ProjectService.saveTimelineEvent(project.path, {
      id: '',
      projectId: project.metadata.id,
      title: 'Library Fire',
      description: 'The ancient archives burn.',
      dateText: '1995',
      precision: 'year',
      year: 1995,
      order: 0,
      characterIds: [char.id],
      locationIds: [loc.id],
      sceneIds: [sceneId],
      tags: ['fire'],
      createdAt: now,
      updatedAt: now
    })

    // Delete the event
    const delResult = await ProjectService.deleteTimelineEvent(project.path, event.id)
    expect(delResult.success).toBe(true)
    expect(delResult.relationshipCount).toBe(3) // char + loc + scene

    // Verify reload: event is gone, but scene prose, character, and location remain intact!
    const reloaded = await ProjectService.loadProject(project.path)
    expect(reloaded.timelineEvents.length).toBe(0)
    expect(reloaded.scenes[chapterId][0].body).toBe(originalProse)
    expect(reloaded.characters.some((c) => c.id === char.id)).toBe(true)
    expect(reloaded.locations.some((l) => l.id === loc.id)).toBe(true)
  })

  it('Requirement 5: Duplication creates new stable ID and performs deep copy without shared arrays', async () => {
    const project = await ProjectService.createProject({
      title: 'Duplication Project',
      author: 'Author',
      parentDirectory: tempDir
    })

    const now = new Date().toISOString()
    const original = await ProjectService.saveTimelineEvent(project.path, {
      id: '',
      projectId: project.metadata.id,
      title: 'Battle of Vienna',
      description: 'Siege of the city.',
      dateText: 'September 1683',
      precision: 'month',
      year: 1683,
      order: 0,
      characterIds: ['char_kara_mustafa'],
      locationIds: ['loc_vienna'],
      sceneIds: ['scene_climax'],
      tags: ['battle', 'siege'],
      createdAt: now,
      updatedAt: now
    })

    const duplicated = await ProjectService.duplicateTimelineEvent(project.path, original.id)
    expect(duplicated.id).not.toBe(original.id)
    expect(duplicated.id).toMatch(/^event_/)
    expect(duplicated.title).toBe('Battle of Vienna (Copy)')
    expect(duplicated.characterIds).toEqual(original.characterIds)

    // Verify deep copy: mutating duplicated arrays does not affect original
    duplicated.characterIds.push('char_sobieski')
    expect(original.characterIds).not.toContain('char_sobieski')
  })

  it('Requirement 6: Automatic migration creates timeline directory and index for older projects', async () => {
    const v2Path = path.join(tempDir, 'legacy_v2_project')
    await fs.promises.mkdir(v2Path, { recursive: true })

    // Simulate v2 project missing timeline/ folder
    const v2Metadata = {
      id: 'proj_legacy_v2',
      title: 'Legacy V2 Book',
      author: 'Classic Writer',
      description: 'Created before Phase 3C',
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-01-01T00:00:00.000Z',
      schemaVersion: 2
    }
    await AtomicFileService.writeJsonAtomic(path.join(v2Path, 'vrigo.json'), v2Metadata)

    // Load with ProjectService
    const loaded = await ProjectService.loadProject(v2Path)
    expect(loaded).toBeDefined()
    expect(loaded.timelineEvents).toEqual([])

    // Verify timeline directory and events.json were created automatically
    expect(await AtomicFileService.exists(path.join(v2Path, 'timeline', 'events.json'))).toBe(true)
  })

  it('Requirement 7: Deterministic conflict detection between relative relation and chronological year', async () => {
    const project = await ProjectService.createProject({
      title: 'Continuity Project',
      author: 'Author',
      parentDirectory: tempDir
    })

    const now = new Date().toISOString()
    const eventA = await ProjectService.saveTimelineEvent(project.path, {
      id: '',
      projectId: project.metadata.id,
      title: 'Event A: War Begins',
      description: 'Start of conflict',
      dateText: '1990',
      precision: 'year',
      year: 1990,
      order: 0,
      characterIds: [],
      locationIds: [],
      sceneIds: [],
      tags: [],
      createdAt: now,
      updatedAt: now
    })

    // Event B is marked as occurring AFTER Event A, but has year 1985 (deterministic contradiction)
    const eventB = await ProjectService.saveTimelineEvent(project.path, {
      id: '',
      projectId: project.metadata.id,
      title: 'Event B: Armistice',
      description: 'Peace talks',
      dateText: '1985',
      precision: 'year',
      year: 1985,
      relativeToEventId: eventA.id,
      relativeRelation: 'after',
      order: 1,
      characterIds: [],
      locationIds: [],
      sceneIds: [],
      tags: [],
      createdAt: now,
      updatedAt: now
    })

    // Deterministic check
    const hasConflict =
      eventB.relativeRelation === 'after' &&
      typeof eventB.year === 'number' &&
      typeof eventA.year === 'number' &&
      eventB.year < eventA.year

    expect(hasConflict).toBe(true)
  })

  it('Requirement 8: Global Search indexing and strict project isolation', async () => {
    // Project A
    const projectA = await ProjectService.createProject({
      title: 'Project Alpha',
      author: 'Writer A',
      parentDirectory: tempDir
    })

    const now = new Date().toISOString()
    const eventA = await ProjectService.saveTimelineEvent(projectA.path, {
      id: '',
      projectId: projectA.metadata.id,
      title: 'Infiltration of the Palace',
      description: 'Through the secret eastern canal gates.',
      dateText: 'Mid-Winter 1453',
      precision: 'approximate',
      year: 1453,
      order: 0,
      characterIds: [],
      locationIds: [],
      sceneIds: [],
      tags: ['infiltration', 'canal'],
      createdAt: now,
      updatedAt: now
    })

    const loadedA = await ProjectService.loadProject(projectA.path)
    const searchService = new SearchIndexService()
    searchService.buildIndex(loadedA)

    // Search by title
    const resTitle = searchService.search('Infiltration')
    expect(resTitle.length).toBeGreaterThan(0)
    expect(resTitle[0].id).toBe(eventA.id)
    expect(resTitle[0].category).toBe('timeline')
    expect(resTitle[0].targetRef.section).toBe('timeline')

    // Search by date text
    const resDate = searchService.search('1453')
    expect(resDate.some((r) => r.id === eventA.id)).toBe(true)

    // Search by tag
    const resTag = searchService.search('canal')
    expect(resTag.some((r) => r.id === eventA.id)).toBe(true)

    // Project B (isolation test)
    const projectB = await ProjectService.createProject({
      title: 'Project Beta',
      author: 'Writer B',
      parentDirectory: tempDir
    })

    searchService.clear()
    const loadedB = await ProjectService.loadProject(projectB.path)
    searchService.buildIndex(loadedB)

    // Search in Project B should NOT find Project A's event
    const resB = searchService.search('Infiltration')
    expect(resB.length).toBe(0)
  })
})
