import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import AdmZip from 'adm-zip'
import { AtomicFileService } from './AtomicFileService'
import { StorageService } from './StorageService'
import { SettingsService } from './SettingsService'
import { MigrationService } from './MigrationService'
import { findProjectManifest, getProjectMetadataPath, syncManifestCopies } from './projectFiles'
import { PROJECT_MANIFEST } from '../../shared/legacy'
import {
  Chapter,
  CreateProjectParams,
  ProjectData,
  ProjectMetadata,
  Scene,
  SceneStatus,
  Character,
  CharacterRelationship,
  Location,
  Idea,
  Note,
  WorldEntity,
  TimelineEvent,
  Snapshot,
  SnapshotIndexItem,
  SnapshotTrigger,
  ExportOptions,
  BackupItem,
  AIWarning,
  calculateWordCount,
  migratePlainTextToDoc,
  extractPlainTextFromDoc,
  CustomNameList
} from '../types'

export const CURRENT_SCHEMA_VERSION = 3
export const CURRENT_APP_VERSION = '1.0.0'

export const SUBFOLDERS = [
  'characters',
  'locations',
  'ideas',
  'notes',
  'world',
  'timeline',
  'research',
  'assets',
  'snapshots',
  'backups',
  'wheels'
]

export function generateId(
  prefix: 'proj' | 'chap' | 'scene' | 'char' | 'rel' | 'loc' | 'idea' | 'note' | 'world' | 'event' | 'snap' | 'backup' | 'wheel'
): string {
  const hex = crypto.randomBytes(8).toString('hex')
  return `${prefix}_${hex}`
}

export function sanitizeDirectoryName(name: string): string {
  return StorageService.sanitizeBookFolderName(name)
}

export { getProjectMetadataPath }

export class ProjectService {
  private static lastMetadataUpdateTime: Map<string, number> = new Map()
  private static sceneWriteQueues: Map<string, Promise<any>> = new Map()
  /**
   * Safely updates the project metadata's updatedAt timestamp on disk.
   * Resolves the canonical metadata path
   * and synchronizes secondary metadata files if present.
   */
  static async touchProjectMetadata(projectPath: string, now?: string): Promise<ProjectMetadata | null> {
    const metadataPath = getProjectMetadataPath(projectPath)
    if (!(await AtomicFileService.exists(metadataPath))) {
      return null
    }
    const timestamp = now || new Date().toISOString()
    try {
      const metadata = await AtomicFileService.readJson<ProjectMetadata>(metadataPath)
      metadata.updatedAt = timestamp
      await AtomicFileService.writeJsonAtomic(metadataPath, metadata)

      await syncManifestCopies(projectPath, metadataPath, metadata)
      return metadata
    } catch (err) {
      console.warn(`[ProjectService] touchProjectMetadata failed for ${projectPath}:`, err)
      return null
    }
  }


  /**
   * Awaits all in-flight asynchronous scene writes (or writes for a specific project) to finish and flush.
   */
  static async waitForPendingWrites(projectPath?: string): Promise<{ success: boolean; errors?: string[] }> {
    const promises: Promise<any>[] = []
    for (const [key, promise] of ProjectService.sceneWriteQueues.entries()) {
      if (!projectPath || key.startsWith(projectPath + ':')) {
        promises.push(promise)
      }
    }
    if (promises.length === 0) {
      return { success: true }
    }
    const settled = await Promise.allSettled(promises)
    const errors: string[] = []
    for (const res of settled) {
      if (res.status === 'rejected') {
        errors.push(res.reason?.message || String(res.reason))
      }
    }
    if (errors.length > 0) {
      return { success: false, errors }
    }
    return { success: true }
  }
  /**
   * Creates a new book project in the specified parent directory or Vrigo root directory.
   */
  static async createProject(params: CreateProjectParams): Promise<ProjectData> {
    const { title, author, description = '' } = params
    let parentDirectory = params.parentDirectory

    if (!title || !title.trim()) {
      throw new Error('Project title cannot be empty.')
    }

    if (!parentDirectory || !parentDirectory.trim()) {
      parentDirectory = StorageService.getBooksDirectory()
      // Ensure target storage root directory exists for Vrigo default
      await StorageService.ensureDirectoryExists(parentDirectory)
    }

    const parentExists = await AtomicFileService.exists(parentDirectory)
    if (!parentExists) {
      throw new Error(`The selected directory does not exist: ${parentDirectory}`)
    }

    // Atomically create collision-free unique project directory (race-condition free)
    const projectDir = await StorageService.createUniqueProjectDir(parentDirectory, title)

    const now = new Date().toISOString()
    const projectId = generateId('proj')

    // 1. Create project metadata
    const metadata: ProjectMetadata = {
      id: projectId,
      title: title.trim(),
      author: author.trim() || 'Anonymous',
      description: description.trim(),
      createdAt: now,
      updatedAt: now,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      appVersion: CURRENT_APP_VERSION,
      cover: params.cover || { color: 'espresso', style: 'classic-gold', textColor: '#d4af37' },
      isArchived: false,
      archivedAt: null,
      customCoverImage: params.cover?.customCoverImage || null,
      projectType: params.projectType === 'screenplay' ? 'screenplay' : 'novel',
      ...(params.projectType === 'screenplay' ? { screenplayTemplate: params.screenplayTemplate || 'blank' } : {})
    }

    await AtomicFileService.writeJsonAtomic(path.join(projectDir, PROJECT_MANIFEST), metadata)

    // 2. Create standard transparent subfolders with descriptive placeholders
    for (const folder of SUBFOLDERS) {
      const folderPath = path.join(projectDir, folder)
      await fs.promises.mkdir(folderPath, { recursive: true })
      await AtomicFileService.writeAtomic(
        path.join(folderPath, 'README.md'),
        `# ${folder.toUpperCase()}\n\nThis directory stores ${folder} for "${metadata.title}".\n`
      )
    }

    // 3. Create manuscript folder
    const manuscriptPath = path.join(projectDir, 'manuscript')
    await fs.promises.mkdir(manuscriptPath, { recursive: true })

    const createdChapters: Chapter[] = []
    const createdScenesMap: Record<string, Scene[]> = {}
    const chapterIds: string[] = []

    // 4. Create the starting chapters and scenes (from a template, or one empty chapter)
    const isScreenplay = metadata.projectType === 'screenplay'
    const plan =
      Array.isArray(params.structure) && params.structure.length > 0
        ? params.structure.slice(0, 40)
        : [{ title: 'Chapter 01', scenes: [{ title: 'Scene 01', synopsis: 'Opening scene.' }] }]

    const emptyDoc = () =>
      isScreenplay
        ? { type: 'doc', content: [{ type: 'paragraph', attrs: { sp: 'scene_heading' } }] }
        : migratePlainTextToDoc('')

    for (let ci = 0; ci < plan.length; ci++) {
      const chapterPlan = plan[ci]
      const chapterId = generateId('chap')
      const chapterDir = path.join(manuscriptPath, chapterId)
      await fs.promises.mkdir(chapterDir, { recursive: true })

      const chapter: Chapter = {
        id: chapterId,
        projectId,
        title: String(chapterPlan.title || `Chapter ${ci + 1}`).slice(0, 120),
        order: ci,
        createdAt: now,
        updatedAt: now
      }
      await AtomicFileService.writeJsonAtomic(path.join(chapterDir, 'chapter.json'), chapter)
      chapterIds.push(chapterId)
      createdChapters.push(chapter)

      const scenesPath = path.join(chapterDir, 'scenes')
      await fs.promises.mkdir(scenesPath, { recursive: true })

      const scenePlans = Array.isArray(chapterPlan.scenes) && chapterPlan.scenes.length > 0 ? chapterPlan.scenes.slice(0, 60) : [{ title: 'Scene 01', synopsis: '' }]
      const sceneIds: string[] = []
      const scenes: Scene[] = []
      for (let si = 0; si < scenePlans.length; si++) {
        const sceneId = generateId('scene')
        const scene: Scene = {
          id: sceneId,
          chapterId,
          title: String(scenePlans[si].title || `Scene ${si + 1}`).slice(0, 120),
          body: '',
          content: emptyDoc(),
          synopsis: String(scenePlans[si].synopsis || '').slice(0, 600),
          status: 'draft',
          order: si,
          characterIds: [],
          locationIds: [],
          createdAt: now,
          updatedAt: now
        }
        await AtomicFileService.writeJsonAtomic(path.join(scenesPath, `${sceneId}.json`), scene)
        sceneIds.push(sceneId)
        scenes.push(scene)
      }
      await AtomicFileService.writeJsonAtomic(path.join(scenesPath, 'scenes.json'), sceneIds)
      createdScenesMap[chapterId] = scenes
    }
    await AtomicFileService.writeJsonAtomic(path.join(manuscriptPath, 'chapters.json'), chapterIds)

    // 6. Initialize Story Bible & Timeline index files
    await AtomicFileService.writeJsonAtomic(path.join(projectDir, 'characters', 'characters.json'), [])
    await AtomicFileService.writeJsonAtomic(path.join(projectDir, 'characters', 'relationships.json'), [])
    await AtomicFileService.writeJsonAtomic(path.join(projectDir, 'locations', 'locations.json'), [])
    await AtomicFileService.writeJsonAtomic(path.join(projectDir, 'ideas', 'ideas.json'), [])
    await AtomicFileService.writeJsonAtomic(path.join(projectDir, 'notes', 'notes.json'), [])
    await AtomicFileService.writeJsonAtomic(path.join(projectDir, 'world', 'entities.json'), [])
    await AtomicFileService.writeJsonAtomic(path.join(projectDir, 'timeline', 'events.json'), [])
    await AtomicFileService.writeJsonAtomic(path.join(projectDir, 'snapshots', 'index.json'), [])
    await AtomicFileService.writeJsonAtomic(path.join(projectDir, 'backups', 'index.json'), [])

    return {
      metadata,
      path: projectDir,
      chapters: createdChapters,
      scenes: createdScenesMap,
      characters: [],
      characterRelationships: [],
      locations: [],
      ideas: [],
      notes: [],
      worldEntities: [],
      timelineEvents: [],
      snapshots: []
    }
  }

