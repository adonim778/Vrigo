import { ipcMain, dialog, BrowserWindow, shell } from 'electron'
import type { ThemeSetting } from '../shared/themes'
import fs from 'fs'
import { exec } from 'child_process'
import { ProjectService } from './services/ProjectService'
import { AtomicFileService } from './services/AtomicFileService'
import { SettingsService } from './services/SettingsService'
import { StorageService } from './services/StorageService'
import { ExportService } from './services/ExportService'
import { AIService } from './services/ai/AIService'
import { ImportService } from './services/ImportService'
import { MigrationService } from './services/MigrationService'
import { UpdateService } from './services/UpdateService'
import {
  Chapter,
  CreateProjectParams,
  IpcResult,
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
  VrigoSettings,
  Language,
  EditorPreferences,
  AISettings,
  BackupPreferences,
  AIRequestPayload,
  AIResponse,
  ContinuityReport,
  ImportOptions,
  ImportResult,
  ProjectMetadata,
  AIModelInfo,
  AIChatMessage,
  AIActionProposal,
  AIStreamChunk,
  AIDocumentContext,
  CustomNameList,
  InstallationDetectionResult,
  ProjectMigrationResult,
  SystemUpdateResult,
  Bookshelf,
  DEFAULT_BOOKSHELF_ID
} from './types'

let cachedSystemFonts: string[] | null = null

