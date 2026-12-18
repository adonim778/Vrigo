import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest'
import fs from 'fs'
import os from 'os'
import path from 'path'

const dirs = { documents: '', userData: '', appData: '' }
vi.mock('electron', () => ({
  app: { getPath: (name: keyof typeof dirs) => dirs[name] }
}))

import { SettingsService } from '../src/main/services/SettingsService'
import { StorageService } from '../src/main/services/StorageService'

let root = ''
beforeAll(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'vrigo-library-'))
  dirs.documents = path.join(root, 'Documents')
  dirs.userData = path.join(root, 'userData')
  dirs.appData = path.join(root, 'appData')
  const book = path.join(dirs.documents, 'PRIGO', 'Eski Kitap')
  fs.mkdirSync(book, { recursive: true })
  fs.mkdirSync(dirs.userData, { recursive: true })
  fs.writeFileSync(path.join(book, 'prigo.json'), JSON.stringify({ id: 'p1', title: 'Eski Kitap' }))
  // Settings as an earlier build left them: default shelf, no custom books folder.
  fs.writeFileSync(path.join(dirs.userData, 'settings.json'), JSON.stringify({ activeBookshelfId: 'default' }))
})
afterAll(() => fs.rmSync(root, { recursive: true, force: true }))

describe('a library created by an earlier build', () => {
  it('is still the default shelf, and its books are listed', async () => {
    const { resolvedPath } = await SettingsService.getActiveBookshelf()
    expect(resolvedPath).toBe(path.join(dirs.documents, 'PRIGO'))

    const books = await StorageService.listProjectFolders(resolvedPath)
    expect(JSON.stringify(books)).toContain('Eski Kitap')
  })
})