  /**
   * Loads and validates an existing project from disk.
   */
  static async loadProject(projectDir: string): Promise<ProjectData> {
    if (!projectDir || !projectDir.trim()) {
      throw new Error('Project path cannot be empty.')
    }

    const dirExists = await AtomicFileService.exists(projectDir)
    if (!dirExists) {
      throw new Error(`Project directory was not found: ${projectDir}`)
    }

    const metadataPath = getProjectMetadataPath(projectDir)
    const hasMetadata = await AtomicFileService.exists(metadataPath)
    if (!hasMetadata) {
      throw new Error(
        'This folder is not a valid Vrigo project (missing "vrigo.json"). Please select a valid project directory.'
      )
    }

    let metadata: ProjectMetadata
    try {
      metadata = await AtomicFileService.readJson<ProjectMetadata>(metadataPath)
    } catch (err: any) {
      throw new Error(`Project metadata is corrupt or invalid: ${err.message}`)
    }

    if (!metadata.id || !metadata.title || typeof metadata.schemaVersion !== 'number') {
      throw new Error(
        'The project metadata file is missing required fields (id, title, or schemaVersion).'
      )
    }

    if (metadata.schemaVersion > CURRENT_SCHEMA_VERSION) {
      throw new Error(
        `This project was created with a newer version of Vrigo (Schema v${metadata.schemaVersion}). Please update Vrigo to open this project.`
      )
    }

    // Seamless auto-migration to CURRENT_SCHEMA_VERSION with rollback protection
    if (metadata.schemaVersion < CURRENT_SCHEMA_VERSION || (await MigrationService.isMigrationNeeded(projectDir))) {
      await MigrationService.migrateProject(projectDir)
      metadata = await AtomicFileService.readJson<ProjectMetadata>(metadataPath)
    }

    // Ensure projectType is defined for backward compatibility with legacy projects
    if (!metadata.projectType) {
      metadata.projectType = 'novel'
    }

    // Ensure timeline folder and events.json exist even for existing v2 projects
    const autoTimelineDir = path.join(projectDir, 'timeline')
    await fs.promises.mkdir(autoTimelineDir, { recursive: true })
    const autoEventsIndexPath = path.join(autoTimelineDir, 'events.json')
    if (!(await AtomicFileService.exists(autoEventsIndexPath))) {
      await AtomicFileService.writeJsonAtomic(autoEventsIndexPath, [])
    }

    // Load manuscript
    const manuscriptPath = path.join(projectDir, 'manuscript')
    if (!(await AtomicFileService.exists(manuscriptPath))) {
      await fs.promises.mkdir(manuscriptPath, { recursive: true })
    }

    // Read chapters index
    const chaptersIndexPath = path.join(manuscriptPath, 'chapters.json')
    let chapterIds: string[] = []
    let isChaptersCorrupt = false
    let chaptersBackupPath: string | null = null

    if (await AtomicFileService.exists(chaptersIndexPath)) {
      try {
        const rawContent = await fs.promises.readFile(chaptersIndexPath, 'utf-8')
        if (!rawContent.trim()) {
          throw new Error('Empty chapters.json')
        }
        const parsed = JSON.parse(rawContent)
        if (!Array.isArray(parsed)) {
          throw new Error('chapters.json is not an array')
        }
        chapterIds = parsed
      } catch (err: any) {
        isChaptersCorrupt = true
        const timestamp = Date.now()
        chaptersBackupPath = `${chaptersIndexPath}.corrupt.${timestamp}.bak`
        try {
          await fs.promises.copyFile(chaptersIndexPath, chaptersBackupPath)
        } catch {
          // ignore backup error
        }
        chapterIds = []
      }
    }

    // If chapters index is empty, missing, or corrupted, detect chapter folders on disk
    let didRecoverChaptersFromDisk = false
    if (!Array.isArray(chapterIds) || chapterIds.length === 0) {
      const entries = await fs.promises.readdir(manuscriptPath, { withFileTypes: true })
      chapterIds = entries
        .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
        .map((e) => e.name)

      if (chapterIds.length > 0) {
        didRecoverChaptersFromDisk = true
        await AtomicFileService.writeJsonAtomic(chaptersIndexPath, chapterIds)
      } else if (isChaptersCorrupt) {
        throw new Error(
          `Project chapters index (chapters.json) is corrupt or incomplete, and no chapter folders could be recovered from disk. Safety backup created at: ${chaptersBackupPath || 'unspecified'}`
        )
      }
    }

    const chapters: Chapter[] = []
    const scenesRecord: Record<string, Scene[]> = {}

    for (let i = 0; i < chapterIds.length; i++) {
      const chapId = chapterIds[i]
      const chapterDir = path.join(manuscriptPath, chapId)
      const chapterJsonPath = path.join(chapterDir, 'chapter.json')

      let chapter: Chapter
      if (await AtomicFileService.exists(chapterJsonPath)) {
        try {
          chapter = await AtomicFileService.readJson<Chapter>(chapterJsonPath)
        } catch {
          chapter = {
            id: chapId,
            projectId: metadata.id,
            title: `Chapter ${i + 1}`,
            order: i,
            createdAt: metadata.createdAt,
            updatedAt: metadata.updatedAt
          }
        }
      } else {
        chapter = {
          id: chapId,
          projectId: metadata.id,
          title: `Chapter ${i + 1}`,
          order: i,
          createdAt: metadata.createdAt,
          updatedAt: metadata.updatedAt
        }
        await AtomicFileService.writeJsonAtomic(chapterJsonPath, chapter)
      }

      chapters.push(chapter)

      // Load scenes for chapter
      const scenesPath = path.join(chapterDir, 'scenes')
      const chapterScenes: Scene[] = []
      let didRecoverScenesFromDisk = false

      if (await AtomicFileService.exists(scenesPath)) {
        const scenesIndexPath = path.join(scenesPath, 'scenes.json')
        let sceneIds: string[] = []
        let isScenesCorrupt = false
        let scenesBackupPath: string | null = null

        if (await AtomicFileService.exists(scenesIndexPath)) {
          try {
            const rawContent = await fs.promises.readFile(scenesIndexPath, 'utf-8')
            if (!rawContent.trim()) {
              throw new Error('Empty scenes.json')
            }
            const parsed = JSON.parse(rawContent)
            if (!Array.isArray(parsed)) {
              throw new Error('scenes.json is not an array')
            }
            sceneIds = parsed
          } catch (err: any) {
            isScenesCorrupt = true
            const timestamp = Date.now()
            scenesBackupPath = `${scenesIndexPath}.corrupt.${timestamp}.bak`
            try {
              await fs.promises.copyFile(scenesIndexPath, scenesBackupPath)
            } catch {
              // ignore backup error
            }
            sceneIds = []
          }
        }

        // If scenes.json is missing, empty, or corrupt, scan directory for *.json files
        if (!Array.isArray(sceneIds) || sceneIds.length === 0) {
          const sceneFiles = await fs.promises.readdir(scenesPath)
          sceneIds = sceneFiles
            .filter((f) => f.endsWith('.json') && f !== 'scenes.json' && !f.includes('.bak') && !f.includes('.tmp'))
            .map((f) => path.basename(f, '.json'))

          if (sceneIds.length > 0) {
            didRecoverScenesFromDisk = true
            await AtomicFileService.writeJsonAtomic(scenesIndexPath, sceneIds)
          } else if (isScenesCorrupt) {
            throw new Error(
              `Project scenes index (scenes.json) in chapter "${chapter.title}" is corrupt or incomplete, and no scene files could be recovered from disk. Safety backup created at: ${scenesBackupPath || 'unspecified'}`
            )
          }
        }

        for (let sIdx = 0; sIdx < sceneIds.length; sIdx++) {
          const sId = sceneIds[sIdx]
          const sceneFile = path.join(scenesPath, `${sId}.json`)
          if (await AtomicFileService.exists(sceneFile)) {
            try {
              const sceneData = await AtomicFileService.readJson<Scene>(sceneFile)
              if (!sceneData.content) {
                sceneData.content = migratePlainTextToDoc(sceneData.body || '')
              }
              // Normalize Story Bible & Storyboard references
              sceneData.characterIds = Array.isArray(sceneData.characterIds)
                ? sceneData.characterIds
                : []
              sceneData.locationIds = Array.isArray(sceneData.locationIds)
                ? sceneData.locationIds
                : []
              sceneData.povCharacterId = sceneData.povCharacterId || null
              sceneData.primaryLocationId = sceneData.primaryLocationId || null
              sceneData.color = sceneData.color || null
              sceneData.notes = sceneData.notes || null
              chapterScenes.push(sceneData)
            } catch {
              const rnd = Math.random().toString(36).slice(2, 8)
              const scBak = `${sceneFile}.corrupt.${Date.now()}.${rnd}.bak`
              try {
                await fs.promises.copyFile(sceneFile, scBak)
              } catch {}
            }
          }
        }
      }

      // Sort scenes by order
      chapterScenes.sort((a, b) => a.order - b.order)
      if (didRecoverScenesFromDisk && chapterScenes.length > 0) {
        await AtomicFileService.writeJsonAtomic(
          path.join(scenesPath, 'scenes.json'),
          chapterScenes.map((s) => s.id)
        )
      }
      scenesRecord[chapId] = chapterScenes
    }

    // Sort chapters by order
    chapters.sort((a, b) => a.order - b.order)
    if (didRecoverChaptersFromDisk && chapters.length > 0) {
      await AtomicFileService.writeJsonAtomic(
        chaptersIndexPath,
        chapters.map((c) => c.id)
      )
    }

    // Load Story Bible: Characters
    const charactersDir = path.join(projectDir, 'characters')
    await fs.promises.mkdir(charactersDir, { recursive: true })
    const charsIndexPath = path.join(charactersDir, 'characters.json')
    let charIds: string[] = []
    if (await AtomicFileService.exists(charsIndexPath)) {
      try {
        charIds = await AtomicFileService.readJson<string[]>(charsIndexPath)
      } catch {
        charIds = []
      }
    }
    if (!Array.isArray(charIds) || charIds.length === 0) {
      const charFiles = await fs.promises.readdir(charactersDir)
      charIds = charFiles
        .filter((f) => f.startsWith('char_') && f.endsWith('.json'))
        .map((f) => path.basename(f, '.json'))
    }
    const characters: Character[] = []
    for (const cId of charIds) {
      const cFile = path.join(charactersDir, `${cId}.json`)
      if (await AtomicFileService.exists(cFile)) {
        try {
          const char = await AtomicFileService.readJson<Character>(cFile)
          char.aliases = Array.isArray(char.aliases) ? char.aliases : []
          char.tags = Array.isArray(char.tags) ? char.tags : []
          characters.push(char)
        } catch {
          // skip
        }
      }
    }

    const relsPath = path.join(charactersDir, 'relationships.json')
    let characterRelationships: CharacterRelationship[] = []
    if (await AtomicFileService.exists(relsPath)) {
      try {
        characterRelationships = await AtomicFileService.readJson<CharacterRelationship[]>(relsPath)
        if (!Array.isArray(characterRelationships)) characterRelationships = []
      } catch {
        characterRelationships = []
      }
    }

    // Load Story Bible: Locations
    const locationsDir = path.join(projectDir, 'locations')
    await fs.promises.mkdir(locationsDir, { recursive: true })
    const locsIndexPath = path.join(locationsDir, 'locations.json')
    let locIds: string[] = []
    if (await AtomicFileService.exists(locsIndexPath)) {
      try {
        locIds = await AtomicFileService.readJson<string[]>(locsIndexPath)
      } catch {
        locIds = []
      }
    }
    if (!Array.isArray(locIds) || locIds.length === 0) {
      const locFiles = await fs.promises.readdir(locationsDir)
      locIds = locFiles
        .filter((f) => f.startsWith('loc_') && f.endsWith('.json'))
        .map((f) => path.basename(f, '.json'))
    }
    const locations: Location[] = []
    for (const lId of locIds) {
      const lFile = path.join(locationsDir, `${lId}.json`)
      if (await AtomicFileService.exists(lFile)) {
        try {
          const loc = await AtomicFileService.readJson<Location>(lFile)
          loc.tags = Array.isArray(loc.tags) ? loc.tags : []
          locations.push(loc)
        } catch {
          // skip
        }
      }
    }

    // Load Story Bible: Ideas
    const ideasDir = path.join(projectDir, 'ideas')
    await fs.promises.mkdir(ideasDir, { recursive: true })
    const ideasIndexPath = path.join(ideasDir, 'ideas.json')
    let ideaIds: string[] = []
    if (await AtomicFileService.exists(ideasIndexPath)) {
      try {
        ideaIds = await AtomicFileService.readJson<string[]>(ideasIndexPath)
      } catch {
        ideaIds = []
      }
    }
    if (!Array.isArray(ideaIds) || ideaIds.length === 0) {
      const ideaFiles = await fs.promises.readdir(ideasDir)
      ideaIds = ideaFiles
        .filter((f) => f.startsWith('idea_') && f.endsWith('.json'))
        .map((f) => path.basename(f, '.json'))
    }
    const ideas: Idea[] = []
    for (const iId of ideaIds) {
      const iFile = path.join(ideasDir, `${iId}.json`)
      if (await AtomicFileService.exists(iFile)) {
        try {
          const idea = await AtomicFileService.readJson<Idea>(iFile)
          idea.tags = Array.isArray(idea.tags) ? idea.tags : []
          idea.relatedSceneIds = Array.isArray(idea.relatedSceneIds) ? idea.relatedSceneIds : []
          idea.relatedCharacterIds = Array.isArray(idea.relatedCharacterIds)
            ? idea.relatedCharacterIds
            : []
          ideas.push(idea)
        } catch {
          // skip
        }
      }
    }

    // Load Story Bible: Notes
    const notesDir = path.join(projectDir, 'notes')
    await fs.promises.mkdir(notesDir, { recursive: true })
    const notesIndexPath = path.join(notesDir, 'notes.json')
    let noteIds: string[] = []
    if (await AtomicFileService.exists(notesIndexPath)) {
      try {
        noteIds = await AtomicFileService.readJson<string[]>(notesIndexPath)
      } catch {
        noteIds = []
      }
    }
    if (!Array.isArray(noteIds) || noteIds.length === 0) {
      const noteFiles = await fs.promises.readdir(notesDir)
      noteIds = noteFiles
        .filter((f) => f.startsWith('note_') && f.endsWith('.json'))
        .map((f) => path.basename(f, '.json'))
    }
    const notes: Note[] = []
    for (const nId of noteIds) {
      const nFile = path.join(notesDir, `${nId}.json`)
      if (await AtomicFileService.exists(nFile)) {
        try {
          const note = await AtomicFileService.readJson<Note>(nFile)
          note.tags = Array.isArray(note.tags) ? note.tags : []
          notes.push(note)
        } catch {
          // skip
        }
      }
    }

    // Load Story Bible: World Entities
    const worldDir = path.join(projectDir, 'world')
    await fs.promises.mkdir(worldDir, { recursive: true })
    const worldIndexPath = path.join(worldDir, 'entities.json')
    let worldIds: string[] = []
    if (await AtomicFileService.exists(worldIndexPath)) {
      try {
        worldIds = await AtomicFileService.readJson<string[]>(worldIndexPath)
      } catch {
        worldIds = []
      }
    }
    if (!Array.isArray(worldIds) || worldIds.length === 0) {
      const worldFiles = await fs.promises.readdir(worldDir)
      worldIds = worldFiles
        .filter((f) => f.startsWith('world_') && f.endsWith('.json'))
        .map((f) => path.basename(f, '.json'))
    }
    const worldEntities: WorldEntity[] = []
    for (const wId of worldIds) {
      const wFile = path.join(worldDir, `${wId}.json`)
      if (await AtomicFileService.exists(wFile)) {
        try {
          const worldEntity = await AtomicFileService.readJson<WorldEntity>(wFile)
          worldEntity.tags = Array.isArray(worldEntity.tags) ? worldEntity.tags : []
          worldEntity.relatedEntityIds = Array.isArray(worldEntity.relatedEntityIds)
            ? worldEntity.relatedEntityIds
            : []
          worldEntities.push(worldEntity)
        } catch {
          // skip
        }
      }
    }

    // Load Timeline: Events
    const timelineDir = path.join(projectDir, 'timeline')
    await fs.promises.mkdir(timelineDir, { recursive: true })
    const eventsIndexPath = path.join(timelineDir, 'events.json')
    let eventIds: string[] = []
    if (await AtomicFileService.exists(eventsIndexPath)) {
      try {
        eventIds = await AtomicFileService.readJson<string[]>(eventsIndexPath)
      } catch {
        eventIds = []
      }
    }
    if (!Array.isArray(eventIds) || eventIds.length === 0) {
      const evFiles = await fs.promises.readdir(timelineDir)
      eventIds = evFiles
        .filter((f) => f.startsWith('event_') && f.endsWith('.json'))
        .map((f) => path.basename(f, '.json'))
    }
    const timelineEvents: TimelineEvent[] = []
    for (const eId of eventIds) {
      const eFile = path.join(timelineDir, `${eId}.json`)
      if (await AtomicFileService.exists(eFile)) {
        try {
          const ev = await AtomicFileService.readJson<TimelineEvent>(eFile)
          ev.characterIds = Array.isArray(ev.characterIds) ? ev.characterIds : []
          ev.locationIds = Array.isArray(ev.locationIds) ? ev.locationIds : []
          ev.sceneIds = Array.isArray(ev.sceneIds) ? ev.sceneIds : []
          ev.tags = Array.isArray(ev.tags) ? ev.tags : []
          timelineEvents.push(ev)
        } catch {
          // skip
        }
      }
    }

    // Load Snapshots Index
    const snapshotsDir = path.join(projectDir, 'snapshots')
    await fs.promises.mkdir(snapshotsDir, { recursive: true })
    const snapshotsIndexPath = path.join(snapshotsDir, 'index.json')
    let snapshots: SnapshotIndexItem[] = []
    if (await AtomicFileService.exists(snapshotsIndexPath)) {
      try {
        snapshots = await AtomicFileService.readJson<SnapshotIndexItem[]>(snapshotsIndexPath)
        if (!Array.isArray(snapshots)) snapshots = []
      } catch {
        snapshots = []
      }
    } else {
      await AtomicFileService.writeJsonAtomic(snapshotsIndexPath, [])
    }

    // Ensure backups directory exists
    const backupsDir = path.join(projectDir, 'backups')
    await fs.promises.mkdir(backupsDir, { recursive: true })
    const backupsIndexPath = path.join(backupsDir, 'index.json')
    if (!(await AtomicFileService.exists(backupsIndexPath))) {
      await AtomicFileService.writeJsonAtomic(backupsIndexPath, [])
    }

    // Clean up any orphaned .tmp files left over from previous crashes
    await AtomicFileService.cleanupTempFiles(projectDir)

    // Load Custom Name Lists
    let customNameLists: CustomNameList[] = []
    try {
      customNameLists = await ProjectService.loadCustomNameLists(projectDir)
    } catch {
      customNameLists = []
    }

    return {
      metadata,
      path: projectDir,
      chapters,
      scenes: scenesRecord,
      characters,
      characterRelationships,
      locations,
      ideas,
      notes,
      worldEntities,
      timelineEvents,
      snapshots,
      customNameLists
    }
  }

