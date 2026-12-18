import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import os from 'os'
import { StorageService } from '../src/main/services/StorageService'
import { ProjectService } from '../src/main/services/ProjectService'
import { AtomicFileService } from '../src/main/services/AtomicFileService'

describe('Vrigo Permanent Books Directory & Storage Suite', () => {
  let tempBaseDir: string

  beforeEach(async () => {
    tempBaseDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'vrigo-storage-test-'))
    await StorageService.setBooksDirectory(tempBaseDir)
  })

  afterEach(async () => {
    await StorageService.setBooksDirectory(null)
    try {
      await fs.promises.rm(tempBaseDir, { recursive: true, force: true })
    } catch {
      // ignore
    }
  })

  it('correctly provides and initializes root books directory', async () => {
    const booksDir = StorageService.getBooksDirectory()
    expect(booksDir).toBe(tempBaseDir)
    expect(await AtomicFileService.exists(booksDir)).toBe(true)
  })

  it('sanitizes Windows forbidden characters (< > : " / \\ | ? *)', () => {
    const dirty = 'Kayıp <Şehir>: "Güneş / Ay" | Gece? *Son*'
    const clean = StorageService.sanitizeBookFolderName(dirty)
    expect(clean).toBe('Kayıp Şehir Güneş  Ay  Gece Son')
    expect(clean).not.toMatch(/[<>:"/\\|?*]/)
  })

  it('removes trailing dots and spaces that Windows forbids in folder names', () => {
    const dirty = 'Macera Günlükleri...   '
    const clean = StorageService.sanitizeBookFolderName(dirty)
    expect(clean).toBe('Macera Günlükleri')
  })

  it('safely handles Windows reserved names (CON, PRN, AUX, NUL, COM1, etc.)', () => {
    expect(StorageService.sanitizeBookFolderName('con')).toBe('con_Kitap')
    expect(StorageService.sanitizeBookFolderName('PRN')).toBe('PRN_Kitap')
    expect(StorageService.sanitizeBookFolderName('aux')).toBe('aux_Kitap')
    expect(StorageService.sanitizeBookFolderName('nul')).toBe('nul_Kitap')
  })

  it('handles empty or whitespace-only book titles with fallback', () => {
    expect(StorageService.sanitizeBookFolderName('')).toBe('Yeni Kitap')
    expect(StorageService.sanitizeBookFolderName('    ')).toBe('Yeni Kitap')
    expect(StorageService.sanitizeBookFolderName('...')).toBe('Yeni Kitap')
  })

  it('creates project in Vrigo root automatically when parentDirectory is omitted', async () => {
    const project = await ProjectService.createProject({
      title: 'Kayıp Şehir',
      author: 'Ahmet Mithat'
    })

    expect(project).toBeDefined()
    expect(project.metadata.title).toBe('Kayıp Şehir')
    expect(project.path).toBe(path.join(tempBaseDir, 'Kayıp Şehir'))
    expect(await AtomicFileService.exists(project.path)).toBe(true)
    expect(await AtomicFileService.exists(path.join(project.path, 'vrigo.json'))).toBe(true)
  })

  it('handles duplicate book title collisions safely without overwriting (2, 3, ...)', async () => {
    const book1 = await ProjectService.createProject({
      title: 'Zaman Çarkı',
      author: 'Yazar 1'
    })
    expect(book1.path).toBe(path.join(tempBaseDir, 'Zaman Çarkı'))

    const book2 = await ProjectService.createProject({
      title: 'Zaman Çarkı',
      author: 'Yazar 2'
    })
    expect(book2.path).toBe(path.join(tempBaseDir, 'Zaman Çarkı (2)'))

    const book3 = await ProjectService.createProject({
      title: 'Zaman Çarkı',
      author: 'Yazar 3'
    })
    expect(book3.path).toBe(path.join(tempBaseDir, 'Zaman Çarkı (3)'))

    // Verify all 3 isolated projects exist on disk with their distinct metadata
    const meta1 = await AtomicFileService.readJson<any>(path.join(book1.path, 'vrigo.json'))
    const meta2 = await AtomicFileService.readJson<any>(path.join(book2.path, 'vrigo.json'))
    const meta3 = await AtomicFileService.readJson<any>(path.join(book3.path, 'vrigo.json'))

    expect(meta1.author).toBe('Yazar 1')
    expect(meta2.author).toBe('Yazar 2')
    expect(meta3.author).toBe('Yazar 3')
    expect(meta1.id).not.toBe(meta2.id)
    expect(meta2.id).not.toBe(meta3.id)
  })

  it('preserves backward compatibility when an explicit custom parentDirectory is provided', async () => {
    const customParent = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'custom-storage-'))
    try {
      const project = await ProjectService.createProject({
        title: 'Özel Konum Projesi',
        author: 'Gezgin',
        parentDirectory: customParent
      })

      expect(project.path).toBe(path.join(customParent, 'Özel Konum Projesi'))
      expect(await AtomicFileService.exists(project.path)).toBe(true)
    } finally {
      await fs.promises.rm(customParent, { recursive: true, force: true })
    }
  })

  it('handles concurrent project creation with identical titles without race conditions', async () => {
    const title = 'Eşzamanlı Roman'
    const results = await Promise.all([
      ProjectService.createProject({ title, author: 'Yazar A' }),
      ProjectService.createProject({ title, author: 'Yazar B' }),
      ProjectService.createProject({ title, author: 'Yazar C' })
    ])

    const paths = results.map((r) => r.path)
    const uniquePaths = new Set(paths)

    expect(uniquePaths.size).toBe(3)
    for (const p of paths) {
      expect(await AtomicFileService.exists(p)).toBe(true)
      expect(await AtomicFileService.exists(path.join(p, 'vrigo.json'))).toBe(true)
    }
  })

  it('safely handles excessively long book titles by truncating directory name', async () => {
    const longTitle = 'Bu Çok Uzun Bir Kitap Başlığıdır Ve Windows Dosya Sistemi Yolu Sınırlarını Aşmaması İçin Belirli Bir Karakter Sayısına Kadar Güvenli Şekilde Kısaltılmalıdır ' + 'A'.repeat(200)
    const project = await ProjectService.createProject({
      title: longTitle,
      author: 'Uzun Yazar'
    })

    expect(project).toBeDefined()
    expect(await AtomicFileService.exists(project.path)).toBe(true)
    expect(path.basename(project.path).length).toBeLessThanOrEqual(120)
    expect(project.metadata.title).toBe(longTitle.trim())
  })

  it('handles titles with only illegal characters by falling back to safe name', async () => {
    const project = await ProjectService.createProject({
      title: '< > : " / \\ | ? *',
      author: 'İsimsiz'
    })

    expect(project).toBeDefined()
    expect(await AtomicFileService.exists(project.path)).toBe(true)
    expect(path.basename(project.path)).toBe('Yeni Kitap')
  })
})
