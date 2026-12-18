import { isSupportedLanguage } from '../../shared/i18n/languages'
import { normalizeTheme, type ThemeSetting } from '../../shared/themes'
import path from 'path'
import { app } from 'electron'
import { AtomicFileService } from './AtomicFileService'
import { findProjectManifest } from './projectFiles'
import { StorageService } from './StorageService'
import { VrigoSettings, RecentProject, Language, EditorPreferences, AISettings, BackupPreferences, Bookshelf, LibraryFolder, DEFAULT_BOOKSHELF_ID } from '../types'

// İlk kurulumda arayüz dili işletim sistemi diline göre seçilir (Türkçe sistem -> tr).
function detectDefaultLanguage(): Language {
  try {
    return app.getLocale().toLowerCase().startsWith('tr') ? 'tr' : 'en'
  } catch {
    return 'en'
  }
}

const DEFAULT_SETTINGS: VrigoSettings = {
  recentProjects: [],
  theme: 'dark',
  get language(): Language {
    return detectDefaultLanguage()
  },
  editorPreferences: {
    fontFamily: 'serif',
    fontSize: 16,
    lineHeight: 1.7,
    paragraphSpacing: 1.7,
    textAlign: 'left',
    focusDimming: true
  },
  ai: {
    enabled: true,
    provider: 'ollama',
    model: 'qwen3.5:9b',
    apiKey: '',
    endpoint: 'http://localhost:11434',
    thinkingEnabled: true,
    thinkingLevel: 'medium',
    thinkingBudget: 4096,
    permissions: {
      allowDocumentEdit: true,
      allowAppControl: true
    },
    characterHighlight: true,
    aiWarningsEnabled: true,
    warningSound: true,
    consistencyWarnings: true,
    writingMode: 'standard',
    maxContextTokens: 8192
  },
  backupPreferences: {
    maxBackups: 10
  },
  tutorialCompleted: false,
  animationsEnabled: true,
  shortcuts: {
    toggleAiPanel: 'Ctrl+J',
    toggleSidebar: 'Ctrl+\\',
    focusMode: 'F11',
    quickFix: 'Ctrl+Shift+D'
  },
  writingMacros: [
    {
      id: 'macro_dialogue_quote',
      name: 'Konuşma (Tırnak)',
      shortcut: 'Ctrl+"',
      template: '“|”',
      description: 'Tırnak içi diyalog ekler ve imleci ortaya yerleştirir'
    },
    {
      id: 'macro_dialogue_dash',
      name: 'Konuşma (Uzun Çizgi)',
      shortcut: 'Ctrl+-',
      template: '— “|”',
      description: 'Uzun çizgi ve tırnaklı diyalog şablonu'
    },
    {
      id: 'macro_brackets',
      name: 'Köşeli Parantez',
      shortcut: 'Alt+[',
      template: '[|]',
      description: 'Yazar notu köşeli parantezi'
    }
  ],
  authorName: '',
  libraryFolders: [],
  libraryBookOrder: [],
  bookshelves: [
    { id: DEFAULT_BOOKSHELF_ID, name: 'My Bookshelf', isDefault: true, createdAt: '' }
  ],
  activeBookshelfId: DEFAULT_BOOKSHELF_ID
}

export class SettingsService {
  static getDefaultSettings(): VrigoSettings {
    return JSON.parse(JSON.stringify(DEFAULT_SETTINGS))
  }

  private static getSettingsPath(): string {
    // In test environment or when app is not ready, fallback gracefully
    const userData = app?.getPath ? app.getPath('userData') : process.cwd()
    return path.join(userData, 'settings.json')
  }