  /**
   * Creates a new chapter within the project.
   */
  static async createChapter(projectPath: string, title: string): Promise<Chapter> {
    const trimmedTitle = title.trim() || 'New Chapter'
    const metadataPath = getProjectMetadataPath(projectPath)
    if (!(await AtomicFileService.exists(metadataPath))) {
      throw new Error(`Project metadata not found at ${metadataPath}`)
    }
    const metadata = await AtomicFileService.readJson<ProjectMetadata>(metadataPath)

    const manuscriptPath = path.join(projectPath, 'manuscript')
    const chaptersIndexPath = path.join(manuscriptPath, 'chapters.json')

    let chapterIds: string[] = []
    if (await AtomicFileService.exists(chaptersIndexPath)) {
      chapterIds = await AtomicFileService.readJson<string[]>(chaptersIndexPath)
    }

    const chapterId = generateId('chap')
    const chapterDir = path.join(manuscriptPath, chapterId)
    await fs.promises.mkdir(chapterDir, { recursive: true })

    const now = new Date().toISOString()
    const chapter: Chapter = {
      id: chapterId,
      projectId: metadata.id,
      title: trimmedTitle,
      order: chapterIds.length,
      createdAt: now,
      updatedAt: now
    }

    await AtomicFileService.writeJsonAtomic(path.join(chapterDir, 'chapter.json'), chapter)

    // Create empty scenes folder for new chapter
    const scenesPath = path.join(chapterDir, 'scenes')
    await fs.promises.mkdir(scenesPath, { recursive: true })
    await AtomicFileService.writeJsonAtomic(path.join(scenesPath, 'scenes.json'), [])

    // Update chapters index
    chapterIds.push(chapterId)
    await AtomicFileService.writeJsonAtomic(chaptersIndexPath, chapterIds)

    // Update project updatedAt
    await ProjectService.touchProjectMetadata(projectPath, now)

    return chapter
  }

  /**
   * Updates a chapter's title.
   */
  static async updateChapter(projectPath: string, chapterId: string, title: string): Promise<Chapter> {
    const chapterJsonPath = path.join(projectPath, 'manuscript', chapterId, 'chapter.json')
    const chapter = await AtomicFileService.readJson<Chapter>(chapterJsonPath)

    const now = new Date().toISOString()
    chapter.title = title.trim() || chapter.title
    chapter.updatedAt = now

    await AtomicFileService.writeJsonAtomic(chapterJsonPath, chapter)

    // Update project updatedAt
    await ProjectService.touchProjectMetadata(projectPath, now)

    return chapter
  }

  /**
   * Creates a new scene within a chapter.
   */
  static async createScene(
    projectPath: string,
    chapterId: string,
    title: string,
    synopsis: string = '',
    status: SceneStatus = 'draft'
  ): Promise<Scene> {
    const chapterDir = path.join(projectPath, 'manuscript', chapterId)
    if (!(await AtomicFileService.exists(chapterDir))) {
      throw new Error(`Chapter not found: ${chapterId}`)
    }

    const scenesPath = path.join(chapterDir, 'scenes')
    await fs.promises.mkdir(scenesPath, { recursive: true })

    const scenesIndexPath = path.join(scenesPath, 'scenes.json')
    let sceneIds: string[] = []
    if (await AtomicFileService.exists(scenesIndexPath)) {
      sceneIds = await AtomicFileService.readJson<string[]>(scenesIndexPath)
    }

    const sceneId = generateId('scene')
    const now = new Date().toISOString()

    const scene: Scene = {
      id: sceneId,
      chapterId,
      title: title.trim() || 'New Scene',
      body: '',
      content: migratePlainTextToDoc(''),
      synopsis: synopsis.trim(),
      status,
      order: sceneIds.length,
      characterIds: [],
      locationIds: [],
      createdAt: now,
      updatedAt: now
    }

    await AtomicFileService.writeJsonAtomic(path.join(scenesPath, `${sceneId}.json`), scene)

    // Update scenes index
    sceneIds.push(sceneId)
    await AtomicFileService.writeJsonAtomic(scenesIndexPath, sceneIds)

    // Update project timestamp
    await ProjectService.touchProjectMetadata(projectPath, now)

    return scene
  }

  /**
   * Updates an existing scene (title, synopsis, status, body, content, characterIds, locationIds).
   */
  static async updateScene(projectPath: string, scene: Scene): Promise<Scene> {
    const queueKey = projectPath + ':' + scene.id
    const previousTask = ProjectService.sceneWriteQueues.get(queueKey) || Promise.resolve()

    const currentTask = previousTask.catch(() => {}).then(async () => {
      return ProjectService.internalUpdateScene(projectPath, scene)
    })

    ProjectService.sceneWriteQueues.set(queueKey, currentTask)

    try {
      return await currentTask
    } finally {
      if (ProjectService.sceneWriteQueues.get(queueKey) === currentTask) {
        ProjectService.sceneWriteQueues.delete(queueKey)
      }
    }
  }

  private static async internalUpdateScene(projectPath: string, scene: Scene): Promise<Scene> {
    const scenePath = path.join(
      projectPath,
      'manuscript',
      scene.chapterId,
      'scenes',
      `${scene.id}.json`
    )

    if (!(await AtomicFileService.exists(scenePath))) {
      throw new Error(`Scene not found at path: ${scenePath}`)
    }

    const now = new Date().toISOString()
    let plainBody = scene.body || ''
    let richContent = scene.content

    // Read existing scene from disk to detect whether plainBody or richContent was explicitly modified
    const existingScene = await AtomicFileService.safeReadJson<Scene | null>(scenePath, null)

    const isContentEmpty =
      !richContent ||
      !richContent.content ||
      richContent.content.length === 0 ||
      (richContent.content.length === 1 && !richContent.content[0].content && richContent.content[0].type === 'paragraph')

    if (existingScene) {
      const isBodyChanged = plainBody.trim() !== (existingScene.body || '').trim()
      const isContentChanged = richContent && JSON.stringify(richContent) !== JSON.stringify(existingScene.content)

      if (isBodyChanged && !isContentChanged) {
        // Plaintext was updated explicitly (AI apply, import, quick fix) -> re-derive AST
        richContent = migratePlainTextToDoc(plainBody)
      } else if (isContentChanged && !isBodyChanged) {
        // AST was updated explicitly (rich editor typing) -> extract plain text
        plainBody = extractPlainTextFromDoc(richContent)
      } else if (isContentEmpty && plainBody.trim()) {
        richContent = migratePlainTextToDoc(plainBody)
      } else if (richContent && (!plainBody || plainBody.trim() === '')) {
        plainBody = extractPlainTextFromDoc(richContent)
      }
    } else {
      if (plainBody.trim() && isContentEmpty) {
        richContent = migratePlainTextToDoc(plainBody)
      } else if (richContent && (!plainBody || plainBody.trim() === '')) {
        plainBody = extractPlainTextFromDoc(richContent)
      }
    }

    const updatedScene: Scene = {
      ...scene,
      characterIds: Array.isArray(scene.characterIds) ? scene.characterIds : [],
      locationIds: Array.isArray(scene.locationIds) ? scene.locationIds : [],
      povCharacterId: scene.povCharacterId || null,
      primaryLocationId: scene.primaryLocationId || null,
      color: scene.color || null,
      notes: scene.notes || null,
      body: plainBody,
      content: richContent || migratePlainTextToDoc(plainBody),
      updatedAt: now
    }

    await AtomicFileService.writeJsonAtomic(scenePath, updatedScene)

    // Update project timestamp (throttled during continuous typing autosave)
    const lastMetaTime = ProjectService.lastMetadataUpdateTime.get(projectPath) || 0
    const nowTime = Date.now()
    if (nowTime - lastMetaTime > 30000) {
      ProjectService.lastMetadataUpdateTime.set(projectPath, nowTime)
      await ProjectService.touchProjectMetadata(projectPath, now)
    }

    return updatedScene
  }

  /**
   * Reorders chapters according to the given array of chapter IDs.
   */
  static async reorderChapters(projectPath: string, orderedChapterIds: string[]): Promise<Chapter[]> {
    const manuscriptPath = path.join(projectPath, 'manuscript')
    const chaptersIndexPath = path.join(manuscriptPath, 'chapters.json')

    const updatedChapters: Chapter[] = []
    const now = new Date().toISOString()

    for (let i = 0; i < orderedChapterIds.length; i++) {
      const chapId = orderedChapterIds[i]
      const chapFile = path.join(manuscriptPath, chapId, 'chapter.json')
      if (await AtomicFileService.exists(chapFile)) {
        const chapter = await AtomicFileService.readJson<Chapter>(chapFile)
        chapter.order = i
        chapter.updatedAt = now
        await AtomicFileService.writeJsonAtomic(chapFile, chapter)
        updatedChapters.push(chapter)
      }
    }

    await AtomicFileService.writeJsonAtomic(chaptersIndexPath, orderedChapterIds)
    return updatedChapters
  }

  /**
   * Reorders scenes within a chapter according to the given array of scene IDs.
   */
  static async reorderScenes(
    projectPath: string,
    chapterId: string,
    orderedSceneIds: string[]
  ): Promise<Scene[]> {
    const scenesPath = path.join(projectPath, 'manuscript', chapterId, 'scenes')
    const scenesIndexPath = path.join(scenesPath, 'scenes.json')

    const updatedScenes: Scene[] = []
    const now = new Date().toISOString()

    for (let i = 0; i < orderedSceneIds.length; i++) {
      const sId = orderedSceneIds[i]
      const sceneFile = path.join(scenesPath, `${sId}.json`)
      if (await AtomicFileService.exists(sceneFile)) {
        const scene = await AtomicFileService.readJson<Scene>(sceneFile)
        scene.order = i
        scene.updatedAt = now
        await AtomicFileService.writeJsonAtomic(sceneFile, scene)
        updatedScenes.push(scene)
      }
    }

    await AtomicFileService.writeJsonAtomic(scenesIndexPath, orderedSceneIds)
    return updatedScenes
  }

