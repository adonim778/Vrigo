import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import fs from 'fs'
import path from 'path'
import os from 'os'
import { StorageService } from '../src/main/services/StorageService'
import { SettingsService } from '../src/main/services/SettingsService'
import { AtomicFileService } from '../src/main/services/AtomicFileService'
import { RecentProject } from '../src/main/types'

/**
 * Bookshelf (vault) + library count integrity suite.
 * Covers: the "Taslak says 4 but books are invisible / count is wrong" regression
 * (orphan folderId reconciliation, no library trim cap) and the new
 * Obsidian-style bookshelf ownership model.
 */
describe('Bookshelf & Library Integrity Suite', () => {
  let tempBaseDir: string
  let settingsPath: string

  beforeEach(async () => {
    tempBaseDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'vrigo-bookshelf-test-'))
    // Redirect the settings file into the temp user data dir
    settingsPath = path.join(tempBaseDir, 'userData', 'settings.json')
    vi.spyOn(SettingsService as any, 'getSettingsPath').mockReturnValue(settingsPath)
    await fs.promises.mkdir(path.dirname(settingsPath), { recursive: true })
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await StorageService.setBooksDirectory(null)
    try {
      await fs.promises.rm(tempBaseDir, { recursive: true, force: true })
    } catch {
      // ignore cleanup errors
    }
  })

  const writeSettings = async (data: any) => {
    await AtomicFileService.writeJsonAtomic(settingsPath, data)
  }

  it('backfills missing bookshelf ids and reconciles orphaned series folder references', async () => {
    const booksDir = path.join(tempBaseDir, 'books')
    const bookPath = path.join(booksDir, 'Kitap Remain')
    await fs.promises.mkdir(bookPath, { recursive: true })
    await fs.promises.writeFile(path.join(bookPath, 'vrigo.json'), JSON.stringify({ title: 'Kitap Remain', author: 'X' }))

    await writeSettings({
      recentProjects: [
        {
          id: 'b1',
          title: 'Kitap Remain',
          author: 'X',
          path: bookPath,
          lastOpenedAt: new Date().toISOString(),
          folderId: 'folder_GHOST_SERIES' // points to a dissolved series folder
        }
      ],
      libraryFolders: [], // nothing left
      booksDirectory: booksDir
    })

    const settings = await SettingsService.getSettings()
    // 1) Bookshelf defaults appear even for legacy settings files
    expect(settings.bookshelves?.length).toBeGreaterThan(0)
    expect(settings.activeBookshelfId).toBe('default')
    // 2) The book is owned by the default shelf
    expect(settings.recentProjects[0].bookshelfId).toBe('default')
    // 3) The ghost series reference is cleared so the book renders in the grid
    expect(settings.recentProjects[0].folderId).toBeNull()
  })

  it('adds a custom bookshelf and assigns ownership by filesystem path', async () => {
    const booksDir = path.join(tempBaseDir, 'books')
    await fs.promises.mkdir(booksDir, { recursive: true })
    const defaultBook = path.join(booksDir, 'Roman A')
    await fs.promises.mkdir(defaultBook, { recursive: true })
    await fs.promises.writeFile(path.join(defaultBook, 'vrigo.json'), JSON.stringify({ title: 'Roman A' }))

    await writeSettings({
      recentProjects: [
        { id: 'b1', title: 'Roman A', author: '', path: defaultBook, lastOpenedAt: new Date().toISOString() }
      ],
      booksDirectory: booksDir
    })

    // Path-ownership edge cases (sibling folders must NOT match)
    const shelfPath = path.join(tempBaseDir, 'Fantastik')
    await fs.promises.mkdir(shelfPath, { recursive: true })
    const insidePath = path.join(shelfPath, 'Kısa Roman')
    expect(SettingsService.resolveBookshelfIdForPath(insidePath, [{ id: 'shelf_x', name: 'X', path: shelfPath, createdAt: '' }], booksDir)).toBe('shelf_x')
    const sibling = insidePath + 'a'
    expect(sibling.startsWith(shelfPath)).toBe(true) // shared prefix...
    expect(SettingsService.resolveBookshelfIdForPath(sibling, [{ id: 'shelf_x', name: 'X', path: shelfPath, createdAt: '' }], booksDir)).toBe('shelf_x') // still a child (deeper)
    const outside = path.join(tempBaseDir, 'FantastikUzun', 'Book')
    expect(SettingsService.resolveBookshelfIdForPath(outside, [{ id: 'shelf_x', name: 'X', path: shelfPath, createdAt: '' }], booksDir)).toBe('default')

    await SettingsService.addBookshelf({ name: 'Fantastik', path: shelfPath })
    const settings = await SettingsService.getSettings()
    const shelf = settings.bookshelves?.find((b) => b.name === 'Fantastik')
    expect(shelf).toBeDefined()
    // Adding a shelf must NOT activate it (Obsidian-like behavior)
    expect(settings.activeBookshelfId).toBe('default')
    expect(settings.recentProjects.every((p) => (p.bookshelfId || 'default') === 'default')).toBe(true)
  })

  it('scan adopts books found in the shelf folder without any library cap', async () => {
    const booksDir = path.join(tempBaseDir, 'books')
    await fs.promises.mkdir(booksDir, { recursive: true })

    // Seed 25 books - the old 20-entry cap trimmed them out of the library
    const seeds: RecentProject[] = []
    for (let i = 1; i <= 25; i++) {
      const bookPath = path.join(booksDir, `Kitap ${String(i).padStart(2, '0')}`)
      await fs.promises.mkdir(bookPath, { recursive: true })
      await fs.promises.writeFile(path.join(bookPath, 'vrigo.json'), JSON.stringify({ title: `Kitap ${i}` }))
      seeds.push({
        id: `book_${i}`,
        title: `Kitap ${i}`,
        author: '',
        path: bookPath,
        lastOpenedAt: new Date(i).toISOString()
      })
    }
    await writeSettings({ recentProjects: seeds, booksDirectory: booksDir })

    // Create/open flow (addRecentProject) must not trim the library anymore
    for (let i = 1; i <= 5; i++) {
      await fs.promises.mkdir(path.join(tempBaseDir, `Ekstra ${i}`), { recursive: true })
      await SettingsService.addRecentProject({
        id: `extra_${i}`,
        title: `Ekstra ${i}`,
        author: '',
        path: path.join(tempBaseDir, `Ekstra ${i}`)
      })
    }
    const afterAdds = await SettingsService.getSettings()
    expect(afterAdds.recentProjects.length).toBeGreaterThanOrEqual(30)

    // Disk scan finds every Vrigo book folder
    const found = await StorageService.listProjectFolders(booksDir)
    expect(found.length).toBe(25)

    // Three brand-new books appear on disk later (e.g. after a user switched shelves)
    for (const title of ['Yeni Kitap 1', 'Yeni Kitap 2', 'Yeni Kitap 3']) {
      const bookPath = path.join(booksDir, title)
      await fs.promises.mkdir(bookPath, { recursive: true })
      await fs.promises.writeFile(path.join(bookPath, 'vrigo.json'), JSON.stringify({ title }))
    }
    const foundLater = await StorageService.listProjectFolders(booksDir)
    expect(foundLater.length).toBe(28)

    // Adoption never trims existing entries and tags shelf ownership
    await SettingsService.upsertLibraryBooks(
      foundLater.map((f) => ({ ...f, bookshelfId: 'shelf_new' }))
    )
    const afterUpsert = await SettingsService.getSettings()
    expect(afterUpsert.recentProjects.length).toBeGreaterThanOrEqual(33)
    const adoptedNew = afterUpsert.recentProjects.filter(
      (p) => p.title.includes('Yeni Kitap') && p.bookshelfId === 'shelf_new'
    )
    expect(adoptedNew.length).toBe(3)
    // Existing entries keep their stored metadata intact
    const untouchedExisting = afterUpsert.recentProjects.filter(
      (p) => p.title === 'Kitap 1' && p.id === 'book_1'
    )
    expect(untouchedExisting.length).toBe(1)
  })

  it('removing a bookshelf returns its books to the default shelf (files untouched)', async () => {
    const booksDir = path.join(tempBaseDir, 'books')
    await fs.promises.mkdir(booksDir, { recursive: true })
    const shelfPath = path.join(tempBaseDir, 'shelf-klasor')
    const shelfBook = path.join(shelfPath, 'Shelf Book')
    await fs.promises.mkdir(shelfBook, { recursive: true })
    await fs.promises.writeFile(path.join(shelfBook, 'vrigo.json'), JSON.stringify({ title: 'Shelf Book' }))

    await writeSettings({
      recentProjects: [
        { id: 's1', title: 'Shelf Book', author: '', path: shelfBook, lastOpenedAt: new Date().toISOString(), bookshelfId: 'shelf_x' }
      ],
      bookshelves: [
        { id: 'default', name: 'My Bookshelf', isDefault: true, createdAt: '' },
        { id: 'shelf_x', name: 'Kaldırılacak', path: shelfPath, createdAt: new Date().toISOString() }
      ],
      activeBookshelfId: 'shelf_x',
      booksDirectory: booksDir
    })

    await expect(SettingsService.removeBookshelf('default')).rejects.toThrow('default bookshelf cannot be removed')

    const result = await SettingsService.removeBookshelf('shelf_x')
    expect(result.bookshelves?.some((b) => b.id === 'shelf_x')).toBe(false)
    expect(result.activeBookshelfId).toBe('default')
    expect(result.recentProjects[0].bookshelfId).toBe('default')
    // The file on disk is untouched
    expect(fs.existsSync(path.join(shelfBook, 'vrigo.json'))).toBe(true)
  })
})
