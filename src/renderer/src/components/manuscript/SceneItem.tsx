import React, { useState } from 'react'
import { Scene, SceneStatus, calculateWordCount } from '../../types'
import { useProjectStore } from '../../store/projectStore'
import { useTranslation, tt } from '../../i18n/i18nStore'
import { ContextMenu, ContextMenuItem } from '../common/ContextMenu'
import { DeleteConfirmationModal } from '../dialogs/DeleteConfirmationModal'
import { Copy, Trash2, ArrowUp, ArrowDown, Edit2 } from 'lucide-react'

interface SceneItemProps {
  scene: Scene
  isActive: boolean
  isFirst: boolean
  isLast: boolean
  onSelect: () => void
  onMoveUp: () => void
  onMoveDown: () => void
  onDropScene?: (
    sourceChapterId: string,
    sourceSceneId: string,
    targetChapterId: string,
    targetSceneId: string,
    position: 'before' | 'after'
  ) => void
}

const STATUS_DOT_COLORS: Record<SceneStatus, string> = {
  draft: 'var(--status-draft-text, #9ca3af)',
  in_progress: '#f59e0b',
  complete: '#10b981',
  needs_revision: '#ef4444',
  final: '#8b5cf6'
}

export const SceneItem: React.FC<SceneItemProps> = ({
  scene,
  isActive,
  isFirst,
  isLast,
  onSelect,
  onMoveUp,
  onMoveDown,
  onDropScene
}) => {
  const { t } = useTranslation()
  const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null)
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
  const [isRenaming, setIsRenaming] = useState(false)
  const [renameTitle, setRenameTitle] = useState(scene.title)
  const [dragOverPosition, setDragOverPosition] = useState<'before' | 'after' | null>(null)

  const duplicateScene = useProjectStore((s) => s.duplicateScene)
  const deleteScene = useProjectStore((s) => s.deleteScene)
  const updateScene = useProjectStore((s) => s.updateScene)

  const wordCount = calculateWordCount(scene.body || '')

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setContextMenuPos({ x: e.clientX, y: e.clientY })
  }

  const handleSaveRename = () => {
    setIsRenaming(false)
    if (renameTitle.trim() && renameTitle !== scene.title) {
      updateScene({
        ...scene,
        title: renameTitle.trim()
      })
    }
  }

  const contextMenuItems: ContextMenuItem[] = [
    {
      label: t('manuscriptView.rename', 'Yeniden Adlandır'),
      icon: <Edit2 size={13} />,
      onClick: () => {
        setRenameTitle(scene.title)
        setIsRenaming(true)
      }
    },
    {
      label: tt("auto.2da86079"),
      icon: <Copy size={13} />,
      onClick: () => duplicateScene(scene.chapterId, scene.id)
    },
    { separator: true },
    {
      label: t('manuscriptView.markAsDraft', 'Taslak Yap'),
      icon: <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: STATUS_DOT_COLORS.draft }} />,
      onClick: () => updateScene({ ...scene, status: 'draft' })
    },
    {
      label: t('manuscriptView.markAsInProgress', 'Yazılıyor Yap'),
      icon: <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: STATUS_DOT_COLORS.in_progress }} />,
      onClick: () => updateScene({ ...scene, status: 'in_progress' })
    },
    {
      label: t('manuscriptView.markAsComplete', 'Tamamlandı Yap'),
      icon: <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: STATUS_DOT_COLORS.complete }} />,
      onClick: () => updateScene({ ...scene, status: 'complete' })
    },
    {
      label: t('manuscriptView.markAsNeedsRevision', 'Revizyon Gerekli Yap'),
      icon: <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: STATUS_DOT_COLORS.needs_revision }} />,
      onClick: () => updateScene({ ...scene, status: 'needs_revision' })
    },
    {
      label: t('manuscriptView.markAsFinal', 'Final Yap'),
      icon: <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: STATUS_DOT_COLORS.final }} />,
      onClick: () => updateScene({ ...scene, status: 'final' })
    },
    { separator: true },
    {
      label: t('manuscriptView.moveUp', 'Yukarı Taşı'),
      icon: <ArrowUp size={13} />,
      disabled: isFirst,
      onClick: onMoveUp
    },
    {
      label: t('manuscriptView.moveDown', 'Aşağı Taşı'),
      icon: <ArrowDown size={13} />,
      disabled: isLast,
      onClick: onMoveDown
    },
    { separator: true },
    {
      label: tt("auto.a5072094"),
      icon: <Trash2 size={13} />,
      danger: true,
      onClick: () => setIsDeleteModalOpen(true)
    }
  ]

  return (
    <>
      <div
        data-m
        onClick={onSelect}
        onContextMenu={handleContextMenu}
        draggable={!isRenaming}
        onDragStart={(e) => {
          e.stopPropagation()
          e.dataTransfer.setData(
            'application/vrigo-scene',
            JSON.stringify({ sceneId: scene.id, chapterId: scene.chapterId })
          )
          e.dataTransfer.effectAllowed = 'move'
        }}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes('application/vrigo-scene')) return
          e.preventDefault()
          e.stopPropagation()
          e.dataTransfer.dropEffect = 'move'
          const rect = e.currentTarget.getBoundingClientRect()
          const midY = rect.top + rect.height / 2
          const pos = e.clientY < midY ? 'before' : 'after'
          if (dragOverPosition !== pos) {
            setDragOverPosition(pos)
          }
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node)) return
          setDragOverPosition(null)
        }}
        onDrop={(e) => {
          e.preventDefault()
          e.stopPropagation()
          const raw = e.dataTransfer.getData('application/vrigo-scene')
          const pos = dragOverPosition
          setDragOverPosition(null)
          if (!raw || !pos || !onDropScene) return
          try {
            const data = JSON.parse(raw)
            if (data.sceneId) {
              onDropScene(data.chapterId, data.sceneId, scene.chapterId, scene.id, pos)
            }
          } catch (_) {}
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '5px 10px 5px 26px',
          borderRadius: '4px',
          cursor: 'pointer',
          backgroundColor: isActive ? 'var(--bg-surface-active)' : 'transparent',
          borderLeft: isActive ? '2px solid var(--accent)' : '2px solid transparent',
          boxShadow:
            dragOverPosition === 'before'
              ? '0 -2px 0 0 var(--accent)'
              : dragOverPosition === 'after'
              ? '0 2px 0 0 var(--accent)'
              : undefined,
          transition: 'background-color 0.12s ease'
        }}
      >
        {/* Left: Discreet status dot & Title */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden', flex: 1 }}>
          <span
            title={`Status: ${t('status.' + scene.status, 'Draft')}`}
            style={{
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              backgroundColor: STATUS_DOT_COLORS[scene.status] || STATUS_DOT_COLORS.draft,
              flexShrink: 0,
              opacity: 0.85
            }}
          />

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
                fontSize: '12px',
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
                fontSize: '12.5px',
                color: isActive ? 'var(--text-main)' : 'var(--text-muted)',
                fontWeight: isActive ? 600 : 400
              }}
              className="truncate"
            >
              {scene.title || (tt("auto.890d3e27"))}
            </span>
          )}
        </div>

        {/* Right: Word count */}
        <span
          style={{
            fontSize: '11px',
            color: 'var(--text-faint)',
            marginLeft: '8px',
            fontVariantNumeric: 'tabular-nums',
            flexShrink: 0
          }}
        >
          {wordCount > 0 ? wordCount.toLocaleString() : ''}
        </span>
      </div>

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
        title={tt("auto.a5072094")}
        itemName={scene.title}
        itemType={tt("auto.b366dde1")}
        onConfirm={() => deleteScene(scene.chapterId, scene.id)}
        onClose={() => setIsDeleteModalOpen(false)}
      />
    </>
  )
}