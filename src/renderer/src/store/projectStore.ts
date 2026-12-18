import { create } from 'zustand'
import {
  Chapter,
  CreateProjectParams,
  ProjectData,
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
  calculateWordCount,
  CustomNameList,
  migratePlainTextToDoc,
  extractPlainTextFromDoc
} from '../types'
import { searchIndex } from '../../../shared/search/SearchService'
import {
  buildTurkishSearchRegex,
  buildExactStandaloneRegex,
  replaceInAST,
  replaceInString,
  cleanExtraBlankLinesInAST,
  cleanExcessiveSpacesInAST,
  cleanExtraBlankLinesInText,
  cleanExcessiveSpacesInText
} from '../../../shared/search/searchReplaceUtils'
import { tt } from '../i18n/i18nStore'

type SectionTransition = (from: NavigationSection, to: NavigationSection, commit: () => void) => void
let sectionTransition: SectionTransition | null = null

/** Runs a state change that may switch screens, letting the registered transition present it. */
function withSectionChange(from: NavigationSection, to: NavigationSection, commit: () => void) {
  if (from !== to && sectionTransition) sectionTransition(from, to, commit)
  else commit()
}
/** The UI registers how a screen change is presented (see utils/pageTurn). */
export const setSectionTransition = (fn: SectionTransition | null) => {
  sectionTransition = fn
}

export type NavigationSection =
  | 'manuscript'
  | 'storyboard'
  | 'characters'
  | 'relationships'
  | 'locations'
  | 'ideas'
  | 'notes'
  | 'names'
  | 'chekhov'
  | 'world'
  | 'research'
  | 'timeline'
  | 'snapshots'
  | 'export'
  | 'wheels'
  | 'insights'
  | 'cards'

interface ProjectState {
  project: ProjectData | null
  activeChapterId: string | null
  activeSceneId: string | null
  activeEntityId: string | null
  activeSection: NavigationSection
  isLoading: boolean
  error: string | null
  customNameLists: CustomNameList[]

  // Actions
  createProject: (params: CreateProjectParams) => Promise<boolean>
  openProject: (path?: string, targetChapterId?: string, targetSceneId?: string) => Promise<boolean>
  closeProject: () => void
  createChapter: (title: string) => Promise<boolean>
  updateChapter: (chapterId: string, title: string) => Promise<boolean>
  duplicateChapter: (chapterId: string) => Promise<boolean>
  deleteChapter: (chapterId: string) => Promise<boolean>
  createScene: (
    chapterId: string,
    title: string,
    synopsis?: string,
    status?: SceneStatus
  ) => Promise<boolean>
  quickCreateScene: (chapterId: string) => Promise<Scene | null>
  duplicateScene: (chapterId: string, sceneId: string) => Promise<boolean>
  deleteScene: (chapterId: string, sceneId: string) => Promise<boolean>
  updateScene: (scene: Scene) => Promise<boolean>
  moveSceneToChapter: (
    sourceChapterId: string,
    targetChapterId: string,
    sceneId: string,
    targetIndex?: number
  ) => Promise<boolean>
  reorderChapters: (chapterIds: string[]) => Promise<boolean>
  reorderScenes: (chapterId: string, sceneIds: string[]) => Promise<boolean>
  selectChapter: (chapterId: string) => void
  selectScene: (chapterId: string, sceneId: string) => void
  goToNextScene: () => void
  goToPreviousScene: () => void
  setActiveSection: (section: NavigationSection) => void
  setActiveEntityId: (entityId: string | null) => void
  navigateToEntity: (
    section: NavigationSection,
    chapterId?: string,
    sceneId?: string,
    entityId?: string
  ) => void
  clearError: () => void
  setError: (error: string | null) => void

  // Story Bible Actions
  saveCharacter: (character: Character) => Promise<Character | null>
  deleteCharacter: (characterId: string) => Promise<{ success: boolean; unlinkedSceneCount: number }>
  duplicateCharacter: (characterId: string) => Promise<Character | null>

  saveRelationship: (relationship: CharacterRelationship) => Promise<CharacterRelationship | null>
  deleteRelationship: (relationshipId: string) => Promise<boolean>

  saveLocation: (location: Location) => Promise<Location | null>
  deleteLocation: (locationId: string) => Promise<{ success: boolean; unlinkedSceneCount: number }>
  duplicateLocation: (locationId: string) => Promise<Location | null>

  saveIdea: (idea: Idea) => Promise<Idea | null>
  deleteIdea: (ideaId: string) => Promise<boolean>

  saveNote: (note: Note) => Promise<Note | null>
  deleteNote: (noteId: string) => Promise<boolean>

  saveWorldEntity: (entity: WorldEntity) => Promise<WorldEntity | null>
  deleteWorldEntity: (entityId: string) => Promise<boolean>
  duplicateWorldEntity: (entityId: string) => Promise<WorldEntity | null>

  // Timeline Actions
  saveTimelineEvent: (event: TimelineEvent) => Promise<TimelineEvent | null>
  deleteTimelineEvent: (eventId: string) => Promise<{ success: boolean; relationshipCount: number }>
  duplicateTimelineEvent: (eventId: string) => Promise<TimelineEvent | null>
  reorderTimelineEvents: (eventIds: string[]) => Promise<boolean>

  // Scene Associations
  addCharacterToScene: (chapterId: string, sceneId: string, characterId: string) => Promise<boolean>
  removeCharacterFromScene: (chapterId: string, sceneId: string, characterId: string) => Promise<boolean>
  addLocationToScene: (chapterId: string, sceneId: string, locationId: string) => Promise<boolean>
  removeLocationFromScene: (chapterId: string, sceneId: string, locationId: string) => Promise<boolean>

  // Snapshot Actions
  createSnapshot: (label?: string, trigger?: SnapshotTrigger) => Promise<Snapshot | null>
  listSnapshots: () => Promise<SnapshotIndexItem[]>
  getSnapshot: (snapshotId: string) => Promise<Snapshot | null>
  restoreSnapshot: (snapshotId: string) => Promise<boolean>
  deleteSnapshot: (snapshotId: string) => Promise<boolean>

  // Batch Replace & Text Cleaning Actions
  lastBatchSnapshotId: string | null
  batchReplaceInManuscript: (params: {
    findText: string
    replaceText: string
    scope: 'all' | 'chapter' | 'scene'
    chapterId?: string
    sceneId?: string
    wholeWord?: boolean
    matchSuffixes?: boolean
    caseSensitive?: boolean
  }) => Promise<{ totalReplacements: number; affectedScenes: number; snapshotId?: string } | null>
  batchCleanManuscript: (params: {
    cleanType: 'extra_blank_lines' | 'excessive_spaces'
    scope: 'all' | 'chapter' | 'scene'
    chapterId?: string
    sceneId?: string
  }) => Promise<{ cleanedCount: number; affectedScenes: number; snapshotId?: string } | null>
  undoLastBatchSnapshot: () => Promise<boolean>

  // Export Actions
  exportManuscript: (options: ExportOptions) => Promise<{ outputPath: string; sizeBytes: number } | null>
  selectSavePath: (options: { title?: string; defaultPath?: string; filters?: { name: string; extensions: string[] }[] }) => Promise<string | null>

  // Backup Actions
  createBackup: (trigger?: BackupItem['trigger']) => Promise<BackupItem | null>
  listBackups: () => Promise<BackupItem[]>
  restoreBackup: (backupId: string) => Promise<boolean>
  deleteBackup: (backupId: string) => Promise<boolean>

  // Wheels Custom Lists & Database Actions
  deletedBuiltinWheelIds: string[]
  saveCustomNameList: (list: CustomNameList) => Promise<CustomNameList | null>
  deleteCustomNameList: (listId: string) => Promise<boolean>
  loadCustomNameLists: () => Promise<CustomNameList[]>
  loadDeletedBuiltinItems: () => Promise<string[]>
  deleteBuiltinWheelItem: (id: string) => Promise<boolean>
  restoreBuiltinWheelItem: (id: string) => Promise<boolean>
  restoreAllBuiltinWheelItems: () => Promise<boolean>
  deleteCustomListItem: (listId: string, itemName: string) => Promise<boolean>
  addSingleCustomName: (
    title: string,
    name: string,
    type: 'name' | 'surname',
    gender?: 'female' | 'male' | 'unisex' | 'unspecified'
  ) => Promise<boolean>

  // Derived Info Selectors
  getCharacterAppearances: (characterId: string) => { chapter: Chapter; scene: Scene }[]
  getLocationAppearances: (locationId: string) => { chapter: Chapter; scene: Scene }[]
  getEventsForCharacter: (characterId: string) => TimelineEvent[]
  getEventsForLocation: (locationId: string) => TimelineEvent[]
  getEventsForScene: (sceneId: string) => TimelineEvent[]
}

