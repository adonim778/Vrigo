import { create } from 'zustand'
import { RecentProject, LibraryFolder, Bookshelf, BookCover, DEFAULT_BOOKSHELF_ID } from '../types'

interface RecentState {
  /** Books of the ACTIVE bookshelf only (the library view's source of truth). */
  recentProjects: RecentProject[]
  folders: LibraryFolder[]
  bookshelves: Bookshelf[]
  activeBookshelfId: string
  isLoading: boolean
  /** True once the writer has dragged books into their own order. */
  manualOrder: boolean
  loadRecent: () => Promise<void>
  removeRecent: (projectPath: string) => Promise<void>
  updateCover: (projectPath: string, cover: BookCover) => Promise<void>
  updateArchiveStatus: (projectPath: string, isArchived: boolean) => Promise<void>
  reorderProjects: (orderedPaths: string[]) => Promise<void>
  createFolder: (name: string, bookPaths: string[]) => Promise<string>
  deleteFolder: (folderId: string) => Promise<void>
  renameFolder: (folderId: string, newName: string) => Promise<void>
  moveBookToFolder: (projectPath: string, folderId: string | null) => Promise<void>
  toggleFolderExpanded: (folderId: string) => void
  /** Creates a bookshelf and returns its id. */
  addBookshelf: (name: string, shelfPath: string) => Promise<string | null>
  removeBookshelf: (bookshelfId: string) => Promise<void>
  switchBookshelf: (bookshelfId: string) => Promise<number>
}

const getApi = () => (window as any).vrigoApi

const shelfOf = (p: RecentProject): string => p.bookshelfId || DEFAULT_BOOKSHELF_ID

