import React, { useState } from 'react'
import { Chapter, Scene, calculateWordCount } from '../../types'
import { SceneItem } from './SceneItem'
import { useProjectStore } from '../../store/projectStore'
import { ContextMenu, ContextMenuItem } from '../common/ContextMenu'
import { DeleteConfirmationModal } from '../dialogs/DeleteConfirmationModal'
import { ChevronRight, ChevronDown, Plus, Copy, Trash2, Edit2, ArrowUp, ArrowDown } from 'lucide-react'

import { tt } from '../../i18n/i18nStore'

interface ChapterItemProps {
  chapter: Chapter
  scenes: Scene[]
  isActive: boolean
  activeSceneId: string | null
  isFirst: boolean
  isLast: boolean
  onSelectChapter: () => void
  onSelectScene: (sceneId: string) => void
  onMoveChapterUp: () => void
  onMoveChapterDown: () => void
  onMoveScene: (sceneId: string, direction: 'up' | 'down') => void
  onDropChapter?: (sourceChapterId: string, targetChapterId: string, position: 'before' | 'after') => void
  onDropSceneOnScene?: (
    sourceChapterId: string,
    sourceSceneId: string,
    targetChapterId: string,
    targetSceneId: string,
    position: 'before' | 'after'
  ) => void
  onDropSceneOnChapter?: (sourceChapterId: string, sourceSceneId: string, targetChapterId: string) => void
}