export function registerIpcHandlers(mainWindow: BrowserWindow): void {
  // Folder picker dialog
  ipcMain.handle('dialog:selectDirectory', async (): Promise<IpcResult<string | null>> => {
    try {
      const result = await dialog.showOpenDialog(mainWindow, {
        title: 'Select Project Directory',
        properties: ['openDirectory', 'createDirectory']
      })
      if (result.canceled || result.filePaths.length === 0) {
        return { success: true, data: null }
      }
      return { success: true, data: result.filePaths[0] }
    } catch (err: any) {
      return { success: false, error: `Failed to open directory dialog: ${err.message}` }
    }
  })

  // System Fonts Detection
  ipcMain.handle('system:getFonts', async (): Promise<IpcResult<string[]>> => {
    if (cachedSystemFonts && cachedSystemFonts.length > 0) {
      return { success: true, data: cachedSystemFonts }
    }
    const CURATED_FONTS = [
      'Georgia',
      'Garamond',
      'Palatino Linotype',
      'Book Antiqua',
      'Cambria',
      'Times New Roman',
      'Baskerville',
      'Merriweather',
      'Lora',
      'Charter',
      'Sitka Text',
      'Bookman Old Style',
      'Constantia',
      'Century Schoolbook',
      'Arial',
      'Calibri',
      'Segoe UI',
      'Verdana',
      'Trebuchet MS',
      'Candara',
      'Corbel',
      'Optima',
      'Helvetica Neue',
      'Courier New',
      'Consolas'
    ]

    try {
      if (process.platform === 'win32') {
        const detected = await new Promise<string[]>((resolve) => {
          const cmd = `powershell -NoProfile -Command "Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts', 'HKCU:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts' -ErrorAction SilentlyContinue | Get-Member -MemberType NoteProperty | Select-Object -ExpandProperty Name"`
          exec(cmd, { timeout: 4000, windowsHide: true }, (err, stdout) => {
            if (err || !stdout) return resolve([])
            const raw = stdout.split(/\r?\n/)
            const cleaned = raw
              .map((name) =>
                name
                  .replace(/\s*\([^)]*\)/g, '')
                  .replace(/\s*&(.*)$/g, '')
                  .trim()
              )
              .filter((name) => {
                if (!name || name.length < 2) return false
                if (/^(marlett|webdings|wingdings|symbol|segmdl2|hololens)/i.test(name)) return false
                return true
              })
            resolve(cleaned)
          })
        })
        const combined = Array.from(new Set([...CURATED_FONTS, ...detected]))
        combined.sort((a, b) => a.localeCompare(b))
        cachedSystemFonts = combined
        return { success: true, data: combined }
      }
      return { success: true, data: CURATED_FONTS }
    } catch {
      return { success: true, data: CURATED_FONTS }
    }
  })

  // Create project
  ipcMain.handle(
    'project:create',
    async (_event, params: CreateProjectParams): Promise<IpcResult<ProjectData>> => {
      try {
        const settings = await SettingsService.getSettings()
        const project = await ProjectService.createProject(params)
        await SettingsService.addRecentProject({
          id: project.metadata.id,
          title: project.metadata.title,
          author: project.metadata.author,
          path: project.path,
          cover: project.metadata.cover,
          projectType: project.metadata.projectType,
          bookshelfId: settings.activeBookshelfId || DEFAULT_BOOKSHELF_ID
        })
        return { success: true, data: project }
      } catch (err: any) {
        return { success: false, error: err.message || 'Failed to create project.' }
      }
    }
  )

  // Open project
  ipcMain.handle(
    'project:open',
    async (_event, projectPath?: string): Promise<IpcResult<ProjectData | null>> => {
      try {
        const settings = await SettingsService.getSettings()
        let targetPath = projectPath
        if (!targetPath) {
          const result = await dialog.showOpenDialog(mainWindow, {
            title: 'Open Existing Vrigo Project',
            properties: ['openDirectory']
          })
          if (result.canceled || result.filePaths.length === 0) {
            return { success: true, data: null }
          }
          targetPath = result.filePaths[0]
        }

        const project = await ProjectService.loadProject(targetPath)
        await SettingsService.addRecentProject({
          id: project.metadata.id,
          title: project.metadata.title,
          author: project.metadata.author,
          path: project.path,
          cover: project.metadata.cover,
          projectType: project.metadata.projectType,
          bookshelfId: SettingsService.resolveBookshelfIdForPath(
            project.path,
            settings.bookshelves,
            settings.booksDirectory
          )
        })
        return { success: true, data: project }
      } catch (err: any) {
        return { success: false, error: err.message || 'Failed to open project.' }
      }
    }
  )

  // Create chapter
  ipcMain.handle(
    'project:createChapter',
    async (
      _event,
      { projectPath, title }: { projectPath: string; title: string }
    ): Promise<IpcResult<Chapter>> => {
      try {
        const chapter = await ProjectService.createChapter(projectPath, title)
        return { success: true, data: chapter }
      } catch (err: any) {
        return { success: false, error: err.message || 'Failed to create chapter.' }
      }
    }
  )

  // Update chapter
  ipcMain.handle(
    'project:updateChapter',
    async (
      _event,
      { projectPath, chapterId, title }: { projectPath: string; chapterId: string; title: string }
    ): Promise<IpcResult<Chapter>> => {
      try {
        const chapter = await ProjectService.updateChapter(projectPath, chapterId, title)
        return { success: true, data: chapter }
      } catch (err: any) {
        return { success: false, error: err.message || 'Failed to update chapter.' }
      }
    }
  )

  // Create scene
  ipcMain.handle(
    'project:createScene',
    async (
      _event,
      {
        projectPath,
        chapterId,
        title,
        synopsis,
        status
      }: {
        projectPath: string
        chapterId: string
        title: string
        synopsis?: string
        status?: SceneStatus
      }
    ): Promise<IpcResult<Scene>> => {
      try {
        const scene = await ProjectService.createScene(
          projectPath,
          chapterId,
          title,
          synopsis,
          status
        )
        return { success: true, data: scene }
      } catch (err: any) {
        return { success: false, error: err.message || 'Failed to create scene.' }
      }
    }
  )

  // Update scene
  ipcMain.handle(
    'project:updateScene',
    async (
      _event,
      { projectPath, scene }: { projectPath: string; scene: Scene }
    ): Promise<IpcResult<Scene>> => {
      try {
        const updated = await ProjectService.updateScene(projectPath, scene)
        return { success: true, data: updated }
      } catch (err: any) {
        return { success: false, error: err.message || 'Failed to update scene.' }
      }
    }
  )

  // Reorder chapters
  ipcMain.handle(
    'project:reorderChapters',
    async (
      _event,
      { projectPath, chapterIds }: { projectPath: string; chapterIds: string[] }
    ): Promise<IpcResult<Chapter[]>> => {
      try {
        const chapters = await ProjectService.reorderChapters(projectPath, chapterIds)
        return { success: true, data: chapters }
      } catch (err: any) {
        return { success: false, error: err.message || 'Failed to reorder chapters.' }
      }
    }
  )

  // Reorder scenes
  ipcMain.handle(
    'project:reorderScenes',
    async (
      _event,
      {
        projectPath,
        chapterId,
        sceneIds
      }: { projectPath: string; chapterId: string; sceneIds: string[] }
    ): Promise<IpcResult<Scene[]>> => {
      try {
        const scenes = await ProjectService.reorderScenes(projectPath, chapterId, sceneIds)
        return { success: true, data: scenes }
      } catch (err: any) {
        return { success: false, error: err.message || 'Failed to reorder scenes.' }
      }
    }
  )

  // Move scene within or across chapters
  ipcMain.handle(
    'project:moveScene',
    async (
      _event,
      {
        projectPath,
        sourceChapterId,
        targetChapterId,
        sceneId,
        targetIndex
      }: {
        projectPath: string
        sourceChapterId: string
        targetChapterId: string
        sceneId: string
        targetIndex?: number
      }
    ): Promise<
      IpcResult<{
        sourceScenes: Scene[]
        targetScenes: Scene[]
        movedScene: Scene
      }>
    > => {
      try {
        const result = await ProjectService.moveScene(
          projectPath,
          sourceChapterId,
          targetChapterId,
          sceneId,
          targetIndex
        )
        return { success: true, data: result }
      } catch (err: any) {
        return { success: false, error: err.message || 'Failed to move scene.' }
      }
    }
  )

  // Duplicate scene
  ipcMain.handle(
    'project:duplicateScene',
    async (
      _event,
      { projectPath, chapterId, sceneId }: { projectPath: string; chapterId: string; sceneId: string }
    ): Promise<IpcResult<Scene>> => {
      try {
        const scene = await ProjectService.duplicateScene(projectPath, chapterId, sceneId)
        return { success: true, data: scene }
      } catch (err: any) {
        return { success: false, error: err.message || 'Failed to duplicate scene.' }
      }
    }
  )

  // Delete scene
  ipcMain.handle(
    'project:deleteScene',
    async (
      _event,
      { projectPath, chapterId, sceneId }: { projectPath: string; chapterId: string; sceneId: string }
    ): Promise<IpcResult<Scene[]>> => {
      try {
        const remaining = await ProjectService.deleteScene(projectPath, chapterId, sceneId)
        return { success: true, data: remaining }
      } catch (err: any) {
        return { success: false, error: err.message || 'Failed to delete scene.' }
      }
    }
  )

  // Duplicate chapter
  ipcMain.handle(
    'project:duplicateChapter',
    async (
      _event,
      { projectPath, chapterId }: { projectPath: string; chapterId: string }
    ): Promise<IpcResult<{ chapter: Chapter; scenes: Scene[] }>> => {
      try {
        const result = await ProjectService.duplicateChapter(projectPath, chapterId)
        return { success: true, data: result }
      } catch (err: any) {
        return { success: false, error: err.message || 'Failed to duplicate chapter.' }
      }
    }
  )

  // Delete chapter
  ipcMain.handle(
    'project:deleteChapter',
    async (
      _event,
      { projectPath, chapterId }: { projectPath: string; chapterId: string }
    ): Promise<IpcResult<Chapter[]>> => {
      try {
        const remaining = await ProjectService.deleteChapter(projectPath, chapterId)
        return { success: true, data: remaining }
      } catch (err: any) {
        return { success: false, error: err.message || 'Failed to delete chapter.' }
      }
    }
  )

  // Settings & Recent Projects
  ipcMain.handle(
    'settings:updateRecentSession',
    async (
      _event,
      {
        projectPath,
        sessionData
      }: {
        projectPath: string
        sessionData: {
          lastChapterTitle?: string
          lastSceneTitle?: string
          lastChapterId?: string
          lastSceneId?: string
          lastSceneWords?: number
          totalWordCount?: number
        }
      }
    ): Promise<IpcResult<RecentProject[]>> => {
      try {
        const updated = await SettingsService.updateRecentSession(projectPath, sessionData)
        return { success: true, data: updated }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'settings:removeRecent',
    async (_event, projectPath: string): Promise<IpcResult<RecentProject[]>> => {
      try {
        const updated = await SettingsService.removeRecentProject(projectPath)
        return { success: true, data: updated }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  // ==========================================
  // STORY BIBLE: CHARACTERS
  // ==========================================

  ipcMain.handle(
    'story:saveCharacter',
    async (
      _event,
      { projectPath, character }: { projectPath: string; character: Character }
    ): Promise<IpcResult<Character>> => {
      try {
        const saved = await ProjectService.saveCharacter(projectPath, character)
        return { success: true, data: saved }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'story:deleteCharacter',
    async (
      _event,
      { projectPath, characterId }: { projectPath: string; characterId: string }
    ): Promise<IpcResult<{ success: boolean; unlinkedSceneCount: number }>> => {
      try {
        const res = await ProjectService.deleteCharacter(projectPath, characterId)
        return { success: true, data: res }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'story:duplicateCharacter',
    async (
      _event,
      { projectPath, characterId }: { projectPath: string; characterId: string }
    ): Promise<IpcResult<Character>> => {
      try {
        const duplicated = await ProjectService.duplicateCharacter(projectPath, characterId)
        return { success: true, data: duplicated }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'story:saveRelationship',
    async (
      _event,
      { projectPath, relationship }: { projectPath: string; relationship: CharacterRelationship }
    ): Promise<IpcResult<CharacterRelationship>> => {
      try {
        const saved = await ProjectService.saveRelationship(projectPath, relationship)
        return { success: true, data: saved }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'story:deleteRelationship',
    async (
      _event,
      { projectPath, relationshipId }: { projectPath: string; relationshipId: string }
    ): Promise<IpcResult<boolean>> => {
      try {
        const ok = await ProjectService.deleteRelationship(projectPath, relationshipId)
        return { success: true, data: ok }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  // ==========================================
  // STORY BIBLE: LOCATIONS
  // ==========================================

  ipcMain.handle(
    'story:saveLocation',
    async (
      _event,
      { projectPath, location }: { projectPath: string; location: Location }
    ): Promise<IpcResult<Location>> => {
      try {
        const saved = await ProjectService.saveLocation(projectPath, location)
        return { success: true, data: saved }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'story:deleteLocation',
    async (
      _event,
      { projectPath, locationId }: { projectPath: string; locationId: string }
    ): Promise<IpcResult<{ success: boolean; unlinkedSceneCount: number }>> => {
      try {
        const res = await ProjectService.deleteLocation(projectPath, locationId)
        return { success: true, data: res }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'story:duplicateLocation',
    async (
      _event,
      { projectPath, locationId }: { projectPath: string; locationId: string }
    ): Promise<IpcResult<Location>> => {
      try {
        const duplicated = await ProjectService.duplicateLocation(projectPath, locationId)
        return { success: true, data: duplicated }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  // ==========================================
  // STORY BIBLE: IDEAS
  // ==========================================

  ipcMain.handle(
    'story:saveIdea',
    async (
      _event,
      { projectPath, idea }: { projectPath: string; idea: Idea }
    ): Promise<IpcResult<Idea>> => {
      try {
        const saved = await ProjectService.saveIdea(projectPath, idea)
        return { success: true, data: saved }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'story:deleteIdea',
    async (
      _event,
      { projectPath, ideaId }: { projectPath: string; ideaId: string }
    ): Promise<IpcResult<boolean>> => {
      try {
        const ok = await ProjectService.deleteIdea(projectPath, ideaId)
        return { success: true, data: ok }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  // ==========================================
  // STORY BIBLE: NOTES
  // ==========================================

  ipcMain.handle(
    'story:saveNote',
    async (
      _event,
      { projectPath, note }: { projectPath: string; note: Note }
    ): Promise<IpcResult<Note>> => {
      try {
        const saved = await ProjectService.saveNote(projectPath, note)
        return { success: true, data: saved }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'story:deleteNote',
    async (
      _event,
      { projectPath, noteId }: { projectPath: string; noteId: string }
    ): Promise<IpcResult<boolean>> => {
      try {
        const ok = await ProjectService.deleteNote(projectPath, noteId)
        return { success: true, data: ok }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  // ==========================================
  // STORY BIBLE: WORLD ENTITIES
  // ==========================================

  ipcMain.handle(
    'story:saveWorldEntity',
    async (
      _event,
      { projectPath, entity }: { projectPath: string; entity: WorldEntity }
    ): Promise<IpcResult<WorldEntity>> => {
      try {
        const saved = await ProjectService.saveWorldEntity(projectPath, entity)
        return { success: true, data: saved }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'story:deleteWorldEntity',
    async (
      _event,
      { projectPath, entityId }: { projectPath: string; entityId: string }
    ): Promise<IpcResult<boolean>> => {
      try {
        const ok = await ProjectService.deleteWorldEntity(projectPath, entityId)
        return { success: true, data: ok }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'story:duplicateWorldEntity',
    async (
      _event,
      { projectPath, entityId }: { projectPath: string; entityId: string }
    ): Promise<IpcResult<WorldEntity>> => {
      try {
        const duplicated = await ProjectService.duplicateWorldEntity(projectPath, entityId)
        return { success: true, data: duplicated }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  // ==========================================
  // TIMELINE: EVENTS
  // ==========================================

  ipcMain.handle(
    'timeline:saveEvent',
    async (
      _event,
      { projectPath, event }: { projectPath: string; event: TimelineEvent }
    ): Promise<IpcResult<TimelineEvent>> => {
      try {
        const saved = await ProjectService.saveTimelineEvent(projectPath, event)
        return { success: true, data: saved }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'timeline:deleteEvent',
    async (
      _event,
      { projectPath, eventId }: { projectPath: string; eventId: string }
    ): Promise<IpcResult<{ success: boolean; relationshipCount: number }>> => {
      try {
        const result = await ProjectService.deleteTimelineEvent(projectPath, eventId)
        return { success: true, data: result }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'timeline:duplicateEvent',
    async (
      _event,
      { projectPath, eventId }: { projectPath: string; eventId: string }
    ): Promise<IpcResult<TimelineEvent>> => {
      try {
        const duplicated = await ProjectService.duplicateTimelineEvent(projectPath, eventId)
        return { success: true, data: duplicated }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'timeline:reorderEvents',
    async (
      _event,
      { projectPath, eventIds }: { projectPath: string; eventIds: string[] }
    ): Promise<IpcResult<TimelineEvent[]>> => {
      try {
        const reordered = await ProjectService.reorderTimelineEvents(projectPath, eventIds)
        return { success: true, data: reordered }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  // ==========================================
  // SNAPSHOTS: VERSION HISTORY
  // ==========================================

  ipcMain.handle(
    'snapshot:create',
    async (
      _event,
      {
        projectPath,
        label,
        trigger
      }: {
        projectPath: string
        label: string
        trigger?: SnapshotTrigger
      }
    ): Promise<IpcResult<Snapshot>> => {
      try {
        const snapshot = await ProjectService.createSnapshot(projectPath, label, trigger)
        return { success: true, data: snapshot }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'snapshot:list',
    async (
      _event,
      { projectPath }: { projectPath: string }
    ): Promise<IpcResult<SnapshotIndexItem[]>> => {
      try {
        const list = await ProjectService.listSnapshots(projectPath)
        return { success: true, data: list }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'snapshot:get',
    async (
      _event,
      { projectPath, snapshotId }: { projectPath: string; snapshotId: string }
    ): Promise<IpcResult<Snapshot>> => {
      try {
        const snapshot = await ProjectService.getSnapshot(projectPath, snapshotId)
        return { success: true, data: snapshot }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'snapshot:restore',
    async (
      _event,
      { projectPath, snapshotId }: { projectPath: string; snapshotId: string }
    ): Promise<IpcResult<ProjectData>> => {
      try {
        const project = await ProjectService.restoreSnapshot(projectPath, snapshotId)
        return { success: true, data: project }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'snapshot:delete',
    async (
      _event,
      { projectPath, snapshotId }: { projectPath: string; snapshotId: string }
    ): Promise<IpcResult<SnapshotIndexItem[]>> => {
      try {
        const remaining = await ProjectService.deleteSnapshot(projectPath, snapshotId)
        return { success: true, data: remaining }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  // ==================== EXPORT HANDLERS ====================

  ipcMain.handle(
    'dialog:saveFile',
    async (
      _event,
      options: { title?: string; defaultPath?: string; filters?: { name: string; extensions: string[] }[] }
    ): Promise<IpcResult<string | null>> => {
      try {
        const result = await dialog.showSaveDialog(mainWindow, {
          title: options.title || 'Export File',
          defaultPath: options.defaultPath,
          filters: options.filters || []
        })
        if (result.canceled || !result.filePath) {
          return { success: true, data: null }
        }
        return { success: true, data: result.filePath }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'export:manuscript',
    async (
      _event,
      { projectPath, options }: { projectPath: string; options: ExportOptions }
    ): Promise<IpcResult<{ outputPath: string; sizeBytes: number }>> => {
      try {
        const project = await ProjectService.loadProject(projectPath)
        const result = await ExportService.exportManuscript(project, options)
        return { success: true, data: result }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  // ==================== BACKUP HANDLERS ====================

  ipcMain.handle(
    'backup:create',
    async (
      _event,
      { projectPath, trigger }: { projectPath: string; trigger?: BackupItem['trigger'] }
    ): Promise<IpcResult<BackupItem>> => {
      try {
        const backup = await ProjectService.createBackup(projectPath, trigger)
        return { success: true, data: backup }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'backup:list',
    async (
      _event,
      { projectPath }: { projectPath: string }
    ): Promise<IpcResult<BackupItem[]>> => {
      try {
        const backups = await ProjectService.listBackups(projectPath)
        return { success: true, data: backups }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'backup:restore',
    async (
      _event,
      { projectPath, backupId }: { projectPath: string; backupId: string }
    ): Promise<IpcResult<ProjectData>> => {
      try {
        const project = await ProjectService.restoreBackup(projectPath, backupId)
        return { success: true, data: project }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'backup:delete',
    async (
      _event,
      { projectPath, backupId }: { projectPath: string; backupId: string }
    ): Promise<IpcResult<BackupItem[]>> => {
      try {
        const remaining = await ProjectService.deleteBackup(projectPath, backupId)
        return { success: true, data: remaining }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  // Settings Handlers
  ipcMain.handle('settings:get', async (): Promise<IpcResult<VrigoSettings>> => {
    try {
      const settings = await SettingsService.getSettings()
      return { success: true, data: settings }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle('settings:save', async (_event, settings: VrigoSettings): Promise<IpcResult<void>> => {
    try {
      await SettingsService.saveSettings(settings)
      return { success: true }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle('settings:setLanguage', async (_event, language: Language): Promise<IpcResult<void>> => {
    try {
      await SettingsService.setLanguage(language)
      return { success: true }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle('settings:setTheme', async (_event, theme: ThemeSetting): Promise<IpcResult<void>> => {
    try {
      await SettingsService.setTheme(theme)
      return { success: true }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle('settings:updateEditorPreferences', async (_event, prefs: Partial<EditorPreferences>): Promise<IpcResult<EditorPreferences>> => {
    try {
      const updated = await SettingsService.updateEditorPreferences(prefs)
      return { success: true, data: updated }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle('settings:updateAi', async (_event, ai: Partial<AISettings>): Promise<IpcResult<AISettings>> => {
    try {
      const updated = await SettingsService.updateAiSettings(ai)
      return { success: true, data: updated }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle('settings:updateBackupPreferences', async (_event, prefs: Partial<BackupPreferences>): Promise<IpcResult<BackupPreferences>> => {
    try {
      const updated = await SettingsService.updateBackupPreferences(prefs)
      return { success: true, data: updated }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle('settings:setTutorialCompleted', async (_event, completed: boolean): Promise<IpcResult<void>> => {
    try {
      await SettingsService.setTutorialCompleted(completed)
      return { success: true }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  // Storage / Books Directory
  ipcMain.handle('storage:getBooksDirectory', async (): Promise<IpcResult<string>> => {
    try {
      const dir = StorageService.getBooksDirectory()
      await StorageService.ensureDirectoryExists(dir)
      return { success: true, data: dir }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle(
    'storage:getDefaultBooksDirectory',
    async (): Promise<IpcResult<string>> => {
      try {
        const dir = StorageService.getDefaultBooksDirectory()
        return { success: true, data: dir }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle('storage:setBooksDirectory', async (_event, newDir: string): Promise<IpcResult<string>> => {
    try {
      // Validate & persist as the default bookshelf root
      const validated = await StorageService.setBooksDirectory(newDir)
      await SettingsService.updateBooksDirectory(validated)
      // Re-mount the ACTIVE bookshelf so a custom shelf is not silently unmounted
      const active = await SettingsService.getActiveBookshelf()
      const mounted = await StorageService.setBooksDirectory(active.resolvedPath)
      return { success: true, data: mounted }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle('storage:resetBooksDirectory', async (): Promise<IpcResult<string>> => {
    try {
      const defaultDir = await StorageService.setBooksDirectory(null)
      await SettingsService.updateBooksDirectory(undefined)
      // Re-mount the ACTIVE bookshelf (may be a custom shelf pointing elsewhere)
      const active = await SettingsService.getActiveBookshelf()
      const mounted = await StorageService.setBooksDirectory(active.resolvedPath)
      return { success: true, data: mounted }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle('shell:showItemInFolder', async (_event, targetPath: string): Promise<IpcResult<boolean>> => {
    try {
      if (typeof targetPath !== 'string' || !targetPath.trim() || !fs.existsSync(targetPath)) {
        return { success: false, error: 'File not found' }
      }
      shell.showItemInFolder(targetPath)
      return { success: true, data: true }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle('storage:openBooksDirectory', async (_event, customPath?: string): Promise<IpcResult<boolean>> => {
    try {
      const targetDir = customPath || StorageService.getBooksDirectory()
      await StorageService.ensureDirectoryExists(targetDir)
      const errorMsg = await shell.openPath(targetDir)
      if (errorMsg) {
        return { success: false, error: errorMsg }
      }
      return { success: true, data: true }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  // ─── Bookshelves (Obsidian-style vault switching) ───

  const bookshelfSnapshot = async (options?: { adoptScan?: boolean }) => {
    const settings = await SettingsService.getSettings()
    const shelves = settings.bookshelves || []
    const activeBookshelfId = settings.activeBookshelfId || DEFAULT_BOOKSHELF_ID

    let booksDirectory: string
    let discoveredCount = 0
    if (options?.adoptScan) {
      // Mount the shelf folder and adopt books found on disk
      const active = await SettingsService.getActiveBookshelf()
      booksDirectory = await StorageService.setBooksDirectory(active.resolvedPath)
      await StorageService.ensureDirectoryExists(booksDirectory)
      const found = await StorageService.listProjectFolders(booksDirectory)
      const knownByPath = new Set(settings.recentProjects.map((p) => p.path))
      const newBooks = found
        .filter((f) => !knownByPath.has(f.path))
        .map((f) => ({ ...f, bookshelfId: activeBookshelfId }))
      if (newBooks.length > 0) {
        await SettingsService.upsertLibraryBooks(newBooks)
        discoveredCount = newBooks.length
      }
      // Also re-assign existing books that physically live inside this shelf folder
      const settingsAfterScan = await SettingsService.getSettings()
      let ownershipChanged = false
      for (const f of found) {
        const owner = SettingsService.resolveBookshelfIdForPath(
          f.path,
          settingsAfterScan.bookshelves,
          settingsAfterScan.booksDirectory
        )
        const entry = settingsAfterScan.recentProjects.find((p) => p.path === f.path)
        const currentOwner = entry?.bookshelfId || DEFAULT_BOOKSHELF_ID
        if (entry && currentOwner !== owner && owner === activeBookshelfId) {
          entry.bookshelfId = owner
          ownershipChanged = true
        }
      }
      if (ownershipChanged) {
        await SettingsService.saveSettings(settingsAfterScan)
      }
      settings.recentProjects = settingsAfterScan.recentProjects
    } else {
      const { resolvedPath } = await SettingsService.getActiveBookshelf()
      booksDirectory = resolvedPath
    }

    return {
      bookshelves: shelves,
      activeBookshelfId,
      recentProjects: settings.recentProjects,
      booksDirectory,
      discoveredCount
    }
  }

  ipcMain.handle(
    'bookshelf:list',
    async (): Promise<IpcResult<Awaited<ReturnType<typeof bookshelfSnapshot>>>> => {
      try {
        return { success: true, data: await bookshelfSnapshot() }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'bookshelf:add',
    async (
      _event,
      { name, path: shelfPath }: { name: string; path: string }
    ): Promise<IpcResult<Awaited<ReturnType<typeof bookshelfSnapshot>>>> => {
      try {
        await SettingsService.addBookshelf({ name, path: shelfPath })
        return { success: true, data: await bookshelfSnapshot() }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'bookshelf:remove',
    async (_event, id: string): Promise<IpcResult<Awaited<ReturnType<typeof bookshelfSnapshot>>>> => {
      try {
        const wasActive = (await SettingsService.getActiveBookshelf()).shelf.id === id
        await SettingsService.removeBookshelf(id)
        if (wasActive) {
          // Removing the active shelf: remount the default shelf folder
          const active = await SettingsService.getActiveBookshelf()
          await StorageService.setBooksDirectory(active.resolvedPath)
        }
        return { success: true, data: await bookshelfSnapshot() }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'bookshelf:switch',
    async (_event, id: string): Promise<IpcResult<Awaited<ReturnType<typeof bookshelfSnapshot>>>> => {
      try {
        await SettingsService.setActiveBookshelf(id)
        return { success: true, data: await bookshelfSnapshot({ adoptScan: true }) }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'bookshelf:scan',
    async (_event, id?: string): Promise<IpcResult<Awaited<ReturnType<typeof bookshelfSnapshot>>>> => {
      try {
        if (id) await SettingsService.setActiveBookshelf(id)
        return { success: true, data: await bookshelfSnapshot({ adoptScan: true }) }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  // Project Rename & Delete
  ipcMain.handle(
    'project:rename',
    async (
      _event,
      { projectPath, title, author }: { projectPath: string; title: string; author?: string }
    ): Promise<IpcResult<ProjectMetadata>> => {
      try {
        const metadata = await ProjectService.renameProject(projectPath, title, author)
        await SettingsService.updateRecentProjectTitle(projectPath, title, author)
        return { success: true, data: metadata }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'project:updateCover',
    async (
      _event,
      { projectPath, cover }: { projectPath: string; cover: import('./types').BookCover }
    ): Promise<IpcResult<ProjectMetadata>> => {
      try {
        const metadata = await ProjectService.updateProjectCover(projectPath, cover)
        await SettingsService.updateRecentProjectCover(projectPath, cover)
        return { success: true, data: metadata }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle('project:delete', async (_event, projectPath: string): Promise<IpcResult<void>> => {
    try {
      await ProjectService.deleteProject(projectPath)
      await SettingsService.removeRecentProject(projectPath)
      return { success: true }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  // AI Assistant Handlers
  ipcMain.handle('ai:getStatus', async (): Promise<IpcResult<{ enabled: boolean; configured: boolean; provider: string; model: string; error?: string }>> => {
    try {
      const status = await AIService.getStatus()
      return { success: true, data: status }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle('ai:listModels', async (): Promise<IpcResult<AIModelInfo[]>> => {
    try {
      const models = await AIService.listModels()
      return { success: true, data: models }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle(
    'ai:streamChat',
    async (
      event,
      {
        sessionId,
        messages,
        documentContext
      }: {
        sessionId: string
        messages: AIChatMessage[]
        documentContext?: AIDocumentContext
      }
    ): Promise<IpcResult<{ text: string; thinking?: string; proposal?: AIActionProposal }>> => {
      try {
        const result = await AIService.streamChat(
          sessionId,
          messages,
          documentContext,
          (chunk: AIStreamChunk) => {
            if (!event.sender.isDestroyed()) {
              event.sender.send('ai:streamChunk', chunk)
            }
          }
        )
        return { success: true, data: result }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle('ai:abortStream', async (_event, sessionId: string): Promise<IpcResult<void>> => {
    try {
      AIService.abortStream(sessionId)
      return { success: true }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle('ai:executeAction', async (_event, payload: AIRequestPayload): Promise<IpcResult<AIResponse>> => {
    try {
      const response = await AIService.executeAction(payload)
      return { success: true, data: response }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle('ai:quickFix', async (_event, text: string): Promise<IpcResult<string>> => {
    try {
      const fixed = await AIService.quickFixText(text)
      return { success: true, data: fixed }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle(
    'ai:generateCoverSymbol',
    async (_event, { prompt }: { prompt: string }): Promise<IpcResult<string>> => {
      try {
        const svg = await AIService.generateCoverSymbol(prompt)
        return { success: true, data: svg }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'ai:extractCharacterEvidence',
    async (
      _event,
      { sceneText, characterName }: { sceneText: string; characterName: string }
    ): Promise<IpcResult<Partial<Character>>> => {
      try {
        const evidence = await AIService.extractCharacterEvidence(sceneText, characterName)
        return { success: true, data: evidence }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle('ai:checkContinuity', async (_event, projectPath: string): Promise<IpcResult<ContinuityReport>> => {
    try {
      const report = await AIService.checkContinuity(projectPath)
      return { success: true, data: report }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  // Persistent Project AI Warnings Handlers
  ipcMain.handle('project:getWarnings', async (_event, projectPath: string): Promise<IpcResult<AIWarning[]>> => {
    try {
      const warnings = await ProjectService.getWarnings(projectPath)
      return { success: true, data: warnings }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle(
    'project:saveWarnings',
    async (_event, { projectPath, warnings }: { projectPath: string; warnings: AIWarning[] }): Promise<IpcResult<AIWarning[]>> => {
      try {
        const saved = await ProjectService.saveWarnings(projectPath, warnings)
        return { success: true, data: saved }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'project:dismissWarning',
    async (_event, { projectPath, warningId }: { projectPath: string; warningId: string }): Promise<IpcResult<void>> => {
      try {
        await ProjectService.dismissWarning(projectPath, warningId)
        return { success: true }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  // Manuscript Import Handlers
  ipcMain.handle('dialog:selectImportFile', async (): Promise<IpcResult<string | null>> => {
    try {
      const result = await dialog.showOpenDialog(mainWindow, {
        title: 'Select Manuscript File to Import',
        filters: [
          { name: 'Supported Files (*.txt, *.md, *.docx)', extensions: ['txt', 'md', 'markdown', 'docx'] },
          { name: 'Microsoft Word (*.docx)', extensions: ['docx'] },
          { name: 'Markdown (*.md)', extensions: ['md', 'markdown'] },
          { name: 'Plain Text (*.txt)', extensions: ['txt'] },
          { name: 'All Files', extensions: ['*'] }
        ],
        properties: ['openFile']
      })
      if (result.canceled || result.filePaths.length === 0) {
        return { success: true, data: null }
      }
      return { success: true, data: result.filePaths[0] }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle(
    'import:file',
    async (_event, { projectPath, options }: { projectPath: string; options: ImportOptions }): Promise<IpcResult<ImportResult>> => {
      try {
        const result = await ImportService.importFile(projectPath, options)
        return { success: true, data: result }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  // ==========================================
  // WHEELS: CUSTOM NAME LISTS
  // ==========================================

  ipcMain.handle(
    'wheels:saveList',
    async (
      _event,
      { projectPath, list }: { projectPath: string; list: CustomNameList }
    ): Promise<IpcResult<CustomNameList>> => {
      try {
        const saved = await ProjectService.saveCustomNameList(projectPath, list)
        return { success: true, data: saved }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'wheels:deleteList',
    async (
      _event,
      { projectPath, listId }: { projectPath: string; listId: string }
    ): Promise<IpcResult<boolean>> => {
      try {
        const ok = await ProjectService.deleteCustomNameList(projectPath, listId)
        return { success: true, data: ok }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'wheels:loadLists',
    async (
      _event,
      { projectPath }: { projectPath: string }
    ): Promise<IpcResult<CustomNameList[]>> => {
      try {
        const lists = await ProjectService.loadCustomNameLists(projectPath)
        return { success: true, data: lists }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'wheels:loadDeletedBuiltin',
    async (
      _event,
      { projectPath }: { projectPath: string }
    ): Promise<IpcResult<string[]>> => {
      try {
        const deleted = await ProjectService.loadDeletedBuiltinItems(projectPath)
        return { success: true, data: deleted }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'wheels:saveDeletedBuiltin',
    async (
      _event,
      { projectPath, deletedIds }: { projectPath: string; deletedIds: string[] }
    ): Promise<IpcResult<boolean>> => {
      try {
        const ok = await ProjectService.saveDeletedBuiltinItems(projectPath, deletedIds)
        return { success: true, data: ok }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'wheels:selectImportFile',
    async (): Promise<IpcResult<{ filePath: string; content: string; ext: string } | null>> => {
      try {
        const result = await dialog.showOpenDialog(mainWindow, {
          title: 'İçe Aktarılacak İsim Listesini Seç',
          filters: [
            { name: 'İsim Listeleri (*.txt, *.json)', extensions: ['txt', 'json'] },
            { name: 'Metin Dosyaları (*.txt)', extensions: ['txt'] },
            { name: 'JSON Dosyaları (*.json)', extensions: ['json'] },
            { name: 'Tüm Dosyalar', extensions: ['*'] }
          ],
          properties: ['openFile']
        })
        if (result.canceled || result.filePaths.length === 0) {
          return { success: true, data: null }
        }
        const filePath = result.filePaths[0]
        const ext = filePath.endsWith('.json') ? 'json' : 'txt'
        const content = await fs.promises.readFile(filePath, 'utf8')
        return { success: true, data: { filePath, content, ext } }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'wheels:exportFile',
    async (
      _event,
      { defaultName, content, ext }: { defaultName: string; content: string; ext: 'txt' | 'json' }
    ): Promise<IpcResult<string | null>> => {
      try {
        const filter =
          ext === 'json'
            ? { name: 'JSON Dosyası (*.json)', extensions: ['json'] }
            : { name: 'Metin Dosyası (*.txt)', extensions: ['txt'] }

        const result = await dialog.showSaveDialog(mainWindow, {
          title: 'İsim Listesini Dışa Aktar',
          defaultPath: `${defaultName}.${ext}`,
          filters: [filter, { name: 'Tüm Dosyalar', extensions: ['*'] }]
        })

        if (result.canceled || !result.filePath) {
          return { success: true, data: null }
        }

        await AtomicFileService.writeAtomic(result.filePath, content)
        return { success: true, data: result.filePath }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  // ==================== PROJECT ARCHIVE API ====================
  ipcMain.handle(
    'project:updateArchiveStatus',
    async (
      _event,
      { projectPath, isArchived }: { projectPath: string; isArchived: boolean }
    ): Promise<IpcResult<ProjectMetadata>> => {
      try {
        const metadata = await ProjectService.updateProjectArchiveStatus(projectPath, isArchived)
        return { success: true, data: metadata }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  // ==================== MIGRATION & UPDATE API ====================
  ipcMain.handle(
    'migration:check',
    async (
      _event,
      { projectPath }: { projectPath?: string } = {}
    ): Promise<IpcResult<{ needsMigration: boolean; projectPath?: string }>> => {
      try {
        if (projectPath) {
          const needed = await MigrationService.isMigrationNeeded(projectPath)
          return { success: true, data: { needsMigration: needed, projectPath } }
        }
        const detection = await UpdateService.detectExistingInstallation()
        const hasNeeds = detection.projects.some((p) => p.needsMigration)
        return { success: true, data: { needsMigration: hasNeeds } }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle(
    'migration:migrateProject',
    async (_event, projectPath: string): Promise<IpcResult<ProjectMigrationResult>> => {
      try {
        const res = await MigrationService.migrateProject(projectPath)
        return { success: true, data: res }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    }
  )

  ipcMain.handle('migration:migrateAll', async (): Promise<IpcResult<ProjectMigrationResult[]>> => {
    try {
      const res = await MigrationService.migrateAllProjects()
      return { success: true, data: res }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle('update:detectInstallation', async (): Promise<IpcResult<InstallationDetectionResult>> => {
    try {
      const res = await UpdateService.detectExistingInstallation()
      return { success: true, data: res }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle('update:performUpdate', async (): Promise<IpcResult<SystemUpdateResult>> => {
    try {
      const res = await UpdateService.performUpdate()
      return { success: true, data: res }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle('update:rollbackUpdate', async (_event, backupPath: string): Promise<IpcResult<boolean>> => {
    try {
      const res = await UpdateService.restoreSystemBackup(backupPath)
      return { success: true, data: res }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })
}
