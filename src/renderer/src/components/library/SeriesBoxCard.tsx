import React, { useState } from 'react'
import { Folder } from 'lucide-react'
import { LibraryFolder, RecentProject } from '../../types'
import { BookCover } from './BookCover'
import { tt } from '../../i18n/i18nStore'

export interface SeriesBoxCardProps {
  folder: LibraryFolder
  books: RecentProject[]
  isDragTarget?: boolean
  onToggleExpand: () => void
  onRename: (folder: LibraryFolder) => void
  onDissolve: (folder: LibraryFolder) => void
  onDropBook?: (projectPath: string, folderId: string) => void
  width?: number
}

/**
 * A series on the shelf: the size of a book, showing the covers inside it.
 * Renaming and dissolving live in the drawer that opens below the grid.
 */
export const SeriesBoxCard: React.FC<SeriesBoxCardProps> = ({ folder, books, isDragTarget = false, onToggleExpand, onDropBook, width = 140 }) => {
  const [dragOverActive, setDragOverActive] = useState(false)
  const isExpanded = Boolean(folder.isExpanded)
  const highlighted = isDragTarget || dragOverActive
  const preview = books.slice(0, 4)

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragOverActive(true)
  }
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragOverActive(false)
  }
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragOverActive(false)
    const bookPath = e.dataTransfer.getData('text/plain')
    if (bookPath && onDropBook) onDropBook(bookPath, folder.id)
  }

  return (
    <div style={{ width, userSelect: 'none' }} onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop}>
      <button
        type="button"
        onClick={onToggleExpand}
        aria-expanded={isExpanded}
        title={tt(isExpanded ? 'auto.b913ed8d' : 'auto.87d87c56', undefined, { p0: folder.name, p1: books.length })}
        style={{
          width,
          height: width * 1.5,
          padding: width / 10,
          boxSizing: 'border-box',
          display: 'grid',
          gridTemplateColumns: preview.length ? '1fr 1fr' : '1fr',
          gridTemplateRows: preview.length ? '1fr 1fr' : '1fr',
          gap: 10,
          placeItems: 'center',
          borderRadius: 8,
          border: `1px solid ${highlighted || isExpanded ? 'var(--text-muted)' : 'var(--border-subtle)'}`,
          background: highlighted ? 'var(--bg-surface-hover)' : 'var(--bg-surface)',
          color: 'var(--text-faint)',
          cursor: 'pointer',
          transition: 'border-color .15s ease, background-color .15s ease'
        }}
      >
        {preview.length
          ? preview.map((b) => <BookCover key={b.path} title={b.title} author={b.author} cover={b.cover} id={b.id} width={`${Math.round(width * 0.36)}px`} height={`${Math.round(width * 0.54)}px`} showText={false} />)
          : <Folder size={30} strokeWidth={1.4} />}
      </button>
      <div style={{ marginTop: 9, padding: '0 2px' }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', lineHeight: 1.3 }} title={folder.name}>
          {folder.name}
        </div>
        <div style={{ marginTop: 3, fontSize: 11.5, color: 'var(--text-faint)' }}>
          {books.length} {tt('auto.77306323')}
        </div>
      </div>
    </div>
  )
}

export default SeriesBoxCard