  /**
   * Duplicates a scene and places it directly after the original.
   */
  static async duplicateScene(
    projectPath: string,
    chapterId: string,
    sceneId: string
  ): Promise<Scene> {
    const scenesPath = path.join(projectPath, 'manuscript', chapterId, 'scenes')
    const srcScenePath = path.join(scenesPath, `${sceneId}.json`)
    if (!(await AtomicFileService.exists(srcScenePath))) {
      throw new Error(`Scene not found: ${sceneId}`)
    }

    const srcScene = await AtomicFileService.readJson<Scene>(srcScenePath)
    const newSceneId = generateId('scene')
    const now = new Date().toISOString()

    const scenesIndexPath = path.join(scenesPath, 'scenes.json')
    let sceneIds: string[] = []
    if (await AtomicFileService.exists(scenesIndexPath)) {
      sceneIds = await AtomicFileService.readJson<string[]>(scenesIndexPath)
    }

    const srcIndex = sceneIds.indexOf(sceneId)
    const insertIndex = srcIndex >= 0 ? srcIndex + 1 : sceneIds.length
    sceneIds.splice(insertIndex, 0, newSceneId)

    const duplicatedScene: Scene = {
      ...srcScene,
      id: newSceneId,
      title: `${srcScene.title} (Copy)`,
      order: insertIndex,
      characterIds: [...(srcScene.characterIds || [])],
      locationIds: [...(srcScene.locationIds || [])],
      povCharacterId: srcScene.povCharacterId || null,
      primaryLocationId: srcScene.primaryLocationId || null,
      color: srcScene.color || null,
      notes: srcScene.notes || null,
      createdAt: now,
      updatedAt: now
    }

    await AtomicFileService.writeJsonAtomic(path.join(scenesPath, `${newSceneId}.json`), duplicatedScene)

    // Reindex all scenes in chapter
    for (let i = 0; i < sceneIds.length; i++) {
      const sId = sceneIds[i]
      const sPath = path.join(scenesPath, `${sId}.json`)
      if (await AtomicFileService.exists(sPath)) {
        const sc = await AtomicFileService.readJson<Scene>(sPath)
        if (sc.order !== i) {
          sc.order = i
          sc.updatedAt = now
          await AtomicFileService.writeJsonAtomic(sPath, sc)
        }
      }
    }

    await AtomicFileService.writeJsonAtomic(scenesIndexPath, sceneIds)

    // Update project timestamp
    await ProjectService.touchProjectMetadata(projectPath, now)

    return duplicatedScene
  }

  /**
   * Deletes a scene and updates the chapter scenes index.
   */
  static async deleteScene(
    projectPath: string,
    chapterId: string,
    sceneId: string
  ): Promise<Scene[]> {
    const scenesPath = path.join(projectPath, 'manuscript', chapterId, 'scenes')
    const targetPath = path.join(scenesPath, `${sceneId}.json`)

    // Create automatic snapshot before deleting scene
    if (await AtomicFileService.exists(targetPath)) {
      try {
        const sc = await AtomicFileService.readJson<Scene>(targetPath)
        await this.createSnapshot(
          projectPath,
          `Before deleting scene "${sc.title}"`,
          'auto_deletion'
        )
      } catch {
        // proceed if reading fails
      }
      await fs.promises.unlink(targetPath)
    }

    const scenesIndexPath = path.join(scenesPath, 'scenes.json')
    let sceneIds: string[] = []
    if (await AtomicFileService.exists(scenesIndexPath)) {
      sceneIds = await AtomicFileService.readJson<string[]>(scenesIndexPath)
    }

    sceneIds = sceneIds.filter((id) => id !== sceneId)
    const remainingScenes: Scene[] = []
    const now = new Date().toISOString()

    for (let i = 0; i < sceneIds.length; i++) {
      const sId = sceneIds[i]
      const sPath = path.join(scenesPath, `${sId}.json`)
      if (await AtomicFileService.exists(sPath)) {
        const sc = await AtomicFileService.readJson<Scene>(sPath)
        sc.order = i
        sc.updatedAt = now
        await AtomicFileService.writeJsonAtomic(sPath, sc)
        remainingScenes.push(sc)
      }
    }

    await AtomicFileService.writeJsonAtomic(scenesIndexPath, sceneIds)

    // Update project timestamp
    await ProjectService.touchProjectMetadata(projectPath, now)

    return remainingScenes
  }

  /**
   * Moves a scene within a chapter or to another chapter, positioning at targetIndex.
   * Atomically relocates physical scene file if moving across chapters,
   * updates chapterId, reindexes both chapters' scenes.json, and preserves stable IDs and prose.
   */
  static async moveScene(
    projectPath: string,
    sourceChapterId: string,
    targetChapterId: string,
    sceneId: string,
    targetIndex?: number
  ): Promise<{ sourceScenes: Scene[]; targetScenes: Scene[]; movedScene: Scene }> {
    const srcChapterDir = path.join(projectPath, 'manuscript', sourceChapterId)
    const tgtChapterDir = path.join(projectPath, 'manuscript', targetChapterId)
    const srcScenesDir = path.join(srcChapterDir, 'scenes')
    const tgtScenesDir = path.join(tgtChapterDir, 'scenes')

    const srcSceneFile = path.join(srcScenesDir, `${sceneId}.json`)
    if (!(await AtomicFileService.exists(srcSceneFile))) {
      throw new Error(`Scene not found: ${sceneId} in chapter ${sourceChapterId}`)
    }

    if (!(await AtomicFileService.exists(tgtChapterDir))) {
      throw new Error(`Target chapter not found: ${targetChapterId}`)
    }

    await fs.promises.mkdir(tgtScenesDir, { recursive: true })

    const now = new Date().toISOString()
    const scene = await AtomicFileService.readJson<Scene>(srcSceneFile)

    // 1. If moving within the same chapter
    if (sourceChapterId === targetChapterId) {
      const scenesIndexPath = path.join(srcScenesDir, 'scenes.json')
      let sceneIds: string[] = []
      if (await AtomicFileService.exists(scenesIndexPath)) {
        sceneIds = await AtomicFileService.readJson<string[]>(scenesIndexPath)
      }

      // Remove from current pos
      sceneIds = sceneIds.filter((id) => id !== sceneId)
      const validIndex =
        typeof targetIndex === 'number' && targetIndex >= 0 && targetIndex <= sceneIds.length
          ? targetIndex
          : sceneIds.length

      sceneIds.splice(validIndex, 0, sceneId)

      const updatedScenes = await this.reorderScenes(projectPath, sourceChapterId, sceneIds)
      const moved = updatedScenes.find((s) => s.id === sceneId) || scene
      return {
        sourceScenes: updatedScenes,
        targetScenes: updatedScenes,
        movedScene: moved
      }
    }

    // 2. Moving across different chapters
    // Read source chapter index
    const srcIndexPath = path.join(srcScenesDir, 'scenes.json')
    let srcSceneIds: string[] = []
    if (await AtomicFileService.exists(srcIndexPath)) {
      srcSceneIds = await AtomicFileService.readJson<string[]>(srcIndexPath)
    }
    srcSceneIds = srcSceneIds.filter((id) => id !== sceneId)

    // Read target chapter index
    const tgtIndexPath = path.join(tgtScenesDir, 'scenes.json')
    let tgtSceneIds: string[] = []
    if (await AtomicFileService.exists(tgtIndexPath)) {
      tgtSceneIds = await AtomicFileService.readJson<string[]>(tgtIndexPath)
    }
    tgtSceneIds = tgtSceneIds.filter((id) => id !== sceneId)

    const validIndex =
      typeof targetIndex === 'number' && targetIndex >= 0 && targetIndex <= tgtSceneIds.length
        ? targetIndex
        : tgtSceneIds.length

    tgtSceneIds.splice(validIndex, 0, sceneId)

    // Update scene entity with new chapterId and timestamp
    const movedScene: Scene = {
      ...scene,
      chapterId: targetChapterId,
      order: validIndex,
      updatedAt: now
    }

    // Write to target directory
    const tgtSceneFile = path.join(tgtScenesDir, `${sceneId}.json`)
    await AtomicFileService.writeJsonAtomic(tgtSceneFile, movedScene)

    // Remove from source directory
    await fs.promises.unlink(srcSceneFile)

    // Reindex source chapter
    const updatedSourceScenes: Scene[] = []
    for (let i = 0; i < srcSceneIds.length; i++) {
      const sId = srcSceneIds[i]
      const sFile = path.join(srcScenesDir, `${sId}.json`)
      if (await AtomicFileService.exists(sFile)) {
        const sc = await AtomicFileService.readJson<Scene>(sFile)
        sc.order = i
        sc.updatedAt = now
        await AtomicFileService.writeJsonAtomic(sFile, sc)
        updatedSourceScenes.push(sc)
      }
    }
    await AtomicFileService.writeJsonAtomic(srcIndexPath, srcSceneIds)

    // Reindex target chapter
    const updatedTargetScenes: Scene[] = []
    for (let i = 0; i < tgtSceneIds.length; i++) {
      const sId = tgtSceneIds[i]
      const sFile = path.join(tgtScenesDir, `${sId}.json`)
      if (await AtomicFileService.exists(sFile)) {
        const sc = await AtomicFileService.readJson<Scene>(sFile)
        sc.order = i
        sc.updatedAt = now
        await AtomicFileService.writeJsonAtomic(sFile, sc)
        updatedTargetScenes.push(sc)
      }
    }
    await AtomicFileService.writeJsonAtomic(tgtIndexPath, tgtSceneIds)

    // Update project metadata timestamp
    await ProjectService.touchProjectMetadata(projectPath, now)

    return {
      sourceScenes: updatedSourceScenes,
      targetScenes: updatedTargetScenes,
      movedScene
    }
  }

  /**
   * Duplicates a chapter and all its scenes.
   */
  static async duplicateChapter(
    projectPath: string,
    chapterId: string
  ): Promise<{ chapter: Chapter; scenes: Scene[] }> {
    const manuscriptPath = path.join(projectPath, 'manuscript')
    const srcChapterPath = path.join(manuscriptPath, chapterId)
    const srcChapterJson = path.join(srcChapterPath, 'chapter.json')
    if (!(await AtomicFileService.exists(srcChapterJson))) {
      throw new Error(`Chapter not found: ${chapterId}`)
    }

    const srcChapter = await AtomicFileService.readJson<Chapter>(srcChapterJson)
    const newChapId = generateId('chap')
    const now = new Date().toISOString()

    const chaptersIndexPath = path.join(manuscriptPath, 'chapters.json')
    let chapterIds: string[] = []
    if (await AtomicFileService.exists(chaptersIndexPath)) {
      chapterIds = await AtomicFileService.readJson<string[]>(chaptersIndexPath)
    }

    const srcIdx = chapterIds.indexOf(chapterId)
    const insertIdx = srcIdx >= 0 ? srcIdx + 1 : chapterIds.length
    chapterIds.splice(insertIdx, 0, newChapId)

    const newChapterDir = path.join(manuscriptPath, newChapId)
    await fs.promises.mkdir(newChapterDir, { recursive: true })

    const duplicatedChapter: Chapter = {
      ...srcChapter,
      id: newChapId,
      title: `${srcChapter.title} (Copy)`,
      order: insertIdx,
      createdAt: now,
      updatedAt: now
    }
    await AtomicFileService.writeJsonAtomic(path.join(newChapterDir, 'chapter.json'), duplicatedChapter)

    // Duplicate scenes folder
    const srcScenesPath = path.join(srcChapterPath, 'scenes')
    const newScenesPath = path.join(newChapterDir, 'scenes')
    await fs.promises.mkdir(newScenesPath, { recursive: true })

    let srcSceneIds: string[] = []
    const srcScenesIndex = path.join(srcScenesPath, 'scenes.json')
    if (await AtomicFileService.exists(srcScenesIndex)) {
      srcSceneIds = await AtomicFileService.readJson<string[]>(srcScenesIndex)
    }

    const duplicatedScenes: Scene[] = []
    const newSceneIds: string[] = []

    for (let i = 0; i < srcSceneIds.length; i++) {
      const oldSId = srcSceneIds[i]
      const oldSPath = path.join(srcScenesPath, `${oldSId}.json`)
      if (await AtomicFileService.exists(oldSPath)) {
        const oldScene = await AtomicFileService.readJson<Scene>(oldSPath)
        const newSId = generateId('scene')
        newSceneIds.push(newSId)

        const newScene: Scene = {
          ...oldScene,
          id: newSId,
          chapterId: newChapId,
          createdAt: now,
          updatedAt: now
        }
        await AtomicFileService.writeJsonAtomic(path.join(newScenesPath, `${newSId}.json`), newScene)
        duplicatedScenes.push(newScene)
      }
    }

    await AtomicFileService.writeJsonAtomic(path.join(newScenesPath, 'scenes.json'), newSceneIds)

    // Reindex all chapters
    for (let i = 0; i < chapterIds.length; i++) {
      const cId = chapterIds[i]
      const cPath = path.join(manuscriptPath, cId, 'chapter.json')
      if (await AtomicFileService.exists(cPath)) {
        const ch = await AtomicFileService.readJson<Chapter>(cPath)
        if (ch.order !== i) {
          ch.order = i
          ch.updatedAt = now
          await AtomicFileService.writeJsonAtomic(cPath, ch)
        }
      }
    }

    await AtomicFileService.writeJsonAtomic(chaptersIndexPath, chapterIds)

    // Update project timestamp
    await ProjectService.touchProjectMetadata(projectPath, now)

    return { chapter: duplicatedChapter, scenes: duplicatedScenes }
  }