  static async getSettings(): Promise<VrigoSettings> {
    const settingsPath = this.getSettingsPath()
    const exists = await AtomicFileService.exists(settingsPath)

    if (!exists) {
      return { ...DEFAULT_SETTINGS }
    }
    try {
      const data = await AtomicFileService.readJson<Partial<VrigoSettings>>(settingsPath)
      const rawProjects = Array.isArray(data.recentProjects) ? data.recentProjects : []
      const rawFolders: LibraryFolder[] = Array.isArray(data.libraryFolders) ? data.libraryFolders : []
      const folderIdSet = new Set(rawFolders.map((f) => f && f.id))
      // Pure in-memory list of shelves used by path ownership resolution
      const normalizedShelves = this.normalizeBookshelfList(data.bookshelves, data.booksDirectory)
      const isTestEnv = process.env.NODE_ENV === 'test' || !app?.getPath
      const validProjects: RecentProject[] = []
      if (!isTestEnv) {
        for (const p of rawProjects) {
          if (p && p.path && (await AtomicFileService.exists(p.path))) {
            let projectEntry: RecentProject = { ...p }
            // Books pointing at a dissolved series folder would be counted but never
            // rendered in the grid — reconcile the orphaned reference.
            if (projectEntry.folderId && !folderIdSet.has(projectEntry.folderId)) {
              projectEntry.folderId = null
            }
            // Ensure bookshelf ownership metadata
            if (!projectEntry.bookshelfId) {
              const ownedBy = this.resolveBookshelfIdForPath(projectEntry.path, normalizedShelves, data.booksDirectory)
              projectEntry.bookshelfId = ownedBy
            }
            // Ensure cover is loaded from the book's manifest if missing
            const needsDiskMeta = !projectEntry.title || !projectEntry.cover
            if (needsDiskMeta) try {
              const metaPath = findProjectManifest(p.path)
              if (metaPath) {
                const diskMeta = await AtomicFileService.readJson<any>(metaPath)
                if (diskMeta?.cover) {
                  projectEntry.cover = diskMeta.cover
                }
                if (diskMeta?.customCoverImage !== undefined) {
                  projectEntry.customCoverImage = diskMeta.customCoverImage
                }
                if (diskMeta?.isArchived !== undefined) {
                  projectEntry.isArchived = diskMeta.isArchived
                }
                if (diskMeta?.archivedAt !== undefined) {
                  projectEntry.archivedAt = diskMeta.archivedAt
                }
                if (diskMeta?.title) {
                  projectEntry.title = diskMeta.title
                }
                if (diskMeta?.author) {
                  projectEntry.author = diskMeta.author
                }
                if (typeof diskMeta?.totalWordCount === 'number') {
                  projectEntry.totalWordCount = diskMeta.totalWordCount
                }
              }
            } catch {
              // ignore disk read errors, use cached entry
            }
            validProjects.push(projectEntry)
          }
        }
        if (validProjects.length !== rawProjects.length) {
          // Asynchronously persist cleaned list to avoid ghost entries
          data.recentProjects = validProjects
          AtomicFileService.writeJsonAtomic(settingsPath, { ...DEFAULT_SETTINGS, ...data, recentProjects: validProjects }).catch(() => {})
        }
      } else {
        validProjects.push(...rawProjects)
        // Test env skips disk-touching validation but the pure normalizations
        // (ghost series references, shelf ownership) must still run.
        const normalized: RecentProject[] = validProjects.map((p) => {
          const entry: RecentProject = { ...p }
          if (entry.folderId && !folderIdSet.has(entry.folderId)) {
            entry.folderId = null
          }
          if (!entry.bookshelfId) {
            entry.bookshelfId = this.resolveBookshelfIdForPath(entry.path, normalizedShelves, data.booksDirectory)
          }
          return entry
        })
        validProjects.splice(0, validProjects.length, ...normalized)
      }

      // Normalize bookshelf defaults
      const activeBookshelfId =
        typeof data.activeBookshelfId === 'string' && normalizedShelves.some((b) => b.id === data.activeBookshelfId)
          ? data.activeBookshelfId
          : DEFAULT_BOOKSHELF_ID

      return {
        recentProjects: validProjects,
        theme: normalizeTheme(data.theme),
        language: isSupportedLanguage(data.language) ? data.language : DEFAULT_SETTINGS.language,
        editorPreferences: {
          ...DEFAULT_SETTINGS.editorPreferences,
          ...(data.editorPreferences || {}),
          paragraphSpacing:
            !data.editorPreferences?.paragraphSpacing || data.editorPreferences.paragraphSpacing === 1.25
              ? DEFAULT_SETTINGS.editorPreferences.paragraphSpacing
              : data.editorPreferences.paragraphSpacing
        },
        ai: {
          ...DEFAULT_SETTINGS.ai,
          ...(data.ai || {})
        },
        backupPreferences: {
          ...DEFAULT_SETTINGS.backupPreferences,
          ...(data.backupPreferences || {})
        },
        tutorialCompleted: typeof data.tutorialCompleted === 'boolean' ? data.tutorialCompleted : DEFAULT_SETTINGS.tutorialCompleted,
        animationsEnabled: typeof data.animationsEnabled === 'boolean' ? data.animationsEnabled : DEFAULT_SETTINGS.animationsEnabled,
        shortcuts: {
          ...DEFAULT_SETTINGS.shortcuts,
          ...(data.shortcuts || {})
        },
        writingMacros: Array.isArray(data.writingMacros) && data.writingMacros.length > 0
          ? data.writingMacros
          : [...(DEFAULT_SETTINGS.writingMacros || [])],
        windowBounds: data.windowBounds,
        booksDirectory: data.booksDirectory,
        lastAppVersion: data.lastAppVersion,
        authorName: typeof data.authorName === 'string' ? data.authorName : '',
        libraryFolders: rawFolders,
        libraryBookOrder: Array.isArray(data.libraryBookOrder) ? data.libraryBookOrder : [],
        bookshelves: normalizedShelves,
        activeBookshelfId
      }
    } catch {
      return { ...DEFAULT_SETTINGS }
    }
  }