export const useRecentStore = create<RecentState>((set, get) => ({
  recentProjects: [],
  folders: [],
  bookshelves: [],
  activeBookshelfId: DEFAULT_BOOKSHELF_ID,
  isLoading: false,
  manualOrder: false,

  loadRecent: async () => {
    set({ isLoading: true })
    try {
      const api = getApi()
      const res = await api?.getSettings?.()
      if (res?.success && res.data) {
        const data = res.data
        const activeBookshelfId = data.activeBookshelfId || DEFAULT_BOOKSHELF_ID
        const allProjects: RecentProject[] = data.recentProjects || []
        set({
          recentProjects: allProjects.filter((p) => shelfOf(p) === activeBookshelfId),
          folders: data.libraryFolders || [],
          bookshelves: data.bookshelves || [],
          activeBookshelfId,
          manualOrder: data.libraryManualOrder === true,
          isLoading: false
        })
      } else {
        set({
          recentProjects: [],
          folders: [],
          bookshelves: [],
          activeBookshelfId: DEFAULT_BOOKSHELF_ID,
          isLoading: false
        })
      }
    } catch {
      set({
        recentProjects: [],
        folders: [],
        bookshelves: [],
        activeBookshelfId: DEFAULT_BOOKSHELF_ID,
        isLoading: false
      })
    }
  },

  removeRecent: async (projectPath: string) => {
    try {
      const api = getApi()
      const res = await api?.removeRecentProject?.(projectPath)
      if (res?.success && res.data) {
        set({
          recentProjects: res.data.filter((p: RecentProject) => shelfOf(p) === get().activeBookshelfId)
        })
      }
    } catch {
      // ignore
    }
  },

  updateCover: async (projectPath: string, cover: BookCover) => {
    try {
      const api = getApi()
      const res = await api?.updateProjectCover?.(projectPath, cover)
      if (res?.success) {
        set((state) => ({
          recentProjects: state.recentProjects.map((p) =>
            p.path === projectPath
              ? { ...p, cover, customCoverImage: cover.customCoverImage || null }
              : p
          )
        }))
      }
    } catch {
      // ignore
    }
  },

  updateArchiveStatus: async (projectPath: string, isArchived: boolean) => {
    try {
      const api = getApi()
      const res = await api?.updateArchiveStatus?.(projectPath, isArchived)
      if (res?.success) {
        set((state) => ({
          recentProjects: state.recentProjects.map((p) =>
            p.path === projectPath
              ? { ...p, isArchived, archivedAt: res.data?.archivedAt || null }
              : p
          )
        }))
      }
    } catch {
      // ignore
    }
  },

  reorderProjects: async (orderedPaths: string[]) => {
    const { recentProjects, folders } = get()
    const place = new Map(orderedPaths.map((path, index) => [path, index]))
    // Only the `order` numbers change; the list itself stays as it is for everything else that reads it.
    const reordered: RecentProject[] = recentProjects.map((p, index) => ({
      ...p,
      order: place.get(p.path) ?? orderedPaths.length + index
    }))

    set({ recentProjects: reordered, manualOrder: true })

    try {
      const api = getApi()
      const settingsRes = await api?.getSettings?.()
      if (settingsRes?.success && settingsRes.data) {
        // Merge the reordered order into the FULL library (all bookshelves) -
        // writing only the active shelf's list here used to erase the others.
        const orderMap = new Map(reordered.map((p) => [p.path, p]))
        const fullList: RecentProject[] = settingsRes.data.recentProjects || []
        const merged = fullList.map((p) => orderMap.get(p.path) || p)
        await api?.saveSettings?.({
          ...settingsRes.data,
          recentProjects: merged,
          libraryBookOrder: merged.map((r) => r.path),
          libraryManualOrder: true,
          libraryFolders: folders
        })
      }
    } catch {
      // ignore
    }
  },

  createFolder: async (name, bookPaths) => {
    const { folders, recentProjects } = get()
    const folderId = `folder_${Date.now()}`
    const newFolder: LibraryFolder = {
      id: folderId,
      name: name.trim() || 'Yeni Seri',
      createdAt: new Date().toISOString(),
      isExpanded: true
    }
    const updatedFolders = [...folders, newFolder]
    const updatedProjects = recentProjects.map((p) =>
      bookPaths.includes(p.path) ? { ...p, folderId } : p
    )

    set({ folders: updatedFolders, recentProjects: updatedProjects })

    try {
      const api = getApi()
      const settingsRes = await api?.getSettings?.()
      if (settingsRes?.success && settingsRes.data) {
        // Apply the change to the full library, not just the visible shelf
        const fullList: RecentProject[] = settingsRes.data.recentProjects || []
        const merged = fullList.map((p) =>
          bookPaths.includes(p.path) ? { ...p, folderId } : p
        )
        await api?.saveSettings?.({
          ...settingsRes.data,
          libraryFolders: updatedFolders,
          recentProjects: merged
        })
      }
    } catch {
      // ignore
    }

    return folderId
  },

  deleteFolder: async (folderId) => {
    const { folders, recentProjects } = get()
    const updatedFolders = folders.filter((f) => f.id !== folderId)
    const updatedProjects = recentProjects.map((p) =>
      p.folderId === folderId ? { ...p, folderId: null } : p
    )

    set({ folders: updatedFolders, recentProjects: updatedProjects })

    try {
      const api = getApi()
      const settingsRes = await api?.getSettings?.()
      if (settingsRes?.success && settingsRes.data) {
        const fullList: RecentProject[] = settingsRes.data.recentProjects || []
        const merged = fullList.map((p) => (p.folderId === folderId ? { ...p, folderId: null } : p))
        await api?.saveSettings?.({
          ...settingsRes.data,
          libraryFolders: updatedFolders,
          recentProjects: merged
        })
      }
    } catch {
      // ignore
    }
  },

  renameFolder: async (folderId, newName) => {
    const { folders } = get()
    const updatedFolders = folders.map((f) =>
      f.id === folderId ? { ...f, name: newName.trim() || f.name } : f
    )

    set({ folders: updatedFolders })

    try {
      const api = getApi()
      const settingsRes = await api?.getSettings?.()
      if (settingsRes?.success && settingsRes.data) {
        await api?.saveSettings?.({
          ...settingsRes.data,
          libraryFolders: updatedFolders,
          recentProjects: settingsRes.data.recentProjects || []
        })
      }
    } catch {
      // ignore
    }
  },

  moveBookToFolder: async (projectPath, folderId) => {
    const { folders, recentProjects } = get()
    const updatedProjects = recentProjects.map((p) =>
      p.path === projectPath ? { ...p, folderId } : p
    )

    set({ recentProjects: updatedProjects })

    try {
      const api = getApi()
      const settingsRes = await api?.getSettings?.()
      if (settingsRes?.success && settingsRes.data) {
        const fullList: RecentProject[] = settingsRes.data.recentProjects || []
        const merged = fullList.map((p) => (p.path === projectPath ? { ...p, folderId } : p))
        await api?.saveSettings?.({
          ...settingsRes.data,
          recentProjects: merged,
          libraryFolders: folders
        })
      }
    } catch {
      // ignore
    }
  },

  toggleFolderExpanded: (folderId) => {
    const { folders } = get()
    const updatedFolders = folders.map((f) =>
      f.id === folderId ? { ...f, isExpanded: !f.isExpanded } : f
    )
    set({ folders: updatedFolders })
    const api = getApi()
    api?.getSettings?.().then((settingsRes: any) => {
      if (settingsRes?.success && settingsRes.data) {
        api?.saveSettings?.({
          ...settingsRes.data,
          libraryFolders: updatedFolders,
          recentProjects: settingsRes.data.recentProjects || []
        })
      }
    }).catch(() => {})
  },

  // ── Bookshelves (Obsidian-style vault switching) ──

  addBookshelf: (name, shelfPath) => {
    const api = getApi()
    return api
      ?.addBookshelf?.(name, shelfPath)
      .then((res: any) => {
        if (!res?.success) {
          throw new Error(res?.error || 'Bookshelf could not be created')
        }
        const shelves: Bookshelf[] = res.data.bookshelves || []
        const prevIds = new Set(get().bookshelves.map((b) => b.id))
        const createdShelf = shelves.find((b) => !prevIds.has(b.id))
        set({
          bookshelves: shelves,
          activeBookshelfId: res.data.activeBookshelfId,
          recentProjects: (res.data.recentProjects || []).filter(
            (p: RecentProject) => shelfOf(p) === res.data.activeBookshelfId
          )
        })
        return createdShelf?.id || null
      }) as Promise<string | null>
  },

  removeBookshelf: async (bookshelfId) => {
    const api = getApi()
    const res = await api?.removeBookshelf?.(bookshelfId)
    if (!res?.success) {
      throw new Error(res?.error || 'Bookshelf could not be removed')
    }
    set({
      bookshelves: res.data.bookshelves || [],
      activeBookshelfId: res.data.activeBookshelfId,
      recentProjects: (res.data.recentProjects || []).filter(
        (p: RecentProject) => shelfOf(p) === res.data.activeBookshelfId
      )
    })
  },

  switchBookshelf: async (bookshelfId) => {
    const api = getApi()
    const res = await api?.switchBookshelf?.(bookshelfId)
    if (!res?.success) {
      throw new Error(res?.error || 'Bookshelf switch failed')
    }
    set({
      bookshelves: res.data.bookshelves || [],
      activeBookshelfId: res.data.activeBookshelfId,
      recentProjects: (res.data.recentProjects || []).filter(
        (p: RecentProject) => shelfOf(p) === res.data.activeBookshelfId
      )
    })
    return res.data.discoveredCount || 0
  }
}))