  /**
   * Deletes a chapter and all its scenes.
   */
  static async deleteChapter(projectPath: string, chapterId: string): Promise<Chapter[]> {
    const manuscriptPath = path.join(projectPath, 'manuscript')
    const chapterDir = path.join(manuscriptPath, chapterId)

    // Create automatic snapshot before deleting chapter
    if (await AtomicFileService.exists(chapterDir)) {
      try {
        const chapFile = path.join(chapterDir, 'chapter.json')
        let chapTitle = 'Chapter'
        if (await AtomicFileService.exists(chapFile)) {
          const ch = await AtomicFileService.readJson<Chapter>(chapFile)
          chapTitle = ch.title
        }
        await this.createSnapshot(
          projectPath,
          `Before deleting chapter "${chapTitle}"`,
          'auto_deletion'
        )
      } catch {
        // proceed if snapshot fails
      }
      await fs.promises.rm(chapterDir, { recursive: true, force: true })
    }

    const chaptersIndexPath = path.join(manuscriptPath, 'chapters.json')
    let chapterIds: string[] = []
    if (await AtomicFileService.exists(chaptersIndexPath)) {
      chapterIds = await AtomicFileService.readJson<string[]>(chaptersIndexPath)
    }

    chapterIds = chapterIds.filter((id) => id !== chapterId)
    const remainingChapters: Chapter[] = []
    const now = new Date().toISOString()

    for (let i = 0; i < chapterIds.length; i++) {
      const cId = chapterIds[i]
      const cPath = path.join(manuscriptPath, cId, 'chapter.json')
      if (await AtomicFileService.exists(cPath)) {
        const ch = await AtomicFileService.readJson<Chapter>(cPath)
        ch.order = i
        ch.updatedAt = now
        await AtomicFileService.writeJsonAtomic(cPath, ch)
        remainingChapters.push(ch)
      }
    }

    await AtomicFileService.writeJsonAtomic(chaptersIndexPath, chapterIds)

    // Update project timestamp
    await ProjectService.touchProjectMetadata(projectPath, now)

    return remainingChapters
  }

  // ==========================================
  // STORY BIBLE: CHARACTERS
  // ==========================================

  /**
   * Saves (creates or updates) a character.
   */
  static async saveCharacter(projectPath: string, character: Character): Promise<Character> {
    const charactersDir = path.join(projectPath, 'characters')
    await fs.promises.mkdir(charactersDir, { recursive: true })

    const charsIndexPath = path.join(charactersDir, 'characters.json')
    let charIds: string[] = []
    if (await AtomicFileService.exists(charsIndexPath)) {
      try {
        charIds = await AtomicFileService.readJson<string[]>(charsIndexPath)
      } catch {
        charIds = []
      }
    }

    const now = new Date().toISOString()
    const charId = character.id || generateId('char')
    const isNew = !charIds.includes(charId)

    const savedChar: Character = {
      ...character,
      id: charId,
      name: character.name.trim() || 'Unnamed Character',
      aliases: Array.isArray(character.aliases) ? character.aliases : [],
      description: character.description || '',
      tags: Array.isArray(character.tags) ? character.tags : [],
      createdAt: character.createdAt || now,
      updatedAt: now
    }

    await AtomicFileService.writeJsonAtomic(path.join(charactersDir, `${charId}.json`), savedChar)

    if (isNew) {
      charIds.push(charId)
      await AtomicFileService.writeJsonAtomic(charsIndexPath, charIds)
    }

    // Update project metadata timestamp
    await ProjectService.touchProjectMetadata(projectPath, now)

    return savedChar
  }

  /**
   * Safely deletes a character:
   * - Deletes character JSON
   * - Removes from characters index
   * - Removes any character relationships involving this character
   * - Safely unlinks character from all scenes across all chapters without altering prose
   */
  static async deleteCharacter(
    projectPath: string,
    characterId: string
  ): Promise<{ success: boolean; unlinkedSceneCount: number }> {
    const charactersDir = path.join(projectPath, 'characters')
    const charFile = path.join(charactersDir, `${characterId}.json`)
    if (await AtomicFileService.exists(charFile)) {
      await fs.promises.unlink(charFile)
    }

    const charsIndexPath = path.join(charactersDir, 'characters.json')
    if (await AtomicFileService.exists(charsIndexPath)) {
      let charIds: string[] = []
      try {
        charIds = await AtomicFileService.readJson<string[]>(charsIndexPath)
      } catch {
        charIds = []
      }
      charIds = charIds.filter((id) => id !== characterId)
      await AtomicFileService.writeJsonAtomic(charsIndexPath, charIds)
    }

    // Remove relationships involving this character
    const relsPath = path.join(charactersDir, 'relationships.json')
    if (await AtomicFileService.exists(relsPath)) {
      try {
        let rels = await AtomicFileService.readJson<CharacterRelationship[]>(relsPath)
        if (Array.isArray(rels)) {
          rels = rels.filter(
            (r) => r.sourceCharacterId !== characterId && r.targetCharacterId !== characterId
          )
          await AtomicFileService.writeJsonAtomic(relsPath, rels)
        }
      } catch {
        // ignore
      }
    }

    // Safely unlink from all scenes across all chapters
    let unlinkedSceneCount = 0
    const manuscriptPath = path.join(projectPath, 'manuscript')
    const chaptersIndexPath = path.join(manuscriptPath, 'chapters.json')
    if (await AtomicFileService.exists(chaptersIndexPath)) {
      try {
        const chapterIds = await AtomicFileService.readJson<string[]>(chaptersIndexPath)
        for (const chapId of chapterIds) {
          const scenesDir = path.join(manuscriptPath, chapId, 'scenes')
          const scenesIndexPath = path.join(scenesDir, 'scenes.json')
          if (await AtomicFileService.exists(scenesIndexPath)) {
            const sceneIds = await AtomicFileService.readJson<string[]>(scenesIndexPath)
            for (const sId of sceneIds) {
              const sFile = path.join(scenesDir, `${sId}.json`)
              if (await AtomicFileService.exists(sFile)) {
                const sc = await AtomicFileService.readJson<Scene>(sFile)
                if (sc.characterIds && sc.characterIds.includes(characterId)) {
                  sc.characterIds = sc.characterIds.filter((id) => id !== characterId)
                  sc.updatedAt = new Date().toISOString()
                  await AtomicFileService.writeJsonAtomic(sFile, sc)
                  unlinkedSceneCount++
                }
              }
            }
          }
        }
      } catch {
        // ignore
      }
    }

    return { success: true, unlinkedSceneCount }
  }

  /**
   * Duplicates a character with a new stable ID and resets timestamps.
   */
  static async duplicateCharacter(projectPath: string, characterId: string): Promise<Character> {
    const charactersDir = path.join(projectPath, 'characters')
    const srcCharPath = path.join(charactersDir, `${characterId}.json`)
    if (!(await AtomicFileService.exists(srcCharPath))) {
      throw new Error(`Character not found: ${characterId}`)
    }

    const srcChar = await AtomicFileService.readJson<Character>(srcCharPath)
    const newId = generateId('char')
    const now = new Date().toISOString()

    const duplicated: Character = {
      ...srcChar,
      id: newId,
      name: `${srcChar.name} (Copy)`,
      createdAt: now,
      updatedAt: now
    }

    await AtomicFileService.writeJsonAtomic(path.join(charactersDir, `${newId}.json`), duplicated)

    const charsIndexPath = path.join(charactersDir, 'characters.json')
    let charIds: string[] = []
    if (await AtomicFileService.exists(charsIndexPath)) {
      try {
        charIds = await AtomicFileService.readJson<string[]>(charsIndexPath)
      } catch {
        charIds = []
      }
    }
    charIds.push(newId)
    await AtomicFileService.writeJsonAtomic(charsIndexPath, charIds)

    return duplicated
  }

  // ==========================================
  // STORY BIBLE: CHARACTER RELATIONSHIPS
  // ==========================================

  /**
   * Saves (adds or updates) a character-to-character relationship.
   */
  static async saveRelationship(
    projectPath: string,
    rel: CharacterRelationship
  ): Promise<CharacterRelationship> {
    const charactersDir = path.join(projectPath, 'characters')
    await fs.promises.mkdir(charactersDir, { recursive: true })

    const relsPath = path.join(charactersDir, 'relationships.json')
    let rels: CharacterRelationship[] = []
    if (await AtomicFileService.exists(relsPath)) {
      try {
        rels = await AtomicFileService.readJson<CharacterRelationship[]>(relsPath)
        if (!Array.isArray(rels)) rels = []
      } catch {
        rels = []
      }
    }

    const now = new Date().toISOString()
    const relId = rel.id || generateId('rel')
    const savedRel: CharacterRelationship = {
      ...rel,
      id: relId,
      createdAt: rel.createdAt || now,
      updatedAt: now
    }

    const existingIdx = rels.findIndex((r) => r.id === relId)
    if (existingIdx >= 0) {
      rels[existingIdx] = savedRel
    } else {
      rels.push(savedRel)
    }

    await AtomicFileService.writeJsonAtomic(relsPath, rels)
    return savedRel
  }

  /**
   * Deletes a character relationship.
   */
  static async deleteRelationship(projectPath: string, relationshipId: string): Promise<boolean> {
    const charactersDir = path.join(projectPath, 'characters')
    const relsPath = path.join(charactersDir, 'relationships.json')
    if (await AtomicFileService.exists(relsPath)) {
      try {
        let rels = await AtomicFileService.readJson<CharacterRelationship[]>(relsPath)
        if (Array.isArray(rels)) {
          rels = rels.filter((r) => r.id !== relationshipId)
          await AtomicFileService.writeJsonAtomic(relsPath, rels)
          return true
        }
      } catch {
        return false
      }
    }
    return false
  }

  // ==========================================
  // STORY BIBLE: LOCATIONS
  // ==========================================

  /**
   * Saves (creates or updates) a location.
   */
  static async saveLocation(projectPath: string, location: Location): Promise<Location> {
    const locationsDir = path.join(projectPath, 'locations')
    await fs.promises.mkdir(locationsDir, { recursive: true })

    const locsIndexPath = path.join(locationsDir, 'locations.json')
    let locIds: string[] = []
    if (await AtomicFileService.exists(locsIndexPath)) {
      try {
        locIds = await AtomicFileService.readJson<string[]>(locsIndexPath)
      } catch {
        locIds = []
      }
    }

    const now = new Date().toISOString()
    const locId = location.id || generateId('loc')
    const isNew = !locIds.includes(locId)

    const savedLoc: Location = {
      ...location,
      id: locId,
      name: location.name.trim() || 'Unnamed Location',
      tags: Array.isArray(location.tags) ? location.tags : [],
      description: location.description || '',
      createdAt: location.createdAt || now,
      updatedAt: now
    }

    await AtomicFileService.writeJsonAtomic(path.join(locationsDir, `${locId}.json`), savedLoc)

    if (isNew) {
      locIds.push(locId)
      await AtomicFileService.writeJsonAtomic(locsIndexPath, locIds)
    }

    // Update project metadata timestamp
    await ProjectService.touchProjectMetadata(projectPath, now)

    return savedLoc
  }

  /**
   * Safely deletes a location:
   * - Deletes location JSON file
   * - Removes from locations index
   * - Safely unlinks location from all scenes across all chapters without altering prose
   */
  static async deleteLocation(
    projectPath: string,
    locationId: string
  ): Promise<{ success: boolean; unlinkedSceneCount: number }> {
    const locationsDir = path.join(projectPath, 'locations')
    const locFile = path.join(locationsDir, `${locationId}.json`)
    if (await AtomicFileService.exists(locFile)) {
      await fs.promises.unlink(locFile)
    }

    const locsIndexPath = path.join(locationsDir, 'locations.json')
    if (await AtomicFileService.exists(locsIndexPath)) {
      let locIds: string[] = []
      try {
        locIds = await AtomicFileService.readJson<string[]>(locsIndexPath)
      } catch {
        locIds = []
      }
      locIds = locIds.filter((id) => id !== locationId)
      await AtomicFileService.writeJsonAtomic(locsIndexPath, locIds)
    }

    let unlinkedSceneCount = 0
    const manuscriptPath = path.join(projectPath, 'manuscript')
    const chaptersIndexPath = path.join(manuscriptPath, 'chapters.json')
    if (await AtomicFileService.exists(chaptersIndexPath)) {
      try {
        const chapterIds = await AtomicFileService.readJson<string[]>(chaptersIndexPath)
        for (const chapId of chapterIds) {
          const scenesDir = path.join(manuscriptPath, chapId, 'scenes')
          const scenesIndexPath = path.join(scenesDir, 'scenes.json')
          if (await AtomicFileService.exists(scenesIndexPath)) {
            const sceneIds = await AtomicFileService.readJson<string[]>(scenesIndexPath)
            for (const sId of sceneIds) {
              const sFile = path.join(scenesDir, `${sId}.json`)
              if (await AtomicFileService.exists(sFile)) {
                const sc = await AtomicFileService.readJson<Scene>(sFile)
                if (sc.locationIds && sc.locationIds.includes(locationId)) {
                  sc.locationIds = sc.locationIds.filter((id) => id !== locationId)
                  sc.updatedAt = new Date().toISOString()
                  await AtomicFileService.writeJsonAtomic(sFile, sc)
                  unlinkedSceneCount++
                }
              }
            }
          }
        }
      } catch {
        // ignore
      }
    }

    return { success: true, unlinkedSceneCount }
  }

