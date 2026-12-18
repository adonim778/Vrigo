import path from 'path'
import fs from 'fs'
import { app } from 'electron'
import { AtomicFileService } from './AtomicFileService'
import { findProjectManifest } from './projectFiles'
import { BOOKS_DIR, LEGACY_BOOKS_DIR } from '../../shared/legacy'

// Windows reserved filenames (case-insensitive)
const WINDOWS_RESERVED_NAMES = new Set([
  'CON',
  'PRN',
  'AUX',
  'NUL',
  'COM1',
  'COM2',
  'COM3',
  'COM4',
  'COM5',
  'COM6',
  'COM7',
  'COM8',
  'COM9',
  'LPT1',
  'LPT2',
  'LPT3',
  'LPT4',
  'LPT5',
  'LPT6',
  'LPT7',
  'LPT8',
  'LPT9'
])

export class StorageService {
  private static customBooksDir: string | null = null

  /**
   * Returns the canonical Vrigo books root directory:
   * Normally: <Documents>/Vrigo
   * Fallback: <userData>/Vrigo or <cwd>/Vrigo
   */
  static getDefaultBooksDirectory(): string {
    let baseDoc = ''
    try {
      if (app?.getPath) {
        baseDoc = app.getPath('documents')
      }
    } catch {
      // ignore
    }

    if (!baseDoc || baseDoc.trim() === '') {
      try {
        if (app?.getPath) {
          baseDoc = app.getPath('userData')
        }
      } catch {
        // ignore
      }
    }

    if (!baseDoc || baseDoc.trim() === '') {
      baseDoc = process.cwd()
    }

    // Books created by an earlier build stay where they are.
    const current = path.join(baseDoc, BOOKS_DIR)
    const legacy = path.join(baseDoc, LEGACY_BOOKS_DIR)
    return !fs.existsSync(current) && fs.existsSync(legacy) ? legacy : current
  }

  /**
   * Gets the active books root directory (either default or user configured).
   */
  static getBooksDirectory(): string {
    return this.customBooksDir || this.getDefaultBooksDirectory()
  }

  /**
   * Sets a custom root directory for books, validating existence.
   */
  static async setBooksDirectory(customPath: string | null): Promise<string> {
    if (!customPath || customPath.trim() === '') {
      this.customBooksDir = null
      const defaultDir = this.getDefaultBooksDirectory()
      await this.ensureDirectoryExists(defaultDir)
      return defaultDir
    }

    const resolved = path.resolve(customPath)
    await this.ensureDirectoryExists(resolved)
    this.customBooksDir = resolved
    return resolved
  }

  /**
   * Ensures that the specified directory exists on disk.
   */
  static async ensureDirectoryExists(dirPath: string): Promise<void> {
    const exists = await AtomicFileService.exists(dirPath)
    if (!exists) {
      await fs.promises.mkdir(dirPath, { recursive: true })
    }
  }

  /**
   * Cleans and sanitizes book title for Windows filesystem compatibility:
   * - Strips invalid characters: < > : " / \ | ? *
   * - Strips control characters (ASCII 0-31)
   * - Strips trailing dots and spaces
   * - Replaces reserved device names (CON, PRN, AUX, NUL, etc.)
   * - Falls back to 'Yeni Kitap' or 'Untitled Project' if empty
   */
  static sanitizeBookFolderName(title: string): string {
    if (!title || typeof title !== 'string') {
      return 'Yeni Kitap'
    }

    // 1. Remove illegal characters & control characters
    let clean = title
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
      .trim()

    // 2. Remove trailing dots and spaces (forbidden in Windows folders)
    clean = clean.replace(/[. ]+$/, '')

    // 3. Check for empty or reserved Windows names
    if (!clean) {
      return 'Yeni Kitap'
    }

    const upper = clean.toUpperCase()
    if (WINDOWS_RESERVED_NAMES.has(upper)) {
      clean = `${clean}_Kitap`
    }

    // 4. Limit length to avoid path length limits
    if (clean.length > 120) {
      clean = clean.substring(0, 120).trim().replace(/[. ]+$/, '')
    }

    return clean || 'Yeni Kitap'
  }

  /**
   * Atomically creates a unique folder path inside the parent directory.
   * Uses fs.promises.mkdir({ recursive: false }) in a collision loop to prevent race conditions.
   */
  static async createUniqueProjectDir(parentDir: string, bookTitle: string): Promise<string> {
    const baseName = this.sanitizeBookFolderName(bookTitle)
    let candidatePath = path.join(parentDir, baseName)
    let counter = 1

    while (true) {
      try {
        // Attempt atomic directory creation without recursive flag.
        // If the directory already exists, EEXIST is thrown immediately.
        await fs.promises.mkdir(candidatePath, { recursive: false })
        return candidatePath
      } catch (err: any) {
        if (err.code === 'EEXIST') {
          counter++
          candidatePath = path.join(parentDir, `${baseName} (${counter})`)
        } else {
          throw err
        }
      }
    }
  }

  /**
   * Scans a bookshelf root folder and returns every immediate sub-directory that
   * contains a book manifest.
   * Used by the Bookshelf (vault) feature to adopt books living on disk.
   */
  static async listProjectFolders(
    dirPath: string
  ): Promise<Array<{ path: string; title: string; author: string; id: string }>> {
    const results: Array<{ path: string; title: string; author: string; id: string }> = []
    try {
      if (!(await AtomicFileService.exists(dirPath))) return results
      const entries = await fs.promises.readdir(dirPath, { withFileTypes: true })
      for (const entry of entries) {
        if (!entry.isDirectory()) continue
        const projectCandidate = path.join(dirPath, entry.name)
        const metaPath = findProjectManifest(projectCandidate)
        if (!metaPath) continue
        let meta: any = {}
        try {
          meta = await AtomicFileService.readJson<any>(metaPath)
        } catch {
          // ignore unreadable manifest, still list the project by folder name
        }
        results.push({
          path: projectCandidate,
          id: typeof meta?.id === 'string' ? meta.id : entry.name,
          title: typeof meta?.title === 'string' && meta.title ? meta.title : entry.name,
          author: typeof meta?.author === 'string' ? meta.author : ''
        })
      }
    } catch {
      // ignore scan errors - an unreadable shelf simply has no books
    }
    return results
  }
}