  static async saveSettings(settings: VrigoSettings): Promise<void> {
    const settingsPath = this.getSettingsPath()
    await AtomicFileService.writeJsonAtomic(settingsPath, settings)
  }

  static async updateSettings(partial: Partial<VrigoSettings>): Promise<VrigoSettings> {
    const current = await this.getSettings()
    const updated: VrigoSettings = {
      ...current,
      ...partial,
      ai: partial.ai ? { ...current.ai, ...partial.ai } : current.ai,
      editorPreferences: partial.editorPreferences
        ? { ...current.editorPreferences, ...partial.editorPreferences }
        : current.editorPreferences
    }
    await this.saveSettings(updated)
    return updated
  }

  static async addRecentProject(project: Omit<RecentProject, 'lastOpenedAt'>): Promise<RecentProject[]> {
    const settings = await this.getSettings()
    const now = new Date().toISOString()
    const existingIndex = settings.recentProjects.findIndex((p) => p.path === project.path || p.id === project.id)

    const updatedProject: RecentProject = {
      ...project,
      lastOpenedAt: now
    }

    if (existingIndex >= 0) {
      const existing = settings.recentProjects[existingIndex]
      if (!updatedProject.cover && existing?.cover) {
        updatedProject.cover = existing.cover
      }
      if (updatedProject.folderId === undefined && existing?.folderId !== undefined) {
        updatedProject.folderId = existing.folderId
      }
      if (updatedProject.bookshelfId === undefined && existing?.bookshelfId !== undefined) {
        updatedProject.bookshelfId = existing.bookshelfId
      }
      if (updatedProject.totalWordCount === undefined && existing?.totalWordCount !== undefined) {
        updatedProject.totalWordCount = existing.totalWordCount
      }
      if (updatedProject.order === undefined && existing?.order !== undefined) {
        updatedProject.order = existing.order
      }
      if (updatedProject.projectType === undefined && existing?.projectType !== undefined) {
        updatedProject.projectType = existing.projectType
      }
      settings.recentProjects.splice(existingIndex, 1)
    }

    settings.recentProjects.unshift(updatedProject)
    // NOTE: intentionally no size cap here - this list IS the library.
    // Trimming it (the previous 20-entry cap) made books silently disappear.

    await this.saveSettings(settings)
    return settings.recentProjects
  }