  /**
   * Duplicates a location.
   */
  static async duplicateLocation(projectPath: string, locationId: string): Promise<Location> {
    const locationsDir = path.join(projectPath, 'locations')
    const srcLocPath = path.join(locationsDir, `${locationId}.json`)
    if (!(await AtomicFileService.exists(srcLocPath))) {
      throw new Error(`Location not found: ${locationId}`)
    }

    const srcLoc = await AtomicFileService.readJson<Location>(srcLocPath)
    const newId = generateId('loc')
    const now = new Date().toISOString()

    const duplicated: Location = {
      ...srcLoc,
      id: newId,
      name: `${srcLoc.name} (Copy)`,
      createdAt: now,
      updatedAt: now
    }

    await AtomicFileService.writeJsonAtomic(path.join(locationsDir, `${newId}.json`), duplicated)

    const locsIndexPath = path.join(locationsDir, 'locations.json')
    let locIds: string[] = []
    if (await AtomicFileService.exists(locsIndexPath)) {
      try {
        locIds = await AtomicFileService.readJson<string[]>(locsIndexPath)
      } catch {
        locIds = []
      }
    }
    locIds.push(newId)
    await AtomicFileService.writeJsonAtomic(locsIndexPath, locIds)

    return duplicated
  }

  // ==========================================
  // STORY BIBLE: IDEAS
  // ==========================================

  /**
   * Saves (creates or updates) an idea.
   */
  static async saveIdea(projectPath: string, idea: Idea): Promise<Idea> {
    const ideasDir = path.join(projectPath, 'ideas')
    await fs.promises.mkdir(ideasDir, { recursive: true })

    const ideasIndexPath = path.join(ideasDir, 'ideas.json')
    let ideaIds: string[] = []
    if (await AtomicFileService.exists(ideasIndexPath)) {
      try {
        ideaIds = await AtomicFileService.readJson<string[]>(ideasIndexPath)
      } catch {
        ideaIds = []
      }
    }

    const now = new Date().toISOString()
    const ideaId = idea.id || generateId('idea')
    const isNew = !ideaIds.includes(ideaId)

    const savedIdea: Idea = {
      ...idea,
      id: ideaId,
      title: idea.title.trim() || 'Untitled Idea',
      content: idea.content || '',
      status: idea.status || 'inbox',
      tags: Array.isArray(idea.tags) ? idea.tags : [],
      relatedSceneIds: Array.isArray(idea.relatedSceneIds) ? idea.relatedSceneIds : [],
      relatedCharacterIds: Array.isArray(idea.relatedCharacterIds) ? idea.relatedCharacterIds : [],
      createdAt: idea.createdAt || now,
      updatedAt: now
    }

    await AtomicFileService.writeJsonAtomic(path.join(ideasDir, `${ideaId}.json`), savedIdea)

    if (isNew) {
      ideaIds.push(ideaId)
      await AtomicFileService.writeJsonAtomic(ideasIndexPath, ideaIds)
    }

    return savedIdea
  }

  /**
   * Deletes an idea.
   */
  static async deleteIdea(projectPath: string, ideaId: string): Promise<boolean> {
    const ideasDir = path.join(projectPath, 'ideas')
    const ideaFile = path.join(ideasDir, `${ideaId}.json`)
    if (await AtomicFileService.exists(ideaFile)) {
      await fs.promises.unlink(ideaFile)
    }

    const ideasIndexPath = path.join(ideasDir, 'ideas.json')
    if (await AtomicFileService.exists(ideasIndexPath)) {
      let ideaIds: string[] = []
      try {
        ideaIds = await AtomicFileService.readJson<string[]>(ideasIndexPath)
      } catch {
        ideaIds = []
      }
      ideaIds = ideaIds.filter((id) => id !== ideaId)
      await AtomicFileService.writeJsonAtomic(ideasIndexPath, ideaIds)
      return true
    }
    return false
  }

  // ==========================================
  // STORY BIBLE: NOTES
  // ==========================================

  /**
   * Saves (creates or updates) a note.
   */
  static async saveNote(projectPath: string, note: Note): Promise<Note> {
    const notesDir = path.join(projectPath, 'notes')
    await fs.promises.mkdir(notesDir, { recursive: true })

    const notesIndexPath = path.join(notesDir, 'notes.json')
    let noteIds: string[] = []
    if (await AtomicFileService.exists(notesIndexPath)) {
      try {
        noteIds = await AtomicFileService.readJson<string[]>(notesIndexPath)
      } catch {
        noteIds = []
      }
    }

    const now = new Date().toISOString()
    const noteId = note.id || generateId('note')
    const isNew = !noteIds.includes(noteId)

    const savedNote: Note = {
      ...note,
      id: noteId,
      title: note.title.trim() || 'Untitled Note',
      content: note.content || '',
      tags: Array.isArray(note.tags) ? note.tags : [],
      createdAt: note.createdAt || now,
      updatedAt: now
    }

    await AtomicFileService.writeJsonAtomic(path.join(notesDir, `${noteId}.json`), savedNote)

    if (isNew) {
      noteIds.push(noteId)
      await AtomicFileService.writeJsonAtomic(notesIndexPath, noteIds)
    }

    return savedNote
  }

  /**
   * Deletes a note.
   */
  static async deleteNote(projectPath: string, noteId: string): Promise<boolean> {
    const notesDir = path.join(projectPath, 'notes')
    const noteFile = path.join(notesDir, `${noteId}.json`)
    if (await AtomicFileService.exists(noteFile)) {
      await fs.promises.unlink(noteFile)
    }

    const notesIndexPath = path.join(notesDir, 'notes.json')
    if (await AtomicFileService.exists(notesIndexPath)) {
      let noteIds: string[] = []
      try {
        noteIds = await AtomicFileService.readJson<string[]>(notesIndexPath)
      } catch {
        noteIds = []
      }
      noteIds = noteIds.filter((id) => id !== noteId)
      await AtomicFileService.writeJsonAtomic(notesIndexPath, noteIds)
      return true
    }
    return false
  }

  // ==========================================
  // STORY BIBLE: WORLD ENTITIES
  // ==========================================

  /**
   * Saves (creates or updates) a world entity.
   */
  static async saveWorldEntity(projectPath: string, entity: WorldEntity): Promise<WorldEntity> {
    const worldDir = path.join(projectPath, 'world')
    await fs.promises.mkdir(worldDir, { recursive: true })

    const worldIndexPath = path.join(worldDir, 'entities.json')
    let worldIds: string[] = []
    if (await AtomicFileService.exists(worldIndexPath)) {
      try {
        worldIds = await AtomicFileService.readJson<string[]>(worldIndexPath)
      } catch {
        worldIds = []
      }
    }

    const now = new Date().toISOString()
    const worldId = entity.id || generateId('world')
    const isNew = !worldIds.includes(worldId)

    const savedEntity: WorldEntity = {
      ...entity,
      id: worldId,
      name: entity.name.trim() || 'Unnamed Entry',
      category: entity.category.trim() || 'General',
      description: entity.description || '',
      content: entity.content || '',
      tags: Array.isArray(entity.tags) ? entity.tags : [],
      relatedEntityIds: Array.isArray(entity.relatedEntityIds) ? entity.relatedEntityIds : [],
      createdAt: entity.createdAt || now,
      updatedAt: now
    }

    await AtomicFileService.writeJsonAtomic(path.join(worldDir, `${worldId}.json`), savedEntity)

    if (isNew) {
      worldIds.push(worldId)
      await AtomicFileService.writeJsonAtomic(worldIndexPath, worldIds)
    }

    return savedEntity
  }

  /**
   * Deletes a world entity.
   */
  static async deleteWorldEntity(projectPath: string, entityId: string): Promise<boolean> {
    const worldDir = path.join(projectPath, 'world')
    const entityFile = path.join(worldDir, `${entityId}.json`)
    if (await AtomicFileService.exists(entityFile)) {
      await fs.promises.unlink(entityFile)
    }

    const worldIndexPath = path.join(worldDir, 'entities.json')
    if (await AtomicFileService.exists(worldIndexPath)) {
      let worldIds: string[] = []
      try {
        worldIds = await AtomicFileService.readJson<string[]>(worldIndexPath)
      } catch {
        worldIds = []
      }
      worldIds = worldIds.filter((id) => id !== entityId)
      await AtomicFileService.writeJsonAtomic(worldIndexPath, worldIds)
      return true
    }
    return false
  }

  /**
   * Duplicates a world entity.
   */
  static async duplicateWorldEntity(projectPath: string, entityId: string): Promise<WorldEntity> {
    const worldDir = path.join(projectPath, 'world')
    const srcEntityPath = path.join(worldDir, `${entityId}.json`)
    if (!(await AtomicFileService.exists(srcEntityPath))) {
      throw new Error(`World entity not found: ${entityId}`)
    }

    const srcEntity = await AtomicFileService.readJson<WorldEntity>(srcEntityPath)
    const newId = generateId('world')
    const now = new Date().toISOString()

    const duplicated: WorldEntity = {
      ...srcEntity,
      id: newId,
      name: `${srcEntity.name} (Copy)`,
      createdAt: now,
      updatedAt: now
    }

    await AtomicFileService.writeJsonAtomic(path.join(worldDir, `${newId}.json`), duplicated)

    const worldIndexPath = path.join(worldDir, 'entities.json')
    let worldIds: string[] = []
    if (await AtomicFileService.exists(worldIndexPath)) {
      try {
        worldIds = await AtomicFileService.readJson<string[]>(worldIndexPath)
      } catch {
        worldIds = []
      }
    }
    worldIds.push(newId)
    await AtomicFileService.writeJsonAtomic(worldIndexPath, worldIds)

    return duplicated
  }

  // ==========================================
  // TIMELINE: EVENTS
  // ==========================================

  /**
   * Saves or updates a timeline event.
   */
  static async saveTimelineEvent(projectPath: string, event: TimelineEvent): Promise<TimelineEvent> {
    const timelineDir = path.join(projectPath, 'timeline')
    await fs.promises.mkdir(timelineDir, { recursive: true })

    const now = new Date().toISOString()
    const isNew = !event.id
    const eventId = event.id || generateId('event')

    const eventsIndexPath = path.join(timelineDir, 'events.json')
    let eventIds: string[] = []
    if (await AtomicFileService.exists(eventsIndexPath)) {
      try {
        eventIds = await AtomicFileService.readJson<string[]>(eventsIndexPath)
      } catch {
        eventIds = []
      }
    }

    const savedEvent: TimelineEvent = {
      ...event,
      id: eventId,
      projectId: event.projectId,
      title: event.title.trim() || 'Untitled Event',
      description: event.description || '',
      dateText: event.dateText.trim() || 'Unknown',
      endDateText: event.endDateText ? event.endDateText.trim() : undefined,
      precision: event.precision || 'unknown',
      year: typeof event.year === 'number' ? event.year : null,
      order: typeof event.order === 'number' ? event.order : eventIds.length,
      relativeToEventId: event.relativeToEventId || null,
      relativeRelation: event.relativeRelation || null,
      characterIds: Array.isArray(event.characterIds) ? event.characterIds : [],
      locationIds: Array.isArray(event.locationIds) ? event.locationIds : [],
      sceneIds: Array.isArray(event.sceneIds) ? event.sceneIds : [],
      tags: Array.isArray(event.tags) ? event.tags : [],
      createdAt: event.createdAt || now,
      updatedAt: now
    }

    await AtomicFileService.writeJsonAtomic(path.join(timelineDir, `${eventId}.json`), savedEvent)

    if (isNew) {
      eventIds.push(eventId)
      await AtomicFileService.writeJsonAtomic(eventsIndexPath, eventIds)
    }

    return savedEvent
  }

  /**
   * Deletes a timeline event safely.
   * NEVER deletes scenes, characters, or locations, and NEVER touches manuscript prose.
   */
  static async deleteTimelineEvent(
    projectPath: string,
    eventId: string
  ): Promise<{ success: boolean; relationshipCount: number }> {
    const timelineDir = path.join(projectPath, 'timeline')
    const eventFile = path.join(timelineDir, `${eventId}.json`)
    let relationshipCount = 0

    if (await AtomicFileService.exists(eventFile)) {
      try {
        const ev = await AtomicFileService.readJson<TimelineEvent>(eventFile)
        relationshipCount =
          (ev.characterIds?.length || 0) +
          (ev.locationIds?.length || 0) +
          (ev.sceneIds?.length || 0)
      } catch {
        // ignore
      }
      await fs.promises.unlink(eventFile)
    }

    const eventsIndexPath = path.join(timelineDir, 'events.json')
    if (await AtomicFileService.exists(eventsIndexPath)) {
      let eventIds: string[] = []
      try {
        eventIds = await AtomicFileService.readJson<string[]>(eventsIndexPath)
      } catch {
        eventIds = []
      }
      eventIds = eventIds.filter((id) => id !== eventId)
      await AtomicFileService.writeJsonAtomic(eventsIndexPath, eventIds)
      return { success: true, relationshipCount }
    }
    return { success: false, relationshipCount }
  }

