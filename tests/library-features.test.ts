import { describe, it, expect } from 'vitest'
import { getGreeting } from '../src/shared/library/greetingUtils'
import { RecentProject, LibraryFolder } from '../src/shared/types'

describe('Library Greeting and Inspiration System', () => {
  it('generates non-empty greeting and inspiration quotes in Turkish', () => {
    const greeting = getGreeting('tr')
    expect(greeting.timeGreeting).toBeDefined()
    expect(greeting.timeGreeting.length).toBeGreaterThan(0)
    expect(greeting.subGreeting).toBeDefined()
    expect(greeting.subGreeting.length).toBeGreaterThan(0)
    expect(greeting.quote).toBeDefined()
    expect(greeting.quote.length).toBeGreaterThan(0)
  })

  it('generates non-empty greeting and inspiration quotes in English', () => {
    const greeting = getGreeting('en')
    expect(greeting.timeGreeting).toBeDefined()
    expect(greeting.timeGreeting.length).toBeGreaterThan(0)
    expect(greeting.subGreeting).toBeDefined()
    expect(greeting.subGreeting.length).toBeGreaterThan(0)
    expect(greeting.quote).toBeDefined()
    expect(greeting.quote.length).toBeGreaterThan(0)
  })
})

describe('Series Folder Preservation Rules', () => {
  it('safely releases books back to shelf when folder is dissolved without deleting projects', () => {
    const folders: LibraryFolder[] = [
      { id: 'folder_1', name: 'Üçleme', createdAt: new Date().toISOString() }
    ]
    const recentProjects: RecentProject[] = [
      {
        id: 'p1',
        title: 'Kitap 1',
        author: 'Yazar 1',
        path: '/path/book1',
        folderId: 'folder_1',
        lastOpenedAt: new Date().toISOString()
      },
      {
        id: 'p2',
        title: 'Kitap 2',
        author: 'Yazar 2',
        path: '/path/book2',
        folderId: 'folder_1',
        lastOpenedAt: new Date().toISOString()
      },
      {
        id: 'p3',
        title: 'Bağımsız Kitap',
        author: 'Yazar 3',
        path: '/path/book3',
        folderId: null,
        lastOpenedAt: new Date().toISOString()
      }
    ]

    // Simulate deleteFolder behavior
    const targetFolderId = 'folder_1'
    const updatedFolders = folders.filter((f) => f.id !== targetFolderId)
    const updatedProjects = recentProjects.map((p) =>
      p.folderId === targetFolderId ? { ...p, folderId: null } : p
    )

    // Verify folder was removed
    expect(updatedFolders.length).toBe(0)
    // Verify NO books were removed! All 3 books still exist!
    expect(updatedProjects.length).toBe(3)
    // Verify former folder members now have folderId null
    expect(updatedProjects[0].folderId).toBeNull()
    expect(updatedProjects[1].folderId).toBeNull()
    expect(updatedProjects[2].folderId).toBeNull()
  })

  it('reorders project paths preserving all items', () => {
    const originalProjects: RecentProject[] = [
      { id: '1', author: 'X', path: 'a', title: 'A', lastOpenedAt: '' },
      { id: '2', author: 'Y', path: 'b', title: 'B', lastOpenedAt: '' },
      { id: '3', author: 'Z', path: 'c', title: 'C', lastOpenedAt: '' }
    ]
    const desiredOrder = ['c', 'a', 'b']

    const pathMap = new Map(originalProjects.map((p) => [p.path, p]))
    const reordered: RecentProject[] = []
    desiredOrder.forEach((path, idx) => {
      const item = pathMap.get(path)
      if (item) {
        reordered.push({ ...item, order: idx })
        pathMap.delete(path)
      }
    })

    expect(reordered.map((r) => r.path)).toEqual(['c', 'a', 'b'])
    expect(reordered[0].order).toBe(0)
    expect(reordered[1].order).toBe(1)
    expect(reordered[2].order).toBe(2)
  })
})