  static async updateRecentSession(
    projectPath: string,
    sessionData: {
      lastChapterTitle?: string
      lastSceneTitle?: string
      lastChapterId?: string
      lastSceneId?: string
      lastSceneWords?: number
      totalWordCount?: number
    }
  ): Promise<RecentProject[]> {
    const settings = await this.getSettings()
    const proj = settings.recentProjects.find((p) => p.path === projectPath)
    if (proj) {
      // Strip undefined values so they never clobber stored fields
      const cleanSession = Object.fromEntries(
        Object.entries(sessionData).filter(([, value]) => value !== undefined && value !== null)
      ) as Record<string, unknown>
      Object.assign(proj, cleanSession, { lastOpenedAt: new Date().toISOString() })
      await this.saveSettings(settings)
    }
    return settings.recentProjects
  }

  static async updateRecentProjectTitle(projectPath: string, newTitle: string, newAuthor?: string): Promise<RecentProject[]> {
    const settings = await this.getSettings()
    const proj = settings.recentProjects.find((p) => p.path === projectPath)
    if (proj) {
      proj.title = newTitle
      if (newAuthor !== undefined) proj.author = newAuthor
      await this.saveSettings(settings)
    }
    return settings.recentProjects
  }

  static async updateRecentProjectCover(projectPath: string, cover: import('../types').BookCover): Promise<RecentProject[]> {
    const settings = await this.getSettings()
    const proj = settings.recentProjects.find((p) => p.path === projectPath)
    if (proj) {
      proj.cover = cover
      await this.saveSettings(settings)
    }
    return settings.recentProjects
  }

  static async removeRecentProject(projectPath: string): Promise<RecentProject[]> {
    const settings = await this.getSettings()
    settings.recentProjects = settings.recentProjects.filter((p) => p.path !== projectPath)
    await this.saveSettings(settings)
    return settings.recentProjects
  }

  static async setTheme(theme: ThemeSetting): Promise<void> {
    const settings = await this.getSettings()
    settings.theme = normalizeTheme(theme)
    await this.saveSettings(settings)
  }

  static async setLanguage(language: Language): Promise<void> {
    const settings = await this.getSettings()
    settings.language = language
    await this.saveSettings(settings)
  }

  static async updateEditorPreferences(prefs: Partial<EditorPreferences>): Promise<EditorPreferences> {
    const settings = await this.getSettings()
    settings.editorPreferences = { ...settings.editorPreferences, ...prefs }
    await this.saveSettings(settings)
    return settings.editorPreferences
  }

  static async updateAiSettings(ai: Partial<AISettings>): Promise<AISettings> {
    const settings = await this.getSettings()
    settings.ai = { ...settings.ai, ...ai }
    await this.saveSettings(settings)
    return settings.ai
  }

  static async updateBackupPreferences(prefs: Partial<BackupPreferences>): Promise<BackupPreferences> {
    const settings = await this.getSettings()
    settings.backupPreferences = { ...settings.backupPreferences, ...prefs }
    await this.saveSettings(settings)
    return settings.backupPreferences
  }

  static async setTutorialCompleted(completed: boolean): Promise<void> {
    const settings = await this.getSettings()
    settings.tutorialCompleted = completed
    await this.saveSettings(settings)
  }

  static async updateBooksDirectory(booksDirectory?: string): Promise<string | undefined> {
    const settings = await this.getSettings()
    settings.booksDirectory = booksDirectory
    await this.saveSettings(settings)
    return settings.booksDirectory
  }

  // ──────────────────────────────────────────────────────────────
  //  BOOKSHELF (VAULT) MANAGEMENT
  // ──────────────────────────────────────────────────────────────

