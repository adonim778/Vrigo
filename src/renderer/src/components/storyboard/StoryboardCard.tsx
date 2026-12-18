import React, { useState, useRef } from 'react'
import { Scene, Character, Location, Chapter, calculateWordCount } from '../../types'
import {
  MoreVertical,
  Edit2,
  Copy,
  Trash2,
  ExternalLink,
  User,
  MapPin,
  Tag,
  GripVertical
} from 'lucide-react'
import { StoryboardEditModal } from './StoryboardEditModal'
import { DeleteConfirmationModal } from '../dialogs/DeleteConfirmationModal'
import { useTranslation, tt } from '../../i18n/i18nStore'

interface StoryboardCardProps {
  scene: Scene
  chapter: Chapter
  chapters: Chapter[]
  characters: Character[]
  locations: Location[]
  isCompact?: boolean
  isSelected?: boolean
  onSelect: (sceneId: string) => void
  onOpenInEditor: (chapterId: string, sceneId: string) => void
  onUpdateScene: (scene: Scene) => Promise<boolean>
  onDuplicateScene: (chapterId: string, sceneId: string) => Promise<boolean>
  onDeleteScene: (chapterId: string, sceneId: string) => Promise<boolean>
  onMoveSceneToChapter: (sourceChapterId: string, targetChapterId: string, sceneId: string, targetIndex?: number) => Promise<boolean>
  // Drag & drop handlers
  onDragStart: (e: React.DragEvent, sceneId: string, chapterId: string) => void
  onDragOver: (e: React.DragEvent, sceneId: string) => void
  onDragLeave: (e: React.DragEvent) => void
  onDrop: (e: React.DragEvent, targetSceneId: string, targetChapterId: string) => void
  isDropTarget?: boolean
  dropPosition?: 'before' | 'after' | null
}

const STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  draft: { label: 'Draft', color: 'var(--status-draft-text, #9ca3af)' },
  in_progress: { label: 'In Progress', color: '#f59e0b' },
  complete: { label: 'Complete', color: '#10b981' },
  needs_revision: { label: 'Needs Revision', color: '#ef4444' },
  final: { label: 'Final', color: '#8b5cf6' }
}

