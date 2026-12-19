import React, { useState, useEffect, useRef } from 'react'
import { richT } from '../../i18n/richText'
import { Book, Check, ChevronDown, Folder, FolderInput, Plus, Trash2, X } from 'lucide-react'
import { Bookshelf as BookshelfType, DEFAULT_BOOKSHELF_ID } from '../../types'
import { useRecentStore } from '../../store/recentStore'
import { tt } from '../../i18n/i18nStore'
import { Modal } from '../common/Modal'
import { Button } from '../common/Button'

const getApi = () => (window as any).vrigoApi

/**
 * Obsidian-style "Bookshelf" (vault) switcher for the library sidebar.
 * Each shelf is a root folder that owns its books; switching remounts that
 * folder, adopts discovered books and filters the library to the shelf.
 */
export const BookshelfSwitcher: React.FC<{ asTitle?: boolean }> = ({ asTitle = false }) => {

  const bookshelves = useRecentStore((s) => s.bookshelves)
  const activeBookshelfId = useRecentStore((s) => s.activeBookshelfId)
  const switchBookshelf = useRecentStore((s) => s.switchBookshelf)
  const addBookshelf = useRecentStore((s) => s.addBookshelf)
  const removeBookshelf = useRecentStore((s) => s.removeBookshelf)

  const [popoverOpen, setPopoverOpen] = useState(false)
  const [shelfCounts, setShelfCounts] = useState<Record<string, number>>({})
  const containerRef = useRef<HTMLDivElement>(null)

  const [createModalOpen, setCreateModalOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [newPath, setNewPath] = useState('')
  const [isCreating, setIsCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)

  const [removeCandidate, setRemoveCandidate] = useState<BookshelfType | null>(null)
  const [isSwitching, setIsSwitching] = useState(false)

  const activeShelf = bookshelves.find((b) => b.id === activeBookshelfId)
  const activeLabel = activeShelf
    ? activeShelf.isDefault
      ? tt("auto.a626c6e1")
      : activeShelf.name
    : tt("auto.a626c6e1")

  // Close popover on outside click / Escape
  useEffect(() => {
    if (!popoverOpen) return
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setPopoverOpen(false)
        setRemoveCandidate(null)
      }
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPopoverOpen(false)
        setRemoveCandidate(null)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKey)
    }
  }, [popoverOpen])

  // Fetch per-shelf book counts the first time the popover opens
  useEffect(() => {
    if (!popoverOpen) return
    let cancelled = false
    const api = getApi()
    api?.getSettings?.()
      ?.then(async (res: any) => {
        if (cancelled || !res?.success || !res.data) return
        const projects: Array<{ bookshelfId?: string | null }> = res.data.recentProjects || []
        const counts: Record<string, number> = {}
        for (const p of projects) {
          const id = p.bookshelfId || DEFAULT_BOOKSHELF_ID
          counts[id] = (counts[id] || 0) + 1
        }
        setShelfCounts(counts)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [popoverOpen])

  const handleSwitch = async (shelf: BookshelfType) => {
    if (shelf.id === activeBookshelfId || isSwitching) {
      setPopoverOpen(false)
      return
    }
    setIsSwitching(true)
    try {
      await switchBookshelf(shelf.id)
      setPopoverOpen(false)
      setRemoveCandidate(null)
    } catch (err: any) {
      // eslint-disable-next-line no-console
      console.error('Bookshelf switch failed', err)
    } finally {
      setIsSwitching(false)
    }
  }

  const handleRemove = async (shelf: BookshelfType) => {
    if (isSwitching) return
    setIsSwitching(true)
    try {
      await removeBookshelf(shelf.id)
      setRemoveCandidate(null)
      setPopoverOpen(false)
    } catch (err: any) {
      // eslint-disable-next-line no-console
      console.error('Bookshelf removal failed', err)
    } finally {
      setIsSwitching(false)
    }
  }

  const handlePickFolder = async () => {
    try {
      const api = getApi()
      const res = await api?.selectDirectory?.()
      if (res?.success && res.data) {
        setNewPath(res.data)
        if (!newName.trim()) {
          setNewName(res.data.split(/[/\\]/).filter(Boolean).pop() || '')
        }
        setCreateError(null)
      }
    } catch (err: any) {
      setCreateError(err?.message || 'Folder picker failed')
    }
  }

  const handleCreate = async () => {
    if (!newPath || isCreating) return
    setIsCreating(true)
    setCreateError(null)
    try {
      const createdId = await addBookshelf(
        newName.trim() || newPath.split(/[/\\]/).filter(Boolean).pop() || 'Bookshelf',
        newPath
      )
      // Activate the fresh shelf right away (Obsidian-like: create -> open)
      if (createdId) {
        await switchBookshelf(createdId)
      }
      setCreateModalOpen(false)
      setPopoverOpen(false)
      setNewName('')
      setNewPath('')
    } catch (err: any) {
      setCreateError(err?.message || 'Bookshelf could not be created')
    } finally {
      setIsCreating(false)
    }
  }

  return (
    <div ref={containerRef} style={asTitle ? { position: 'relative', alignSelf: 'flex-start', maxWidth: '100%' } : { padding: '0 12px', position: 'relative', marginBottom: '8px' }}>
      {/* Current Bookshelf Button */}
      {asTitle ? (
        <button type="button" className="lib-title-switch" data-testid="bookshelf-title" aria-expanded={popoverOpen} onClick={() => setPopoverOpen((v) => !v)} title={activeShelf?.path || tt("auto.e2bfe383")}>
          <span className="lib-title">{activeLabel}</span>
          <ChevronDown size={22} strokeWidth={1.8} />
        </button>
      ) : (
      <button
        type="button"
        onClick={() => setPopoverOpen((v) => !v)}
        title={activeShelf?.path || (tt("auto.e2bfe383"))}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          padding: '9px 12px',
          borderRadius: '10px',
          border: '1px solid var(--border-subtle)',
          backgroundColor: 'var(--accent-dim, rgba(var(--accent-rgb), 0.07))',
          cursor: 'pointer',
          transition: 'background-color 0.15s ease',
          textAlign: 'left',
          position: 'relative',
          zIndex: 20
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.backgroundColor = 'var(--bg-surface-hover)'
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.backgroundColor = 'var(--accent-dim, rgba(var(--accent-rgb), 0.07))'
        }}
      >
        <Book size={15} color="var(--accent, var(--accent))" />
        <span
          style={{
            flex: 1,
            minWidth: 0,
            fontSize: '12.5px',
            fontWeight: 700,
            color: 'var(--text-main, #f3f1eb)',
            letterSpacing: '0.02em',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
          }}
        >
          {activeLabel}
        </span>
        <ChevronDown
          size={14}
          color="var(--text-muted, #9693a2)"
          style={{
            transform: popoverOpen ? 'rotate(180deg)' : 'none',
            transition: 'transform 0.15s ease',
            flexShrink: 0
          }}
        />
      </button>
      )}

      {/* Shelf Popover */}
      {popoverOpen && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            ...(asTitle ? { insetInlineStart: 0, width: 280 } : { left: 12, right: 12 }),
            zIndex: 50,
            backgroundColor: 'var(--library-sidebar-bg, #0d0f14)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '12px',
            boxShadow: '0 18px 44px rgba(0, 0, 0, 0.65)',
            padding: '6px',
            display: 'flex',
            flexDirection: 'column',
            maxHeight: '340px',
            overflowY: 'auto'
          }}
        >
          <div
            style={{
              padding: '7px 10px 5px',
              fontSize: '10px',
              fontWeight: 700,
              letterSpacing: '0',
              textTransform: 'none',
              color: 'var(--text-faint, #7a7686)'
            }}
          >
            {tt("auto.84de0ca1")}
          </div>

          {bookshelves.map((shelf) => {
            const isActive = shelf.id === activeBookshelfId
            const count = shelfCounts[shelf.id] ?? (isActive ? undefined : undefined)
            return (
              <div
                key={shelf.id}
                style={{
                  borderRadius: '8px',
                  backgroundColor: isActive ? 'var(--accent-dim)' : 'transparent',
                  display: 'flex',
                  marginBottom: '2px'
                }}
                onMouseEnter={(e) => {
                  if (!isActive) e.currentTarget.style.backgroundColor = 'var(--bg-surface-hover, rgba(255, 255, 255, 0.05))'
                }}
                onMouseLeave={(e) => {
                  if (!isActive) e.currentTarget.style.backgroundColor = 'transparent'
                }}
              >
                <button
                  type="button"
                  disabled={isSwitching}
                  onClick={() => handleSwitch(shelf)}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '9px',
                    padding: '8px 10px',
                    background: 'none',
                    border: 'none',
                    cursor: isSwitching ? 'wait' : 'pointer',
                    textAlign: 'left'
                  }}
                >
                  <span style={{ width: '14px', flexShrink: 0 }}>
                    {isActive && <Check size={14} color="var(--accent, var(--accent))" />}
                  </span>
                  <span
                    style={{
                      flex: 1,
                      minWidth: 0,
                      fontSize: '12.5px',
                      fontWeight: isActive ? 700 : 500,
                      color: isActive ? 'var(--accent, var(--accent))' : 'var(--text-main, #d5d3de)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {shelf.isDefault ? (tt("auto.a626c6e1")) : shelf.name}
                  </span>
                  <span
                    style={{
                      fontSize: '10px',
                      color: 'var(--text-faint, #7a7686)',
                      flexShrink: 0
                    }}
                  >
                    {count !== undefined ? count : ''}
                  </span>
                </button>

                {/* Open folder in OS file manager */}
                <button
                  type="button"
                  title={tt("auto.e31b4dc3")}
                  onClick={async (e) => {
                    e.stopPropagation()
                    const api = getApi()
                    await api?.openBooksDirectory?.(shelf.path || undefined)
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: 'var(--text-faint, #7a7686)',
                    padding: '0 6px',
                    display: 'flex',
                    alignItems: 'center'
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-main, #f3f1eb)')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-faint, #7a7686)')}
                >
                  <Folder size={13} />
                </button>

                {/* Remove (custom shelves only) */}
                {!shelf.isDefault && (
                  <button
                    type="button"
                    title={tt("auto.1d36c5fb")}
                    onClick={(e) => {
                      e.stopPropagation()
                      setRemoveCandidate(removeCandidate?.id === shelf.id ? null : shelf)
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      color:
                        removeCandidate?.id === shelf.id
                          ? '#e05252'
                          : 'var(--text-faint, #7a7686)',
                      padding: '0 8px 0 4px',
                      display: 'flex',
                      alignItems: 'center'
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.color = '#e05252')}
                    onMouseLeave={(e) =>
                      (e.currentTarget.style.color =
                        removeCandidate?.id === shelf.id ? '#e05252' : 'var(--text-faint, #7a7686)')
                    }
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            )
          })}

          {/* Remove confirmation */}
          {removeCandidate && (
            <div
              style={{
                margin: '6px 4px 4px',
                padding: '9px 10px',
                borderRadius: '8px',
                backgroundColor: 'rgba(224, 82, 82, 0.08)',
                border: '1px solid rgba(224, 82, 82, 0.35)'
              }}
            >
              <div style={{ fontSize: '11px', color: '#f0c2c2', lineHeight: 1.45, marginBottom: '8px' }}>
                {richT("auto.6991286d", { name: removeCandidate.name })}
              </div>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  disabled={isSwitching}
                  onClick={() => handleRemove(removeCandidate)}
                  style={{
                    flex: 1,
                    padding: '6px 0',
                    borderRadius: '6px',
                    border: 'none',
                    backgroundColor: '#c33c3c',
                    color: '#fff',
                    fontSize: '11.5px',
                    fontWeight: 700,
                    cursor: isSwitching ? 'wait' : 'pointer'
                  }}
                >
                  {tt("auto.90bfcb89")}
                </button>
                <button
                  type="button"
                  onClick={() => setRemoveCandidate(null)}
                  style={{
                    flex: 1,
                    padding: '6px 0',
                    borderRadius: '6px',
                    border: '1px solid var(--border-subtle, rgba(255, 255, 255, 0.12))',
                    background: 'transparent',
                    color: 'var(--text-muted, #9693a2)',
                    fontSize: '11.5px',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  {tt("auto.9dc74649")}
                </button>
              </div>
            </div>
          )}

          {/* Add new bookshelf */}
          <div style={{ borderTop: '1px solid rgba(255, 255, 255, 0.08)', marginTop: '4px', paddingTop: '6px' }}>
            <button
              type="button"
              onClick={() => {
                setPopoverOpen(false)
                setCreateModalOpen(true)
              }}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: '9px',
                padding: '8px 10px',
                background: 'none',
                border: 'none',
                borderRadius: '8px',
                cursor: 'pointer',
                textAlign: 'left',
                color: 'var(--text-muted, #9693a2)'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = 'var(--bg-surface-hover, rgba(255, 255, 255, 0.05))'
                e.currentTarget.style.color = 'var(--accent, var(--accent))'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'transparent'
                e.currentTarget.style.color = 'var(--text-muted, #9693a2)'
              }}
            >
              <Plus size={14} />
              <span style={{ fontSize: '12.5px', fontWeight: 600 }}>
                {tt("auto.63c68e09")}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Create Bookshelf Modal */}
      <Modal
        isOpen={createModalOpen}
        onClose={() => {
          setCreateModalOpen(false)
          setCreateError(null)
        }}
        title={tt("auto.bedd9872")}
        maxWidth="430px"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--text-muted, #a89f91)', lineHeight: 1.5 }}>
            {tt("auto.dfe32844")}
          </p>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-main, #f3f1eb)' }}>
              {tt("auto.6f7f876d")}
            </span>
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={tt("auto.d64c72f7")}
              style={{
                height: '36px',
                padding: '0 10px',
                borderRadius: '8px',
                border: '1px solid var(--border-subtle, rgba(255, 255, 255, 0.12))',
                backgroundColor: 'var(--bg-card, #241915)',
                color: 'var(--text-main, #f7f3eb)',
                fontSize: '13px',
                outline: 'none'
              }}
            />
          </label>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-main, #f3f1eb)' }}>
              {tt("auto.6e732e93")}
            </span>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={handlePickFolder}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '7px',
                  height: '36px',
                  padding: '0 12px',
                  borderRadius: '8px',
                  whiteSpace: 'nowrap',
                  backgroundColor: 'var(--bg-surface, #1f1714)',
                  border: '1px solid var(--border-subtle, rgba(255, 255, 255, 0.12))',
                  color: 'var(--text-main, #f7f3eb)',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                <FolderInput size={14} color="var(--accent, var(--accent))" />
                {tt("auto.e406b658")}
              </button>
            </div>
            <span
              style={{
                fontSize: '11px',
                color: 'var(--text-muted, #a89f91)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                direction: 'rtl',
                textAlign: 'left'
              }}
            >
              {newPath || (tt("auto.e09ed170"))}
            </span>
          </div>

          {createError && (
            <div
              style={{
                padding: '8px 10px',
                borderRadius: '8px',
                backgroundColor: 'rgba(224, 82, 82, 0.08)',
                border: '1px solid rgba(224, 82, 82, 0.35)',
                color: '#f0c2c2',
                fontSize: '12px',
                display: 'flex',
                gap: '8px',
                alignItems: 'center'
              }}
            >
              <X size={13} />
              {createError}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
            <Button
              variant="secondary"
              onClick={() => {
                setCreateModalOpen(false)
                setCreateError(null)
              }}
            >
              {tt("auto.9dc74649")}
            </Button>
            <Button
              variant="primary"
              disabled={!newPath || isCreating}
              onClick={handleCreate}
            >
              {isCreating ? (tt("auto.5985ec34")) : tt("auto.33e0566c")}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