  /**
   * Normalizes the persisted bookshelf list: guarantees the default shelf exists,
   * drops malformed entries and dedupes ids/paths.
   */
  static normalizeBookshelfList(
    shelves: Bookshelf[] | undefined,
    booksDirectory?: string
  ): Bookshelf[] {
    const list: Bookshelf[] = Array.isArray(shelves)
      ? shelves.filter((b) => b && b.id && b.name)
      : []
    const hasDefault = list.some((b) => b.id === DEFAULT_BOOKSHELF_ID)
    if (!hasDefault) {
      const normalizedDefault: Bookshelf = {
        id: DEFAULT_BOOKSHELF_ID,
        name: booksDirectory ? path.basename(booksDirectory) : 'My Bookshelf',
        isDefault: true,
        createdAt: ''
      }
      list.unshift(normalizedDefault)
    }
    const seenIds = new Set<string>()
    return list.filter((b) => {
      if (seenIds.has(b.id)) return false
      seenIds.add(b.id)
      return true
    })
  }

  /**
   * Resolves which bookshelf owns a project folder based on its filesystem path.
   * Deepest matching custom shelf wins; otherwise the default shelf.
   */
  static resolveBookshelfIdForPath(
    projectPath: string,
    shelves: Bookshelf[] | undefined,
    booksDirectory?: string
  ): string {
    const normalizedPath = String(projectPath || '').toLowerCase()
    if (!normalizedPath) return DEFAULT_BOOKSHELF_ID

    let bestMatch: { id: string; depth: number } | null = null
    const list = Array.isArray(shelves) ? shelves : []
    for (const shelf of list) {
      if (!shelf || !shelf.path || shelf.id === DEFAULT_BOOKSHELF_ID) continue
      const shelfPath = String(shelf.path).toLowerCase().replace(/[\\/]+$/, '')
      // Proper child folder only (avoid matching sibling folders sharing a prefix)
      const isInside =
        normalizedPath === shelfPath || normalizedPath.startsWith(shelfPath + path.sep)
      if (!isInside) continue
      const depth = shelfPath.split(/[\\/]/).length
      if (!bestMatch || depth > bestMatch.depth) {
        bestMatch = { id: shelf.id, depth }
      }
    }
    if (bestMatch) return bestMatch.id

    // Default booksDirectory ownership
    const baseDir = String(booksDirectory || '').toLowerCase().replace(/[\\/]+$/, '')
    if (baseDir && (normalizedPath === baseDir || normalizedPath.startsWith(baseDir + path.sep))) {
      return DEFAULT_BOOKSHELF_ID
    }
    return DEFAULT_BOOKSHELF_ID
  }

  static async getActiveBookshelf(): Promise<{ shelf: Bookshelf; resolvedPath: string }> {
    const settings = await this.getSettings()
    const shelves = settings.bookshelves || []
    const activeId = settings.activeBookshelfId || DEFAULT_BOOKSHELF_ID
    const shelf = shelves.find((b) => b.id === activeId) || shelves[0]
    let resolvedPath: string
    if (shelf && shelf.path && !shelf.isDefault) {
      resolvedPath = path.resolve(shelf.path)
    } else {
      resolvedPath = settings.booksDirectory
        ? path.resolve(settings.booksDirectory)
        : StorageService.getDefaultBooksDirectory()
    }
    return { shelf: shelf || shelves[0] || { id: DEFAULT_BOOKSHELF_ID, name: 'My Bookshelf', isDefault: true, createdAt: '' }, resolvedPath }
  }

  static async setActiveBookshelf(id: string): Promise<VrigoSettings> {
    const settings = await this.getSettings()
    const shelves = settings.bookshelves || []
    if (!shelves.some((b) => b.id === id)) {
      throw new Error(`Unknown bookshelf: ${id}`)
    }
    settings.activeBookshelfId = id
    await this.saveSettings(settings)
    return settings
  }

