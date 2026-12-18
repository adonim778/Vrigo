import type { ThemeSetting } from '../shared/themes'
import { contextBridge, ipcRenderer } from 'electron'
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
  ContinuityReport,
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
} from '../main/types'

export const api = {
  selectDirectory: (): Promise<IpcResult<string | null>> =>
    ipcRenderer.invoke('dialog:selectDirectory'),

  createProject: (params: CreateProjectParams): Promise<IpcResult<ProjectData>> =>
    ipcRenderer.invoke('project:create', params),

  openProject: (projectPath?: string): Promise<IpcResult<ProjectData | null>> =>
    ipcRenderer.invoke('project:open', projectPath),

  createChapter: (projectPath: string, title: string): Promise<IpcResult<Chapter>> =>
    ipcRenderer.invoke('project:createChapter', { projectPath, title }),

  updateChapter: (
    projectPath: string,
    chapterId: string,
    title: string
  ): Promise<IpcResult<Chapter>> =>
    ipcRenderer.invoke('project:updateChapter', { projectPath, chapterId, title }),

  createScene: (
    projectPath: string,
    chapterId: string,
    title: string,
    synopsis?: string,
    status?: SceneStatus
  ): Promise<IpcResult<Scene>> =>
    ipcRenderer.invoke('project:createScene', { projectPath, chapterId, title, synopsis, status }),

  updateScene: (projectPath: string, scene: Scene): Promise<IpcResult<Scene>> =>
    ipcRenderer.invoke('project:updateScene', { projectPath, scene }),

  reorderChapters: (projectPath: string, chapterIds: string[]): Promise<IpcResult<Chapter[]>> =>
    ipcRenderer.invoke('project:reorderChapters', { projectPath, chapterIds }),

  reorderScenes: (
    projectPath: string,
    chapterId: string,
    sceneIds: string[]
  ): Promise<IpcResult<Scene[]>> =>
    ipcRenderer.invoke('project:reorderScenes', { projectPath, chapterId, sceneIds }),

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
    ipcRenderer.invoke('project:moveScene', {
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
    ipcRenderer.invoke('project:duplicateScene', { projectPath, chapterId, sceneId }),

  deleteScene: (
    projectPath: string,
    chapterId: string,
    sceneId: string
  ): Promise<IpcResult<Scene[]>> =>
    ipcRenderer.invoke('project:deleteScene', { projectPath, chapterId, sceneId }),

  duplicateChapter: (
    projectPath: string,
    chapterId: string
  ): Promise<IpcResult<{ chapter: Chapter; scenes: Scene[] }>> =>
    ipcRenderer.invoke('project:duplicateChapter', { projectPath, chapterId }),

  deleteChapter: (
    projectPath: string,
    chapterId: string
  ): Promise<IpcResult<Chapter[]>> =>
    ipcRenderer.invoke('project:deleteChapter', { projectPath, chapterId }),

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
    ipcRenderer.invoke('settings:updateRecentSession', { projectPath, sessionData }),

  removeRecentProject: (projectPath: string): Promise<IpcResult<RecentProject[]>> =>
    ipcRenderer.invoke('settings:removeRecent', projectPath),

  // Story Bible: Characters
  saveCharacter: (projectPath: string, character: Character): Promise<IpcResult<Character>> =>
    ipcRenderer.invoke('story:saveCharacter', { projectPath, character }),

  deleteCharacter: (
    projectPath: string,
    characterId: string
  ): Promise<IpcResult<{ success: boolean; unlinkedSceneCount: number }>> =>
    ipcRenderer.invoke('story:deleteCharacter', { projectPath, characterId }),

  duplicateCharacter: (projectPath: string, characterId: string): Promise<IpcResult<Character>> =>
    ipcRenderer.invoke('story:duplicateCharacter', { projectPath, characterId }),

  saveRelationship: (
    projectPath: string,
    relationship: CharacterRelationship
  ): Promise<IpcResult<CharacterRelationship>> =>
    ipcRenderer.invoke('story:saveRelationship', { projectPath, relationship }),

  deleteRelationship: (projectPath: string, relationshipId: string): Promise<IpcResult<boolean>> =>
    ipcRenderer.invoke('story:deleteRelationship', { projectPath, relationshipId }),

  // Story Bible: Locations
  saveLocation: (projectPath: string, location: Location): Promise<IpcResult<Location>> =>
    ipcRenderer.invoke('story:saveLocation', { projectPath, location }),

  deleteLocation: (
    projectPath: string,
    locationId: string
  ): Promise<IpcResult<{ success: boolean; unlinkedSceneCount: number }>> =>
    ipcRenderer.invoke('story:deleteLocation', { projectPath, locationId }),

  duplicateLocation: (projectPath: string, locationId: string): Promise<IpcResult<Location>> =>
    ipcRenderer.invoke('story:duplicateLocation', { projectPath, locationId }),

  // Story Bible: Ideas
  saveIdea: (projectPath: string, idea: Idea): Promise<IpcResult<Idea>> =>
    ipcRenderer.invoke('story:saveIdea', { projectPath, idea }),

  deleteIdea: (projectPath: string, ideaId: string): Promise<IpcResult<boolean>> =>
    ipcRenderer.invoke('story:deleteIdea', { projectPath, ideaId }),

  // Story Bible: Notes
  saveNote: (projectPath: string, note: Note): Promise<IpcResult<Note>> =>
    ipcRenderer.invoke('story:saveNote', { projectPath, note }),

  deleteNote: (projectPath: string, noteId: string): Promise<IpcResult<boolean>> =>
    ipcRenderer.invoke('story:deleteNote', { projectPath, noteId }),

  // Story Bible: World Entities
  saveWorldEntity: (projectPath: string, entity: WorldEntity): Promise<IpcResult<WorldEntity>> =>
    ipcRenderer.invoke('story:saveWorldEntity', { projectPath, entity }),

  deleteWorldEntity: (projectPath: string, entityId: string): Promise<IpcResult<boolean>> =>
    ipcRenderer.invoke('story:deleteWorldEntity', { projectPath, entityId }),

  duplicateWorldEntity: (projectPath: string, entityId: string): Promise<IpcResult<WorldEntity>> =>
    ipcRenderer.invoke('story:duplicateWorldEntity', { projectPath, entityId }),

  // Timeline: Events
  saveTimelineEvent: (projectPath: string, event: TimelineEvent): Promise<IpcResult<TimelineEvent>> =>
    ipcRenderer.invoke('timeline:saveEvent', { projectPath, event }),

  deleteTimelineEvent: (
    projectPath: string,
    eventId: string
  ): Promise<IpcResult<{ success: boolean; relationshipCount: number }>> =>
    ipcRenderer.invoke('timeline:deleteEvent', { projectPath, eventId }),

  duplicateTimelineEvent: (projectPath: string, eventId: string): Promise<IpcResult<TimelineEvent>> =>
    ipcRenderer.invoke('timeline:duplicateEvent', { projectPath, eventId }),

  reorderTimelineEvents: (
    projectPath: string,
    eventIds: string[]
  ): Promise<IpcResult<TimelineEvent[]>> =>
    ipcRenderer.invoke('timeline:reorderEvents', { projectPath, eventIds }),

  // Snapshots: Version History
  createSnapshot: (
    projectPath: string,
    label: string,
    trigger?: SnapshotTrigger
  ): Promise<IpcResult<Snapshot>> =>
    ipcRenderer.invoke('snapshot:create', { projectPath, label, trigger }),

  listSnapshots: (projectPath: string): Promise<IpcResult<SnapshotIndexItem[]>> =>
    ipcRenderer.invoke('snapshot:list', { projectPath }),

  getSnapshot: (projectPath: string, snapshotId: string): Promise<IpcResult<Snapshot>> =>
    ipcRenderer.invoke('snapshot:get', { projectPath, snapshotId }),

  restoreSnapshot: (projectPath: string, snapshotId: string): Promise<IpcResult<ProjectData>> =>
    ipcRenderer.invoke('snapshot:restore', { projectPath, snapshotId }),

  deleteSnapshot: (
    projectPath: string,
    snapshotId: string
  ): Promise<IpcResult<SnapshotIndexItem[]>> =>
    ipcRenderer.invoke('snapshot:delete', { projectPath, snapshotId }),

  // ==================== EXPORT API ====================
  saveFileDialog: (options: {
    title?: string
    defaultPath?: string
    filters?: { name: string; extensions: string[] }[]
  }): Promise<IpcResult<string | null>> =>
    ipcRenderer.invoke('dialog:saveFile', options),

  exportManuscript: (
    projectPath: string,
    options: ExportOptions
  ): Promise<IpcResult<{ outputPath: string; sizeBytes: number }>> =>
    ipcRenderer.invoke('export:manuscript', { projectPath, options }),

  // ==================== BACKUP API ====================
  createBackup: (
    projectPath: string,
    trigger?: BackupItem['trigger']
  ): Promise<IpcResult<BackupItem>> =>
    ipcRenderer.invoke('backup:create', { projectPath, trigger }),

  listBackups: (projectPath: string): Promise<IpcResult<BackupItem[]>> =>
    ipcRenderer.invoke('backup:list', { projectPath }),

  restoreBackup: (projectPath: string, backupId: string): Promise<IpcResult<ProjectData>> =>
    ipcRenderer.invoke('backup:restore', { projectPath, backupId }),

  deleteBackup: (projectPath: string, backupId: string): Promise<IpcResult<BackupItem[]>> =>
    ipcRenderer.invoke('backup:delete', { projectPath, backupId }),

  // ==================== SETTINGS API ====================
  getSettings: (): Promise<IpcResult<VrigoSettings>> =>
    ipcRenderer.invoke('settings:get'),

  saveSettings: (settings: VrigoSettings): Promise<IpcResult<void>> =>
    ipcRenderer.invoke('settings:save', settings),

  setLanguage: (language: Language): Promise<IpcResult<void>> =>
    ipcRenderer.invoke('settings:setLanguage', language),

  setTheme: (theme: ThemeSetting): Promise<IpcResult<void>> =>
    ipcRenderer.invoke('settings:setTheme', theme),

  updateEditorPreferences: (prefs: Partial<EditorPreferences>): Promise<IpcResult<EditorPreferences>> =>
    ipcRenderer.invoke('settings:updateEditorPreferences', prefs),

  updateAi: (ai: Partial<AISettings>): Promise<IpcResult<AISettings>> =>
    ipcRenderer.invoke('settings:updateAi', ai),

  updateBackupPreferences: (prefs: Partial<BackupPreferences>): Promise<IpcResult<BackupPreferences>> =>
    ipcRenderer.invoke('settings:updateBackupPreferences', prefs),

  setTutorialCompleted: (completed: boolean): Promise<IpcResult<void>> =>
    ipcRenderer.invoke('settings:setTutorialCompleted', completed),

  // ==================== PROJECT MANAGEMENT ====================
  renameProject: (
    projectPath: string,
    title: string,
    author?: string
  ): Promise<IpcResult<ProjectMetadata>> =>
    ipcRenderer.invoke('project:rename', { projectPath, title, author }),

  deleteProject: (projectPath: string): Promise<IpcResult<void>> =>
    ipcRenderer.invoke('project:delete', projectPath),

  // ==================== AI ASSISTANT API ====================
  getAiStatus: (): Promise<IpcResult<{ enabled: boolean; configured: boolean; provider: string; model: string; error?: string }>> =>
    ipcRenderer.invoke('ai:getStatus'),

  listAiModels: (): Promise<IpcResult<AIModelInfo[]>> =>
    ipcRenderer.invoke('ai:listModels'),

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
    ipcRenderer.invoke('ai:streamChat', params),

  abortAiStream: (sessionId: string): Promise<IpcResult<void>> =>
    ipcRenderer.invoke('ai:abortStream', sessionId),

  onAiStreamChunk: (callback: (chunk: AIStreamChunk) => void): (() => void) => {
    const handler = (_event: any, chunk: AIStreamChunk) => callback(chunk)
    ipcRenderer.on('ai:streamChunk', handler)
    return () => {
      ipcRenderer.removeListener('ai:streamChunk', handler)
    }
  },

  executeAiAction: (payload: AIRequestPayload): Promise<IpcResult<AIResponse>> =>
    ipcRenderer.invoke('ai:executeAction', payload),

  quickFix: (text: string): Promise<IpcResult<string>> =>
    ipcRenderer.invoke('ai:quickFix', text),

  generateCoverSymbol: (prompt: string): Promise<IpcResult<string>> =>
    ipcRenderer.invoke('ai:generateCoverSymbol', { prompt }),

  extractCharacterEvidence: (
    sceneText: string,
    characterName: string
  ): Promise<IpcResult<Partial<Character>>> =>
    ipcRenderer.invoke('ai:extractCharacterEvidence', { sceneText, characterName }),

  checkContinuity: (projectPath: string): Promise<IpcResult<ContinuityReport>> =>
    ipcRenderer.invoke('ai:checkContinuity', projectPath),

  // ==================== WARNINGS API ====================
  getWarnings: (projectPath: string): Promise<IpcResult<AIWarning[]>> =>
    ipcRenderer.invoke('project:getWarnings', projectPath),

  saveWarnings: (projectPath: string, warnings: AIWarning[]): Promise<IpcResult<AIWarning[]>> =>
    ipcRenderer.invoke('project:saveWarnings', { projectPath, warnings }),

  dismissWarning: (projectPath: string, warningId: string): Promise<IpcResult<void>> =>
    ipcRenderer.invoke('project:dismissWarning', { projectPath, warningId }),

  // ==================== IMPORT API ====================
  selectImportFile: (): Promise<IpcResult<string | null>> =>
    ipcRenderer.invoke('dialog:selectImportFile'),

  importFile: (
    projectPath: string,
    options: ImportOptions
  ): Promise<IpcResult<ImportResult>> =>
    ipcRenderer.invoke('import:file', { projectPath, options }),

  // ==================== WHEELS API ====================
  saveCustomNameList: (
    projectPath: string,
    list: CustomNameList
  ): Promise<IpcResult<CustomNameList>> =>
    ipcRenderer.invoke('wheels:saveList', { projectPath, list }),

  deleteCustomNameList: (
    projectPath: string,
    listId: string
  ): Promise<IpcResult<boolean>> =>
    ipcRenderer.invoke('wheels:deleteList', { projectPath, listId }),

  loadCustomNameLists: (projectPath: string): Promise<IpcResult<CustomNameList[]>> =>
    ipcRenderer.invoke('wheels:loadLists', { projectPath }),

  loadDeletedBuiltinItems: (projectPath: string): Promise<IpcResult<string[]>> =>
    ipcRenderer.invoke('wheels:loadDeletedBuiltin', { projectPath }),

  saveDeletedBuiltinItems: (projectPath: string, deletedIds: string[]): Promise<IpcResult<boolean>> =>
    ipcRenderer.invoke('wheels:saveDeletedBuiltin', { projectPath, deletedIds }),

  selectImportWheelFile: (): Promise<
    IpcResult<{ filePath: string; content: string; ext: string } | null>
  > => ipcRenderer.invoke('wheels:selectImportFile'),

  exportWheelFile: (
    defaultName: string,
    content: string,
    ext: 'txt' | 'json'
  ): Promise<IpcResult<string | null>> =>
    ipcRenderer.invoke('wheels:exportFile', { defaultName, content, ext }),

  getSystemFonts: (): Promise<IpcResult<string[]>> =>
    ipcRenderer.invoke('system:getFonts'),

  updateProjectCover: (
    projectPath: string,
    cover: import('../main/types').BookCover
  ): Promise<IpcResult<ProjectMetadata>> =>
    ipcRenderer.invoke('project:updateCover', { projectPath, cover }),

  // ==================== STORAGE API ====================
  getBooksDirectory: (): Promise<IpcResult<string>> =>
    ipcRenderer.invoke('storage:getBooksDirectory'),

  getDefaultBooksDirectory: (): Promise<IpcResult<string>> =>
    ipcRenderer.invoke('storage:getDefaultBooksDirectory'),

  setBooksDirectory: (newDir: string): Promise<IpcResult<string>> =>
    ipcRenderer.invoke('storage:setBooksDirectory', newDir),

  resetBooksDirectory: (): Promise<IpcResult<string>> =>
    ipcRenderer.invoke('storage:resetBooksDirectory'),

  showItemInFolder: (targetPath: string): Promise<IpcResult<boolean>> =>
    ipcRenderer.invoke('shell:showItemInFolder', targetPath),
  openBooksDirectory: (customPath?: string): Promise<IpcResult<boolean>> =>
    ipcRenderer.invoke('storage:openBooksDirectory', customPath),

  // ==================== BOOKSHELF (VAULT) API ====================
  getBookshelves: (): Promise<
    IpcResult<{
      bookshelves: import('../main/types').Bookshelf[]
      activeBookshelfId: string
      recentProjects: import('../main/types').RecentProject[]
      booksDirectory: string
      discoveredCount: number
    }>
  > => ipcRenderer.invoke('bookshelf:list'),

  addBookshelf: (name: string, shelfPath: string): Promise<
    IpcResult<{
      bookshelves: import('../main/types').Bookshelf[]
      activeBookshelfId: string
      recentProjects: import('../main/types').RecentProject[]
      booksDirectory: string
      discoveredCount: number
    }>
  > => ipcRenderer.invoke('bookshelf:add', { name, path: shelfPath }),

  removeBookshelf: (bookshelfId: string): Promise<
    IpcResult<{
      bookshelves: import('../main/types').Bookshelf[]
      activeBookshelfId: string
      recentProjects: import('../main/types').RecentProject[]
      booksDirectory: string
      discoveredCount: number
    }>
  > => ipcRenderer.invoke('bookshelf:remove', bookshelfId),

  switchBookshelf: (bookshelfId: string): Promise<
    IpcResult<{
      bookshelves: import('../main/types').Bookshelf[]
      activeBookshelfId: string
      recentProjects: import('../main/types').RecentProject[]
      booksDirectory: string
      discoveredCount: number
    }>
  > => ipcRenderer.invoke('bookshelf:switch', bookshelfId),

  scanBookshelf: (bookshelfId?: string): Promise<
    IpcResult<{
      bookshelves: import('../main/types').Bookshelf[]
      activeBookshelfId: string
      recentProjects: import('../main/types').RecentProject[]
      booksDirectory: string
      discoveredCount: number
    }>
  > => ipcRenderer.invoke('bookshelf:scan', bookshelfId),

  // ==================== ARCHIVE API ====================
  updateArchiveStatus: (
    projectPath: string,
    isArchived: boolean
  ): Promise<IpcResult<ProjectMetadata>> =>
    ipcRenderer.invoke('project:updateArchiveStatus', { projectPath, isArchived }),

  // ==================== MIGRATION & UPDATE API ====================
  checkMigration: (
    projectPath?: string
  ): Promise<IpcResult<{ needsMigration: boolean; projectPath?: string }>> =>
    ipcRenderer.invoke('migration:check', { projectPath }),

  migrateProject: (projectPath: string): Promise<IpcResult<ProjectMigrationResult>> =>
    ipcRenderer.invoke('migration:migrateProject', projectPath),

  migrateAllProjects: (): Promise<IpcResult<ProjectMigrationResult[]>> =>
    ipcRenderer.invoke('migration:migrateAll'),

  detectInstallation: (): Promise<IpcResult<InstallationDetectionResult>> =>
    ipcRenderer.invoke('update:detectInstallation'),

  performUpdate: (): Promise<IpcResult<SystemUpdateResult>> =>
    ipcRenderer.invoke('update:performUpdate'),

  rollbackUpdate: (backupPath: string): Promise<IpcResult<boolean>> =>
    ipcRenderer.invoke('update:rollbackUpdate', backupPath),

// ==================== AI CONNECTIONS (MCP) ====================
  mcp: {
    getStatus: (): Promise<IpcResult<import('../shared/mcp/types').McpStatus>> =>
      ipcRenderer.invoke('mcp:getStatus'),
    setEnabled: (enabled: boolean): Promise<IpcResult<import('../shared/mcp/types').McpStatus>> =>
      ipcRenderer.invoke('mcp:setEnabled', enabled),
    regenerateToken: (): Promise<IpcResult<import('../shared/mcp/types').McpStatus>> =>
      ipcRenderer.invoke('mcp:regenerateToken'),
    peekProject: (projectPath: string): Promise<IpcResult<ProjectData>> =>
      ipcRenderer.invoke('mcp:peekProject', projectPath),
    exportPath: (title: string, ext: string): Promise<IpcResult<string>> =>
      ipcRenderer.invoke('mcp:exportPath', { title, ext }),
    onToolCall: (
      run: (name: string, args: Record<string, any>) => Promise<{ ok: boolean; message: string; data?: string }>
    ): (() => void) => {
      const handler = async (_event: any, call: { id: string; name: string; args: Record<string, any> }) => {
        let outcome: { ok: boolean; message: string; data?: string }
        try {
          outcome = await run(call.name, call.args)
        } catch (err: any) {
          outcome = { ok: false, message: err?.message || String(err) }
        }
        ipcRenderer.send('mcp:tool-result', { id: call.id, outcome })
      }
      ipcRenderer.on('mcp:tool-call', handler)
      return () => {
        ipcRenderer.removeListener('mcp:tool-call', handler)
      }
    }
  },

// ==================== APP LIFECYCLE & CONTROLLED CLOSE API ====================
  onPrepareToClose: (
    callback: (payload?: { closeRequestId?: string }) => Promise<{ success: boolean; error?: string } | void> | void
  ): (() => void) => {
    const handler = async (_event: any, payload?: { closeRequestId?: string }) => {
      const closeRequestId = payload?.closeRequestId
      try {
        const res = await callback(payload)
        if (res && typeof res === 'object') {
          ipcRenderer.send('app:close-flush-completed', { ...res, closeRequestId })
        } else {
          ipcRenderer.send('app:close-flush-completed', { success: true, closeRequestId })
        }
      } catch (err: any) {
        ipcRenderer.send('app:close-flush-completed', {
          success: false,
          error: err?.message || String(err),
          closeRequestId
        })
      }
    }
    ipcRenderer.on('app:prepare-to-close', handler)
    return () => {
      ipcRenderer.removeListener('app:prepare-to-close', handler)
    }
  },

  sendCloseFlushCompleted: (result: { success: boolean; error?: string; closeRequestId?: string }): void => {
    ipcRenderer.send('app:close-flush-completed', result)
  }
}

if (typeof contextBridge !== 'undefined' && contextBridge?.exposeInMainWorld) {
  contextBridge.exposeInMainWorld('vrigoApi', api)
}
