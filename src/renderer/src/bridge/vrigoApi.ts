import type { ThemeSetting } from '../../../shared/themes'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { AIService } from '../ai/AIService'
import {
  Chapter,
  CreateProjectParams,
  IpcResult,
  VrigoSettings,
  Language,
  EditorPreferences,
  AISettings,
  BackupPreferences,
  AIRequestPayload,
  AIResponse,
  AIModelInfo,
  AIChatMessage,
  AIStreamChunk,
  AIActionProposal,
  AIEntityProposal,
  ImportOptions,
  ImportResult,
  ProjectMetadata,
  ProjectData,
  RecentProject,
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
  CustomNameList,
  InstallationDetectionResult,
  ProjectMigrationResult,
  SystemUpdateResult
} from '../../../shared/types'

type Result<T> = Promise<IpcResult<T>>

function send<T>(channel: string, payload: unknown): Result<T> {
  return invoke<IpcResult<T>>('ipc', { channel, payload })
    .catch((error) => ({ success: false, error: String(error) }))
}

/** Requests that touch books or settings are carried out one by one, in the order they were made. */
const ORDERED = /^(project|story|timeline|snapshot|backup|wheels|settings|bookshelf|storage|import|migration|update):/
let queue: Promise<unknown> = Promise.resolve()

/** Every request goes to the one Rust command, under the channel names the screens have always used. */
function call<T = any>(channel: string, payload?: unknown): Result<T> {
  // Copied now: a queued request must carry the values as they were when it was made.
  const data = payload === undefined || payload === null ? null : JSON.parse(JSON.stringify(payload))
  // Opening without a path shows a folder picker, which must not hold up autosaves.
  if (!ORDERED.test(channel) || (channel === 'project:open' && !data)) return send<T>(channel, data)
  const result = queue.then(() => send<T>(channel, data))
  queue = result
  return result
}

/** AI work runs here (the network itself is Rust), wrapped in the same result shape. */
async function local<T>(run: () => T | Promise<T>): Result<T> {
  try {
    return { success: true, data: await run() }
  } catch (error: any) {
    return { success: false, error: error?.message || String(error) }
  }
}

/** Listens for an app event and returns a synchronous unsubscribe. */
function subscribe<T>(event: string, handler: (payload: T) => void): () => void {
  let cancelled = false
  let off: (() => void) | undefined
  void listen<T>(event, (e) => { if (!cancelled) handler(e.payload) }).then((unlisten) => {
    if (cancelled) unlisten()
    else off = unlisten
  })
  return () => {
    cancelled = true
    off?.()
  }
}

const streamListeners = new Set<(chunk: AIStreamChunk) => void>()