  static async addBookshelf(input: { name: string; path: string }): Promise<VrigoSettings> {
    const settings = await this.getSettings()
    const shelves = settings.bookshelves || []
    const trimmedPath = path.resolve(String(input.path || '').trim())
    if (!trimmedPath || trimmedPath.length === 0) {
      throw new Error('Bookshelf path is required')
    }
    const exists = await AtomicFileService.exists(trimmedPath)
    if (!exists) {
      throw new Error('Bookshelf folder does not exist on disk')
    }
    if (shelves.some((b) => b.path && path.resolve(b.path) === trimmedPath)) {
      throw new Error('This folder is already a bookshelf')
    }
    const name = String(input.name || '').trim() || path.basename(trimmedPath)
    const newShelf: Bookshelf = {
      id: `shelf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name,
      path: trimmedPath,
      createdAt: new Date().toISOString()
    }
    settings.bookshelves = [...shelves, newShelf]
    // Adopt any project folders living under this shelf path
    let adopted = 0
    settings.recentProjects = settings.recentProjects.map((p) => {
      const owner = this.resolveBookshelfIdForPath(p.path, settings.bookshelves, settings.booksDirectory)
      if (owner === newShelf.id && (p.bookshelfId || DEFAULT_BOOKSHELF_ID) !== newShelf.id) {
        adopted++
        return { ...p, bookshelfId: newShelf.id }
      }
      return p
    })
    await this.saveSettings(settings)
    return settings
  }

  static async removeBookshelf(id: string): Promise<VrigoSettings> {
    const settings = await this.getSettings()
    const shelves = settings.bookshelves || []
    if (id === DEFAULT_BOOKSHELF_ID) {
      throw new Error('The default bookshelf cannot be removed')
    }
    if (!shelves.some((b) => b.id === id)) {
      throw new Error(`Unknown bookshelf: ${id}`)
    }
    settings.bookshelves = shelves.filter((b) => b.id !== id)
    // Books on this shelf return to the default shelf - files stay on disk untouched
    settings.recentProjects = settings.recentProjects.map((p) =>
      p.bookshelfId === id ? { ...p, bookshelfId: DEFAULT_BOOKSHELF_ID } : p
    )
    if (settings.activeBookshelfId === id) {
      settings.activeBookshelfId = DEFAULT_BOOKSHELF_ID
    }
    await this.saveSettings(settings)
    return settings
  }

  /**
   * Adds/refreshes library entries discovered on disk. Unlike `addRecentProject`,
   * this never trims the library (the 20-entry cap previously made scanned books
   * vanish) and never bumps lastOpenedAt.
   */
  static async upsertLibraryBooks(
    discovered: Array<Pick<RecentProject, 'id' | 'title' | 'author' | 'path'> & { bookshelfId?: string }>
  ): Promise<RecentProject[]> {
    const settings = await this.getSettings()
    const byPath = new Map(settings.recentProjects.map((p) => [p.path, p]))
    let created = 0
    for (const candidate of discovered) {
      const existing = byPath.get(candidate.path)
      if (existing) {
        // Refresh metadata only when missing
        if (!existing.title && candidate.title) existing.title = candidate.title
        if (!existing.author && candidate.author) existing.author = candidate.author
        if (!existing.bookshelfId && candidate.bookshelfId) existing.bookshelfId = candidate.bookshelfId
        if (!existing.id && candidate.id) existing.id = candidate.id
        continue
      }
      const entry: RecentProject = {
        id: candidate.id || `book_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        title: candidate.title || path.basename(candidate.path),
        author: candidate.author || '',
        path: candidate.path,
        lastOpenedAt: new Date(0).toISOString(),
        bookshelfId: candidate.bookshelfId || DEFAULT_BOOKSHELF_ID
      }
      settings.recentProjects.push(entry)
      byPath.set(entry.path, entry)
      created++
    }
    await this.saveSettings(settings)
    return settings.recentProjects
  }
}
