import React, { useState, useMemo, useRef, useEffect } from 'react'
import {
  Search,
  Plus,
  FolderPlus,
  FolderMinus,
  Folder,
  MoreVertical,
  BookOpen,
  ArrowRight,
  Palette,
  Edit2,
  Archive,
  ArchiveRestore,
  Trash2,
  Lock,
  ChevronUp
} from 'lucide-react'
import { RecentProject, LibraryFolder, BookCover as IBookCover } from '../../types'
import { ContextMenu } from '../common/ContextMenu'
import { useTranslation, tt } from '../../i18n/i18nStore'
import { createSampleBook } from '../../services/sampleBook'
import { showToast } from '../../store/toastStore'
import { ArrowLeft, ChevronDown, FolderOpen, LayoutGrid, Grid3x3, List as ListIcon } from 'lucide-react'
import { BookshelfSwitcher } from './BookshelfSwitcher'
import { useLayoutStore } from '../../store/layoutStore'
import { useRecentStore } from '../../store/recentStore'
import { sortLibrary, moveBook } from '../../../../shared/library/sortLibrary'
import { useProjectStore } from '../../store/projectStore'
import { BookCover } from './BookCover'
import { SeriesBoxCard } from './SeriesBoxCard'
import { Modal } from '../common/Modal'
import { Button } from '../common/Button'
import { ChangeCoverModal } from '../dialogs/ChangeCoverModal'
import { verifyPassword } from '../../utils/security'

export type LibraryFilterTab = 'all' | 'manuscript' | 'draft' | 'archived'
export type LibraryViewMode = 'grid' | 'list'

export interface FullLibraryViewProps {
  projects: RecentProject[]
  folders: LibraryFolder[]
  onOpenBook: (path: string) => void
  onOpenExisting?: () => void
  onCreateBook: () => void
  onCreateFolder?: () => void
  onResumeBook?: (book: RecentProject) => void
  onRenameBook?: (book: RecentProject, newTitle: string, newAuthor: string) => Promise<void> | void
  onChangeCover?: (book: RecentProject) => void
  onToggleArchive?: (book: RecentProject) => Promise<void> | void
  onDeleteBook?: (book: RecentProject) => Promise<void> | void
  onMoveBookToFolder?: (bookPath: string, folderId: string | null) => Promise<void> | void
  onRenameFolder?: (folder: LibraryFolder, newName: string) => Promise<void> | void
  onDissolveFolder?: (folder: LibraryFolder) => Promise<void> | void
  onToggleFolderExpand?: (folderId: string) => void
  onReorderProjects?: (orderedPaths: string[]) => void
  initialFilterTab?: LibraryFilterTab
  className?: string
  style?: React.CSSProperties
}

interface ActiveMenuState {
  book: RecentProject
  x: number
  y: number
}