export const api = {
  selectDirectory: (): Promise<IpcResult<string | null>> =>
    call('dialog:selectDirectory'),

  createProject: (params: CreateProjectParams): Promise<IpcResult<ProjectData>> =>
    call('project:create', params),

  openProject: (projectPath?: string): Promise<IpcResult<ProjectData | null>> =>
    call('project:open', projectPath),

  createChapter: (projectPath: string, title: string): Promise<IpcResult<Chapter>> =>
    call('project:createChapter', { projectPath, title }),

  updateChapter: (
    projectPath: string,
    chapterId: string,
    title: string
  ): Promise<IpcResult<Chapter>> =>
    call('project:updateChapter', { projectPath, chapterId, title }),

  createScene: (
    projectPath: string,
    chapterId: string,
    title: string,
    synopsis?: string,
    status?: SceneStatus
  ): Promise<IpcResult<Scene>> =>
    call('project:createScene', { projectPath, chapterId, title, synopsis, status }),

  updateScene: (projectPath: string, scene: Scene): Promise<IpcResult<Scene>> =>
    call('project:updateScene', { projectPath, scene }),

  reorderChapters: (projectPath: string, chapterIds: string[]): Promise<IpcResult<Chapter[]>> =>
    call('project:reorderChapters', { projectPath, chapterIds }),

  reorderScenes: (
    projectPath: string,
    chapterId: string,
    sceneIds: string[]
  ): Promise<IpcResult<Scene[]>> =>
    call('project:reorderScenes', { projectPath, chapterId, sceneIds }),

  moveScene: (
    projectPath: string,
    sourceChapterId: string,
    targetChapterId: string,
    sceneId: string,
    targetIndex?: number
  ): Promise<
    IpcResult<{
      sourceScenes: Scene[]
      targetScenes: Scene[]
      movedScene: Scene
    }>
  > =>
    call('project:moveScene', {
      projectPath,
      sourceChapterId,
      targetChapterId,
      sceneId,
      targetIndex
    }),

  duplicateScene: (
    projectPath: string,
    chapterId: string,
    sceneId: string
  ): Promise<IpcResult<Scene>> =>
    call('project:duplicateScene', { projectPath, chapterId, sceneId }),

  deleteScene: (
    projectPath: string,
    chapterId: string,
    sceneId: string
  ): Promise<IpcResult<Scene[]>> =>
    call('project:deleteScene', { projectPath, chapterId, sceneId }),

  duplicateChapter: (
    projectPath: string,
    chapterId: string
  ): Promise<IpcResult<{ chapter: Chapter; scenes: Scene[] }>> =>
    call('project:duplicateChapter', { projectPath, chapterId }),

  deleteChapter: (
    projectPath: string,
    chapterId: string
  ): Promise<IpcResult<Chapter[]>> =>
    call('project:deleteChapter', { projectPath, chapterId }),

  updateRecentSession: (
    projectPath: string,
    sessionData: {
      lastChapterTitle?: string
      lastSceneTitle?: string
      lastChapterId?: string
      lastSceneId?: string
      lastSceneWords?: number
      totalWordCount?: number
    }
  ): Promise<IpcResult<RecentProject[]>> =>
    call('settings:updateRecentSession', { projectPath, sessionData }),

  removeRecentProject: (projectPath: string): Promise<IpcResult<RecentProject[]>> =>
    call('settings:removeRecent', projectPath),

  // Story Bible: Characters
  saveCharacter: (projectPath: string, character: Character): Promise<IpcResult<Character>> =>
    call('story:saveCharacter', { projectPath, character }),

  deleteCharacter: (
    projectPath: string,
    characterId: string
  ): Promise<IpcResult<{ success: boolean; unlinkedSceneCount: number }>> =>
    call('story:deleteCharacter', { projectPath, characterId }),

  duplicateCharacter: (projectPath: string, characterId: string): Promise<IpcResult<Character>> =>
    call('story:duplicateCharacter', { projectPath, characterId }),

  saveRelationship: (
    projectPath: string,
    relationship: CharacterRelationship
  ): Promise<IpcResult<CharacterRelationship>> =>
    call('story:saveRelationship', { projectPath, relationship }),

  deleteRelationship: (projectPath: string, relationshipId: string): Promise<IpcResult<boolean>> =>
    call('story:deleteRelationship', { projectPath, relationshipId }),

  // Story Bible: Locations
  saveLocation: (projectPath: string, location: Location): Promise<IpcResult<Location>> =>
    call('story:saveLocation', { projectPath, location }),

  deleteLocation: (
    projectPath: string,
    locationId: string
  ): Promise<IpcResult<{ success: boolean; unlinkedSceneCount: number }>> =>
    call('story:deleteLocation', { projectPath, locationId }),

  duplicateLocation: (projectPath: string, locationId: string): Promise<IpcResult<Location>> =>
    call('story:duplicateLocation', { projectPath, locationId }),

  // Story Bible: Ideas
  saveIdea: (projectPath: string, idea: Idea): Promise<IpcResult<Idea>> =>
    call('story:saveIdea', { projectPath, idea }),

  deleteIdea: (projectPath: string, ideaId: string): Promise<IpcResult<boolean>> =>
    call('story:deleteIdea', { projectPath, ideaId }),

  // Story Bible: Notes
  saveNote: (projectPath: string, note: Note): Promise<IpcResult<Note>> =>
    call('story:saveNote', { projectPath, note }),

  deleteNote: (projectPath: string, noteId: string): Promise<IpcResult<boolean>> =>
    call('story:deleteNote', { projectPath, noteId }),

  // Story Bible: World Entities
  saveWorldEntity: (projectPath: string, entity: WorldEntity): Promise<IpcResult<WorldEntity>> =>
    call('story:saveWorldEntity', { projectPath, entity }),

  deleteWorldEntity: (projectPath: string, entityId: string): Promise<IpcResult<boolean>> =>
    call('story:deleteWorldEntity', { projectPath, entityId }),

  duplicateWorldEntity: (projectPath: string, entityId: string): Promise<IpcResult<WorldEntity>> =>
    call('story:duplicateWorldEntity', { projectPath, entityId }),

  // Timeline: Events
  saveTimelineEvent: (projectPath: string, event: TimelineEvent): Promise<IpcResult<TimelineEvent>> =>
    call('timeline:saveEvent', { projectPath, event }),

  deleteTimelineEvent: (
    projectPath: string,
    eventId: string
  ): Promise<IpcResult<{ success: boolean; relationshipCount: number }>> =>
    call('timeline:deleteEvent', { projectPath, eventId }),

  duplicateTimelineEvent: (projectPath: string, eventId: string): Promise<IpcResult<TimelineEvent>> =>
    call('timeline:duplicateEvent', { projectPath, eventId }),

  reorderTimelineEvents: (
    projectPath: string,
    eventIds: string[]
  ): Promise<IpcResult<TimelineEvent[]>> =>
    call('timeline:reorderEvents', { projectPath, eventIds }),

  // Snapshots: Version History
  createSnapshot: (
    projectPath: string,
    label: string,
    trigger?: SnapshotTrigger
  ): Promise<IpcResult<Snapshot>> =>
    call('snapshot:create', { projectPath, label, trigger }),

  listSnapshots: (projectPath: string): Promise<IpcResult<SnapshotIndexItem[]>> =>
    call('snapshot:list', { projectPath }),

  getSnapshot: (projectPath: string, snapshotId: string): Promise<IpcResult<Snapshot>> =>
    call('snapshot:get', { projectPath, snapshotId }),

  restoreSnapshot: (projectPath: string, snapshotId: string): Promise<IpcResult<ProjectData>> =>
    call('snapshot:restore', { projectPath, snapshotId }),

  deleteSnapshot: (
    projectPath: string,
    snapshotId: string
  ): Promise<IpcResult<SnapshotIndexItem[]>> =>
    call('snapshot:delete', { projectPath, snapshotId }),

  // ==================== EXPORT API ====================
  saveFileDialog: (options: {
    title?: string
    defaultPath?: string
    filters?: { name: string; extensions: string[] }[]
  }): Promise<IpcResult<string | null>> =>
    call('dialog:saveFile', options),

  exportManuscript: (
    projectPath: string,
    options: ExportOptions
  ): Promise<IpcResult<{ outputPath: string; sizeBytes: number }>> =>
    call('export:manuscript', { projectPath, options }),

  // ==================== BACKUP API ====================
  createBackup: (
    projectPath: string,
    trigger?: BackupItem['trigger']
  ): Promise<IpcResult<BackupItem>> =>
    call('backup:create', { projectPath, trigger }),

  listBackups: (projectPath: string): Promise<IpcResult<BackupItem[]>> =>
    call('backup:list', { projectPath }),

  restoreBackup: (projectPath: string, backupId: string): Promise<IpcResult<ProjectData>> =>
    call('backup:restore', { projectPath, backupId }),

  deleteBackup: (projectPath: string, backupId: string): Promise<IpcResult<BackupItem[]>> =>
    call('backup:delete', { projectPath, backupId }),

  // ==================== SETTINGS API ====================
  getSettings: (): Promise<IpcResult<VrigoSettings>> =>
    call('settings:get'),

  saveSettings: (settings: VrigoSettings): Promise<IpcResult<void>> =>
    call('settings:save', settings),

  setLanguage: (language: Language): Promise<IpcResult<void>> =>
    call('settings:setLanguage', language),

  setTheme: (theme: ThemeSetting): Promise<IpcResult<void>> =>
    call('settings:setTheme', theme),

  updateEditorPreferences: (prefs: Partial<EditorPreferences>): Promise<IpcResult<EditorPreferences>> =>
    call('settings:updateEditorPreferences', prefs),

  updateAi: (ai: Partial<AISettings>): Promise<IpcResult<AISettings>> =>
    call('settings:updateAi', ai),

  updateBackupPreferences: (prefs: Partial<BackupPreferences>): Promise<IpcResult<BackupPreferences>> =>
    call('settings:updateBackupPreferences', prefs),

  setTutorialCompleted: (completed: boolean): Promise<IpcResult<void>> =>
    call('settings:setTutorialCompleted', completed),

  // ==================== PROJECT MANAGEMENT ====================
  renameProject: (
    projectPath: string,
    title: string,
    author?: string
  ): Promise<IpcResult<ProjectMetadata>> =>
    call('project:rename', { projectPath, title, author }),

  deleteProject: (projectPath: string): Promise<IpcResult<void>> =>
    call('project:delete', projectPath),

  // ==================== AI ASSISTANT API ====================
  getAiStatus: (): Promise<IpcResult<{ enabled: boolean; configured: boolean; provider: string; model: string; error?: string }>> =>
    local(() => AIService.getStatus()),

  listAiModels: (): Promise<IpcResult<AIModelInfo[]>> =>
    local(() => AIService.listModels()),

  streamChat: (params: {
    sessionId: string
    messages: AIChatMessage[]
    documentContext?: {
      sceneId?: string
      sceneTitle?: string
      chapterTitle?: string
      content?: string
      selectedText?: string
      fullText?: string
      synopsis?: string
      povCharacter?: string
      location?: string
      storyBibleNotes?: string
    }
  }): Promise<IpcResult<{ text: string; thinking?: string; proposal?: AIActionProposal; entityProposals?: AIEntityProposal[] }>> =>
    local(() => AIService.streamChat(params.sessionId, params.messages, params.documentContext, (chunk) => {
      streamListeners.forEach((listener) => listener(chunk))
    })),

  abortAiStream: (sessionId: string): Promise<IpcResult<void>> =>
    local(() => AIService.abortStream(sessionId)),

  onAiStreamChunk: (callback: (chunk: AIStreamChunk) => void): (() => void) => {
    streamListeners.add(callback)
    return () => {
      streamListeners.delete(callback)
    }
  },

  executeAiAction: (payload: AIRequestPayload): Promise<IpcResult<AIResponse>> =>
    local(() => AIService.executeAction(payload)),

  quickFix: (text: string): Promise<IpcResult<string>> =>
    local(() => AIService.quickFixText(text)),

  generateCoverSymbol: (prompt: string): Promise<IpcResult<string>> =>
    local(() => AIService.generateCoverSymbol(prompt)),

  extractCharacterEvidence: (
    sceneText: string,
    characterName: string
  ): Promise<IpcResult<Partial<Character>>> =>
    local(() => AIService.extractCharacterEvidence(sceneText, characterName)),

  // ==================== WARNINGS API ====================
  getWarnings: (projectPath: string): Promise<IpcResult<AIWarning[]>> =>
    call('project:getWarnings', projectPath),

  saveWarnings: (projectPath: string, warnings: AIWarning[]): Promise<IpcResult<AIWarning[]>> =>
    call('project:saveWarnings', { projectPath, warnings }),

  dismissWarning: (projectPath: string, warningId: string): Promise<IpcResult<void>> =>
    call('project:dismissWarning', { projectPath, warningId }),

  // ==================== IMPORT API ====================
  selectImportFile: (): Promise<IpcResult<string | null>> =>
    call('dialog:selectImportFile'),

  importFile: (
    projectPath: string,
    options: ImportOptions
  ): Promise<IpcResult<ImportResult>> =>
    call('import:file', { projectPath, options }),

  // ==================== WHEELS API ====================
  saveCustomNameList: (
    projectPath: string,
    list: CustomNameList
  ): Promise<IpcResult<CustomNameList>> =>
    call('wheels:saveList', { projectPath, list }),

  deleteCustomNameList: (
    projectPath: string,
    listId: string
  ): Promise<IpcResult<boolean>> =>
    call('wheels:deleteList', { projectPath, listId }),

  loadCustomNameLists: (projectPath: string): Promise<IpcResult<CustomNameList[]>> =>
    call('wheels:loadLists', { projectPath }),

  loadDeletedBuiltinItems: (projectPath: string): Promise<IpcResult<string[]>> =>
    call('wheels:loadDeletedBuiltin', { projectPath }),

  saveDeletedBuiltinItems: (projectPath: string, deletedIds: string[]): Promise<IpcResult<boolean>> =>
    call('wheels:saveDeletedBuiltin', { projectPath, deletedIds }),

  selectImportWheelFile: (): Promise<
    IpcResult<{ filePath: string; content: string; ext: string } | null>
  > => call('wheels:selectImportFile'),

  exportWheelFile: (
    defaultName: string,
    content: string,
    ext: 'txt' | 'json'
  ): Promise<IpcResult<string | null>> =>
    call('wheels:exportFile', { defaultName, content, ext }),

  getSystemFonts: (): Promise<IpcResult<string[]>> =>
    call('system:getFonts'),

  updateProjectCover: (
    projectPath: string,
    cover: import('../../../shared/types').BookCover
  ): Promise<IpcResult<ProjectMetadata>> =>
    call('project:updateCover', { projectPath, cover }),

  // ==================== STORAGE API ====================
  getBooksDirectory: (): Promise<IpcResult<string>> =>
    call('storage:getBooksDirectory'),

  getDefaultBooksDirectory: (): Promise<IpcResult<string>> =>
    call('storage:getDefaultBooksDirectory'),

  setBooksDirectory: (newDir: string): Promise<IpcResult<string>> =>
    call('storage:setBooksDirectory', newDir),

  resetBooksDirectory: (): Promise<IpcResult<string>> =>
    call('storage:resetBooksDirectory'),

  showItemInFolder: (targetPath: string): Promise<IpcResult<boolean>> =>
    call('shell:showItemInFolder', targetPath),
  openBooksDirectory: (customPath?: string): Promise<IpcResult<boolean>> =>
    call('storage:openBooksDirectory', customPath),

  // ==================== BOOKSHELF (VAULT) API ====================
  getBookshelves: (): Promise<
    IpcResult<{
      bookshelves: import('../../../shared/types').Bookshelf[]
      activeBookshelfId: string
      recentProjects: import('../../../shared/types').RecentProject[]
      booksDirectory: string
      discoveredCount: number
    }>
  > => call('bookshelf:list'),

  addBookshelf: (name: string, shelfPath: string): Promise<
    IpcResult<{
      bookshelves: import('../../../shared/types').Bookshelf[]
      activeBookshelfId: string
      recentProjects: import('../../../shared/types').RecentProject[]
      booksDirectory: string
      discoveredCount: number
    }>
  > => call('bookshelf:add', { name, path: shelfPath }),

  removeBookshelf: (bookshelfId: string): Promise<
    IpcResult<{
      bookshelves: import('../../../shared/types').Bookshelf[]
      activeBookshelfId: string
      recentProjects: import('../../../shared/types').RecentProject[]
      booksDirectory: string
      discoveredCount: number
    }>
  > => call('bookshelf:remove', bookshelfId),

  switchBookshelf: (bookshelfId: string): Promise<
    IpcResult<{
      bookshelves: import('../../../shared/types').Bookshelf[]
      activeBookshelfId: string
      recentProjects: import('../../../shared/types').RecentProject[]
      booksDirectory: string
      discoveredCount: number
    }>
  > => call('bookshelf:switch', bookshelfId),

  scanBookshelf: (bookshelfId?: string): Promise<
    IpcResult<{
      bookshelves: import('../../../shared/types').Bookshelf[]
      activeBookshelfId: string
      recentProjects: import('../../../shared/types').RecentProject[]
      booksDirectory: string
      discoveredCount: number
    }>
  > => call('bookshelf:scan', bookshelfId),

  // ==================== ARCHIVE API ====================
  updateArchiveStatus: (
    projectPath: string,
    isArchived: boolean
  ): Promise<IpcResult<ProjectMetadata>> =>
    call('project:updateArchiveStatus', { projectPath, isArchived }),

  // ==================== MIGRATION & UPDATE API ====================
  checkMigration: (
    projectPath?: string
  ): Promise<IpcResult<{ needsMigration: boolean; projectPath?: string }>> =>
    call('migration:check', { projectPath }),

  migrateProject: (projectPath: string): Promise<IpcResult<ProjectMigrationResult>> =>
    call('migration:migrateProject', projectPath),

  migrateAllProjects: (): Promise<IpcResult<ProjectMigrationResult[]>> =>
    call('migration:migrateAll'),

  detectInstallation: (): Promise<IpcResult<InstallationDetectionResult>> =>
    call('update:detectInstallation'),

  performUpdate: (): Promise<IpcResult<SystemUpdateResult>> =>
    call('update:performUpdate'),

  rollbackUpdate: (backupPath: string): Promise<IpcResult<boolean>> =>
    call('update:rollbackUpdate', backupPath),

// ==================== AI CONNECTIONS (MCP) ====================
  mcp: {
    getStatus: (): Promise<IpcResult<import('../../../shared/mcp/types').McpStatus>> =>
      call('mcp:getStatus'),
    setEnabled: (enabled: boolean): Promise<IpcResult<import('../../../shared/mcp/types').McpStatus>> =>
      call('mcp:setEnabled', enabled),
    regenerateToken: (): Promise<IpcResult<import('../../../shared/mcp/types').McpStatus>> =>
      call('mcp:regenerateToken'),
    peekProject: (projectPath: string): Promise<IpcResult<ProjectData>> =>
      call('mcp:peekProject', projectPath),
    exportPath: (title: string, ext: string): Promise<IpcResult<string>> =>
      call('mcp:exportPath', { title, ext }),
    onToolCall: (
      run: (name: string, args: Record<string, any>) => Promise<{ ok: boolean; message: string; data?: string }>
    ): (() => void) =>
      subscribe<{ id: string; name: string; args: Record<string, any> }>('mcp:tool-call', async (request) => {
        let outcome: { ok: boolean; message: string; data?: string }
        try {
          outcome = await run(request.name, request.args)
        } catch (err: any) {
          outcome = { ok: false, message: err?.message || String(err) }
        }
        void call('mcp:tool-result', { id: request.id, outcome })
      }),
    /** Tells the server which tools exist; their one definition is in shared/mcp/tools. */
    register: (tools: unknown[], instructions: string): Promise<IpcResult<null>> =>
      call('mcp:register', { tools, instructions }),
    readImage: (source: string): Promise<IpcResult<string>> => call('mcp:readImage', source)
  },

// ==================== APP LIFECYCLE & CONTROLLED CLOSE API ====================
  onPrepareToClose: (
    callback: (payload?: { closeRequestId?: string }) => Promise<{ success: boolean; error?: string } | void> | void
  ): (() => void) =>
    subscribe<{ closeRequestId?: string }>('app:prepare-to-close', async (payload) => {
      const closeRequestId = payload?.closeRequestId
      try {
        const res = await callback(payload)
        void call('app:close-flush-completed', { ...(res && typeof res === 'object' ? res : { success: true }), closeRequestId })
      } catch (err: any) {
        void call('app:close-flush-completed', { success: false, error: err?.message || String(err), closeRequestId })
      }
    }),

  sendCloseFlushCompleted: (result: { success: boolean; error?: string; closeRequestId?: string }): void => {
    void call('app:close-flush-completed', result)
  }
}

window.vrigoApi = api