export const ChapterItem: React.FC<ChapterItemProps> = ({
  chapter,
  scenes,
  isActive,
  activeSceneId,
  isFirst,
  isLast,
  onSelectChapter,
  onSelectScene,
  onMoveChapterUp,
  onMoveChapterDown,
  onMoveScene,
  onDropChapter,
  onDropSceneOnScene,
  onDropSceneOnChapter
}) => {
  const [isExpanded, setIsExpanded] = useState(true)
  const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null)
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
  const [isRenaming, setIsRenaming] = useState(false)
  const [renameTitle, setRenameTitle] = useState(chapter.title)
  const [dragOverPosition, setDragOverPosition] = useState<'before' | 'after' | 'inside' | null>(null)

  const quickCreateScene = useProjectStore((s) => s.quickCreateScene)
  const duplicateChapter = useProjectStore((s) => s.duplicateChapter)
  const deleteChapter = useProjectStore((s) => s.deleteChapter)
  const updateChapter = useProjectStore((s) => s.updateChapter)

  const totalWords = scenes.reduce((acc, s) => acc + calculateWordCount(s.body || ''), 0)

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setContextMenuPos({ x: e.clientX, y: e.clientY })
  }

  const handleSaveRename = () => {
    setIsRenaming(false)
    if (renameTitle.trim() && renameTitle !== chapter.title) {
      updateChapter(chapter.id, renameTitle.trim())
    }
  }

  const handleQuickAdd = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation()
    setIsExpanded(true)
    quickCreateScene(chapter.id)
  }

  const contextMenuItems: ContextMenuItem[] = [
    {
      label: tt("auto.5141ba14"),
      icon: <Plus size={13} />,
      onClick: () => handleQuickAdd()
    },
    {
      label: tt("auto.00906e85"),
      icon: <Edit2 size={13} />,
      onClick: () => {
        setRenameTitle(chapter.title)
        setIsRenaming(true)
      }
    },
    {
      label: tt("auto.de6e61e5"),
      icon: <Copy size={13} />,
      onClick: () => duplicateChapter(chapter.id)
    },
    { separator: true },
    {
      label: tt("auto.055d2811"),
      icon: <ArrowUp size={13} />,
      disabled: isFirst,
      onClick: onMoveChapterUp
    },
    {
      label: tt("auto.3cbbecfa"),
      icon: <ArrowDown size={13} />,
      disabled: isLast,
      onClick: onMoveChapterDown
    },
    { separator: true },
    {
      label: tt("auto.711c95f6"),
      icon: <Trash2 size={13} />,
      danger: true,
      onClick: () => setIsDeleteModalOpen(true)
    }
  ]

  return (
    <div data-m style={{ marginBottom: '4px' }}>
      {/* Chapter header row */}
      <div
        onClick={onSelectChapter}
        onContextMenu={handleContextMenu}
        draggable={!isRenaming}
        onDragStart={(e) => {
          e.dataTransfer.setData('application/vrigo-chapter', chapter.id)
          e.dataTransfer.effectAllowed = 'move'
        }}
        onDragOver={(e) => {
          const isChap = e.dataTransfer.types.includes('application/vrigo-chapter')
          const isScn = e.dataTransfer.types.includes('application/vrigo-scene')
          if (!isChap && !isScn) return

          e.preventDefault()
          e.dataTransfer.dropEffect = 'move'

          if (isScn) {
            setDragOverPosition('inside')
            return
          }

          if (isChap) {
            const rect = e.currentTarget.getBoundingClientRect()
            const midY = rect.top + rect.height / 2
            const pos = e.clientY < midY ? 'before' : 'after'
            if (dragOverPosition !== pos) {
              setDragOverPosition(pos)
            }
          }
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node)) return
          setDragOverPosition(null)
        }}
        onDrop={(e) => {
          e.preventDefault()
          const currentPos = dragOverPosition
          setDragOverPosition(null)

          const chapId = e.dataTransfer.getData('application/vrigo-chapter')
          if (chapId && onDropChapter && (currentPos === 'before' || currentPos === 'after')) {
            onDropChapter(chapId, chapter.id, currentPos)
            return
          }

          const scnRaw = e.dataTransfer.getData('application/vrigo-scene')
          if (scnRaw && onDropSceneOnChapter) {
            try {
              const data = JSON.parse(scnRaw)
              if (data.sceneId) {
                onDropSceneOnChapter(data.chapterId, data.sceneId, chapter.id)
              }
            } catch (_) {}
          }
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '6px 8px',
          borderRadius: '4px',
          cursor: 'pointer',
          backgroundColor:
            dragOverPosition === 'inside'
              ? 'var(--accent-dim, rgba(var(--accent-rgb), 0.15))'
              : isActive && !activeSceneId
              ? 'var(--bg-surface-active)'
              : 'transparent',
          borderLeft:
            isActive && !activeSceneId ? '3px solid var(--accent)' : '3px solid transparent',
          border:
            dragOverPosition === 'inside'
              ? '1px dashed var(--accent)'
              : undefined,
          boxShadow:
            dragOverPosition === 'before'
              ? '0 -2px 0 0 var(--accent)'
              : dragOverPosition === 'after'
              ? '0 2px 0 0 var(--accent)'
              : undefined,
          transition: 'background-color 0.12s ease'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden', flex: 1 }}>
          <button
            onClick={(e) => {
              e.stopPropagation()
              setIsExpanded(!isExpanded)
            }}
            style={{
              padding: '2px',
              color: 'var(--text-muted)',
              display: 'flex',
              alignItems: 'center',
              cursor: 'pointer'
            }}
          >
            {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>

          {isRenaming ? (
            <input
              type="text"
              autoFocus
              value={renameTitle}
              onChange={(e) => setRenameTitle(e.target.value)}
              onBlur={handleSaveRename}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveRename()
                if (e.key === 'Escape') setIsRenaming(false)
              }}
              onClick={(e) => e.stopPropagation()}
              style={{
                fontSize: '13px',
                fontWeight: 600,
                padding: '1px 4px',
                borderRadius: '3px',
                border: '1px solid var(--border-strong)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-main)',
                width: '100%',
                outline: 'none'
              }}
            />
          ) : (
            <span
              style={{
                fontSize: '13px',
                fontWeight: 600,
                color: 'var(--text-main)'
              }}
              className="truncate"
            >
              {chapter.title}
            </span>
          )}

          <span
            style={{
              fontSize: '11px',
              color: 'var(--text-faint)',
              marginLeft: '2px',
              flexShrink: 0
            }}
          >
            ({scenes.length})
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          {totalWords > 0 && (
            <span
              style={{
                fontSize: '11px',
                color: 'var(--text-faint)',
                fontVariantNumeric: 'tabular-nums'
              }}
            >
              {totalWords.toLocaleString()}
            </span>
          )}

          {/* Quick Add Scene button (No modal, instant creation) */}
          <button
            onClick={handleQuickAdd}
            title="Quick add scene (+)"
            style={{
              padding: '2px 4px',
              borderRadius: '3px',
              color: 'var(--text-muted)',
              display: 'flex',
              alignItems: 'center',
              cursor: 'pointer'
            }}
            onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--accent)')}
            onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-muted)')}
          >
            <Plus size={13} />
          </button>
        </div>
      </div>

      {/* Child Scenes */}
      {isExpanded && (
        <div style={{ display: 'flex', flexDirection: 'column', marginTop: '2px' }}>
          {scenes.length === 0 ? (
            <div
              style={{
                padding: '4px 8px 4px 28px',
                fontSize: '12px',
                color: 'var(--text-faint)',
                fontStyle: 'italic'
              }}
            >
              {tt("auto.9ce7eba2")}
            </div>
          ) : (
            scenes.map((scene, idx) => (
              <SceneItem
                key={scene.id}
                scene={scene}
                isActive={activeSceneId === scene.id}
                isFirst={idx === 0}
                isLast={idx === scenes.length - 1}
                onSelect={() => onSelectScene(scene.id)}
                onMoveUp={() => onMoveScene(scene.id, 'up')}
                onMoveDown={() => onMoveScene(scene.id, 'down')}
                onDropScene={onDropSceneOnScene}
              />
            ))
          )}
        </div>
      )}

      {contextMenuPos && (
        <ContextMenu
          x={contextMenuPos.x}
          y={contextMenuPos.y}
          items={contextMenuItems}
          onClose={() => setContextMenuPos(null)}
        />
      )}

      <DeleteConfirmationModal
        isOpen={isDeleteModalOpen}
        title={tt("auto.e9d87918")}
        itemName={chapter.title}
        itemType={tt("auto.114f585c")}
        warningMessage={tt("auto.e387195d")}
        onConfirm={() => deleteChapter(chapter.id)}
        onClose={() => setIsDeleteModalOpen(false)}
      />
    </div>
  )
}