export const FullLibraryView: React.FC<FullLibraryViewProps> = ({
  projects,
  folders,
  onOpenBook,
  onCreateBook,
  onCreateFolder,
  onResumeBook,
  onRenameBook,
  onChangeCover,
  onToggleArchive,
  onDeleteBook,
  onMoveBookToFolder,
  onRenameFolder,
  onDissolveFolder,
  onToggleFolderExpand,
  onReorderProjects,
  initialFilterTab = 'all',
  className,
  style,
  onOpenExisting
}) => {
  const { language, t } = useTranslation()
  const [creatingSample, setCreatingSample] = useState(false)
  const trySample = async () => {
    setCreatingSample(true)
    try {
      const path = await createSampleBook(language)
      await useRecentStore.getState().loadRecent()
      onOpenBook(path)
    } catch (err: any) {
      showToast({ type: 'error', message: err?.message || String(err) })
      setCreatingSample(false)
    }
  }

  // Stores for fallback operations
  const openProject = useProjectStore((s) => s.openProject)
  const arranged = useRecentStore((s) => s.manualOrder)
  const {
    loadRecent,
    removeRecent,
    updateCover,
    updateArchiveStatus,
    reorderProjects,
    createFolder,
    deleteFolder,
    renameFolder,
    moveBookToFolder,
    toggleFolderExpanded
  } = useRecentStore()

  // Toolbar state
  const [searchQuery, setSearchQuery] = useState('')
  const [filterTab, setFilterTab] = useState<LibraryFilterTab>(initialFilterTab)

  useEffect(() => {
    if (initialFilterTab) {
      setFilterTab(initialFilterTab)
    }
  }, [initialFilterTab])
  const libraryLayout = useLayoutStore((s) => s.libraryLayout)
  const setLibraryLayout = useLayoutStore((s) => s.setLibraryLayout)
  const viewMode: LibraryViewMode = libraryLayout === 'list' ? 'list' : 'grid'
  const [coverW, coverH] = libraryLayout === 'compact' ? [104, 156] : [140, 210]
  const [addMenuOpen, setAddMenuOpen] = useState(false)
  const addMenuRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!addMenuOpen) return
    const onDown = (e: MouseEvent) => {
      if (addMenuRef.current && !addMenuRef.current.contains(e.target as Node)) setAddMenuOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [addMenuOpen])

  // Menu state (Context Menu & 3-dots menu)
  const [activeMenu, setActiveMenu] = useState<ActiveMenuState | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  // Drag and drop state
  const [draggedBookPath, setDraggedBookPath] = useState<string | null>(null)
  const [dragOverBookPath, setDragOverBookPath] = useState<string | null>(null)
  const [dragHint, setDragHint] = useState<{ zone: 'folder' | 'move'; after: boolean }>({ zone: 'folder', after: false })
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null)

  // Modal states
  const [editingBook, setEditingBook] = useState<RecentProject | null>(null)
  const [renameTitle, setRenameTitle] = useState('')
  const [renameAuthor, setRenameAuthor] = useState('')

  const [deletingBook, setDeletingBook] = useState<RecentProject | null>(null)
  const [customizingCoverBook, setCustomizingCoverBook] = useState<RecentProject | null>(null)

  const [movingBook, setMovingBook] = useState<RecentProject | null>(null)
  const [targetFolderId, setTargetFolderId] = useState<string | null>(null)

  const [isNewFolderModalOpen, setIsNewFolderModalOpen] = useState(false)
  const [newFolderName, setNewFolderName] = useState('')

  const [renamingFolder, setRenamingFolder] = useState<LibraryFolder | null>(null)
  const [renameFolderName, setRenameFolderName] = useState('')

  const [dissolvingFolder, setDissolvingFolder] = useState<LibraryFolder | null>(null)

  const [unlockTargetBook, setUnlockTargetBook] = useState<RecentProject | null>(null)
  const [unlockPassword, setUnlockPassword] = useState('')
  const [unlockError, setUnlockError] = useState<string | null>(null)
  const [isVerifyingUnlock, setIsVerifyingUnlock] = useState(false)

  const [isProcessing, setIsProcessing] = useState(false)

  // Close floating options menu on outside click or Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveMenu(null)
      }
    }
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setActiveMenu(null)
      }
    }
    if (activeMenu) {
      window.addEventListener('keydown', handleKeyDown)
      window.addEventListener('mousedown', handleClickOutside, true)
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('mousedown', handleClickOutside, true)
    }
  }, [activeMenu])

  // Filter partitions
  const activeProjects = useMemo(() => projects.filter((b) => !b.isArchived), [projects])
  const archivedProjects = useMemo(() => projects.filter((b) => Boolean(b.isArchived)), [projects])

  /**
   * Books are classified by their REAL total word count. Falls back to
   * lastSceneWords for older entries the user has not opened since the change,
   * so old data keeps working while staying as accurate as it ever was.
   */
  const effectiveWordCount = (b: RecentProject): number => {
    if (typeof b.totalWordCount === 'number' && b.totalWordCount > 0) return b.totalWordCount
    return b.lastSceneWords || 0
  }
  const isDraftBook = (b: RecentProject): boolean => effectiveWordCount(b) <= 2000


  // Projects filtered by selected tab
  const tabProjects = useMemo(() => {
    if (filterTab === 'archived') return archivedProjects
    if (filterTab === 'manuscript') return activeProjects.filter((b) => !isDraftBook(b))
    if (filterTab === 'draft') return activeProjects.filter(isDraftBook)
    return activeProjects
  }, [filterTab, activeProjects, archivedProjects])

  // Filtered & Sorted Projects
  const filteredAndSortedProjects = useMemo(() => {
    let result = [...tabProjects]

    // Safety net: a book whose folderId points at a dissolved/unknown series folder
    // would otherwise be counted in the tabs but rendered by nothing in grid view.
    const folderIds = new Set(folders.map((f) => f.id))
    if (folders.length > 0 || result.some((b) => b.folderId)) {
      result = result.map((b) =>
        b.folderId && !folderIds.has(b.folderId) ? { ...b, folderId: null } : b
      )
    }

    // Search query filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter(
        (b) =>
          (b.title || '').toLowerCase().includes(q) ||
          (b.author && b.author.toLowerCase().includes(q))
      )
    }

    return sortLibrary(result, arranged)
  }, [tabProjects, folders, searchQuery, arranged])

  // Map of books inside folders
  const folderBookMap = useMemo(() => {
    const map = new Map<string, RecentProject[]>()
    folders.forEach((f) => {
      map.set(
        f.id,
        filteredAndSortedProjects.filter((b) => b.folderId === f.id)
      )
    })
    return map
  }, [folders, filteredAndSortedProjects])

  // Standalone books (not in any folder)
  const standaloneBooks = useMemo(() => {
    return filteredAndSortedProjects.filter((b) => !b.folderId)
  }, [filteredAndSortedProjects])

  type ShelfItem =
    | { type: 'folder'; folder: LibraryFolder; books: RecentProject[] }
    | { type: 'book'; book: RecentProject }

  // Shelf items to display in grid view
  const shelfItems = useMemo<ShelfItem[]>(() => {
    const items: ShelfItem[] = []
    if (filterTab !== 'archived') {
      standaloneBooks.forEach((b) => {
        items.push({ type: 'book', book: b })
      })
      folders.forEach((f) => {
        const folderBooks = folderBookMap.get(f.id) || []
        if (
          !searchQuery.trim() ||
          f.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          folderBooks.length > 0
        ) {
          items.push({
            type: 'folder',
            folder: f,
            books: folderBooks
          })
        }
      })
    } else {
      filteredAndSortedProjects.forEach((b) => {
        items.push({ type: 'book', book: b })
      })
    }
    return items
  }, [filterTab, standaloneBooks, folders, folderBookMap, searchQuery, filteredAndSortedProjects])

  // Progress calculator (15% - 95%)
  const getBookProgress = (book: RecentProject): number => {
    const words = effectiveWordCount(book)
    if (words > 0) {
      return Math.min(95, Math.max(15, Math.round((words / 50000) * 100)))
    }
    // Never-opened book: show a minimal, honest placeholder rather than a
    // pseudo-random percentage that makes a blank book look half-written.
    return 15
  }

  // Relative time formatter
  const formatRelativeTime = (dateStr?: string): string => {
    if (!dateStr) return ''
    try {
      const now = Date.now()
      const past = new Date(dateStr).getTime()
      const diffHours = Math.round((now - past) / (1000 * 60 * 60))
      if (diffHours < 1) {
        return tt("auto.dc6f1fc0")
      } else if (diffHours < 24) {
        return tt("auto.8eabfd93", undefined, { p0: diffHours })
      } else if (diffHours < 48) {
        return tt("auto.79885062")
      } else {
        const days = Math.round(diffHours / 24)
        return tt("auto.6bdb02ed", undefined, { p0: days })
      }
    } catch {
      return dateStr || ''
    }
  }

  const lastBook = [...projects]
    .filter((b) => !b.isArchived)
    .sort((x, y) => (y.lastOpenedAt || '').localeCompare(x.lastOpenedAt || ''))[0]

  // Book action handlers
  const handleOpenBook = async (book: RecentProject) => {
    if (book.cover?.isLocked && book.cover.passwordHash) {
      setUnlockTargetBook(book)
      setUnlockPassword('')
      setUnlockError(null)
      return
    }
    onOpenBook(book.path)
  }

  const handleResumeBook = async (book: RecentProject) => {
    if (book.cover?.isLocked && book.cover.passwordHash) {
      setUnlockTargetBook(book)
      setUnlockPassword('')
      setUnlockError(null)
      return
    }
    if (onResumeBook) {
      onResumeBook(book)
    } else {
      await openProject(book.path, book.lastChapterId, book.lastSceneId)
    }
  }

  const handleConfirmUnlock = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!unlockTargetBook || !unlockTargetBook.cover?.passwordHash) return

    setIsVerifyingUnlock(true)
    setUnlockError(null)
    try {
      const isMatch = await verifyPassword(unlockPassword, unlockTargetBook.cover.passwordHash)
      if (isMatch) {
        const bookToOpen = unlockTargetBook
        setUnlockTargetBook(null)
        setUnlockPassword('')
        if (onResumeBook) {
          onResumeBook(bookToOpen)
        } else {
          onOpenBook(bookToOpen.path)
        }
      } else {
        setUnlockError(
          tt("auto.9139b95b")
        )
      }
    } finally {
      setIsVerifyingUnlock(false)
    }
  }

  const handleStartRename = (book: RecentProject) => {
    setEditingBook(book)
    setRenameTitle(book.title)
    setRenameAuthor(book.author || '')
  }

  const handleConfirmRename = async () => {
    if (!editingBook || !renameTitle.trim()) return
    setIsProcessing(true)
    try {
      if (onRenameBook) {
        await onRenameBook(editingBook, renameTitle.trim(), renameAuthor.trim())
      } else {
        const api = (window as any).vrigoApi
        if (api?.renameProject) {
          await api.renameProject(editingBook.path, renameTitle.trim(), renameAuthor.trim())
          await loadRecent()
        }
      }
    } finally {
      setIsProcessing(false)
      setEditingBook(null)
    }
  }

  const handleStartDelete = (book: RecentProject) => {
    setDeletingBook(book)
  }

  const handleConfirmDelete = async () => {
    if (!deletingBook) return
    setIsProcessing(true)
    try {
      if (onDeleteBook) {
        await onDeleteBook(deletingBook)
      } else {
        const api = (window as any).vrigoApi
        if (api?.deleteProject) {
          await api.deleteProject(deletingBook.path)
        }
        await removeRecent(deletingBook.path)
        await loadRecent()
      }
    } finally {
      setIsProcessing(false)
      setDeletingBook(null)
    }
  }

  const handleToggleArchive = async (book: RecentProject) => {
    setIsProcessing(true)
    try {
      if (onToggleArchive) {
        await onToggleArchive(book)
      } else {
        await updateArchiveStatus(book.path, !book.isArchived)
        await loadRecent()
      }
    } finally {
      setIsProcessing(false)
    }
  }

  const handleOpenCoverCustomizer = (book: RecentProject) => {
    if (onChangeCover) {
      onChangeCover(book)
    } else {
      setCustomizingCoverBook(book)
    }
  }

  const handleSaveCover = async (
    projectPath: string,
    newCover: IBookCover,
    updatedMeta?: { title?: string; author?: string }
  ) => {
    setIsProcessing(true)
    try {
      const api = (window as any).vrigoApi
      if (updatedMeta && (updatedMeta.title || updatedMeta.author)) {
        if (api?.renameProject) {
          await api.renameProject(projectPath, updatedMeta.title || '', updatedMeta.author || '')
        }
      }
      if (api?.updateProjectCover) {
        await api.updateProjectCover(projectPath, newCover)
      }
      await updateCover(projectPath, newCover)
      await loadRecent()
    } finally {
      setIsProcessing(false)
      setCustomizingCoverBook(null)
    }
  }

  const handleStartMoveBook = (book: RecentProject) => {
    setMovingBook(book)
    setTargetFolderId(book.folderId || null)
  }

  const handleConfirmMoveBook = async () => {
    if (!movingBook) return
    setIsProcessing(true)
    try {
      if (onMoveBookToFolder) {
        await onMoveBookToFolder(movingBook.path, targetFolderId)
      } else {
        await moveBookToFolder(movingBook.path, targetFolderId)
        await loadRecent()
      }
    } finally {
      setIsProcessing(false)
      setMovingBook(null)
      setTargetFolderId(null)
    }
  }

  const handleRemoveFromFolder = async (book: RecentProject) => {
    setIsProcessing(true)
    try {
      if (onMoveBookToFolder) {
        await onMoveBookToFolder(book.path, null)
      } else {
        await moveBookToFolder(book.path, null)
        await loadRecent()
      }
    } finally {
      setIsProcessing(false)
    }
  }

  // Folder action handlers
  const handleCreateNewFolder = () => {
    if (onCreateFolder) {
      onCreateFolder()
    } else {
      setNewFolderName('')
      setIsNewFolderModalOpen(true)
    }
  }

  const handleConfirmCreateFolder = async () => {
    if (!newFolderName.trim()) return
    setIsProcessing(true)
    try {
      await createFolder(newFolderName.trim(), [])
      await loadRecent()
    } finally {
      setIsProcessing(false)
      setIsNewFolderModalOpen(false)
      setNewFolderName('')
    }
  }

  const handleToggleFolder = (folderId: string) => {
    if (onToggleFolderExpand) {
      onToggleFolderExpand(folderId)
    } else {
      toggleFolderExpanded(folderId)
    }
  }

  const handleStartRenameFolder = (folder: LibraryFolder) => {
    setRenamingFolder(folder)
    setRenameFolderName(folder.name)
  }

  const handleConfirmRenameFolder = async () => {
    if (!renamingFolder || !renameFolderName.trim()) return
    setIsProcessing(true)
    try {
      if (onRenameFolder) {
        await onRenameFolder(renamingFolder, renameFolderName.trim())
      } else {
        await renameFolder(renamingFolder.id, renameFolderName.trim())
        await loadRecent()
      }
    } finally {
      setIsProcessing(false)
      setRenamingFolder(null)
    }
  }

  const handleStartDissolveFolder = (folder: LibraryFolder) => {
    setDissolvingFolder(folder)
  }

  const handleConfirmDissolveFolder = async () => {
    if (!dissolvingFolder) return
    setIsProcessing(true)
    try {
      if (onDissolveFolder) {
        await onDissolveFolder(dissolvingFolder)
      } else {
        await deleteFolder(dissolvingFolder.id)
        await loadRecent()
      }
    } finally {
      setIsProcessing(false)
      setDissolvingFolder(null)
    }
  }

  const handleDropBookToFolder = async (bookPath: string, folderId: string) => {
    setIsProcessing(true)
    try {
      if (onMoveBookToFolder) {
        await onMoveBookToFolder(bookPath, folderId)
      } else {
        await moveBookToFolder(bookPath, folderId)
        await loadRecent()
      }
    } finally {
      setIsProcessing(false)
      setDragOverFolderId(null)
    }
  }

  // Open context menu / 3-dots menu
  const handleOpenBookMenu = (e: React.MouseEvent, book: RecentProject) => {
    e.preventDefault()
    e.stopPropagation()
    const menuWidth = 230
    const menuHeight = 320
    const clampedX = Math.min(e.clientX, window.innerWidth - menuWidth - 16)
    const clampedY = Math.min(e.clientY, window.innerHeight - menuHeight - 16)
    setActiveMenu({
      book,
      x: Math.max(16, clampedX),
      y: Math.max(16, clampedY)
    })
  }

  // Drag and drop events
  const dropZone = (e: React.DragEvent): 'folder' | 'move' => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = r.width ? (e.clientX - r.left) / r.width : 0.5
    return x > 0.28 && x < 0.72 ? 'folder' : 'move'
  }

  const handleBookDragStart = (e: React.DragEvent, book: RecentProject) => {
    e.dataTransfer.setData('text/plain', book.path)
    setDraggedBookPath(book.path)
  }

  const handleBookDragOver = (e: React.DragEvent, targetBook: RecentProject) => {
    e.preventDefault()
    e.stopPropagation()
    if (!draggedBookPath || draggedBookPath === targetBook.path) return
    setDragOverBookPath(targetBook.path)
    const zone = dropZone(e)
    const order = sortLibrary(projects, arranged).map((b) => b.path)
    const after = order.indexOf(draggedBookPath) < order.indexOf(targetBook.path)
    setDragHint((cur) => (cur.zone === zone && cur.after === after ? cur : { zone, after }))
  }

  const handleBookDragLeave = (e: React.DragEvent, targetBook: RecentProject) => {
    e.preventDefault()
    if (dragOverBookPath === targetBook.path) {
      setDragOverBookPath(null)
    }
  }

  // Dropping one book on another puts both in a new folder and asks for its name.
  const handleBookDrop = async (e: React.DragEvent, targetBook: RecentProject) => {
    e.preventDefault()
    e.stopPropagation()
    const sourcePath = e.dataTransfer.getData('text/plain') || draggedBookPath
    setDragOverBookPath(null)
    setDraggedBookPath(null)

    if (!sourcePath || sourcePath === targetBook.path) return

    // The middle of a cover makes a folder; its edges just move the book to that place.
    if (dropZone(e) === 'folder' && filterTab !== 'archived' && projects.some((b) => b.path === sourcePath)) {
      const id = await createFolder(t('libUi.newFolderName'), [sourcePath, targetBook.path])
      await loadRecent()
      const folder = useRecentStore.getState().folders.find((f) => f.id === id)
      if (folder) handleStartRenameFolder(folder)
      return
    }

    // Worked out over the whole shelf, so dragging while searching does not jumble hidden books.
    const paths = sortLibrary(projects, arranged).map((b) => b.path)
    const next = moveBook(paths, sourcePath, targetBook.path)
    if (next === paths) return
    if (onReorderProjects) {
      onReorderProjects(next)
    } else {
      reorderProjects(next)
    }
  }

  const handleBookDragEnd = () => {
    setDraggedBookPath(null)
    setDragOverBookPath(null)
    setDragOverFolderId(null)
  }

  return (
    <div
      className={className}
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        minHeight: '100%',
        color: 'var(--text-main, #f7f3eb)',
        fontFamily: 'var(--font-ui, sans-serif)',
        padding: '26px 40px 72px',
        maxWidth: '1120px',
        margin: '0 auto',
        boxSizing: 'border-box',
        ...style
      }}
    >
      <style>{`
        .lib-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 20px; flex-wrap: wrap; margin-bottom: 40px; }
        .lib-title { margin: 0; font-family: var(--font-display); font-size: 38px; font-weight: 500; letter-spacing: -0.025em; line-height: 1.1; }
        .lib-link { display: inline-flex; align-items: center; gap: 7px; margin: 10px 0 0; padding: 4px 0; border: 0; background: none; color: var(--text-muted);
          font: 500 13.5px var(--font-sans); cursor: pointer; border-radius: 6px; max-width: 100%; transition: color .15s ease; }
        .lib-link:hover { color: var(--text-main); }
        .lib-link-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
        .lib-actions { display: flex; align-items: center; gap: 8px; }
        .lib-search { display: flex; align-items: center; gap: 9px; height: 38px; width: 230px; padding: 0 12px; border-radius: 10px;
          background: var(--bg-surface); border: 1px solid var(--border-subtle); color: var(--text-faint); transition: border-color .15s ease; }
        .lib-search:focus-within { border-color: var(--text-muted); }
        .lib-search input { width: 100%; border: 0; outline: none; background: transparent; color: var(--text-main); font: 400 13px var(--font-sans); }
        .lib-icon-btn { display: grid; place-items: center; width: 38px; height: 38px; flex-shrink: 0; border: 0; border-radius: 10px;
          background: transparent; color: var(--text-muted); cursor: pointer; transition: background-color .15s ease, color .15s ease; }
        .lib-icon-btn:hover { background: var(--bg-surface-hover); color: var(--text-main); }
        .lib-primary { display: inline-flex; align-items: center; gap: 8px; height: 38px; padding: 0 16px; flex-shrink: 0; border: 0; border-radius: 10px;
          background: var(--accent); color: var(--accent-contrast); font: 600 13px var(--font-sans); cursor: pointer; }
        .lib-secondary { display: inline-flex; align-items: center; gap: 8px; height: 38px; padding: 0 16px; border-radius: 10px;
          background: transparent; border: 1px solid var(--border-strong); color: var(--text-main); font: 600 13px var(--font-sans); cursor: pointer; }
        .lib-primary:focus-visible, .lib-secondary:focus-visible, .lib-icon-btn:focus-visible, .lib-link:focus-visible { outline: none; box-shadow: var(--focus-ring); }
        .lib-empty { padding: 48px 0; display: flex; flex-direction: column; align-items: flex-start; gap: 16px; }
        .lib-empty h2 { margin: 0; font-family: var(--font-display); font-size: 30px; font-weight: 500; letter-spacing: -0.02em; line-height: 1.15; }
        .lib-empty p { margin: 0; font-size: 14.5px; line-height: 1.6; color: var(--text-muted); max-width: 460px; }
        .lib-foot { margin-top: 48px; }
        .lib-title-switch { display: flex; align-items: center; gap: 10px; max-width: 100%; margin: 0 0 0 -10px; padding: 2px 10px; border: 0; border-radius: 12px; background: transparent; color: inherit; cursor: pointer; text-align: start; transition: background-color .15s ease; }
        .lib-title-switch:hover, .lib-title-switch[aria-expanded='true'] { background: var(--bg-surface-hover); }
        .lib-title-switch:focus-visible { outline: none; box-shadow: var(--focus-ring); }
        .lib-title-switch .lib-title { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
        .lib-title-switch svg { flex-shrink: 0; color: var(--text-faint); }
        .lib-views { display: flex; gap: 2px; padding: 3px; border-radius: 10px; background: var(--bg-surface); }
        .lib-views button { display: grid; place-items: center; width: 32px; height: 32px; border: 0; border-radius: 8px; background: transparent; color: var(--text-faint); cursor: pointer; transition: background-color .15s ease, color .15s ease; }
        .lib-views button:hover { color: var(--text-main); }
        .lib-views button[aria-pressed='true'] { background: var(--bg-surface-active); color: var(--text-main); }
        .lib-split { position: relative; display: flex; gap: 2px; }
        .lib-split > .lib-primary:first-child { border-start-end-radius: 4px; border-end-end-radius: 4px; }
        .lib-split .lib-split-more { padding: 0 8px; border-start-start-radius: 4px; border-end-start-radius: 4px; }
        .lib-menu { position: absolute; top: calc(100% + 8px); inset-inline-end: 0; z-index: 30; min-width: 230px; padding: 6px; border-radius: 12px; background: var(--bg-surface); border: 1px solid var(--border-strong); box-shadow: 0 16px 40px -12px rgba(0,0,0,.5); }
        .lib-menu button { display: flex; align-items: center; gap: 11px; width: 100%; height: 38px; padding: 0 10px; border: 0; border-radius: 8px; background: transparent; color: var(--text-main); font: 500 13px var(--font-sans); text-align: start; cursor: pointer; }
        .lib-menu button:hover { background: var(--bg-surface-hover); }
        .lib-book-cover { position: relative; overflow: hidden; border-radius: 4px 8px 8px 4px; cursor: pointer; box-shadow: 0 6px 16px rgba(0,0,0,.28);
          transform-origin: 50% 100%; transition: transform .38s cubic-bezier(.2,.9,.25,1.2), box-shadow .3s ease; }
        .lib-book-cover:hover { transform: translateY(-9px) rotate(-2deg); box-shadow: 0 22px 30px -8px rgba(0,0,0,.5); }
        .lib-book-cover[data-over='true'] { transform: scale(.95); box-shadow: 0 0 0 3px var(--bg-canvas), 0 0 0 5px var(--text-main); }
        .lib-drop-bar { position: absolute; top: 0; width: 4px; border-radius: 4px; background: var(--accent); z-index: 7; pointer-events: none; }
        .lib-drop-hint { position: absolute; inset: 0; z-index: 6; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 10px;
          background: rgba(0,0,0,.62); color: #fff; font: 600 12px var(--font-sans); text-align: center; pointer-events: none; }
        @media (prefers-reduced-motion: reduce) { .lib-book-cover, .lib-book-cover:hover { transition: none; transform: none; } }
        @media (max-width: 720px) { .lib-search { width: 100%; } .lib-actions { width: 100%; flex-wrap: wrap; } }
      `}</style>
      <header className="lib-head">
        {filterTab === 'archived' ? (
          <div>
            <button type="button" className="lib-link" onClick={() => setFilterTab('all')}>
              <ArrowLeft size={15} className="rtl-flip" />
              {t('settingsUi.backToLibrary')}
            </button>
            <h1 className="lib-title">{t('libUi.archiveTitle')}</h1>
          </div>
        ) : (
          <div style={{ minWidth: 0 }}>
            <BookshelfSwitcher asTitle />
            {lastBook && (
              <button type="button" className="lib-link" data-testid="library-continue" onClick={() => void handleResumeBook(lastBook)}>
                <span className="lib-link-text">{t('libUi.continue', { title: lastBook.title })}</span>
                <ArrowRight size={15} className="rtl-flip" />
              </button>
            )}
          </div>
        )}

        {filterTab !== 'archived' && projects.length > 0 && (
          <div className="lib-actions">
            <label className="lib-search">
              <Search size={15} />
              <input type="search" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder={tt("auto.72f9346d")} aria-label={tt("auto.72f9346d")} />
            </label>
            <div className="lib-views" role="group" aria-label={t('libUi.viewLabel')}>
              {([['grid', LayoutGrid], ['compact', Grid3x3], ['list', ListIcon]] as const).map(([id, Icon]) => (
                <button
                  key={id}
                  type="button"
                  data-testid={`library-view-${id}`}
                  aria-pressed={libraryLayout === id}
                  title={t(`libUi.view.${id}`)}
                  aria-label={t(`libUi.view.${id}`)}
                  onClick={() => setLibraryLayout(id)}
                >
                  <Icon size={16} strokeWidth={1.8} />
                </button>
              ))}
            </div>
            <div className="lib-split" ref={addMenuRef}>
              <button type="button" className="lib-primary" data-tour="lib-new-book" onClick={onCreateBook}>
                <Plus size={16} />
                {tt("auto.def5f62a")}
              </button>
              <button type="button" className="lib-primary lib-split-more" data-testid="library-add-more" aria-haspopup="menu" aria-expanded={addMenuOpen} aria-label={t('navUi.more')} onClick={() => setAddMenuOpen((o) => !o)}>
                <ChevronDown size={16} />
              </button>
              {addMenuOpen && (
                <div className="lib-menu" role="menu">
                  <button type="button" role="menuitem" data-testid="library-new-folder" onClick={() => { setAddMenuOpen(false); handleCreateNewFolder() }}>
                    <FolderPlus size={17} strokeWidth={1.8} />
                    {tt("auto.e0139edd")}
                  </button>
                  {onOpenExisting && (
                    <button type="button" role="menuitem" onClick={() => { setAddMenuOpen(false); onOpenExisting() }}>
                      <FolderOpen size={17} strokeWidth={1.8} />
                      {tt("auto.13e10b21")}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* ──────────────────────────────────────────────────────────
          2. KİTAPLIK İÇERİK ALANI (GRID VEYA LİSTE GÖRÜNÜMÜ)
          ────────────────────────────────────────────────────────── */}
      {shelfItems.length === 0 ? (
        <div className="lib-empty">
          <h2>
            {searchQuery ? tt("auto.eadf6fc8") : filterTab === 'archived' ? tt("auto.72ae9796") : tt("auto.ed56dee1")}
          </h2>
          <p>
            {searchQuery ? tt("auto.9416f79c") : filterTab === 'archived' ? tt("auto.a762ddd8") : tt("auto.21e19330")}
          </p>
          {filterTab !== 'archived' && !searchQuery && (
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 8 }}>
              <button type="button" className="lib-primary" data-tour="lib-new-book" onClick={onCreateBook}>
                <Plus size={16} />
                {tt("auto.4d37daf6")}
              </button>
              <button type="button" className="lib-secondary" data-testid="home-sample-book" disabled={creatingSample} onClick={() => void trySample()}>
                <BookOpen size={16} />
                {t('homeUi.trySample')}
              </button>
              {onOpenExisting && (
                <button type="button" className="lib-secondary" onClick={onOpenExisting}>
                  <FolderOpen size={16} />
                  {tt("auto.13e10b21")}
                </button>
              )}
            </div>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        /* ── GRID GÖRÜNÜMÜ: BÜYÜK KAPAKLAR (140px x 210px) & RESPONSIVE GRID ── */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(auto-fill, minmax(${coverW}px, 1fr))`,
              gap: libraryLayout === 'compact' ? '30px 20px' : '40px 28px',
              justifyItems: 'start',
              width: '100%',
              boxSizing: 'border-box'
            }}
          >
            {shelfItems.map((item) => {
              if (item.type === 'folder') {
                return (
                  <div
                    key={`folder-${item.folder.id}`}
                    style={{
                      width: coverW,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center'
                    }}
                  >
                    <SeriesBoxCard
                      width={coverW}
                      folder={item.folder}
                      books={item.books}
                      isDragTarget={dragOverFolderId === item.folder.id}
                      onToggleExpand={() => handleToggleFolder(item.folder.id)}
                      onRename={() => handleStartRenameFolder(item.folder)}
                      onDissolve={() => handleStartDissolveFolder(item.folder)}
                      onDropBook={handleDropBookToFolder}
                    />
                  </div>
                )
              }

              const book = item.book
              const isDragging = draggedBookPath === book.path
              const isOver = dragOverBookPath === book.path

              return (
                <div
                  key={book.path}
                  draggable={filterTab !== 'archived'}
                  onDragStart={(e) => handleBookDragStart(e, book)}
                  onDragOver={(e) => handleBookDragOver(e, book)}
                  onDragLeave={(e) => handleBookDragLeave(e, book)}
                  onDrop={(e) => handleBookDrop(e, book)}
                  onDragEnd={handleBookDragEnd}
                  className="lib-shelf-item"
                  onContextMenu={(e) => handleOpenBookMenu(e, book)}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    width: coverW,
                    opacity: isDragging ? 0.45 : 1,
                    transition: 'transform 0.15s ease, opacity 0.15s ease',
                    userSelect: 'none',
                    position: 'relative',

                  }}
                >
                  {isOver && dragHint.zone === 'move' && (
                    <div
                      className="lib-drop-bar"
                      style={{ height: coverH, [dragHint.after ? 'insetInlineEnd' : 'insetInlineStart']: -9 }}
                    />
                  )}
                  <div
                    className="lib-book-cover"
                    data-over={isOver && dragHint.zone === 'folder'}
                    onClick={() => handleOpenBook(book)}
                    style={{ width: coverW, height: coverH }}
                  >
                    {isOver && dragHint.zone === 'folder' && (
                      <div className="lib-drop-hint">
                        <FolderPlus size={26} strokeWidth={1.6} />
                        {t('libUi.dropToFolder')}
                      </div>
                    )}
                    <BookCover
                      title={book.title}
                      author={book.author}
                      cover={book.cover}
                      id={book.id}
                      width={`${coverW}px`}
                      height={`${coverH}px`}
                    />

                    {/* Lock Badge if password protected */}
                    {book.cover?.isLocked && (
                      <div
                        style={{
                          position: 'absolute',
                          top: '8px',
                          right: '8px',
                          width: '24px',
                          height: '24px',
                          borderRadius: '12px',
                          backgroundColor: 'rgba(0,0,0,0.7)',
                          border: '1px solid var(--accent, var(--accent))',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          zIndex: 5
                        }}
                      >
                        <Lock size={12} color="var(--accent, var(--accent))" />
                      </div>
                    )}

                    {/* Archive tag if archived */}
                    {book.isArchived && (
                      <div
                        style={{
                          position: 'absolute',
                          top: '8px',
                          left: '8px',
                          padding: '2px 6px',
                          borderRadius: '4px',
                          backgroundColor: 'rgba(0,0,0,0.75)',
                          border: '1px solid rgba(255,255,255,0.2)',
                          fontSize: '9px',
                          fontWeight: 700,
                          color: '#a78bfa',
                          zIndex: 5
                        }}
                      >
                        {tt("auto.89938783")}
                      </div>
                    )}
                  </div>

                  {/* Underneath Metadata Row */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      justifyContent: 'space-between',
                      marginTop: '9px',
                      padding: '0 2px',
                      width: '100%',
                      boxSizing: 'border-box'
                    }}
                  >
                    <div
                      onClick={() => handleOpenBook(book)}
                      style={{ minWidth: 0, flex: 1, paddingRight: '4px', cursor: 'pointer' }}
                    >
                      {/* Book Title */}
                      <div
                        title={book.title}
                        style={{
                          fontSize: '12px',
                          fontWeight: 700,
                          color: 'var(--text-main, #f7f3eb)',
                          letterSpacing: '0.02em',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          lineHeight: 1.3
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden' }}>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{book.title}</span>
                          
                        </div>
                      </div>

                      <div style={{ fontSize: '11.5px', color: 'var(--text-faint)', marginTop: '3px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {formatRelativeTime(book.lastOpenedAt)}
                      </div>
                    </div>

                    {/* Three Dots Options Menu Button */}
                    <button
                      type="button"
                      onClick={(e) => handleOpenBookMenu(e, book)}
                      title={tt("auto.a860dc3f")}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--text-muted, #a89f91)',
                        cursor: 'pointer',
                        padding: '3px 2px',
                        borderRadius: '4px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >
                      <MoreVertical size={14} />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>

          {/* ── EXPANDED SERIES DRAWERS (ÇEKMECELER) ── */}
          {shelfItems
            .filter(
              (item): item is { type: 'folder'; folder: LibraryFolder; books: RecentProject[] } =>
                item.type === 'folder' &&
                // On Draft/Manuscript tabs the chip counts books inside series boxes -
                // force the drawer open so counted books are never hidden inside a spine.
                (Boolean(item.folder.isExpanded) ||
                  ((filterTab === 'draft' || filterTab === 'manuscript') && item.books.length > 0))
            )
            .map((item) => (
              <div
                key={`expanded-series-${item.folder.id}`}
                style={{
                  width: '100%',
                  marginTop: '10px',
                  padding: '22px 26px',
                  backgroundColor: 'var(--bg-surface, #1f1714)',
                  borderRadius: '14px',
                  border: '1px solid var(--accent, var(--accent))',
                  boxShadow: '0 12px 32px rgba(0, 0, 0, 0.45)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '18px',
                  boxSizing: 'border-box'
                }}
              >
                {/* Series Drawer Header */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '12px'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div
                      style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '8px',
                        backgroundColor: 'var(--accent-dim, rgba(var(--accent-rgb), 0.15))',
                        border: '1px solid var(--accent, var(--accent))',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >
                      <Folder size={18} color="var(--accent, var(--accent))" />
                    </div>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span
                          style={{
                            fontSize: '15px',
                            fontWeight: 700,
                            color: 'var(--text-main, #f7f3eb)',
                            letterSpacing: '0.02em'
                          }}
                        >
                          {item.folder.name}
                        </span>
                        <span
                          style={{
                            fontSize: '11px',
                            fontWeight: 600,
                            color: 'var(--accent, var(--accent))',
                            backgroundColor: 'var(--accent-dim, rgba(var(--accent-rgb), 0.15))',
                            padding: '2px 8px',
                            borderRadius: '10px'
                          }}
                        >
                          {item.books.length} {tt("auto.77306323")}
                        </span>
                      </div>
                      <span style={{ fontSize: '11.5px', color: 'var(--text-muted, #a89f91)' }}>
                        {tt("auto.d969f609")}
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() => handleStartRenameFolder(item.folder)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '6px',
                        backgroundColor: 'var(--bg-card, #241915)',
                        border: '1px solid var(--border-subtle, rgba(255, 255, 255, 0.1))',
                        color: 'var(--text-main, #f7f3eb)',
                        fontSize: '11.5px',
                        fontWeight: 600,
                        cursor: 'pointer'
                      }}
                    >
                      {tt("auto.7cc4962d")}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleStartDissolveFolder(item.folder)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '6px',
                        backgroundColor: 'rgba(239, 68, 68, 0.1)',
                        border: '1px solid rgba(239, 68, 68, 0.3)',
                        color: '#ff8585',
                        fontSize: '11.5px',
                        fontWeight: 600,
                        cursor: 'pointer'
                      }}
                    >
                      {tt("auto.85b0553d")}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleFolder(item.folder.id)}
                      title={tt("auto.b6dcb231")}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '30px',
                        height: '30px',
                        borderRadius: '6px',
                        backgroundColor: 'var(--bg-card, #241915)',
                        border: '1px solid var(--border-subtle, rgba(255, 255, 255, 0.1))',
                        color: 'var(--text-muted, #a89f91)',
                        cursor: 'pointer'
                      }}
                    >
                      <ChevronUp size={16} />
                    </button>
                  </div>
                </div>

                {/* Books Inside the Series */}
                {item.books.length === 0 ? (
                  <div
                    style={{
                      padding: '32px',
                      textAlign: 'center',
                      backgroundColor: 'var(--bg-card, #241915)',
                      borderRadius: '10px',
                      border: '1px dashed var(--border-subtle, rgba(255, 255, 255, 0.1))',
                      color: 'var(--text-muted, #a89f91)',
                      fontSize: '12px'
                    }}
                  >
                    {tt("auto.b379a7d9")}
                  </div>
                ) : (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
                      gap: '24px 18px',
                      justifyItems: 'center',
                      padding: '12px 0'
                    }}
                  >
                    {item.books.map((b) => {
                      const prog = getBookProgress(b)
                      return (
                        <div
                          key={`drawer-book-${b.path}`}
                          onContextMenu={(e) => handleOpenBookMenu(e, b)}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            width: '140px',
                            userSelect: 'none'
                          }}
                        >
                          <div
                            onClick={() => handleOpenBook(b)}
                            style={{
                              width: '140px',
                              height: '210px',
                              borderRadius: '4px 8px 8px 4px',
                              boxShadow: '0 8px 20px rgba(0, 0, 0, 0.45)',
                              transition: 'filter 0.25s ease',
                              cursor: 'pointer',
                              position: 'relative'
                            }}
                          >
                            <BookCover
                              title={b.title}
                              author={b.author}
                              cover={b.cover}
                              id={b.id}
                              width="140px"
                              height="210px"
                            />
                          </div>

                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'flex-start',
                              justifyContent: 'space-between',
                              marginTop: '8px',
                              padding: '0 2px'
                            }}
                          >
                            <div
                              onClick={() => handleOpenBook(b)}
                              style={{ minWidth: 0, flex: 1, paddingRight: '4px', cursor: 'pointer' }}
                            >
                              <div
                                title={b.title}
                                style={{
                                  fontSize: '11.5px',
                                  fontWeight: 700,
                                  color: 'var(--text-main, #f7f3eb)',
                                  letterSpacing: '0.02em',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap'
                                }}
                              >
                                {b.title}
                              </div>
                              <div
                                style={{
                                  fontSize: '10.5px',
                                  color: 'var(--text-muted, #a89f91)',
                                  marginTop: '2px',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap'
                                }}
                              >
                                {b.author || 'Yazar'}
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px' }}>
                                <div
                                  style={{
                                    flex: 1,
                                    height: '3px',
                                    borderRadius: '2px',
                                    backgroundColor: 'var(--border-subtle, rgba(255, 255, 255, 0.08))',
                                    overflow: 'hidden'
                                  }}
                                >
                                  <div
                                    style={{
                                      width: `${prog}%`,
                                      height: '100%',
                                      backgroundColor: 'var(--accent, var(--accent))'
                                    }}
                                  />
                                </div>
                                <span style={{ fontSize: '9px', color: 'var(--accent, var(--accent))', fontWeight: 600 }}>
                                  %{prog}
                                </span>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => handleOpenBookMenu(e, b)}
                              style={{
                                background: 'none',
                                border: 'none',
                                color: 'var(--text-muted, #a89f91)',
                                cursor: 'pointer',
                                padding: '2px'
                              }}
                            >
                              <MoreVertical size={14} />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            ))}
        </div>
      ) : (
        /* ── LİSTE GÖRÜNÜMÜ (STRUCTURED & SORTABLE TABLE VIEW) ── */
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            backgroundColor: 'var(--bg-surface, #1f1714)',
            borderRadius: '12px',
            border: '1px solid var(--border-subtle, rgba(255, 255, 255, 0.08))',
            overflow: 'hidden'
          }}
        >
          {/* List Table Header */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(220px, 2fr) minmax(120px, 1fr) minmax(120px, 1fr) minmax(100px, 1fr) minmax(120px, 1fr) 90px',
              padding: '12px 18px',
              borderBottom: '1px solid var(--border-subtle, rgba(255, 255, 255, 0.08))',
              backgroundColor: 'var(--bg-card, #241915)',
              fontSize: '11px',
              fontWeight: 700,
              color: 'var(--text-muted, #a89f91)',
              letterSpacing: '0.04em'
            }}
          >
            <div>{tt("auto.62bc5246")}</div>
            <div>{tt("auto.7f2c49c5")}</div>
            <div>{tt("auto.ea10e493")}</div>
            <div>{tt("auto.6f80520f")}</div>
            <div>{tt("auto.1bbf219f")}</div>
            <div style={{ textAlign: 'right' }}>{tt("auto.1aa8f497")}</div>
          </div>

          {/* List Table Rows */}
          {filteredAndSortedProjects.map((book) => {
            const prog = getBookProgress(book)
            const parentFolder = folders.find((f) => f.id === book.folderId)

            return (
              <div
                key={`list-${book.path}`}
                data-m
                onContextMenu={(e) => handleOpenBookMenu(e, book)}
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(220px, 2fr) minmax(120px, 1fr) minmax(120px, 1fr) minmax(100px, 1fr) minmax(120px, 1fr) 90px',
                  alignItems: 'center',
                  padding: '10px 18px',
                  borderBottom: '1px solid var(--border-subtle, rgba(255, 255, 255, 0.05))',
                  transition: 'background-color 0.15s ease',
                  cursor: 'pointer'
                }}
              >
                {/* Title + Mini Thumbnail */}
                <div
                  onClick={() => handleOpenBook(book)}
                  style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}
                >
                  <div
                    style={{
                      width: '32px',
                      height: '46px',
                      borderRadius: '3px',
                      overflow: 'hidden',
                      flexShrink: 0,
                      boxShadow: '0 2px 6px rgba(0,0,0,0.4)'
                    }}
                  >
                    <BookCover
                      title={book.title}
                      author={book.author}
                      cover={book.cover}
                      id={book.id}
                      width="32px"
                      height="46px"
                    />
                  </div>
                  <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                    <span
                      style={{
                        fontSize: '13px',
                        fontWeight: 600,
                        color: 'var(--text-main, #f7f3eb)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {book.title}
                    </span>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted, #a89f91)' }}>
                      {formatRelativeTime(book.lastOpenedAt)}
                    </span>
                  </div>
                </div>

                {/* Author */}
                <div
                  style={{
                    fontSize: '12px',
                    color: 'var(--text-muted, #a89f91)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {book.author || '-'}
                </div>

                {/* Series / Folder Badge */}
                <div>
                  {parentFolder ? (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '11px',
                        fontWeight: 600,
                        padding: '2px 8px',
                        borderRadius: '6px',
                        backgroundColor: 'var(--accent-dim, rgba(var(--accent-rgb), 0.12))',
                        color: 'var(--accent, var(--accent))',
                        border: '1px solid var(--accent, var(--accent))'
                      }}
                    >
                      <Folder size={11} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {parentFolder.name}
                      </span>
                    </span>
                  ) : (
                    <span style={{ fontSize: '11px', color: 'var(--text-muted, #a89f91)' }}>-</span>
                  )}
                </div>

                {/* Word Count */}
                <div style={{ fontSize: '12px', color: 'var(--text-main, #f7f3eb)', fontWeight: 500 }}>
                  {effectiveWordCount(book) > 0
                    ? `${effectiveWordCount(book).toLocaleString(tt("auto.27b977bb"))} w`
                    : (tt("auto.0cc519e8"))}
                </div>

                {/* Progress bar */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingRight: '12px' }}>
                  <div
                    style={{
                      flex: 1,
                      height: '4px',
                      borderRadius: '2px',
                      backgroundColor: 'var(--border-subtle, rgba(255, 255, 255, 0.1))',
                      overflow: 'hidden'
                    }}
                  >
                    <div
                      style={{
                        width: `${prog}%`,
                        height: '100%',
                        backgroundColor: 'var(--accent, var(--accent))'
                      }}
                    />
                  </div>
                  <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--accent, var(--accent))' }}>
                    %{prog}
                  </span>
                </div>

                {/* Action Buttons */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '6px' }}>
                  <button
                    type="button"
                    onClick={() => handleResumeBook(book)}
                    title={tt("auto.3906d065")}
                    style={{
                      padding: '4px 8px',
                      borderRadius: '5px',
                      border: '1px solid var(--border-subtle, rgba(255,255,255,0.1))',
                      backgroundColor: 'transparent',
                      color: 'var(--accent, var(--accent))',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    {tt("auto.02ab682a")}
                  </button>

                  <button
                    type="button"
                    onClick={(e) => handleOpenBookMenu(e, book)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-muted, #a89f91)',
                      cursor: 'pointer',
                      padding: '4px'
                    }}
                  >
                    <MoreVertical size={14} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {filterTab !== 'archived' && !searchQuery && archivedProjects.length > 0 && (
        <div className="lib-foot">
          <button type="button" className="lib-link" data-testid="library-archived" onClick={() => setFilterTab('archived')}>
            {t('libUi.archived', { n: archivedProjects.length })}
          </button>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────
          3. KİTAP İÇİN SEÇENEKLER POPUP MENÜSÜ (CONTEXT MENU & 3 NOKTA)
          ────────────────────────────────────────────────────────── */}
      {activeMenu && (
        <ContextMenu
          x={activeMenu.x}
          y={activeMenu.y}
          header={activeMenu.book.title}
          onClose={() => setActiveMenu(null)}
          items={[
            { label: tt("auto.02ab682a"), icon: <BookOpen size={15} />, accent: true, onClick: () => handleOpenBook(activeMenu.book) },
            { label: tt("auto.14e4dab0"), icon: <ArrowRight size={15} />, accent: true, onClick: () => handleResumeBook(activeMenu.book) },
            { separator: true },
            { label: tt("auto.d2f1ba61"), icon: <Palette size={15} />, onClick: () => handleOpenCoverCustomizer(activeMenu.book) },
            { label: tt("auto.b37bfdd8"), icon: <Edit2 size={15} />, onClick: () => handleStartRename(activeMenu.book) },
            { label: tt("auto.a502254b"), icon: <FolderPlus size={15} />, onClick: () => handleStartMoveBook(activeMenu.book) },
            ...(activeMenu.book.folderId
              ? [{ label: tt("auto.d56a88a7"), icon: <FolderMinus size={15} />, onClick: () => handleRemoveFromFolder(activeMenu.book) }]
              : []),
            { separator: true },
            {
              label: activeMenu.book.isArchived ? (tt("auto.67406ae7")) : tt("auto.c184969f"),
              icon: activeMenu.book.isArchived ? <ArchiveRestore size={15} /> : <Archive size={15} />,
              onClick: () => handleToggleArchive(activeMenu.book)
            },
            { label: tt("auto.e55f244f"), icon: <Trash2 size={15} />, danger: true, onClick: () => handleStartDelete(activeMenu.book) }
          ]}
        />
      )}

      {/* ──────────────────────────────────────────────────────────
          4. MODAL DIALOGS (YENİDEN ADLANDIR, SİL, KLASÖRE TAŞI, YENİ KLASÖR, DAĞIT, KİLİT)
          ────────────────────────────────────────────────────────── */}

      {/* Rename Book Modal */}
      {editingBook && (
        <Modal
          isOpen={Boolean(editingBook)}
          onClose={() => setEditingBook(null)}
          title={tt("auto.d57e740c")}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: '12px',
                  fontWeight: 600,
                  marginBottom: '6px',
                  color: 'var(--text-main, #f7f3eb)'
                }}
              >
                {tt("auto.7992e71c")}
              </label>
              <input
                type="text"
                value={renameTitle}
                onChange={(e) => setRenameTitle(e.target.value)}
                autoFocus
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-subtle, rgba(255, 255, 255, 0.1))',
                  backgroundColor: 'var(--bg-card, #241915)',
                  color: 'var(--text-main, #f7f3eb)',
                  fontSize: '13px',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: '12px',
                  fontWeight: 600,
                  marginBottom: '6px',
                  color: 'var(--text-main, #f7f3eb)'
                }}
              >
                {tt("auto.d4c949af")}
              </label>
              <input
                type="text"
                value={renameAuthor}
                onChange={(e) => setRenameAuthor(e.target.value)}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-subtle, rgba(255, 255, 255, 0.1))',
                  backgroundColor: 'var(--bg-card, #241915)',
                  color: 'var(--text-main, #f7f3eb)',
                  fontSize: '13px',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
              <Button variant="secondary" onClick={() => setEditingBook(null)} disabled={isProcessing}>
                {tt("auto.9dc74649")}
              </Button>
              <Button
                variant="primary"
                onClick={handleConfirmRename}
                disabled={isProcessing || !renameTitle.trim()}
              >
                {isProcessing ? (tt("auto.d57e0ef8")) : tt("auto.b0ad98dc")}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Delete Book Modal */}
      {deletingBook && (
        <Modal
          isOpen={Boolean(deletingBook)}
          onClose={() => setDeletingBook(null)}
          title={tt("auto.f42dcb18")}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <p style={{ fontSize: '13px', color: 'var(--text-main, #f7f3eb)', margin: 0, lineHeight: 1.5 }}>
              {tt("auto.31733021")}
            </p>
            <div
              style={{
                padding: '10px 14px',
                borderRadius: '6px',
                backgroundColor: 'rgba(239, 68, 68, 0.08)',
                border: '1px solid rgba(239, 68, 68, 0.25)',
                fontSize: '12.5px',
                color: '#ff8585'
              }}
            >
              <strong>{deletingBook.title}</strong>
              <div style={{ fontSize: '11px', opacity: 0.85, marginTop: '2px' }}>{deletingBook.path}</div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
              <Button variant="secondary" onClick={() => setDeletingBook(null)} disabled={isProcessing}>
                {tt("auto.9dc74649")}
              </Button>
              <Button
                variant="danger"
                onClick={handleConfirmDelete}
                disabled={isProcessing}
                style={{ backgroundColor: '#dc2626', color: '#ffffff' }}
              >
                {isProcessing ? (tt("auto.70f95d3f")) : tt("auto.dff02852")}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Move Book to Folder Modal */}
      {movingBook && (
        <Modal
          isOpen={Boolean(movingBook)}
          onClose={() => setMovingBook(null)}
          title={tt("auto.5daf35d7")}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <p style={{ fontSize: '12.5px', color: 'var(--text-muted, #a89f91)', margin: 0 }}>
              {tt("auto.1efa13f4", undefined, { p0: movingBook.title })}
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '240px', overflowY: 'auto' }}>
              {/* Option 1: Standalone / Main library */}
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '10px 12px',
                  borderRadius: '6px',
                  backgroundColor: targetFolderId === null ? 'var(--accent-dim, rgba(var(--accent-rgb), 0.12))' : 'var(--bg-card, #241915)',
                  border: targetFolderId === null ? '1px solid var(--accent, var(--accent))' : '1px solid var(--border-subtle, rgba(255,255,255,0.06))',
                  cursor: 'pointer'
                }}
              >
                <input
                  type="radio"
                  name="targetFolder"
                  checked={targetFolderId === null}
                  onChange={() => setTargetFolderId(null)}
                />
                <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main, #f7f3eb)' }}>
                  {tt("auto.34b2cf2d")}
                </span>
              </label>

              {/* Option 2..N: Folders */}
              {folders.map((f) => {
                const isSelected = targetFolderId === f.id
                const bookCount = (folderBookMap.get(f.id) || []).length
                return (
                  <label
                    key={f.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 12px',
                      borderRadius: '6px',
                      backgroundColor: isSelected ? 'var(--accent-dim, rgba(var(--accent-rgb), 0.12))' : 'var(--bg-card, #241915)',
                      border: isSelected ? '1px solid var(--accent, var(--accent))' : '1px solid var(--border-subtle, rgba(255,255,255,0.06))',
                      cursor: 'pointer'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <input
                        type="radio"
                        name="targetFolder"
                        checked={isSelected}
                        onChange={() => setTargetFolderId(f.id)}
                      />
                      <Folder size={15} color="var(--accent, var(--accent))" />
                      <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main, #f7f3eb)' }}>
                        {f.name}
                      </span>
                    </div>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted, #a89f91)' }}>
                      {bookCount} {tt("auto.77306323")}
                    </span>
                  </label>
                )
              })}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
              <Button variant="secondary" onClick={() => setMovingBook(null)} disabled={isProcessing}>
                {tt("auto.9dc74649")}
              </Button>
              <Button variant="primary" onClick={handleConfirmMoveBook} disabled={isProcessing}>
                {isProcessing ? (tt("auto.3531fb70")) : tt("auto.bae9855b")}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Create Folder Modal */}
      {isNewFolderModalOpen && (
        <Modal
          isOpen={isNewFolderModalOpen}
          onClose={() => setIsNewFolderModalOpen(false)}
          title={tt("auto.58881170")}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <p style={{ fontSize: '12.5px', color: 'var(--text-muted, #a89f91)', margin: 0 }}>
              {tt("auto.a90307bc")}
            </p>
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder={tt("auto.f82e1dd1")}
              autoFocus
              style={{
                width: '100%',
                padding: '9px 12px',
                borderRadius: '6px',
                border: '1px solid var(--border-subtle, rgba(255, 255, 255, 0.1))',
                backgroundColor: 'var(--bg-card, #241915)',
                color: 'var(--text-main, #f7f3eb)',
                fontSize: '13px',
                outline: 'none',
                boxSizing: 'border-box'
              }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
              <Button variant="secondary" onClick={() => setIsNewFolderModalOpen(false)} disabled={isProcessing}>
                {tt("auto.9dc74649")}
              </Button>
              <Button
                variant="primary"
                onClick={handleConfirmCreateFolder}
                disabled={isProcessing || !newFolderName.trim()}
              >
                {isProcessing ? (tt("auto.81e0a879")) : tt("auto.e1b81a0d")}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Rename Folder Modal */}
      {renamingFolder && (
        <Modal
          isOpen={Boolean(renamingFolder)}
          onClose={() => setRenamingFolder(null)}
          title={tt("auto.8a1b95c4")}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <input
              type="text"
              value={renameFolderName}
              onChange={(e) => setRenameFolderName(e.target.value)}
              autoFocus
              style={{
                width: '100%',
                padding: '9px 12px',
                borderRadius: '6px',
                border: '1px solid var(--border-subtle, rgba(255, 255, 255, 0.1))',
                backgroundColor: 'var(--bg-card, #241915)',
                color: 'var(--text-main, #f7f3eb)',
                fontSize: '13px',
                outline: 'none',
                boxSizing: 'border-box'
              }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
              <Button variant="secondary" onClick={() => setRenamingFolder(null)} disabled={isProcessing}>
                {tt("auto.9dc74649")}
              </Button>
              <Button
                variant="primary"
                onClick={handleConfirmRenameFolder}
                disabled={isProcessing || !renameFolderName.trim()}
              >
                {isProcessing ? (tt("auto.d57e0ef8")) : tt("auto.b0ad98dc")}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Dissolve Folder Modal */}
      {dissolvingFolder && (
        <Modal
          isOpen={Boolean(dissolvingFolder)}
          onClose={() => setDissolvingFolder(null)}
          title={tt("auto.85b0553d")}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <p style={{ fontSize: '13px', color: 'var(--text-main, #f7f3eb)', margin: 0, lineHeight: 1.5 }}>
              {tt("auto.6f328801", undefined, { p0: dissolvingFolder.name })}
            </p>
            <div
              style={{
                padding: '10px 14px',
                borderRadius: '6px',
                backgroundColor: 'rgba(59, 130, 246, 0.08)',
                border: '1px solid rgba(59, 130, 246, 0.25)',
                fontSize: '12px',
                color: '#60a5fa'
              }}
            >
              <strong>{tt("auto.0ecd7142")}</strong>{' '}
              {tt("auto.c9344196")}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
              <Button variant="secondary" onClick={() => setDissolvingFolder(null)} disabled={isProcessing}>
                {tt("auto.9dc74649")}
              </Button>
              <Button variant="danger" onClick={handleConfirmDissolveFolder} disabled={isProcessing}>
                {isProcessing ? (tt("auto.01a6fcab")) : tt("auto.bb0f9433")}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Change Cover Modal */}
      {customizingCoverBook && (
        <ChangeCoverModal
          isOpen={Boolean(customizingCoverBook)}
          book={customizingCoverBook}
          onClose={() => setCustomizingCoverBook(null)}
          onSave={async (projectPath, newCover, updatedMeta) => {
            await handleSaveCover(projectPath, newCover, updatedMeta)
          }}
        />
      )}

      {/* Password Unlock Modal */}
      {unlockTargetBook && (
        <Modal
          isOpen={Boolean(unlockTargetBook)}
          onClose={() => {
            setUnlockTargetBook(null)
            setUnlockPassword('')
            setUnlockError(null)
          }}
          title={tt("auto.2a9c47a0")}
        >
          <form onSubmit={handleConfirmUnlock} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--accent-dim, rgba(var(--accent-rgb), 0.15))',
                  color: 'var(--accent, var(--accent))',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}
              >
                <Lock size={18} />
              </div>
              <div>
                <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: 'var(--text-main, #f7f3eb)' }}>
                  {unlockTargetBook.title}
                </h4>
                <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted, #a89f91)' }}>
                  {tt("auto.5eaf88ea")}
                </p>
              </div>
            </div>

            <div>
              <input
                type="password"
                value={unlockPassword}
                onChange={(e) => setUnlockPassword(e.target.value)}
                placeholder={tt("auto.0e0db6c7")}
                autoFocus
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '6px',
                  border: unlockError ? '1px solid #dc2626' : '1px solid var(--border-subtle, rgba(255, 255, 255, 0.1))',
                  backgroundColor: 'var(--bg-card, #241915)',
                  color: 'var(--text-main, #f7f3eb)',
                  fontSize: '13px',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
              {unlockError && (
                <div style={{ fontSize: '11.5px', color: '#ff6b6b', marginTop: '6px' }}>
                  {unlockError}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
              <Button
                variant="secondary"
                onClick={() => {
                  setUnlockTargetBook(null)
                  setUnlockPassword('')
                  setUnlockError(null)
                }}
                disabled={isVerifyingUnlock}
              >
                {tt("auto.9dc74649")}
              </Button>
              <Button variant="primary" type="submit" disabled={isVerifyingUnlock || !unlockPassword}>
                {isVerifyingUnlock ? (tt("auto.cbba5f77")) : tt("auto.453fa430")}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}

export default FullLibraryView