  /**
   * Duplicates a timeline event with deep copy.
   */
  static async duplicateTimelineEvent(projectPath: string, eventId: string): Promise<TimelineEvent> {
    const timelineDir = path.join(projectPath, 'timeline')
    const srcEventPath = path.join(timelineDir, `${eventId}.json`)
    if (!(await AtomicFileService.exists(srcEventPath))) {
      throw new Error(`Timeline event not found: ${eventId}`)
    }

    const src = await AtomicFileService.readJson<TimelineEvent>(srcEventPath)
    const newId = generateId('event')
    const now = new Date().toISOString()

    const duplicated: TimelineEvent = {
      ...src,
      id: newId,
      title: `${src.title} (Copy)`,
      characterIds: [...(src.characterIds || [])],
      locationIds: [...(src.locationIds || [])],
      sceneIds: [...(src.sceneIds || [])],
      tags: [...(src.tags || [])],
      createdAt: now,
      updatedAt: now
    }

    await AtomicFileService.writeJsonAtomic(path.join(timelineDir, `${newId}.json`), duplicated)

    const eventsIndexPath = path.join(timelineDir, 'events.json')
    let eventIds: string[] = []
    if (await AtomicFileService.exists(eventsIndexPath)) {
      try {
        eventIds = await AtomicFileService.readJson<string[]>(eventsIndexPath)
      } catch {
        eventIds = []
      }
    }
    eventIds.push(newId)
    await AtomicFileService.writeJsonAtomic(eventsIndexPath, eventIds)

    return duplicated
  }

  /**
   * Reorders timeline events.
   */
  static async reorderTimelineEvents(projectPath: string, eventIds: string[]): Promise<TimelineEvent[]> {
    const timelineDir = path.join(projectPath, 'timeline')
    const eventsIndexPath = path.join(timelineDir, 'events.json')
    await AtomicFileService.writeJsonAtomic(eventsIndexPath, eventIds)

    const updatedEvents: TimelineEvent[] = []
    for (let i = 0; i < eventIds.length; i++) {
      const eId = eventIds[i]
      const eFile = path.join(timelineDir, `${eId}.json`)
      if (await AtomicFileService.exists(eFile)) {
        try {
          const ev = await AtomicFileService.readJson<TimelineEvent>(eFile)
          ev.order = i
          await AtomicFileService.writeJsonAtomic(eFile, ev)
          updatedEvents.push(ev)
        } catch {
          // skip
        }
      }
    }

    return updatedEvents
  }

  // ==========================================
  // SNAPSHOTS: VERSION HISTORY
  // ==========================================

  /**
   * Creates an immutable snapshot of the current manuscript and project state.
   */
  static async createSnapshot(
    projectPath: string,
    label: string,
    trigger: SnapshotTrigger = 'manual'
  ): Promise<Snapshot> {
    const project = await this.loadProject(projectPath)
    const snapshotsDir = path.join(projectPath, 'snapshots')
    await fs.promises.mkdir(snapshotsDir, { recursive: true })

    const snapshotId = generateId('snap')
    const now = new Date().toISOString()

    // Calculate total manuscript word count and scene count
    let totalWords = 0
    let totalScenes = 0
    for (const chapter of project.chapters) {
      const scenes = project.scenes[chapter.id] || []
      totalScenes += scenes.length
      for (const scene of scenes) {
        totalWords += calculateWordCount(scene.body || '')
      }
    }

    const cleanLabel = label.trim() || `Snapshot ${new Date(now).toLocaleString()}`

    const snapshot: Snapshot = {
      id: snapshotId,
      projectId: project.metadata.id,
      label: cleanLabel,
      trigger,
      createdAt: now,
      wordCount: totalWords,
      chapterCount: project.chapters.length,
      sceneCount: totalScenes,
      metadata: { ...project.metadata },
      chapters: JSON.parse(JSON.stringify(project.chapters)),
      scenes: JSON.parse(JSON.stringify(project.scenes)),
      characters: JSON.parse(JSON.stringify(project.characters || [])),
      characterRelationships: JSON.parse(JSON.stringify(project.characterRelationships || [])),
      locations: JSON.parse(JSON.stringify(project.locations || [])),
      ideas: JSON.parse(JSON.stringify(project.ideas || [])),
      notes: JSON.parse(JSON.stringify(project.notes || [])),
      worldEntities: JSON.parse(JSON.stringify(project.worldEntities || [])),
      timelineEvents: JSON.parse(JSON.stringify(project.timelineEvents || []))
    }

    // Write immutable snapshot file
    const snapshotFile = path.join(snapshotsDir, `${snapshotId}.json`)
    await AtomicFileService.writeJsonAtomic(snapshotFile, snapshot)

    // Update snapshots index
    const indexPath = path.join(snapshotsDir, 'index.json')
    let index: SnapshotIndexItem[] = []
    if (await AtomicFileService.exists(indexPath)) {
      try {
        index = await AtomicFileService.readJson<SnapshotIndexItem[]>(indexPath)
        if (!Array.isArray(index)) index = []
      } catch {
        index = []
      }
    }

    const indexItem: SnapshotIndexItem = {
      id: snapshotId,
      projectId: project.metadata.id,
      label: cleanLabel,
      trigger,
      createdAt: now,
      wordCount: totalWords,
      chapterCount: project.chapters.length,
      sceneCount: totalScenes
    }

    // Prepend so newest snapshots appear first
    index.unshift(indexItem)
    await AtomicFileService.writeJsonAtomic(indexPath, index)

    return snapshot
  }

  /**
   * Retrieves all snapshots from index.
   */
  static async listSnapshots(projectPath: string): Promise<SnapshotIndexItem[]> {
    const indexPath = path.join(projectPath, 'snapshots', 'index.json')
    if (await AtomicFileService.exists(indexPath)) {
      try {
        const items = await AtomicFileService.readJson<SnapshotIndexItem[]>(indexPath)
        return Array.isArray(items) ? items : []
      } catch {
        return []
      }
    }
    return []
  }

  /**
   * Retrieves a full snapshot by ID.
   */
  static async getSnapshot(projectPath: string, snapshotId: string): Promise<Snapshot> {
    const snapshotFile = path.join(projectPath, 'snapshots', `${snapshotId}.json`)
    if (!(await AtomicFileService.exists(snapshotFile))) {
      throw new Error(`Snapshot not found: ${snapshotId}`)
    }
    return await AtomicFileService.readJson<Snapshot>(snapshotFile)
  }

  /**
   * Restores a snapshot safely.
   * Creates an automatic safety snapshot of the current state before overwriting manuscript.
   */
  static async restoreSnapshot(projectPath: string, snapshotId: string): Promise<ProjectData> {
    // 1. Verify target snapshot exists
    const targetSnapshot = await this.getSnapshot(projectPath, snapshotId)

    // 2. Create automatic safety snapshot of current state
    await this.createSnapshot(
      projectPath,
      `Safety Backup before restoring "${targetSnapshot.label}"`,
      'auto_restore_safety'
    )

    // 3. Clear existing manuscript folder cleanly
    const manuscriptPath = path.join(projectPath, 'manuscript')
    if (await AtomicFileService.exists(manuscriptPath)) {
      await fs.promises.rm(manuscriptPath, { recursive: true, force: true })
    }
    await fs.promises.mkdir(manuscriptPath, { recursive: true })

    // 4. Restore chapters & scenes from snapshot
    const chapterIds: string[] = []
    const now = new Date().toISOString()

    for (const chap of targetSnapshot.chapters) {
      chapterIds.push(chap.id)
      const chapDir = path.join(manuscriptPath, chap.id)
      await fs.promises.mkdir(chapDir, { recursive: true })
      await AtomicFileService.writeJsonAtomic(path.join(chapDir, 'chapter.json'), chap)

      const scenesDir = path.join(chapDir, 'scenes')
      await fs.promises.mkdir(scenesDir, { recursive: true })

      const chapterScenes = targetSnapshot.scenes[chap.id] || []
      const sceneIds: string[] = []

      for (const scene of chapterScenes) {
        sceneIds.push(scene.id)
        await AtomicFileService.writeJsonAtomic(path.join(scenesDir, `${scene.id}.json`), scene)
      }

      await AtomicFileService.writeJsonAtomic(path.join(scenesDir, 'scenes.json'), sceneIds)
    }

    await AtomicFileService.writeJsonAtomic(path.join(manuscriptPath, 'chapters.json'), chapterIds)

    // 5. Update project timestamp
    await ProjectService.touchProjectMetadata(projectPath, now)

    // 6. Reload and return updated ProjectData
    return await this.loadProject(projectPath)
  }

  /**
   * Deletes a snapshot and updates the snapshots index.
   */
  static async deleteSnapshot(projectPath: string, snapshotId: string): Promise<SnapshotIndexItem[]> {
    const snapshotsDir = path.join(projectPath, 'snapshots')
    const targetFile = path.join(snapshotsDir, `${snapshotId}.json`)
    if (await AtomicFileService.exists(targetFile)) {
      await fs.promises.unlink(targetFile)
    }

    const indexPath = path.join(snapshotsDir, 'index.json')
    let items: SnapshotIndexItem[] = []
    if (await AtomicFileService.exists(indexPath)) {
      try {
        items = await AtomicFileService.readJson<SnapshotIndexItem[]>(indexPath)
        if (!Array.isArray(items)) items = []
      } catch {
        items = []
      }
    }

    const updated = items.filter((s) => s.id !== snapshotId)
    await AtomicFileService.writeJsonAtomic(indexPath, updated)
    return updated
  }

  // ==================== BACKUP & RESTORE METHODS ====================

  /**
   * Creates a transparent ZIP backup of the complete project folder.
   * Auto-rotates backups maintaining maxBackups (default: 10).
   */
  static async createBackup(
    projectPath: string,
    trigger: BackupItem['trigger'] = 'manual',
    maxBackups: number = 10
  ): Promise<BackupItem> {
    const project = await this.loadProject(projectPath)
    const backupsDir = path.join(projectPath, 'backups')
    await fs.promises.mkdir(backupsDir, { recursive: true })

    const backupId = generateId('backup')
    const timestamp = new Date().toISOString()
    const sanitizedTitle = sanitizeDirectoryName(project.metadata.title)
    const dateStamp = timestamp.replace(/[:.]/g, '-').substring(0, 19)
    const filename = `${sanitizedTitle}_backup_${dateStamp}_${backupId}.zip`
    const targetZipPath = path.join(backupsDir, filename)

    // Calculate project metrics
    let totalWords = 0
    let totalScenes = 0
    for (const chapId of Object.keys(project.scenes)) {
      const list = project.scenes[chapId] || []
      totalScenes += list.length
      for (const sc of list) {
        totalWords += calculateWordCount(sc.body || '')
      }
    }

    // Use AdmZip to package all project files, excluding the 'backups' folder itself
    const zip = new AdmZip()
    const entries = await fs.promises.readdir(projectPath, { withFileTypes: true })
    for (const entry of entries) {
      if (entry.name === 'backups') continue
      const fullPath = path.join(projectPath, entry.name)
      if (entry.isDirectory()) {
        zip.addLocalFolder(fullPath, entry.name)
      } else if (entry.isFile()) {
        zip.addLocalFile(fullPath)
      }
    }

    await zip.writeZipPromise(targetZipPath)
    const stat = await fs.promises.stat(targetZipPath)

    const backupItem: BackupItem = {
      id: backupId,
      projectId: project.metadata.id,
      filename,
      filepath: targetZipPath,
      createdAt: timestamp,
      sizeBytes: stat.size,
      trigger,
      wordCount: totalWords,
      chapterCount: project.chapters.length,
      sceneCount: totalScenes
    }

    // Update backups/index.json
    const indexPath = path.join(backupsDir, 'index.json')
    let items: BackupItem[] = []
    if (await AtomicFileService.exists(indexPath)) {
      try {
        items = await AtomicFileService.readJson<BackupItem[]>(indexPath)
        if (!Array.isArray(items)) items = []
      } catch {
        items = []
      }
    }

    items.unshift(backupItem)

    // Auto-rotation: remove oldest excess backups
    if (items.length > maxBackups) {
      const toRemove = items.slice(maxBackups)
      items = items.slice(0, maxBackups)
      for (const old of toRemove) {
        try {
          if (await AtomicFileService.exists(old.filepath)) {
            await fs.promises.unlink(old.filepath)
          }
        } catch {
          // ignore unlink error
        }
      }
    }

    await AtomicFileService.writeJsonAtomic(indexPath, items)
    return backupItem
  }

  /**
   * Lists all existing project backups.
   */
  static async listBackups(projectPath: string): Promise<BackupItem[]> {
    const backupsDir = path.join(projectPath, 'backups')
    const indexPath = path.join(backupsDir, 'index.json')
    if (!(await AtomicFileService.exists(indexPath))) {
      return []
    }
    try {
      const items = await AtomicFileService.readJson<BackupItem[]>(indexPath)
      return Array.isArray(items) ? items : []
    } catch {
      return []
    }
  }

