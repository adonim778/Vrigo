import React from 'react'
import { BookOpen, ArrowRight, Palette, Edit2, Archive, ArchiveRestore, Trash2, FolderMinus } from 'lucide-react'
import { RecentProject } from '../../types'
import { tt } from '../../i18n/i18nStore'
import { ContextMenu, ContextMenuItem } from '../common/ContextMenu'

export interface BookContextMenuProps {
  x: number
  y: number
  book: RecentProject
  onClose: () => void
  onOpen: (book: RecentProject) => void
  onResume: (book: RecentProject) => void
  onCustomizeCover: (book: RecentProject) => void
  onRename: (book: RecentProject) => void
  onToggleArchive: (book: RecentProject) => void
  onDelete: (book: RecentProject) => void
  onRemoveFromFolder?: (book: RecentProject) => void
}

export const BookContextMenu: React.FC<BookContextMenuProps> = ({
  x,
  y,
  book,
  onClose,
  onOpen,
  onResume,
  onCustomizeCover,
  onRename,
  onToggleArchive,
  onDelete,
  onRemoveFromFolder
}) => {

  const items: ContextMenuItem[] = [
    { label: tt("auto.02ab682a"), icon: <BookOpen size={15} />, accent: true, onClick: () => onOpen(book) },
    { label: tt("auto.14e4dab0"), icon: <ArrowRight size={15} />, accent: true, onClick: () => onResume(book) },
    { separator: true },
    { label: tt("auto.aaca831a"), icon: <Palette size={15} />, onClick: () => onCustomizeCover(book) },
    { label: tt("auto.b37bfdd8"), icon: <Edit2 size={15} />, onClick: () => onRename(book) }
  ]

  if (book.folderId && onRemoveFromFolder) {
    items.push({
      label: tt("auto.b3f7c84d"),
      icon: <FolderMinus size={15} />,
      onClick: () => onRemoveFromFolder(book)
    })
  }

  items.push(
    { separator: true },
    {
      label: book.isArchived ? (tt("auto.67406ae7")) : tt("auto.63332282"),
      icon: book.isArchived ? <ArchiveRestore size={15} /> : <Archive size={15} />,
      onClick: () => onToggleArchive(book)
    },
    { label: tt("auto.e55f244f"), icon: <Trash2 size={15} />, danger: true, onClick: () => onDelete(book) }
  )

  return <ContextMenu x={x} y={y} items={items} onClose={onClose} header={book.title} />
}