/**
 * Sums the word count of every scene body in the book. Reports real book size
 * instead of the last-opened scene's words (which made the library's
 * "Manuscript / Draft" badges unreliable).
 */
const sceneWordCountCache = new Map<string, { body: string; count: number }>()

export function getCachedSceneWordCount(sceneId: string, body?: string): number {
  if (!body) return 0
  const cached = sceneWordCountCache.get(sceneId)
  if (cached && cached.body === body) {
    return cached.count
  }
  const count = calculateWordCount(body)
  sceneWordCountCache.set(sceneId, { body, count })
  return count
}

let recentSessionDebounceTimer: NodeJS.Timeout | null = null

function debouncedUpdateRecentSession(
  projectPath: string,
  sessionData: {
    lastChapterTitle?: string
    lastSceneTitle?: string
    lastChapterId?: string
    lastSceneId?: string
    lastSceneWords?: number
    totalWordCount?: number
  },
  immediate = false
) {
  if (recentSessionDebounceTimer) {
    clearTimeout(recentSessionDebounceTimer)
    recentSessionDebounceTimer = null
  }

  const run = () => {
    try {
      window.vrigoApi?.updateRecentSession(projectPath, sessionData).catch(() => {})
    } catch (_) {}
  }

  if (immediate) {
    run()
  } else {
    recentSessionDebounceTimer = setTimeout(run, 4000)
  }
}