  /**
   * Restores a project from a backup ZIP.
   * ALWAYS takes an automatic safety snapshot before performing the restore.
   */
  static async restoreBackup(projectPath: string, backupId: string): Promise<ProjectData> {
    const backups = await this.listBackups(projectPath)
    const targetBackup = backups.find((b) => b.id === backupId)
    if (!targetBackup) {
      throw new Error(`Backup with ID "${backupId}" was not found.`)
    }

    if (!(await AtomicFileService.exists(targetBackup.filepath))) {
      throw new Error(`Backup archive file is missing from disk: ${targetBackup.filepath}`)
    }

    // 1. SAFETY: Take automatic safety snapshot of live project before restoring
    await this.createSnapshot(
      projectPath,
      `Safety snapshot before restoring backup "${targetBackup.filename}"`,
      'auto_restore_safety'
    )

    // 2. Extract backup zip to a temp staging directory
    const tempRestoreDir = path.join(
      projectPath,
      `temp_restore_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`
    )
    await fs.promises.mkdir(tempRestoreDir, { recursive: true })

    try {
      const zip = new AdmZip(targetBackup.filepath)
      zip.extractAllTo(tempRestoreDir, true)

      // Verify restored staging contains valid project metadata and manuscript
      if (!findProjectManifest(tempRestoreDir)) {
        throw new Error('Corrupted backup archive: missing project metadata ("vrigo.json"). Restore aborted.')
      }

      // 3. Overwrite project directories with staged data (except 'backups' and 'snapshots')
      const stagedEntries = await fs.promises.readdir(tempRestoreDir, { withFileTypes: true })
      for (const entry of stagedEntries) {
        if (entry.name === 'backups' || entry.name === 'snapshots') continue
        const sourcePath = path.join(tempRestoreDir, entry.name)
        const destPath = path.join(projectPath, entry.name)

        if (entry.isDirectory()) {
          // Replace directory contents
          await fs.promises.rm(destPath, { recursive: true, force: true })
          await fs.promises.cp(sourcePath, destPath, { recursive: true })
        } else if (entry.isFile()) {
          await fs.promises.copyFile(sourcePath, destPath)
        }
      }
    } finally {
      // Clean up temp staging directory
      try {
        await fs.promises.rm(tempRestoreDir, { recursive: true, force: true })
      } catch {
        // ignore
      }
    }

    // 4. Reload and return the restored project
    return await this.loadProject(projectPath)
  }

  /**
   * Deletes a specific backup ZIP and updates the index.
   */
  static async deleteBackup(projectPath: string, backupId: string): Promise<BackupItem[]> {
    const backupsDir = path.join(projectPath, 'backups')
    const indexPath = path.join(backupsDir, 'index.json')
    let items: BackupItem[] = []
    if (await AtomicFileService.exists(indexPath)) {
      try {
        items = await AtomicFileService.readJson<BackupItem[]>(indexPath)
        if (!Array.isArray(items)) items = []
      } catch {
        items = []
      }
    }

    const target = items.find((b) => b.id === backupId)
    if (target && (await AtomicFileService.exists(target.filepath))) {
      try {
        await fs.promises.unlink(target.filepath)
      } catch {
        // ignore
      }
    }

    const updated = items.filter((b) => b.id !== backupId)
    await AtomicFileService.writeJsonAtomic(indexPath, updated)
    return updated
  }

  /**
   * Renames a project title and optionally author in metadata.
   */
  static async renameProject(projectPath: string, newTitle: string, newAuthor?: string): Promise<ProjectMetadata> {
    const metadataPath = getProjectMetadataPath(projectPath)
    if (!(await AtomicFileService.exists(metadataPath))) {
      throw new Error(`Project metadata not found at ${metadataPath}`)
    }
    const metadata = await AtomicFileService.readJson<ProjectMetadata>(metadataPath)
    metadata.title = newTitle.trim()
    if (newAuthor !== undefined) {
      metadata.author = newAuthor.trim()
    }
    metadata.updatedAt = new Date().toISOString()
    await AtomicFileService.writeJsonAtomic(metadataPath, metadata)
    return metadata
  }

  /**
   * Updates the leather cover styling for a project.
   */
  static async updateProjectCover(projectPath: string, cover: import('../types').BookCover): Promise<ProjectMetadata> {
    const metadataPath = getProjectMetadataPath(projectPath)
    if (!(await AtomicFileService.exists(metadataPath))) {
      throw new Error(`Project metadata not found at ${metadataPath}`)
    }
    const metadata = await AtomicFileService.readJson<ProjectMetadata>(metadataPath)
    metadata.cover = cover
    if (cover.customCoverImage !== undefined) {
      metadata.customCoverImage = cover.customCoverImage
    }
    metadata.updatedAt = new Date().toISOString()
    await AtomicFileService.writeJsonAtomic(metadataPath, metadata)

    await syncManifestCopies(projectPath, metadataPath, metadata)

    // Sync recent project cover in settings
    try {
      const settings = await SettingsService.getSettings()
      const rp = settings.recentProjects.find((p) => p.path === projectPath || p.id === metadata.id)
      if (rp) {
        rp.cover = cover
        rp.customCoverImage = cover.customCoverImage || null
        await SettingsService.saveSettings(settings)
      }
    } catch {
      // ignore
    }

    return metadata
  }

  /**
   * Updates the archive status (isArchived and archivedAt) of a project.
   */
  static async updateProjectArchiveStatus(projectPath: string, isArchived: boolean): Promise<ProjectMetadata> {
    const metadataPath = getProjectMetadataPath(projectPath)
    if (!(await AtomicFileService.exists(metadataPath))) {
      throw new Error(`Project metadata not found at ${metadataPath}`)
    }
    const metadata = await AtomicFileService.readJson<ProjectMetadata>(metadataPath)
    metadata.isArchived = isArchived
    metadata.archivedAt = isArchived ? new Date().toISOString() : null
    metadata.updatedAt = new Date().toISOString()
    await AtomicFileService.writeJsonAtomic(metadataPath, metadata)

    await syncManifestCopies(projectPath, metadataPath, metadata)

    // Sync archive status in recentProjects
    try {
      const settings = await SettingsService.getSettings()
      const rp = settings.recentProjects.find((p) => p.path === projectPath || p.id === metadata.id)
      if (rp) {
        rp.isArchived = isArchived
        rp.archivedAt = metadata.archivedAt
        await SettingsService.saveSettings(settings)
      }
    } catch {
      // ignore
    }

    return metadata
  }

  /**
   * Deletes an entire project directory from disk.
   */
  static async deleteProject(projectPath: string): Promise<void> {
    if (!projectPath || typeof projectPath !== 'string') {
      throw new Error('Invalid project path provided for deletion.')
    }
    const resolvedPath = path.resolve(projectPath)
    const root = path.parse(resolvedPath).root
    if (resolvedPath === root || resolvedPath.length <= 4) {
      throw new Error(`Refusing to delete system root directory: ${resolvedPath}`)
    }

    if (await AtomicFileService.exists(resolvedPath)) {
      const metadataPath = getProjectMetadataPath(resolvedPath)
      const hasMetadata = await AtomicFileService.exists(metadataPath)
      if (!hasMetadata) {
        throw new Error(`Directory is not a valid Vrigo project (missing project metadata): ${resolvedPath}`)
      }
      await fs.promises.rm(resolvedPath, { recursive: true, force: true })
    }
  }

  /**
   * Retrieves persistent AI warnings for the project.
   */
  static async getWarnings(projectPath: string): Promise<AIWarning[]> {
    const warningsPath = path.join(projectPath, 'warnings.json')
    if (await AtomicFileService.exists(warningsPath)) {
      try {
        const warnings = await AtomicFileService.readJson<AIWarning[]>(warningsPath)
        return Array.isArray(warnings) ? warnings : []
      } catch {
        return []
      }
    }
    return []
  }

  /**
   * Persists AI warnings for the project, merging existing warnings.
   */
  static async saveWarnings(projectPath: string, newWarnings: AIWarning[]): Promise<AIWarning[]> {
    const warningsPath = path.join(projectPath, 'warnings.json')
    const existing = await this.getWarnings(projectPath)
    const warningMap = new Map<string, AIWarning>()

    for (const w of existing) {
      warningMap.set(w.id, w)
    }

    for (const w of newWarnings) {
      const prev = warningMap.get(w.id)
      if (prev) {
        // If previously dismissed, do not re-activate
        if (prev.dismissed || prev.status === 'dismissed') {
          continue
        }
        warningMap.set(w.id, {
          ...prev,
          ...w,
          timestamp: w.timestamp || prev.timestamp,
          evidence: w.evidence || prev.evidence
        })
      } else {
        warningMap.set(w.id, w)
      }
    }

    const merged = Array.from(warningMap.values())
    await AtomicFileService.writeJsonAtomic(warningsPath, merged)
    return merged
  }

  /**
   * Marks a warning as dismissed in persistent project storage.
   */
  static async dismissWarning(projectPath: string, warningId: string): Promise<void> {
    const warningsPath = path.join(projectPath, 'warnings.json')
    const existing = await this.getWarnings(projectPath)
    let modified = false
    const updated = existing.map((w) => {
      if (w.id === warningId) {
        modified = true
        return { ...w, dismissed: true, status: 'dismissed' as const }
      }
      return w
    })

    if (!modified) {
      updated.push({
        id: warningId,
        type: 'unregistered_character',
        title: '',
        message: '',
        sceneId: '',
        sceneTitle: '',
        timestamp: new Date().toISOString(),
        dismissed: true,
        status: 'dismissed'
      })
    }

    await AtomicFileService.writeJsonAtomic(warningsPath, updated)
  }

  // ==========================================
  // WHEELS: CUSTOM NAME LISTS
  // ==========================================

  /**
   * Saves (creates or updates) a custom name list.
   */
  static async saveCustomNameList(
    projectPath: string,
    list: CustomNameList
  ): Promise<CustomNameList> {
    const wheelsDir = path.join(projectPath, 'wheels')
    await fs.promises.mkdir(wheelsDir, { recursive: true })

    const indexPath = path.join(wheelsDir, 'lists.json')
    let listIds: string[] = []
    if (await AtomicFileService.exists(indexPath)) {
      try {
        listIds = await AtomicFileService.readJson<string[]>(indexPath)
      } catch {
        listIds = []
      }
    }

    const now = new Date().toISOString()
    const listId = list.id || generateId('wheel')
    const isNew = !listIds.includes(listId)

    const savedList: CustomNameList = {
      ...list,
      id: listId,
      projectId: list.projectId || '',
      title: list.title.trim() || 'Untitled List',
      type: list.type === 'surname' ? 'surname' : 'name',
      gender: list.type === 'name' ? (list.gender || 'unspecified') : undefined,
      items: Array.isArray(list.items) ? list.items : [],
      createdAt: list.createdAt || now,
      updatedAt: now
    }

    await AtomicFileService.writeJsonAtomic(path.join(wheelsDir, `${listId}.json`), savedList)

    if (isNew) {
      listIds.push(listId)
      await AtomicFileService.writeJsonAtomic(indexPath, listIds)
    }

    return savedList
  }

  /**
   * Deletes a custom name list.
   */
  static async deleteCustomNameList(
    projectPath: string,
    listId: string
  ): Promise<boolean> {
    const wheelsDir = path.join(projectPath, 'wheels')
    const filePath = path.join(wheelsDir, `${listId}.json`)
    if (await AtomicFileService.exists(filePath)) {
      await fs.promises.unlink(filePath).catch(() => {})
    }

    const indexPath = path.join(wheelsDir, 'lists.json')
    if (await AtomicFileService.exists(indexPath)) {
      try {
        let listIds = await AtomicFileService.readJson<string[]>(indexPath)
        listIds = listIds.filter((id) => id !== listId)
        await AtomicFileService.writeJsonAtomic(indexPath, listIds)
      } catch {
        // ignore
      }
    }

    return true
  }

  /**
   * Loads all custom name lists for a project.
   */
  static async loadCustomNameLists(projectPath: string): Promise<CustomNameList[]> {
    const wheelsDir = path.join(projectPath, 'wheels')
    if (!(await AtomicFileService.exists(wheelsDir))) {
      return []
    }

    const indexPath = path.join(wheelsDir, 'lists.json')
    let listIds: string[] = []
    if (await AtomicFileService.exists(indexPath)) {
      try {
        listIds = await AtomicFileService.readJson<string[]>(indexPath)
      } catch {
        listIds = []
      }
    }

    if (!Array.isArray(listIds) || listIds.length === 0) {
      const files = await fs.promises.readdir(wheelsDir)
      listIds = files
        .filter((f) => f.startsWith('wheel_') && f.endsWith('.json'))
        .map((f) => path.basename(f, '.json'))
    }

    const lists: CustomNameList[] = []
    for (const id of listIds) {
      const p = path.join(wheelsDir, `${id}.json`)
      if (await AtomicFileService.exists(p)) {
        try {
          const l = await AtomicFileService.readJson<CustomNameList>(p)
          l.items = Array.isArray(l.items) ? l.items : []
          lists.push(l)
        } catch {
          // skip
        }
      }
    }
    return lists
  }

  /**
   * Loads the IDs of deleted built-in wheel items (e.g. 'fn-01', 'mn-12', 'sn-05').
   */
  static async loadDeletedBuiltinItems(projectPath: string): Promise<string[]> {
    const wheelsDir = path.join(projectPath, 'wheels')
    const filePath = path.join(wheelsDir, 'deleted_builtin.json')
    if (await AtomicFileService.exists(filePath)) {
      try {
        const ids = await AtomicFileService.readJson<string[]>(filePath)
        return Array.isArray(ids) ? ids : []
      } catch {
        return []
      }
    }
    return []
  }

  /**
   * Saves the list of deleted built-in wheel items.
   */
  static async saveDeletedBuiltinItems(projectPath: string, deletedIds: string[]): Promise<boolean> {
    const wheelsDir = path.join(projectPath, 'wheels')
    await fs.promises.mkdir(wheelsDir, { recursive: true })
    const filePath = path.join(wheelsDir, 'deleted_builtin.json')
    await AtomicFileService.writeJsonAtomic(filePath, Array.from(new Set(deletedIds)))
    return true
  }
}