export const StoryboardCard: React.FC<StoryboardCardProps> = React.memo(({
  scene,
  chapter,
  chapters,
  characters,
  locations,
  isCompact = false,
  isSelected = false,
  onSelect,
  onOpenInEditor,
  onUpdateScene,
  onDuplicateScene,
  onDeleteScene,
  onMoveSceneToChapter,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  isDropTarget = false,
  dropPosition = null
}) => {
  const { t } = useTranslation()
  const STAMP_CONFIG: Record<string, { label: string; color: string; rotation: string }> = {
    draft: { label: tt("auto.e18d4aa5"), color: '#94a3b8', rotation: 'rotate(-4deg)' },
    in_progress: { label: tt("auto.88daf758"), color: '#d97706', rotation: 'rotate(3deg)' },
    needs_revision: { label: tt("auto.8e4b1b08"), color: '#dc2626', rotation: 'rotate(-4deg)' },
    complete: { label: tt("auto.a1ed5853"), color: '#059669', rotation: 'rotate(2deg)' },
    final: { label: tt("auto.6de3d645"), color: '#7c3aed', rotation: 'rotate(-2deg)' }
  }
  const statusStamp = STAMP_CONFIG[scene.status] || STAMP_CONFIG.draft
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  const wordCount = calculateWordCount(scene.body || '')
  const statusCfg = STATUS_CONFIG[scene.status] || STATUS_CONFIG.draft
  const povChar = characters.find((c) => c.id === scene.povCharacterId)
  const loc = locations.find((l) => l.id === scene.primaryLocationId)

  // Close context menu on outside click
  React.useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false)
      }
    }
    if (isMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [isMenuOpen])

  const handleCardClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    onSelect(scene.id)
  }

  const handleCardDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    onOpenInEditor(scene.chapterId, scene.id)
  }

  return (
    <>
      <div
        data-m
        style={{
          position: 'relative',
          paddingTop: isDropTarget && dropPosition === 'before' ? '8px' : '0px',
          paddingBottom: isDropTarget && dropPosition === 'after' ? '8px' : '0px',
          transition: 'padding 0.1s ease',
          contentVisibility: 'auto',
          containIntrinsicSize: isCompact ? '240px 80px' : '280px 140px'
        }}
        onDragOver={(e) => onDragOver(e, scene.id)}
        onDragLeave={onDragLeave}
        onDrop={(e) => onDrop(e, scene.id, chapter.id)}
      >
        {/* Visual Drop Insertion Indicator */}
        {isDropTarget && dropPosition === 'before' && (
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: '3px',
              backgroundColor: 'var(--accent)',
              borderRadius: '2px',
              zIndex: 10,
              boxShadow: '0 0 6px rgba(var(--accent-rgb, 196, 90, 42), 0.5)'
            }}
          />
        )}

        <div
          draggable
          onDragStart={(e) => onDragStart(e, scene.id, chapter.id)}
          onClick={handleCardClick}
          onDoubleClick={handleCardDoubleClick}
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderRadius: '6px',
            border: isSelected ? '1.5px solid var(--accent)' : '1px solid var(--border-subtle)',
            boxShadow: isSelected
              ? '0 0 0 1px var(--accent), 0 2px 8px rgba(0, 0, 0, 0.08)'
              : '0 1px 3px rgba(0, 0, 0, 0.03)',
            cursor: 'pointer',
            position: 'relative',
            overflow: 'hidden',
            transition: 'all 0.15s ease',
            userSelect: 'none'
          }}
          onMouseEnter={(e) => {
            if (!isSelected) {
              e.currentTarget.style.borderColor = 'var(--border-strong)'
              e.currentTarget.style.transform = 'translateY(-1px)'
              e.currentTarget.style.boxShadow = '0 3px 6px rgba(0, 0, 0, 0.05)'
            }
          }}
          onMouseLeave={(e) => {
            if (!isSelected) {
              e.currentTarget.style.borderColor = 'var(--border-subtle)'
              e.currentTarget.style.transform = 'none'
              e.currentTarget.style.boxShadow = '0 1px 3px rgba(0, 0, 0, 0.03)'
            }
          }}
        >
          {/* Optional Accent Color Strip */}
          {scene.color && (
            <div
              style={{
                height: '3px',
                backgroundColor: scene.color,
                width: '100%'
              }}
            />
          )}

          <div style={{ padding: isCompact ? '8px 10px' : '12px 14px' }}>
            {/* Header: drag handle, status dot, title, context menu */}
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '6px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: 1, minWidth: 0 }}>
                {/* Grip Handle */}
                <span
                  title="Drag scene"
                  style={{
                    color: 'var(--text-faint)',
                    cursor: 'grab',
                    display: 'flex',
                    alignItems: 'center',
                    flexShrink: 0
                  }}
                >
                  <GripVertical size={12} />
                </span>

                {/* Status indicator dot */}
                <span
                  title={`Status: ${statusCfg.label}`}
                  style={{
                    width: '7px',
                    height: '7px',
                    borderRadius: '50%',
                    backgroundColor: statusCfg.color,
                    flexShrink: 0
                  }}
                />

                {/* Title */}
                <h4
                  style={{
                    fontSize: isCompact ? '12.5px' : '13.5px',
                    fontWeight: 600,
                    color: 'var(--text-main)',
                    margin: 0,
                    lineHeight: 1.3
                  }}
                  className="truncate"
                  title={scene.title}
                >
                  {scene.title}
                </h4>
              </div>

              {/* Card Context Menu Button */}
              <div style={{ position: 'relative', flexShrink: 0 }} ref={menuRef}>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    setIsMenuOpen(!isMenuOpen)
                  }}
                  title="Card actions"
                  style={{
                    padding: '2px 4px',
                    borderRadius: '4px',
                    color: 'var(--text-faint)',
                    backgroundColor: 'transparent',
                    border: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    cursor: 'pointer'
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-main)')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-faint)')}
                >
                  <MoreVertical size={13} />
                </button>

                {/* Context dropdown menu */}
                {isMenuOpen && (
                  <div
                    style={{
                      position: 'absolute',
                      right: 0,
                      top: '100%',
                      zIndex: 30,
                      width: '160px',
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '6px',
                      boxShadow: '0 4px 14px rgba(0, 0, 0, 0.12)',
                      padding: '4px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '2px'
                    }}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setIsMenuOpen(false)
                        onOpenInEditor(scene.chapterId, scene.id)
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '6px 8px',
                        fontSize: '12px',
                        color: 'var(--text-main)',
                        backgroundColor: 'transparent',
                        borderRadius: '4px',
                        textAlign: 'left',
                        cursor: 'pointer'
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-surface-active)')}
                      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                    >
                      <ExternalLink size={12} color="var(--accent)" />
                      <span>{t('common.open')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setIsMenuOpen(false)
                        setIsEditModalOpen(true)
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '6px 8px',
                        fontSize: '12px',
                        color: 'var(--text-main)',
                        backgroundColor: 'transparent',
                        borderRadius: '4px',
                        textAlign: 'left',
                        cursor: 'pointer'
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-surface-active)')}
                      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                    >
                      <Edit2 size={12} />
                      <span>{t('common.edit')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setIsMenuOpen(false)
                        onDuplicateScene(scene.chapterId, scene.id)
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '6px 8px',
                        fontSize: '12px',
                        color: 'var(--text-main)',
                        backgroundColor: 'transparent',
                        borderRadius: '4px',
                        textAlign: 'left',
                        cursor: 'pointer'
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-surface-active)')}
                      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                    >
                      <Copy size={12} />
                      <span>{t('common.duplicate')}</span>
                    </button>

                    <div style={{ height: '1px', backgroundColor: 'var(--border-subtle)', margin: '2px 0' }} />

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setIsMenuOpen(false)
                        setIsDeleteModalOpen(true)
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '6px 8px',
                        fontSize: '12px',
                        color: 'var(--status-revision-text)',
                        backgroundColor: 'transparent',
                        borderRadius: '4px',
                        textAlign: 'left',
                        cursor: 'pointer'
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--status-revision-bg)')}
                      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                    >
                      <Trash2 size={12} />
                      <span>{t('manuscriptView.deleteScene')}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Synopsis Preview (Full board mode) */}
            {!isCompact && (
              <div
                style={{
                  marginTop: '8px',
                  fontSize: '12px',
                  lineHeight: '1.45',
                  color: scene.synopsis ? 'var(--text-muted)' : 'var(--text-faint)',
                  fontStyle: scene.synopsis ? 'normal' : 'italic',
                  minHeight: '34px',
                  display: '-webkit-box',
                  WebkitLineClamp: 3,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden'
                }}
              >
                {scene.synopsis || 'No synopsis outline written yet.'}
              </div>
            )}

            {/* Planning Note if present */}
            {!isCompact && scene.notes && (
              <div
                style={{
                  marginTop: '6px',
                  padding: '4px 8px',
                  borderRadius: '4px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: '11px',
                  color: 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
                className="truncate"
                title={scene.notes}
              >
                <Tag size={10} color="var(--accent)" style={{ flexShrink: 0 }} />
                <span className="truncate">{scene.notes}</span>
              </div>
            )}

            {/* Swain's Triad Planning Chips (Goal / Conflict / Outcome) */}
            {!isCompact && (scene.goal || scene.conflict || scene.outcome) && (
              <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                {scene.goal && (
                  <div style={{ fontSize: '10.5px', color: '#2563eb', display: 'flex', alignItems: 'center', gap: '4px' }} className="truncate">
                    <span style={{ fontWeight: 700, fontSize: '10px' }}>🎯 {tt("auto.27792730")}:</span>
                    <span className="truncate">{scene.goal}</span>
                  </div>
                )}
                {scene.conflict && (
                  <div style={{ fontSize: '10.5px', color: '#dc2626', display: 'flex', alignItems: 'center', gap: '4px' }} className="truncate">
                    <span style={{ fontWeight: 700, fontSize: '10px' }}>⚡ {tt("auto.5d750db4")}:</span>
                    <span className="truncate">{scene.conflict}</span>
                  </div>
                )}
                {scene.outcome && (
                  <div style={{ fontSize: '10.5px', color: '#059669', display: 'flex', alignItems: 'center', gap: '4px' }} className="truncate">
                    <span style={{ fontWeight: 700, fontSize: '10px' }}>🏁 {tt("auto.a74b6d9c")}:</span>
                    <span className="truncate">{scene.outcome}</span>
                  </div>
                )}
              </div>
            )}

            {/* Footer metadata chips & word count */}
            <div
              style={{
                marginTop: isCompact ? '6px' : '10px',
                paddingTop: isCompact ? '4px' : '8px',
                borderTop: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: '11px',
                color: 'var(--text-faint)',
                gap: '6px'
              }}
            >
              {/* Chips (POV & Location) */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden' }}>
                {povChar && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '3px',
                      padding: '1px 5px',
                      borderRadius: '3px',
                      backgroundColor: 'var(--bg-canvas)',
                      border: '1px solid var(--border-subtle)',
                      fontSize: '10.5px',
                      color: 'var(--text-muted)',
                      maxWidth: '100px'
                    }}
                    className="truncate"
                    title={`POV: ${povChar.name}`}
                  >
                    <User size={10} color="var(--accent)" />
                    <span className="truncate">{povChar.name}</span>
                  </span>
                )}

                {loc && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '3px',
                      padding: '1px 5px',
                      borderRadius: '3px',
                      backgroundColor: 'var(--bg-canvas)',
                      border: '1px solid var(--border-subtle)',
                      fontSize: '10.5px',
                      color: 'var(--text-muted)',
                      maxWidth: '100px'
                    }}
                    className="truncate"
                    title={`Location: ${loc.name}`}
                  >
                    <MapPin size={10} color="var(--accent)" />
                    <span className="truncate">{loc.name}</span>
                  </span>
                )}
              </div>

              {/* Status stamp sits in the footer row, so it never covers the word count */}
              <span
                style={{
                  flexShrink: 0,
                  marginLeft: 'auto',
                  marginRight: '8px',
                  transform: statusStamp.rotation,
                  opacity: isCompact ? 0.55 : 0.75,
                  border: `1.5px dashed ${statusStamp.color}`,
                  borderRadius: '4px',
                  padding: '1px 6px',
                  fontSize: '9px',
                  fontWeight: 800,
                  color: statusStamp.color
                }}
              >
                {statusStamp.label}
              </span>

              {/* Word Count */}
              <span style={{ flexShrink: 0, fontVariantNumeric: 'tabular-nums', fontSize: '10.5px' }}>
                {wordCount.toLocaleString()} {t('common.words')}
              </span>
            </div>
          </div>
        </div>

        {/* Visual Drop Insertion Indicator After */}
        {isDropTarget && dropPosition === 'after' && (
          <div
            style={{
              position: 'absolute',
              bottom: 0,
              left: 0,
              right: 0,
              height: '3px',
              backgroundColor: 'var(--accent)',
              borderRadius: '2px',
              zIndex: 10,
              boxShadow: '0 0 6px rgba(var(--accent-rgb, 196, 90, 42), 0.5)'
            }}
          />
        )}
      </div>

      {/* Edit Card Modal */}
      <StoryboardEditModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        onSave={async (updated) => {
          await onUpdateScene(updated)
        }}
        scene={scene}
        chapters={chapters}
        characters={characters}
        locations={locations}
        onMoveToChapter={async (tgtChapId) => {
          await onMoveSceneToChapter(scene.chapterId, tgtChapId, scene.id)
        }}
      />

      {/* Delete Confirmation Modal */}
      <DeleteConfirmationModal
        isOpen={isDeleteModalOpen}
        title={t('manuscriptView.deleteScene')}
        itemName={scene.title}
        itemType="Scene"
        warningMessage={t("ui.deleteSceneWarn")}
        onConfirm={async () => {
          await onDeleteScene(scene.chapterId, scene.id)
        }}
        onClose={() => setIsDeleteModalOpen(false)}
      />
    </>
  )
})