function computeTotalWordCount(project: ProjectData): number {
  let total = 0
  try {
    const scenes = project.scenes || {}
    for (const chapterId of Object.keys(scenes)) {
      const chapterScenes = scenes[chapterId] || []
      for (const s of chapterScenes) {
        total += getCachedSceneWordCount(s.id, s.body)
      }
    }
  } catch {
    // ignore - totals are best-effort
  }
  return total
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  project: (typeof window !== 'undefined' && (window as any).__VRIGO_INITIAL_PROJECT__) || null,
  activeChapterId: (typeof window !== 'undefined' && (window as any).__VRIGO_INITIAL_CHAPTER_ID__) || null,
  activeSceneId: (typeof window !== 'undefined' && (window as any).__VRIGO_INITIAL_SCENE_ID__) || null,
  activeEntityId: null,
  activeSection: (typeof window !== 'undefined' && (window as any).__VRIGO_INITIAL_SECTION__) || 'manuscript',
  isLoading: false,
  error: null,
  customNameLists: [],
  deletedBuiltinWheelIds: [],
  lastBatchSnapshotId: null,

  createProject: async (params: CreateProjectParams) => {
    set({ isLoading: true, error: null })
    try {
      const res = await window.vrigoApi.createProject(params)
      if (!res.success || !res.data) {
        set({ isLoading: false, error: res.error || 'Failed to create project.' })
        return false
      }

      const project = res.data
      searchIndex.buildIndex(project)

      set({
        project,
        customNameLists: project.customNameLists || [],
        activeChapterId: project.chapters[0]?.id || null,
        activeSceneId: project.chapters[0] ? project.scenes[project.chapters[0].id]?.[0]?.id || null : null,
        activeEntityId: null,
        activeSection: 'manuscript',
        isLoading: false,
        error: null
      })
      return true
    } catch (err: any) {
      set({ isLoading: false, error: err.message || 'Unexpected error creating project.' })
      return false
    }
  },

  openProject: async (path?: string, targetChapterId?: string, targetSceneId?: string) => {
    set({ isLoading: true, error: null })
    try {
      const res = await window.vrigoApi.openProject(path)
      if (!res.success) {
        set({ isLoading: false, error: res.error || 'Failed to open project.' })
        return false
      }
      if (!res.data) {
        // User cancelled picker
        set({ isLoading: false })
        return false
      }

      const project = res.data
      let selectedChapterId: string | null = null
      let selectedSceneId: string | null = null

      if (targetChapterId && project.chapters.some((c) => c.id === targetChapterId)) {
        selectedChapterId = targetChapterId
        if (targetSceneId && project.scenes[targetChapterId]?.some((s) => s.id === targetSceneId)) {
          selectedSceneId = targetSceneId
        } else {
          selectedSceneId = project.scenes[targetChapterId]?.[0]?.id || null
        }
      } else {
        const firstChapter = project.chapters[0]
        selectedChapterId = firstChapter ? firstChapter.id : null
        selectedSceneId = firstChapter ? project.scenes[firstChapter.id]?.[0]?.id || null : null
      }

      searchIndex.buildIndex(project)

      set({
        project,
        customNameLists: project.customNameLists || [],
        deletedBuiltinWheelIds: [],
        activeChapterId: selectedChapterId,
        activeSceneId: selectedSceneId,
        activeEntityId: null,
        activeSection: 'manuscript',
        isLoading: false,
        error: null
      })

      // Refresh the library card with the book's true size on first open
      try {
        const total = computeTotalWordCount(project)
        const firstChapter = project.chapters.find((c) => c.id === selectedChapterId)
        const firstScene = selectedSceneId
          ? project.scenes[selectedChapterId || '']?.find((s) => s.id === selectedSceneId)
          : null
        window.vrigoApi.updateRecentSession(project.path, {
          lastChapterTitle: firstChapter?.title,
          lastSceneTitle: firstScene?.title,
          lastChapterId: selectedChapterId || undefined,
          lastSceneId: selectedSceneId || undefined,
          lastSceneWords: firstScene ? calculateWordCount(firstScene.body || '') : undefined,
          totalWordCount: total
        }).catch(() => {})
      } catch {
        // ignore - library stats are best-effort
      }

      get().loadCustomNameLists().catch(() => {})
      get().loadDeletedBuiltinItems().catch(() => {})
      return true
    } catch (err: any) {
      set({ isLoading: false, error: err.message || 'Unexpected error opening project.' })
      return false
    }
  },

  closeProject: () => {
    searchIndex.clear()
    set({
      project: null,
      customNameLists: [],
      deletedBuiltinWheelIds: [],
      activeChapterId: null,
      activeSceneId: null,
      activeEntityId: null,
      activeSection: 'manuscript',
      error: null
    })
  },

  createChapter: async (title: string) => {
    const { project } = get()
    if (!project) return false

    try {
      const res = await window.vrigoApi.createChapter(project.path, title)
      if (!res.success || !res.data) {
        set({ error: res.error || 'Failed to create chapter.' })
        return false
      }

      const newChapter = res.data
      const updatedChapters = [...project.chapters, newChapter]
      const updatedScenes = {
        ...project.scenes,
        [newChapter.id]: []
      }

      set({
        project: {
          ...project,
          chapters: updatedChapters,
          scenes: updatedScenes
        },
        activeChapterId: newChapter.id,
        activeSceneId: null,
        activeSection: 'manuscript'
      })
      return true
    } catch (err: any) {
      set({ error: err.message || 'Failed to create chapter.' })
      return false
    }
  },

  updateChapter: async (chapterId: string, title: string) => {
    const { project } = get()
    if (!project) return false

    try {
      const res = await window.vrigoApi.updateChapter(project.path, chapterId, title)
      if (!res.success || !res.data) {
        set({ error: res.error || 'Failed to update chapter.' })
        return false
      }

      const updated = res.data
      const updatedChapters = project.chapters.map((c) => (c.id === chapterId ? updated : c))

      set({
        project: {
          ...project,
          chapters: updatedChapters
        }
      })
      return true
    } catch (err: any) {
      set({ error: err.message || 'Failed to update chapter.' })
      return false
    }
  },

  duplicateChapter: async (chapterId: string) => {
    const { project } = get()
    if (!project) return false

    try {
      const res = await window.vrigoApi.duplicateChapter(project.path, chapterId)
      if (!res.success || !res.data) {
        set({ error: res.error || 'Failed to duplicate chapter.' })
        return false
      }

      const { chapter: duplicatedChapter, scenes: duplicatedScenes } = res.data
      const srcIdx = project.chapters.findIndex((c) => c.id === chapterId)
      const newChapters = [...project.chapters]
      const insertIdx = srcIdx >= 0 ? srcIdx + 1 : newChapters.length
      newChapters.splice(insertIdx, 0, duplicatedChapter)

      set({
        project: {
          ...project,
          chapters: newChapters,
          scenes: {
            ...project.scenes,
            [duplicatedChapter.id]: duplicatedScenes
          }
        },
        activeChapterId: duplicatedChapter.id,
        activeSceneId: duplicatedScenes[0]?.id || null,
        activeSection: 'manuscript'
      })
      return true
    } catch (err: any) {
      set({ error: err.message || 'Failed to duplicate chapter.' })
      return false
    }
  },

  deleteChapter: async (chapterId: string) => {
    const { project, activeChapterId } = get()
    if (!project) return false

    try {
      const res = await window.vrigoApi.deleteChapter(project.path, chapterId)
      if (!res.success || !res.data) {
        set({ error: res.error || 'Failed to delete chapter.' })
        return false
      }

      const remainingChapters = res.data
      const remainingScenes = { ...project.scenes }
      delete remainingScenes[chapterId]

      let nextActiveChapterId = activeChapterId
      let nextActiveSceneId: string | null = null

      if (activeChapterId === chapterId) {
        nextActiveChapterId = remainingChapters[0]?.id || null
        nextActiveSceneId = nextActiveChapterId ? remainingScenes[nextActiveChapterId]?.[0]?.id || null : null
      }

      set({
        project: {
          ...project,
          chapters: remainingChapters,
          scenes: remainingScenes
        },
        activeChapterId: nextActiveChapterId,
        activeSceneId: nextActiveSceneId
      })
      return true
    } catch (err: any) {
      set({ error: err.message || 'Failed to delete chapter.' })
      return false
    }
  },

  createScene: async (
    chapterId: string,
    title: string,
    synopsis = '',
    status: SceneStatus = 'draft'
  ) => {
    const { project } = get()
    if (!project) return false

    try {
      const res = await window.vrigoApi.createScene(
        project.path,
        chapterId,
        title,
        synopsis,
        status
      )
      if (!res.success || !res.data) {
        set({ error: res.error || 'Failed to create scene.' })
        return false
      }

      const newScene = res.data
      const chapterScenes = [...(project.scenes[chapterId] || []), newScene]

      set({
        project: {
          ...project,
          scenes: {
            ...project.scenes,
            [chapterId]: chapterScenes
          }
        },
        activeChapterId: chapterId,
        activeSceneId: newScene.id,
        activeSection: 'manuscript'
      })
      return true
    } catch (err: any) {
      set({ error: err.message || 'Failed to create scene.' })
      return false
    }
  },

  quickCreateScene: async (chapterId: string) => {
    const { project } = get()
    if (!project) return null

    const existingScenes = project.scenes[chapterId] || []
    const prefix = tt("auto.07e18edd")
    const defaultTitle = `${prefix} ${String(existingScenes.length + 1).padStart(2, '0')}`

    try {
      const res = await window.vrigoApi.createScene(
        project.path,
        chapterId,
        defaultTitle,
        '',
        'draft'
      )
      if (!res.success || !res.data) {
        set({ error: res.error || 'Failed to create scene.' })
        return null
      }

      const newScene = res.data
      const chapterScenes = [...existingScenes, newScene]

      set({
        project: {
          ...project,
          scenes: {
            ...project.scenes,
            [chapterId]: chapterScenes
          }
        },
        activeChapterId: chapterId,
        activeSceneId: newScene.id,
        activeSection: 'manuscript'
      })

      return newScene
    } catch (err: any) {
      set({ error: err.message || 'Failed to create scene.' })
      return null
    }
  },

  duplicateScene: async (chapterId: string, sceneId: string) => {
    const { project } = get()
    if (!project) return false

    try {
      const res = await window.vrigoApi.duplicateScene(project.path, chapterId, sceneId)
      if (!res.success || !res.data) {
        set({ error: res.error || 'Failed to duplicate scene.' })
        return false
      }

      const duplicated = res.data
      const scenes = project.scenes[chapterId] || []
      const srcIdx = scenes.findIndex((s) => s.id === sceneId)
      const newScenes = [...scenes]
      const insertIdx = srcIdx >= 0 ? srcIdx + 1 : newScenes.length
      newScenes.splice(insertIdx, 0, duplicated)

      set({
        project: {
          ...project,
          scenes: {
            ...project.scenes,
            [chapterId]: newScenes
          }
        },
        activeChapterId: chapterId,
        activeSceneId: duplicated.id,
        activeSection: 'manuscript'
      })
      return true
    } catch (err: any) {
      set({ error: err.message || 'Failed to duplicate scene.' })
      return false
    }
  },

  deleteScene: async (chapterId: string, sceneId: string) => {
    const { project, activeSceneId } = get()
    if (!project) return false

    try {
      const res = await window.vrigoApi.deleteScene(project.path, chapterId, sceneId)
      if (!res.success || !res.data) {
        set({ error: res.error || 'Failed to delete scene.' })
        return false
      }

      const remainingScenes = res.data
      let nextActiveSceneId = activeSceneId
      let nextActiveChapterId = get().activeChapterId

      if (activeSceneId === sceneId) {
        const oldScenes = project.scenes[chapterId] || []
        const oldIdx = oldScenes.findIndex((s) => s.id === sceneId)
        if (remainingScenes.length > 0) {
          const newIdx = Math.min(oldIdx, remainingScenes.length - 1)
          nextActiveSceneId = remainingScenes[newIdx].id
        } else {
          let fallbackChapId: string | null = null
          let fallbackSceneId: string | null = null
          const sortedChapters = [...project.chapters].sort((a, b) => a.order - b.order)
          const currentChapIdx = sortedChapters.findIndex((c) => c.id === chapterId)
          for (let i = currentChapIdx + 1; i < sortedChapters.length; i++) {
            const ch = sortedChapters[i]
            const scs = project.scenes[ch.id] || []
            if (scs.length > 0) {
              fallbackChapId = ch.id
              fallbackSceneId = scs[0].id
              break
            }
          }
          if (!fallbackChapId) {
            for (let i = currentChapIdx - 1; i >= 0; i--) {
              const ch = sortedChapters[i]
              const scs = project.scenes[ch.id] || []
              if (scs.length > 0) {
                fallbackChapId = ch.id
                fallbackSceneId = scs[0].id
                break
              }
            }
          }
          if (fallbackChapId && fallbackSceneId) {
            nextActiveChapterId = fallbackChapId
            nextActiveSceneId = fallbackSceneId
          } else {
            nextActiveSceneId = null
          }
        }
      }

      set({
        project: {
          ...project,
          scenes: {
            ...project.scenes,
            [chapterId]: remainingScenes
          }
        },
        activeChapterId: nextActiveChapterId,
        activeSceneId: nextActiveSceneId
      })
      return true
    } catch (err: any) {
      set({ error: err.message || 'Failed to delete scene.' })
      return false
    }
  },

  updateScene: async (scene: Scene) => {
    const { project } = get()
    if (!project) return false

    // Optimistic update
    const chapterScenes = (project.scenes[scene.chapterId] || []).map((s) =>
      s.id === scene.id ? scene : s
    )

    set({
      project: {
        ...project,
        scenes: {
          ...project.scenes,
          [scene.chapterId]: chapterScenes
        }
      }
    })

    try {
      const res = await window.vrigoApi.updateScene(project.path, scene)
      if (!res.success || !res.data) {
        set({ error: res.error || 'Failed to persist scene changes.' })
        return false
      }

      // Update session details for "Continue Writing" (debounced to avoid continuous disk I/O while writing)
      const ch = project.chapters.find((c) => c.id === scene.chapterId)
      const sceneWords = getCachedSceneWordCount(scene.id, scene.body)
      debouncedUpdateRecentSession(project.path, {
        lastChapterTitle: ch?.title || 'Chapter',
        lastSceneTitle: scene.title || 'Scene',
        lastChapterId: scene.chapterId,
        lastSceneId: scene.id,
        lastSceneWords: sceneWords,
        totalWordCount: computeTotalWordCount(project)
      }, false)

      return true
    } catch (err: any) {
      set({ error: err.message || 'Failed to persist scene changes.' })
      return false
    }
  },

  reorderChapters: async (chapterIds: string[]) => {
    const { project } = get()
    if (!project) return false

    const chapterMap = new Map(project.chapters.map((c) => [c.id, c]))
    const newChapters = chapterIds
      .map((id, index) => {
        const c = chapterMap.get(id)
        return c ? { ...c, order: index } : null
      })
      .filter((c): c is Chapter => c !== null)

    set({
      project: {
        ...project,
        chapters: newChapters
      }
    })

    try {
      const res = await window.vrigoApi.reorderChapters(project.path, chapterIds)
      if (!res.success) {
        set({ error: res.error || 'Failed to reorder chapters.' })
        return false
      }
      return true
    } catch (err: any) {
      set({ error: err.message || 'Failed to reorder chapters.' })
      return false
    }
  },

  reorderScenes: async (chapterId: string, sceneIds: string[]) => {
    const { project } = get()
    if (!project) return false

    const scenes = project.scenes[chapterId] || []
    const sceneMap = new Map(scenes.map((s) => [s.id, s]))
    const newScenes = sceneIds
      .map((id, index) => {
        const s = sceneMap.get(id)
        return s ? { ...s, order: index } : null
      })
      .filter((s): s is Scene => s !== null)

    set({
      project: {
        ...project,
        scenes: {
          ...project.scenes,
          [chapterId]: newScenes
        }
      }
    })

    try {
      const res = await window.vrigoApi.reorderScenes(project.path, chapterId, sceneIds)
      if (!res.success) {
        set({ error: res.error || 'Failed to reorder scenes.' })
        return false
      }
      return true
    } catch (err: any) {
      set({ error: err.message || 'Failed to reorder scenes.' })
      return false
    }
  },

  moveSceneToChapter: async (
    sourceChapterId: string,
    targetChapterId: string,
    sceneId: string,
    targetIndex?: number
  ) => {
    const { project } = get()
    if (!project) return false

    try {
      const res = await window.vrigoApi.moveScene(
        project.path,
        sourceChapterId,
        targetChapterId,
        sceneId,
        targetIndex
      )
      if (!res.success || !res.data) {
        set({ error: res.error || 'Failed to move scene.' })
        return false
      }

      const { sourceScenes, targetScenes } = res.data

      const updatedScenesRecord = {
        ...project.scenes,
        [sourceChapterId]: sourceScenes,
        [targetChapterId]: targetScenes
      }

      const updatedProject = {
        ...project,
        scenes: updatedScenesRecord
      }

      searchIndex.buildIndex(updatedProject)

      set({
        project: updatedProject,
        activeChapterId: targetChapterId,
        activeSceneId: sceneId
      })
      return true
    } catch (err: any) {
      set({ error: err.message || 'Failed to move scene.' })
      return false
    }
  },

  selectChapter: (chapterId: string) => {
    withSectionChange(get().activeSection, 'manuscript', () =>
      set({
        activeChapterId: chapterId,
        activeSceneId: null,
        activeSection: 'manuscript'
      })
    )
  },

  selectScene: (chapterId: string, sceneId: string) => {
    const { project } = get()
    withSectionChange(get().activeSection, 'manuscript', () =>
      set({
        activeChapterId: chapterId,
        activeSceneId: sceneId,
        activeSection: 'manuscript'
      })
    )

    if (project) {
      const ch = project.chapters.find((c) => c.id === chapterId)
      const sc = project.scenes[chapterId]?.find((s) => s.id === sceneId)
      if (sc) {
        debouncedUpdateRecentSession(project.path, {
          lastChapterTitle: ch?.title || 'Chapter',
          lastSceneTitle: sc.title || 'Scene',
          lastChapterId: chapterId,
          lastSceneId: sceneId,
          lastSceneWords: getCachedSceneWordCount(sc.id, sc.body),
          totalWordCount: computeTotalWordCount(project)
        }, true)
      }
    }
  },

  goToNextScene: () => {
    const { project, activeChapterId, activeSceneId, selectScene } = get()
    if (!project || !activeChapterId) return

    const currentChapterScenes = project.scenes[activeChapterId] || []
    const currentSceneIdx = currentChapterScenes.findIndex((s) => s.id === activeSceneId)

    // Next scene in same chapter
    if (currentSceneIdx >= 0 && currentSceneIdx < currentChapterScenes.length - 1) {
      selectScene(activeChapterId, currentChapterScenes[currentSceneIdx + 1].id)
      return
    }

    // Move to next chapter's first scene
    const currentChapterIdx = project.chapters.findIndex((c) => c.id === activeChapterId)
    if (currentChapterIdx >= 0 && currentChapterIdx < project.chapters.length - 1) {
      for (let i = currentChapterIdx + 1; i < project.chapters.length; i++) {
        const nextChapter = project.chapters[i]
        const nextScenes = project.scenes[nextChapter.id] || []
        if (nextScenes.length > 0) {
          selectScene(nextChapter.id, nextScenes[0].id)
          return
        }
      }
    }
  },

  goToPreviousScene: () => {
    const { project, activeChapterId, activeSceneId, selectScene } = get()
    if (!project || !activeChapterId) return

    const currentChapterScenes = project.scenes[activeChapterId] || []
    const currentSceneIdx = currentChapterScenes.findIndex((s) => s.id === activeSceneId)

    // Previous scene in same chapter
    if (currentSceneIdx > 0) {
      selectScene(activeChapterId, currentChapterScenes[currentSceneIdx - 1].id)
      return
    }

    // Move to previous chapter's last scene
    const currentChapterIdx = project.chapters.findIndex((c) => c.id === activeChapterId)
    if (currentChapterIdx > 0) {
      for (let i = currentChapterIdx - 1; i >= 0; i--) {
        const prevChapter = project.chapters[i]
        const prevScenes = project.scenes[prevChapter.id] || []
        if (prevScenes.length > 0) {
          selectScene(prevChapter.id, prevScenes[prevScenes.length - 1].id)
          return
        }
      }
    }
  },

  setActiveSection: (section: NavigationSection) => {
    const from = get().activeSection
    if (from === section) return
    if (sectionTransition) sectionTransition(from, section, () => set({ activeSection: section }))
    else set({ activeSection: section })
  },

  setActiveEntityId: (entityId: string | null) => {
    set({ activeEntityId: entityId })
  },

  navigateToEntity: (
    section: NavigationSection,
    chapterId?: string,
    sceneId?: string,
    entityId?: string
  ) => {
    const { selectScene, selectChapter } = get()
    if (section === 'manuscript') {
      if (chapterId && sceneId) {
        selectScene(chapterId, sceneId)
      } else if (chapterId) {
        selectChapter(chapterId)
      }
    } else {
      withSectionChange(get().activeSection, section, () =>
        set({
          activeSection: section,
          activeEntityId: entityId || null
        })
      )
    }
  },

  clearError: () => set({ error: null }),
  setError: (error: string | null) => set({ error }),

  // ==================== STORY BIBLE ACTIONS ====================

  saveCharacter: async (character: Character) => {
    const { project } = get()
    if (!project) return null

    // Optimistic in-memory update for instant responsiveness
    const initialChars = project.characters || []
    const charIdx = initialChars.findIndex((c) => c.id === character.id)
    const optimisticChars = charIdx >= 0
      ? initialChars.map((c) => (c.id === character.id ? character : c))
      : [...initialChars, character]
    set({ project: { ...project, characters: optimisticChars } })

    try {
      const res = await window.vrigoApi.saveCharacter(project.path, character)
      if (!res.success || !res.data) {
        set({ error: res.error || 'Failed to save character.' })
        return null
      }

      const saved = res.data
      const characters = project.characters || []
      const idx = characters.findIndex((c) => c.id === saved.id)
      const newCharacters = idx >= 0
        ? characters.map((c) => (c.id === saved.id ? saved : c))
        : [...characters, saved]

      set({
        project: {
          ...project,
          characters: newCharacters
        }
      })
      return saved
    } catch (err: any) {
      set({ error: err.message || 'Failed to save character.' })
      return null
    }
  },

  deleteCharacter: async (characterId: string) => {
    const { project } = get()
    if (!project) return { success: false, unlinkedSceneCount: 0 }

    try {
      const res = await window.vrigoApi.deleteCharacter(project.path, characterId)
      if (!res.success) {
        set({ error: res.error || 'Failed to delete character.' })
        return { success: false, unlinkedSceneCount: 0 }
      }

      // Remove character from project.characters
      const newCharacters = (project.characters || []).filter((c) => c.id !== characterId)
      // Remove any relationships referencing this character
      const newRelationships = (project.characterRelationships || []).filter(
        (r) => r.sourceCharacterId !== characterId && r.targetCharacterId !== characterId
      )
      // Remove characterId from all scenes
      const newScenes: Record<string, Scene[]> = {}
      for (const [chId, scList] of Object.entries(project.scenes)) {
        newScenes[chId] = scList.map((sc) => {
          if (sc.characterIds && sc.characterIds.includes(characterId)) {
            return {
              ...sc,
              characterIds: sc.characterIds.filter((id) => id !== characterId)
            }
          }
          return sc
        })
      }

      set({
        project: {
          ...project,
          characters: newCharacters,
          characterRelationships: newRelationships,
          scenes: newScenes
        }
      })
      return { success: true, unlinkedSceneCount: res.data?.unlinkedSceneCount || 0 }
    } catch (err: any) {
      set({ error: err.message || 'Failed to delete character.' })
      return { success: false, unlinkedSceneCount: 0 }
    }
  },

  duplicateCharacter: async (characterId: string) => {
    const { project } = get()
    if (!project) return null

    try {
      const res = await window.vrigoApi.duplicateCharacter(project.path, characterId)
      if (!res.success || !res.data) {
        set({ error: res.error || 'Failed to duplicate character.' })
        return null
      }

      const duplicated = res.data
      set({
        project: {
          ...project,
          characters: [...(project.characters || []), duplicated]
        }
      })
      return duplicated
    } catch (err: any) {
      set({ error: err.message || 'Failed to duplicate character.' })
      return null
    }
  },

  saveRelationship: async (relationship: CharacterRelationship) => {
    const { project } = get()
    if (!project) return null

    try {
      const res = await window.vrigoApi.saveRelationship(project.path, relationship)
      if (!res.success || !res.data) {
        set({ error: res.error || 'Failed to save relationship.' })
        return null
      }

      const saved = res.data
      const rels = project.characterRelationships || []
      const idx = rels.findIndex((r) => r.id === saved.id)
      const newRels = idx >= 0
        ? rels.map((r) => (r.id === saved.id ? saved : r))
        : [...rels, saved]

      set({
        project: {
          ...project,
          characterRelationships: newRels
        }
      })
      return saved
    } catch (err: any) {
      set({ error: err.message || 'Failed to save relationship.' })
      return null
    }
  },

  deleteRelationship: async (relationshipId: string) => {
    const { project } = get()
    if (!project) return false

    try {
      const res = await window.vrigoApi.deleteRelationship(project.path, relationshipId)
      if (!res.success) {
        set({ error: res.error || 'Failed to delete relationship.' })
        return false
      }

      set({
        project: {
          ...project,
          characterRelationships: (project.characterRelationships || []).filter((r) => r.id !== relationshipId)
        }
      })
      return true
    } catch (err: any) {
      set({ error: err.message || 'Failed to delete relationship.' })
      return false
    }
  },

  saveLocation: async (location: Location) => {
    const { project } = get()
    if (!project) return null

    // Optimistic in-memory update for instant responsiveness
    const initialLocs = project.locations || []
    const locIdx = initialLocs.findIndex((l) => l.id === location.id)
    const optimisticLocs = locIdx >= 0
      ? initialLocs.map((l) => (l.id === location.id ? location : l))
      : [...initialLocs, location]
    set({ project: { ...project, locations: optimisticLocs } })

    try {
      const res = await window.vrigoApi.saveLocation(project.path, location)
      if (!res.success || !res.data) {
        set({ error: res.error || 'Failed to save location.' })
        return null
      }

      const saved = res.data
      const locations = project.locations || []
      const idx = locations.findIndex((l) => l.id === saved.id)
      const newLocations = idx >= 0
        ? locations.map((l) => (l.id === saved.id ? saved : l))
        : [...locations, saved]

      set({
        project: {
          ...project,
          locations: newLocations
        }
      })
      return saved
    } catch (err: any) {
      set({ error: err.message || 'Failed to save location.' })
      return null
    }
  },

  deleteLocation: async (locationId: string) => {
    const { project } = get()
    if (!project) return { success: false, unlinkedSceneCount: 0 }

    try {
      const res = await window.vrigoApi.deleteLocation(project.path, locationId)
      if (!res.success) {
        set({ error: res.error || 'Failed to delete location.' })
        return { success: false, unlinkedSceneCount: 0 }
      }

      const newLocations = (project.locations || []).filter((l) => l.id !== locationId)
      const newScenes: Record<string, Scene[]> = {}
      for (const [chId, scList] of Object.entries(project.scenes)) {
        newScenes[chId] = scList.map((sc) => {
          if (sc.locationIds && sc.locationIds.includes(locationId)) {
            return {
              ...sc,
              locationIds: sc.locationIds.filter((id) => id !== locationId)
            }
          }
          return sc
        })
      }

      set({
        project: {
          ...project,
          locations: newLocations,
          scenes: newScenes
        }
      })
      return { success: true, unlinkedSceneCount: res.data?.unlinkedSceneCount || 0 }
    } catch (err: any) {
      set({ error: err.message || 'Failed to delete location.' })
      return { success: false, unlinkedSceneCount: 0 }
    }
  },

  duplicateLocation: async (locationId: string) => {
    const { project } = get()
    if (!project) return null

    try {
      const res = await window.vrigoApi.duplicateLocation(project.path, locationId)
      if (!res.success || !res.data) {
        set({ error: res.error || 'Failed to duplicate location.' })
        return null
      }

      const duplicated = res.data
      set({
        project: {
          ...project,
          locations: [...(project.locations || []), duplicated]
        }
      })
      return duplicated
    } catch (err: any) {
      set({ error: err.message || 'Failed to duplicate location.' })
      return null
    }
  },

  saveIdea: async (idea: Idea) => {
    const { project } = get()
    if (!project) return null

    try {
      const res = await window.vrigoApi.saveIdea(project.path, idea)
      if (!res.success || !res.data) {
        set({ error: res.error || 'Failed to save idea.' })
        return null
      }

      const saved = res.data
      const ideas = project.ideas || []
      const idx = ideas.findIndex((i) => i.id === saved.id)
      const newIdeas = idx >= 0
        ? ideas.map((i) => (i.id === saved.id ? saved : i))
        : [...ideas, saved]

      set({
        project: {
          ...project,
          ideas: newIdeas
        }
      })
      return saved
    } catch (err: any) {
      set({ error: err.message || 'Failed to save idea.' })
      return null
    }
  },

  deleteIdea: async (ideaId: string) => {
    const { project } = get()
    if (!project) return false

    try {
      const res = await window.vrigoApi.deleteIdea(project.path, ideaId)
      if (!res.success) {
        set({ error: res.error || 'Failed to delete idea.' })
        return false
      }

      set({
        project: {
          ...project,
          ideas: (project.ideas || []).filter((i) => i.id !== ideaId)
        }
      })
      return true
    } catch (err: any) {
      set({ error: err.message || 'Failed to delete idea.' })
      return false
    }
  },

  saveNote: async (note: Note) => {
    const { project } = get()
    if (!project) return null

    try {
      const res = await window.vrigoApi.saveNote(project.path, note)
      if (!res.success || !res.data) {
        set({ error: res.error || 'Failed to save note.' })
        return null
      }

      const saved = res.data
      const notes = project.notes || []
      const idx = notes.findIndex((n) => n.id === saved.id)
      const newNotes = idx >= 0
        ? notes.map((n) => (n.id === saved.id ? saved : n))
        : [...notes, saved]

      set({
        project: {
          ...project,
          notes: newNotes
        }
      })
      return saved
    } catch (err: any) {
      set({ error: err.message || 'Failed to save note.' })
      return null
    }
  },

  deleteNote: async (noteId: string) => {
    const { project } = get()
    if (!project) return false

    try {
      const res = await window.vrigoApi.deleteNote(project.path, noteId)
      if (!res.success) {
        set({ error: res.error || 'Failed to delete note.' })
        return false
      }

      set({
        project: {
          ...project,
          notes: (project.notes || []).filter((n) => n.id !== noteId)
        }
      })
      return true
    } catch (err: any) {
      set({ error: err.message || 'Failed to delete note.' })
      return false
    }
  },

  saveWorldEntity: async (entity: WorldEntity) => {
    const { project } = get()
    if (!project) return null

    try {
      const res = await window.vrigoApi.saveWorldEntity(project.path, entity)
      if (!res.success || !res.data) {
        set({ error: res.error || 'Failed to save world entity.' })
        return null
      }

      const saved = res.data
      const entities = project.worldEntities || []
      const idx = entities.findIndex((e) => e.id === saved.id)
      const newEntities = idx >= 0
        ? entities.map((e) => (e.id === saved.id ? saved : e))
        : [...entities, saved]

      set({
        project: {
          ...project,
          worldEntities: newEntities
        }
      })
      return saved
    } catch (err: any) {
      set({ error: err.message || 'Failed to save world entity.' })
      return null
    }
  },

  deleteWorldEntity: async (entityId: string) => {
    const { project } = get()
    if (!project) return false

    try {
      const res = await window.vrigoApi.deleteWorldEntity(project.path, entityId)
      if (!res.success) {
        set({ error: res.error || 'Failed to delete world entity.' })
        return false
      }

      set({
        project: {
          ...project,
          worldEntities: (project.worldEntities || []).filter((e) => e.id !== entityId)
        }
      })
      return true
    } catch (err: any) {
      set({ error: err.message || 'Failed to delete world entity.' })
      return false
    }
  },

  duplicateWorldEntity: async (entityId: string) => {
    const { project } = get()
    if (!project) return null

    try {
      const res = await window.vrigoApi.duplicateWorldEntity(project.path, entityId)
      if (!res.success || !res.data) {
        set({ error: res.error || 'Failed to duplicate world entity.' })
        return null
      }

      const duplicated = res.data
      set({
        project: {
          ...project,
          worldEntities: [...(project.worldEntities || []), duplicated]
        }
      })
      return duplicated
    } catch (err: any) {
      set({ error: err.message || 'Failed to duplicate world entity.' })
      return null
    }
  },

  // Scene Association Helpers
  addCharacterToScene: async (chapterId: string, sceneId: string, characterId: string) => {
    const { project, updateScene } = get()
    if (!project) return false

    const scenes = project.scenes[chapterId] || []
    const scene = scenes.find((s) => s.id === sceneId)
    if (!scene) return false

    const currentIds = scene.characterIds || []
    if (currentIds.includes(characterId)) return true

    const updatedScene: Scene = {
      ...scene,
      characterIds: [...currentIds, characterId]
    }

    return await updateScene(updatedScene)
  },

  removeCharacterFromScene: async (chapterId: string, sceneId: string, characterId: string) => {
    const { project, updateScene } = get()
    if (!project) return false

    const scenes = project.scenes[chapterId] || []
    const scene = scenes.find((s) => s.id === sceneId)
    if (!scene) return false

    const currentIds = scene.characterIds || []
    if (!currentIds.includes(characterId)) return true

    const updatedScene: Scene = {
      ...scene,
      characterIds: currentIds.filter((id) => id !== characterId)
    }

    return await updateScene(updatedScene)
  },

  addLocationToScene: async (chapterId: string, sceneId: string, locationId: string) => {
    const { project, updateScene } = get()
    if (!project) return false

    const scenes = project.scenes[chapterId] || []
    const scene = scenes.find((s) => s.id === sceneId)
    if (!scene) return false

    const currentIds = scene.locationIds || []
    if (currentIds.includes(locationId)) return true

    const updatedScene: Scene = {
      ...scene,
      locationIds: [...currentIds, locationId]
    }

    return await updateScene(updatedScene)
  },

  removeLocationFromScene: async (chapterId: string, sceneId: string, locationId: string) => {
    const { project, updateScene } = get()
    if (!project) return false

    const scenes = project.scenes[chapterId] || []
    const scene = scenes.find((s) => s.id === sceneId)
    if (!scene) return false

    const currentIds = scene.locationIds || []
    if (!currentIds.includes(locationId)) return true

    const updatedScene: Scene = {
      ...scene,
      locationIds: currentIds.filter((id) => id !== locationId)
    }

    return await updateScene(updatedScene)
  },

  // Derived Info Selectors
  getCharacterAppearances: (characterId: string) => {
    const { project } = get()
    if (!project) return []

    const appearances: { chapter: Chapter; scene: Scene }[] = []
    for (const chapter of project.chapters) {
      const scenes = project.scenes[chapter.id] || []
      for (const scene of scenes) {
        if (scene.characterIds && scene.characterIds.includes(characterId)) {
          appearances.push({ chapter, scene })
        }
      }
    }
    return appearances
  },

  getLocationAppearances: (locationId: string) => {
    const { project } = get()
    if (!project) return []

    const appearances: { chapter: Chapter; scene: Scene }[] = []
    for (const chapter of project.chapters) {
      const scenes = project.scenes[chapter.id] || []
      for (const scene of scenes) {
        if (scene.locationIds && scene.locationIds.includes(locationId)) {
          appearances.push({ chapter, scene })
        }
      }
    }
    return appearances
  },

  // ==================== TIMELINE ACTIONS ====================

  saveTimelineEvent: async (event: TimelineEvent) => {
    const { project } = get()
    if (!project) return null

    try {
      const res = await window.vrigoApi.saveTimelineEvent(project.path, event)
      if (!res.success || !res.data) {
        set({ error: res.error || 'Failed to save timeline event.' })
        return null
      }

      const saved = res.data
      const existingIdx = (project.timelineEvents || []).findIndex((e) => e.id === saved.id)
      let updatedEvents: TimelineEvent[]
      if (existingIdx >= 0) {
        updatedEvents = [...(project.timelineEvents || [])]
        updatedEvents[existingIdx] = saved
      } else {
        updatedEvents = [...(project.timelineEvents || []), saved]
      }

      const updatedProject = {
        ...project,
        timelineEvents: updatedEvents
      }

      searchIndex.buildIndex(updatedProject)
      set({ project: updatedProject })
      return saved
    } catch (err: any) {
      set({ error: err.message || 'Failed to save timeline event.' })
      return null
    }
  },

  deleteTimelineEvent: async (eventId: string) => {
    const { project } = get()
    if (!project) return { success: false, relationshipCount: 0 }

    try {
      const res = await window.vrigoApi.deleteTimelineEvent(project.path, eventId)
      if (!res.success) {
        set({ error: res.error || 'Failed to delete timeline event.' })
        return { success: false, relationshipCount: 0 }
      }

      const updatedProject = {
        ...project,
        timelineEvents: (project.timelineEvents || []).filter((e) => e.id !== eventId)
      }

      searchIndex.buildIndex(updatedProject)
      set({ project: updatedProject })
      return { success: true, relationshipCount: res.data?.relationshipCount || 0 }
    } catch (err: any) {
      set({ error: err.message || 'Failed to delete timeline event.' })
      return { success: false, relationshipCount: 0 }
    }
  },

  duplicateTimelineEvent: async (eventId: string) => {
    const { project } = get()
    if (!project) return null

    try {
      const res = await window.vrigoApi.duplicateTimelineEvent(project.path, eventId)
      if (!res.success || !res.data) {
        set({ error: res.error || 'Failed to duplicate timeline event.' })
        return null
      }

      const duplicated = res.data
      const updatedProject = {
        ...project,
        timelineEvents: [...(project.timelineEvents || []), duplicated]
      }

      searchIndex.buildIndex(updatedProject)
      set({ project: updatedProject })
      return duplicated
    } catch (err: any) {
      set({ error: err.message || 'Failed to duplicate timeline event.' })
      return null
    }
  },

  reorderTimelineEvents: async (eventIds: string[]) => {
    const { project } = get()
    if (!project) return false

    try {
      const res = await window.vrigoApi.reorderTimelineEvents(project.path, eventIds)
      if (!res.success || !res.data) {
        set({ error: res.error || 'Failed to reorder timeline events.' })
        return false
      }

      set({
        project: {
          ...project,
          timelineEvents: res.data
        }
      })
      return true
    } catch (err: any) {
      set({ error: err.message || 'Failed to reorder timeline events.' })
      return false
    }
  },

  getEventsForCharacter: (characterId: string) => {
    const { project } = get()
    if (!project || !project.timelineEvents) return []
    return project.timelineEvents.filter(
      (e) => Array.isArray(e.characterIds) && e.characterIds.includes(characterId)
    )
  },

  getEventsForLocation: (locationId: string) => {
    const { project } = get()
    if (!project || !project.timelineEvents) return []
    return project.timelineEvents.filter(
      (e) => Array.isArray(e.locationIds) && e.locationIds.includes(locationId)
    )
  },

  getEventsForScene: (sceneId: string) => {
    const { project } = get()
    if (!project || !project.timelineEvents) return []
    return project.timelineEvents.filter(
      (e) => Array.isArray(e.sceneIds) && e.sceneIds.includes(sceneId)
    )
  },

  // ==================== SNAPSHOT ACTIONS ====================

  createSnapshot: async (label?: string, trigger: SnapshotTrigger = 'manual') => {
    const { project } = get()
    if (!project) return null

    try {
      const res = await window.vrigoApi.createSnapshot(project.path, label || '', trigger)
      if (!res.success || !res.data) {
        set({ error: res.error || 'Failed to create snapshot.' })
        return null
      }

      const newSnap = res.data
      const indexItem: SnapshotIndexItem = {
        id: newSnap.id,
        projectId: newSnap.projectId,
        label: newSnap.label,
        trigger: newSnap.trigger,
        createdAt: newSnap.createdAt,
        wordCount: newSnap.wordCount,
        chapterCount: newSnap.chapterCount,
        sceneCount: newSnap.sceneCount
      }

      const existing = project.snapshots || []
      set({
        project: {
          ...project,
          snapshots: [indexItem, ...existing]
        }
      })
      return newSnap
    } catch (err: any) {
      set({ error: err.message || 'Failed to create snapshot.' })
      return null
    }
  },

  listSnapshots: async () => {
    const { project } = get()
    if (!project) return []

    try {
      const res = await window.vrigoApi.listSnapshots(project.path)
      if (res.success && res.data) {
        set({
          project: {
            ...project,
            snapshots: res.data
          }
        })
        return res.data
      }
      return []
    } catch {
      return []
    }
  },

  getSnapshot: async (snapshotId: string) => {
    const { project } = get()
    if (!project) return null

    try {
      const res = await window.vrigoApi.getSnapshot(project.path, snapshotId)
      if (res.success && res.data) {
        return res.data
      }
      set({ error: res.error || 'Failed to load snapshot details.' })
      return null
    } catch (err: any) {
      set({ error: err.message || 'Failed to load snapshot details.' })
      return null
    }
  },

  restoreSnapshot: async (snapshotId: string) => {
    const { project } = get()
    if (!project) return false

    set({ isLoading: true, error: null })
    try {
      const res = await window.vrigoApi.restoreSnapshot(project.path, snapshotId)
      if (!res.success || !res.data) {
        set({ isLoading: false, error: res.error || 'Failed to restore snapshot.' })
        return false
      }

      const updatedProject = res.data
      searchIndex.buildIndex(updatedProject)

      const firstChap = updatedProject.chapters[0]
      const firstScene = firstChap ? updatedProject.scenes[firstChap.id]?.[0] : null

      set({
        project: updatedProject,
        activeChapterId: firstChap ? firstChap.id : null,
        activeSceneId: firstScene ? firstScene.id : null,
        activeSection: 'manuscript',
        isLoading: false
      })
      return true
    } catch (err: any) {
      set({ isLoading: false, error: err.message || 'Failed to restore snapshot.' })
      return false
    }
  },

  deleteSnapshot: async (snapshotId: string) => {
    const { project } = get()
    if (!project) return false

    try {
      const res = await window.vrigoApi.deleteSnapshot(project.path, snapshotId)
      if (!res.success || !res.data) {
        set({ error: res.error || 'Failed to delete snapshot.' })
        return false
      }

      set({
        project: {
          ...project,
          snapshots: res.data
        }
      })
      return true
    } catch (err: any) {
      set({ error: err.message || 'Failed to delete snapshot.' })
      return false
    }
  },

  // ==================== BATCH REPLACE & CLEANING ACTIONS ====================

  batchReplaceInManuscript: async ({
    findText,
    replaceText,
    scope,
    chapterId,
    sceneId,
    wholeWord = true,
    matchSuffixes: _matchSuffixes = true,
    caseSensitive = false
  }) => {
    const { project, createSnapshot, activeSceneId } = get()
    if (!project || !findText.trim()) return null

    // When replacing, we strictly match the exact standalone term (without attaching suffixes)
    // to prevent corrupting suffixes like Ahmet'in -> Şahika'in.
    const regex = wholeWord
      ? buildExactStandaloneRegex(findText, { caseSensitive })
      : buildTurkishSearchRegex(findText, { wholeWord: false, caseSensitive })
    if (!regex) return null

    // 1. Take safety snapshot first
    const snapshotLabel = `Toplu Değiştirme: "${findText}" -> "${replaceText}"`
    const snapshot = await createSnapshot(snapshotLabel, 'auto_structure')
    const snapshotId = snapshot?.id
    if (snapshotId) {
      set({ lastBatchSnapshotId: snapshotId })
    }

    let totalReplacements = 0
    let affectedScenes = 0

    // Clone project scenes structure
    const updatedScenesMap: Record<string, Scene[]> = { ...project.scenes }
    const touchedScenes: Scene[] = []

    for (const chap of project.chapters) {
      if (scope === 'chapter' && chap.id !== chapterId) continue

      const chapScenes = project.scenes[chap.id] || []
      const newChapScenes: Scene[] = []

      for (const scn of chapScenes) {
        if (scope === 'scene' && scn.id !== sceneId) {
          newChapScenes.push(scn)
          continue
        }

        // Get TipTap AST or migrate plain body
        const astDoc = scn.content || migratePlainTextToDoc(scn.body || '')
        const { newDoc, count: astCount } = replaceInAST(astDoc, regex, replaceText)
        const { newText: newBody, count: bodyCount } = replaceInString(
          scn.body || '',
          regex,
          replaceText
        )

        const matchCount = Math.max(astCount, bodyCount)
        if (matchCount > 0) {
          totalReplacements += matchCount
          affectedScenes++

          const updatedScn: Scene = {
            ...scn,
            content: newDoc,
            body: newBody || extractPlainTextFromDoc(newDoc),
            updatedAt: new Date().toISOString()
          }
          newChapScenes.push(updatedScn)
          touchedScenes.push(updatedScn)
        } else {
          newChapScenes.push(scn)
        }
      }

      updatedScenesMap[chap.id] = newChapScenes
    }

    if (affectedScenes === 0) {
      return { totalReplacements: 0, affectedScenes: 0, snapshotId }
    }

    // Persist changes to disk and store
    const updatedProject: ProjectData = {
      ...project,
      scenes: updatedScenesMap
    }

    set({ project: updatedProject })
    searchIndex.buildIndex(updatedProject)

    // Save modified scenes via API
    for (const scn of touchedScenes) {
      try {
        if (typeof window !== 'undefined' && window.vrigoApi) {
          await window.vrigoApi.updateScene(project.path, scn)
        }
      } catch (err) {
        console.error('Failed to persist scene batch replace:', scn.id, err)
      }
    }

    // If currently active editor scene was touched, update live editor
    if (activeSceneId && touchedScenes.some((s) => s.id === activeSceneId)) {
      const activeScn = touchedScenes.find((s) => s.id === activeSceneId)
      if (activeScn && typeof window !== 'undefined' && (window as any).__activeNovelEditor && !(window as any).__activeNovelEditor.isDestroyed) {
        (window as any).__activeNovelEditor.commands.setContent(activeScn.content, { emitUpdate: false })
      }
    }

    return { totalReplacements, affectedScenes, snapshotId }
  },

  batchCleanManuscript: async ({ cleanType, scope, chapterId, sceneId }) => {
    const { project, createSnapshot, activeSceneId } = get()
    if (!project) return null

    // 1. Take safety snapshot
    const label =
      cleanType === 'extra_blank_lines'
        ? 'Temizleme: Ekstra Boş Satırlar'
        : 'Temizleme: Fazla Boşluklar'
    const snapshot = await createSnapshot(label, 'auto_structure')
    const snapshotId = snapshot?.id
    if (snapshotId) {
      set({ lastBatchSnapshotId: snapshotId })
    }

    let cleanedCount = 0
    let affectedScenes = 0

    const updatedScenesMap: Record<string, Scene[]> = { ...project.scenes }
    const touchedScenes: Scene[] = []

    for (const chap of project.chapters) {
      if (scope === 'chapter' && chap.id !== chapterId) continue

      const chapScenes = project.scenes[chap.id] || []
      const newChapScenes: Scene[] = []

      for (const scn of chapScenes) {
        if (scope === 'scene' && scn.id !== sceneId) {
          newChapScenes.push(scn)
          continue
        }

        const astDoc = scn.content || migratePlainTextToDoc(scn.body || '')
        let sceneCleaned = 0
        let newDoc = astDoc
        let newBody = scn.body || ''

        if (cleanType === 'extra_blank_lines') {
          const resAST = cleanExtraBlankLinesInAST(astDoc)
          const resText = cleanExtraBlankLinesInText(scn.body || '')
          sceneCleaned = Math.max(resAST.removedCount, resText.count)
          newDoc = resAST.newDoc
          newBody = resText.newText
        } else {
          const resAST = cleanExcessiveSpacesInAST(astDoc)
          const resText = cleanExcessiveSpacesInText(scn.body || '')
          sceneCleaned = Math.max(resAST.cleanedCount, resText.count)
          newDoc = resAST.newDoc
          newBody = resText.newText
        }

        if (sceneCleaned > 0) {
          cleanedCount += sceneCleaned
          affectedScenes++
          const updatedScn: Scene = {
            ...scn,
            content: newDoc,
            body: newBody || extractPlainTextFromDoc(newDoc),
            updatedAt: new Date().toISOString()
          }
          newChapScenes.push(updatedScn)
          touchedScenes.push(updatedScn)
        } else {
          newChapScenes.push(scn)
        }
      }

      updatedScenesMap[chap.id] = newChapScenes
    }

    if (affectedScenes === 0) {
      return { cleanedCount: 0, affectedScenes: 0, snapshotId }
    }

    const updatedProject: ProjectData = {
      ...project,
      scenes: updatedScenesMap
    }

    set({ project: updatedProject })
    searchIndex.buildIndex(updatedProject)

    for (const scn of touchedScenes) {
      try {
        if (typeof window !== 'undefined' && window.vrigoApi) {
          await window.vrigoApi.updateScene(project.path, scn)
        }
      } catch (err) {
        console.error('Failed to persist scene clean:', scn.id, err)
      }
    }

    if (activeSceneId && touchedScenes.some((s) => s.id === activeSceneId)) {
      const activeScn = touchedScenes.find((s) => s.id === activeSceneId)
      if (activeScn && typeof window !== 'undefined' && (window as any).__activeNovelEditor && !(window as any).__activeNovelEditor.isDestroyed) {
        (window as any).__activeNovelEditor.commands.setContent(activeScn.content, { emitUpdate: false })
      }
    }

    return { cleanedCount, affectedScenes, snapshotId }
  },

  undoLastBatchSnapshot: async () => {
    const { lastBatchSnapshotId, restoreSnapshot } = get()
    if (!lastBatchSnapshotId) return false
    const ok = await restoreSnapshot(lastBatchSnapshotId)
    if (ok) {
      set({ lastBatchSnapshotId: null })
    }
    return ok
  },

  // ==================== EXPORT ACTIONS ====================

  exportManuscript: async (options: ExportOptions) => {
    const { project } = get()
    if (!project) return null

    try {
      const res = await window.vrigoApi.exportManuscript(project.path, options)
      if (res.success && res.data) {
        return res.data
      }
      set({ error: res.error || 'Failed to export manuscript.' })
      return null
    } catch (err: any) {
      set({ error: err.message || 'Failed to export manuscript.' })
      return null
    }
  },

  selectSavePath: async (options: {
    title?: string
    defaultPath?: string
    filters?: { name: string; extensions: string[] }[]
  }) => {
    try {
      const res = await window.vrigoApi.saveFileDialog(options)
      if (res.success && res.data) {
        return res.data
      }
      return null
    } catch {
      return null
    }
  },

  // ==================== BACKUP ACTIONS ====================

  createBackup: async (trigger: BackupItem['trigger'] = 'manual') => {
    const { project } = get()
    if (!project) return null

    try {
      const res = await window.vrigoApi.createBackup(project.path, trigger)
      if (res.success && res.data) {
        return res.data
      }
      set({ error: res.error || 'Failed to create backup.' })
      return null
    } catch (err: any) {
      set({ error: err.message || 'Failed to create backup.' })
      return null
    }
  },

  listBackups: async () => {
    const { project } = get()
    if (!project) return []

    try {
      const res = await window.vrigoApi.listBackups(project.path)
      if (res.success && res.data) {
        return res.data
      }
      return []
    } catch {
      return []
    }
  },

  restoreBackup: async (backupId: string) => {
    const { project } = get()
    if (!project) return false

    set({ isLoading: true, error: null })
    try {
      const res = await window.vrigoApi.restoreBackup(project.path, backupId)
      if (!res.success || !res.data) {
        set({ isLoading: false, error: res.error || 'Failed to restore backup.' })
        return false
      }

      const updatedProject = res.data
      searchIndex.buildIndex(updatedProject)

      const firstChap = updatedProject.chapters[0]
      const firstScene = firstChap ? updatedProject.scenes[firstChap.id]?.[0] : null

      set({
        project: updatedProject,
        activeChapterId: firstChap ? firstChap.id : null,
        activeSceneId: firstScene ? firstScene.id : null,
        activeSection: 'manuscript',
        isLoading: false
      })
      return true
    } catch (err: any) {
      set({ isLoading: false, error: err.message || 'Failed to restore backup.' })
      return false
    }
  },

  deleteBackup: async (backupId: string) => {
    const { project } = get()
    if (!project) return false

    try {
      const res = await window.vrigoApi.deleteBackup(project.path, backupId)
      return res.success
    } catch (err: any) {
      set({ error: err.message || 'Failed to delete backup.' })
      return false
    }
  },

  // ==================== WHEELS ACTIONS ====================

  saveCustomNameList: async (list: CustomNameList) => {
    const { project, customNameLists } = get()
    if (!project) return null
    try {
      const res = await window.vrigoApi.saveCustomNameList(project.path, list)
      if (!res.success || !res.data) {
        set({ error: res.error || 'Failed to save custom list.' })
        return null
      }
      const saved = res.data
      const idx = customNameLists.findIndex((l) => l.id === saved.id)
      const updatedLists = idx >= 0
        ? customNameLists.map((l) => (l.id === saved.id ? saved : l))
        : [...customNameLists, saved]
      set({ customNameLists: updatedLists })
      return saved
    } catch (err: any) {
      set({ error: err.message || 'Error saving custom list.' })
      return null
    }
  },

  deleteCustomNameList: async (listId: string) => {
    const { project, customNameLists } = get()
    if (!project) return false
    try {
      const res = await window.vrigoApi.deleteCustomNameList(project.path, listId)
      if (res.success) {
        set({ customNameLists: customNameLists.filter((l) => l.id !== listId) })
        return true
      }
      return false
    } catch {
      return false
    }
  },

  loadCustomNameLists: async () => {
    const { project } = get()
    if (!project) return []
    try {
      const res = await window.vrigoApi.loadCustomNameLists(project.path)
      if (res.success && res.data) {
        set({ customNameLists: res.data })
        return res.data
      }
      return []
    } catch {
      return []
    }
  },

  loadDeletedBuiltinItems: async () => {
    const { project } = get()
    if (!project) return []
    try {
      const res = await window.vrigoApi.loadDeletedBuiltinItems(project.path)
      if (res.success && Array.isArray(res.data)) {
        set({ deletedBuiltinWheelIds: res.data })
        return res.data
      }
      return []
    } catch {
      return []
    }
  },

  deleteBuiltinWheelItem: async (id: string) => {
    const { project, deletedBuiltinWheelIds } = get()
    if (!project) return false
    if (deletedBuiltinWheelIds.includes(id)) return true
    const updated = [...deletedBuiltinWheelIds, id]
    set({ deletedBuiltinWheelIds: updated })
    try {
      await window.vrigoApi.saveDeletedBuiltinItems(project.path, updated)
      return true
    } catch {
      return false
    }
  },

  restoreBuiltinWheelItem: async (id: string) => {
    const { project, deletedBuiltinWheelIds } = get()
    if (!project) return false
    const updated = deletedBuiltinWheelIds.filter((item) => item !== id)
    set({ deletedBuiltinWheelIds: updated })
    try {
      await window.vrigoApi.saveDeletedBuiltinItems(project.path, updated)
      return true
    } catch {
      return false
    }
  },

  restoreAllBuiltinWheelItems: async () => {
    const { project } = get()
    if (!project) return false
    set({ deletedBuiltinWheelIds: [] })
    try {
      await window.vrigoApi.saveDeletedBuiltinItems(project.path, [])
      return true
    } catch {
      return false
    }
  },

  deleteCustomListItem: async (listId: string, itemName: string) => {
    const { project, customNameLists, saveCustomNameList } = get()
    if (!project) return false
    const targetList = customNameLists.find((l) => l.id === listId)
    if (!targetList) return false
    const updatedItems = targetList.items.filter((item) => item.trim() !== itemName.trim())
    const updatedList: CustomNameList = {
      ...targetList,
      items: updatedItems,
      updatedAt: new Date().toISOString()
    }
    const res = await saveCustomNameList(updatedList)
    return !!res
  },

  addSingleCustomName: async (
    title: string,
    name: string,
    type: 'name' | 'surname',
    gender: 'female' | 'male' | 'unisex' | 'unspecified' = 'unspecified'
  ) => {
    const { project, customNameLists, saveCustomNameList } = get()
    if (!project || !name.trim()) return false
    const cleanName = name.trim()

    let target = customNameLists.find((l) => l.title.toLowerCase() === title.toLowerCase() && l.type === type)
    if (target) {
      if (!target.items.some((it) => it.toLowerCase() === cleanName.toLowerCase())) {
        const updatedItems = [...target.items, cleanName]
        return !!(await saveCustomNameList({ ...target, items: updatedItems }))
      }
      return true
    } else {
      const newList: CustomNameList = {
        id: 'wheel_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
        projectId: project.metadata.id,
        title: title || (type === 'surname' ? 'Özel Soyisimler' : 'Özel İsimler'),
        type,
        gender: type === 'name' ? gender : undefined,
        items: [cleanName],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
      return !!(await saveCustomNameList(newList))
    }
  }
}))