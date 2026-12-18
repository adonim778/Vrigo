import React, { useState, useRef, useEffect } from 'react'
import { useProjectStore } from '../../store/projectStore'
import { ChapterItem } from './ChapterItem'
import { CreateChapterModal } from '../dialogs/CreateChapterModal'
import { CreateSceneModal } from '../dialogs/CreateSceneModal'
import { Plus, ChevronLeft, FolderPlus, FilePlus } from 'lucide-react'
import { useTranslation, tt } from '../../i18n/i18nStore'
import { useUiStore } from '../../store/uiStore'

export const ManuscriptTree: React.FC = () => {
  const { t } = useTranslation()
  const toggleSidebar = useUiStore((s) => s.toggleSidebar)
  const project = useProjectStore((s) => s.project)
  const activeChapterId = useProjectStore((s) => s.activeChapterId)
  const activeSceneId = useProjectStore((s) => s.activeSceneId)
  const selectChapter = useProjectStore((s) => s.selectChapter)
  const selectScene = useProjectStore((s) => s.selectScene)
  const reorderChapters = useProjectStore((s) => s.reorderChapters)
  const reorderScenes = useProjectStore((s) => s.reorderScenes)
  const moveSceneToChapter = useProjectStore((s) => s.moveSceneToChapter)
  const quickCreateScene = useProjectStore((s) => s.quickCreateScene)

  const [isNewChapterOpen, setIsNewChapterOpen] = useState(false)
  const [targetChapterForScene, setTargetChapterForScene] = useState<string | null>(null)
  const [isNewMenuOpen, setIsNewMenuOpen] = useState(false)
  const newMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (newMenuRef.current && !newMenuRef.current.contains(e.target as Node)) {
        setIsNewMenuOpen(false)
      }
    }
    if (isNewMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [isNewMenuOpen])

  if (!project) return null

  const handleMoveChapter = (chapterId: string, direction: 'up' | 'down') => {
    const chapters = [...project.chapters]
    const idx = chapters.findIndex((c) => c.id === chapterId)
    if (idx === -1) return

    const targetIdx = direction === 'up' ? idx - 1 : idx + 1
    if (targetIdx < 0 || targetIdx >= chapters.length) return

    const temp = chapters[idx]
    chapters[idx] = chapters[targetIdx]
    chapters[targetIdx] = temp

    reorderChapters(chapters.map((c) => c.id))
  }

  const handleMoveScene = (chapterId: string, sceneId: string, direction: 'up' | 'down') => {
    const scenes = [...(project.scenes[chapterId] || [])]
    const idx = scenes.findIndex((s) => s.id === sceneId)
    if (idx === -1) return

    const targetIdx = direction === 'up' ? idx - 1 : idx + 1
    if (targetIdx < 0 || targetIdx >= scenes.length) return

    const temp = scenes[idx]
    scenes[idx] = scenes[targetIdx]
    scenes[targetIdx] = temp

    reorderScenes(
      chapterId,
      scenes.map((s) => s.id)
    )
  }

  const handleDropChapter = (sourceChapterId: string, targetChapterId: string, position: 'before' | 'after') => {
    if (sourceChapterId === targetChapterId) return
    const chapters = [...project.chapters]
    const sourceIdx = chapters.findIndex((c) => c.id === sourceChapterId)
    const targetIdx = chapters.findIndex((c) => c.id === targetChapterId)
    if (sourceIdx === -1 || targetIdx === -1) return

    const [removed] = chapters.splice(sourceIdx, 1)
    const newTargetIdx = chapters.findIndex((c) => c.id === targetChapterId)
    const insertIdx = position === 'before' ? newTargetIdx : newTargetIdx + 1
    chapters.splice(insertIdx, 0, removed)

    reorderChapters(chapters.map((c) => c.id))
  }

  const handleDropSceneOnScene = (
    sourceChapterId: string,
    sourceSceneId: string,
    targetChapterId: string,
    targetSceneId: string,
    position: 'before' | 'after'
  ) => {
    if (sourceSceneId === targetSceneId) return

    if (sourceChapterId === targetChapterId) {
      // Reorder within same chapter
      const scenes = [...(project.scenes[sourceChapterId] || [])]
      const sourceIdx = scenes.findIndex((s) => s.id === sourceSceneId)
      const targetIdx = scenes.findIndex((s) => s.id === targetSceneId)
      if (sourceIdx === -1 || targetIdx === -1) return

      const [removed] = scenes.splice(sourceIdx, 1)
      const newTargetIdx = scenes.findIndex((s) => s.id === targetSceneId)
      const insertIdx = position === 'before' ? newTargetIdx : newTargetIdx + 1
      scenes.splice(insertIdx, 0, removed)

      reorderScenes(sourceChapterId, scenes.map((s) => s.id))
    } else {
      // Move between chapters
      const targetScenes = project.scenes[targetChapterId] || []
      const targetIdx = targetScenes.findIndex((s) => s.id === targetSceneId)
      const insertIdx = position === 'before' ? targetIdx : targetIdx + 1
      moveSceneToChapter(sourceChapterId, targetChapterId, sourceSceneId, insertIdx >= 0 ? insertIdx : undefined)
    }
  }

  const handleDropSceneOnChapter = (sourceChapterId: string, sourceSceneId: string, targetChapterId: string) => {
    moveSceneToChapter(sourceChapterId, targetChapterId, sourceSceneId)
  }

  return (
    <div data-tour="sidebar-manuscript" style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
      {/* Section Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 12px',
          borderBottom: '1px solid var(--border-subtle)'
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            overflow: 'hidden',
            flex: 1,
            marginRight: '8px'
          }}
          title={project.metadata.title || t('common.untitledBook', 'Adsız Kitap')}
        >
          <span
            style={{
              fontSize: '13px',
              fontWeight: 600,
              color: 'var(--text-main)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}
          >
            {t('sidebarUi.chapters')}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          {/* Master + Yeni Button with Dropdown */}
          <div style={{ position: 'relative' }} ref={newMenuRef}>
            <button
              type="button"
              onClick={() => setIsNewMenuOpen(!isNewMenuOpen)}
              title={tt("auto.929c3528")}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '3px',
                justifyContent: 'center',
                width: '28px',
                height: '28px',
                color: 'var(--text-muted)',
                borderRadius: '6px',
                backgroundColor: isNewMenuOpen ? 'var(--bg-surface-active)' : 'transparent',
                border: 'none',
                cursor: 'pointer'
              }}
            >
              <Plus size={15} />
            </button>

            {isNewMenuOpen && (
              <div
                style={{
                  position: 'absolute',
                  top: '28px',
                  right: 0,
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '6px',
                  boxShadow: '0 4px 16px rgba(0,0,0,0.25)',
                  display: 'flex',
                  flexDirection: 'column',
                  minWidth: '145px',
                  padding: '4px',
                  zIndex: 60
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setIsNewMenuOpen(false)
                    setIsNewChapterOpen(true)
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '6px 10px',
                    borderRadius: '4px',
                    fontSize: '12px',
                    color: 'var(--text-main)',
                    backgroundColor: 'transparent',
                    border: 'none',
                    textAlign: 'left',
                    cursor: 'pointer'
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-surface-active)')}
                  onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                >
                  <FolderPlus size={13} color="var(--accent)" />
                  <span>{tt("auto.9bb82d62")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsNewMenuOpen(false)
                    const targetChapter = activeChapterId || (project.chapters.length > 0 ? project.chapters[0].id : null)
                    if (!targetChapter) {
                      setIsNewChapterOpen(true)
                    } else {
                      quickCreateScene(targetChapter)
                    }
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '6px 10px',
                    borderRadius: '4px',
                    fontSize: '12px',
                    color: 'var(--text-main)',
                    backgroundColor: 'transparent',
                    border: 'none',
                    textAlign: 'left',
                    cursor: 'pointer'
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-surface-active)')}
                  onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                >
                  <FilePlus size={13} color="var(--accent)" />
                  <span>{tt("auto.1c13bff1")}</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={toggleSidebar}
            title={t('sidebar.collapse', 'Kenar Çubuğunu Daralt (Ctrl+\\)')}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '3px 5px',
              borderRadius: '4px',
              border: 'none',
              backgroundColor: 'transparent',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.color = 'var(--text-main)'
              e.currentTarget.style.backgroundColor = 'var(--bg-canvas)'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.color = 'var(--text-muted)'
              e.currentTarget.style.backgroundColor = 'transparent'
            }}
          >
            <ChevronLeft size={14} />
          </button>
        </div>
      </div>

      {/* Chapters & Scenes list */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '8px' }}>
        {project.chapters.length === 0 ? (
          <div
            style={{
              padding: '16px',
              textAlign: 'center',
              fontSize: '12px',
              color: 'var(--text-faint)'
            }}
          >
            {tt("auto.4f2f3f7a")}
          </div>
        ) : (
          project.chapters.map((chapter, idx) => (
            <ChapterItem
              key={chapter.id}
              chapter={chapter}
              scenes={project.scenes[chapter.id] || []}
              isActive={activeChapterId === chapter.id}
              activeSceneId={activeChapterId === chapter.id ? activeSceneId : null}
              isFirst={idx === 0}
              isLast={idx === project.chapters.length - 1}
              onSelectChapter={() => selectChapter(chapter.id)}
              onSelectScene={(sceneId) => selectScene(chapter.id, sceneId)}
              onMoveChapterUp={() => handleMoveChapter(chapter.id, 'up')}
              onMoveChapterDown={() => handleMoveChapter(chapter.id, 'down')}
              onMoveScene={(sceneId, dir) => handleMoveScene(chapter.id, sceneId, dir)}
              onDropChapter={handleDropChapter}
              onDropSceneOnScene={handleDropSceneOnScene}
              onDropSceneOnChapter={handleDropSceneOnChapter}
            />
          ))
        )}
      </div>

      <CreateChapterModal
        isOpen={isNewChapterOpen}
        onClose={() => setIsNewChapterOpen(false)}
      />

      {targetChapterForScene && (
        <CreateSceneModal
          isOpen={!!targetChapterForScene}
          onClose={() => setTargetChapterForScene(null)}
          chapterId={targetChapterForScene}
        />
      )}
    </div>
  )
}

