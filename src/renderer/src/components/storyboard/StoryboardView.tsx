import React, { useState, useMemo, useRef, useEffect } from 'react'
import { useProjectStore } from '../../store/projectStore'
import { useUiStore } from '../../store/uiStore'
import { Chapter, Scene, calculateWordCount } from '../../types'
import { StoryboardCard } from './StoryboardCard'
import { CreateSceneModal } from '../dialogs/CreateSceneModal'
import { CreateChapterModal } from '../dialogs/CreateChapterModal'
import { DeleteConfirmationModal } from '../dialogs/DeleteConfirmationModal'
import { useTranslation, tt } from '../../i18n/i18nStore'
import {
  LayoutGrid,
  Columns3,
  Plus,
  Search,
  ChevronDown,
  ChevronRight,
  FolderPlus,
  BookOpen,
  MoveLeft,
  MoveRight,
  PenLine,
  SlidersHorizontal,
  X,
  Target
} from 'lucide-react'

export const StoryboardView: React.FC = () => {
  const { t } = useTranslation()
  const project = useProjectStore((s) => s.project)
  const selectScene = useProjectStore((s) => s.selectScene)
  const setActiveSection = useProjectStore((s) => s.setActiveSection)
  const updateScene = useProjectStore((s) => s.updateScene)
  const duplicateScene = useProjectStore((s) => s.duplicateScene)
  const deleteScene = useProjectStore((s) => s.deleteScene)
  const moveSceneToChapter = useProjectStore((s) => s.moveSceneToChapter)
  const reorderScenes = useProjectStore((s) => s.reorderScenes)
  const reorderChapters = useProjectStore((s) => s.reorderChapters)
  const updateChapter = useProjectStore((s) => s.updateChapter)
  const deleteChapter = useProjectStore((s) => s.deleteChapter)
  const quickCreateScene = useProjectStore((s) => s.quickCreateScene)
  const chapterWordGoal = useUiStore((s) => s.chapterWordGoal)
  const setChapterWordGoal = useUiStore((s) => s.setChapterWordGoal)

  // Local state
  const [isFiltersOpen, setIsFiltersOpen] = useState(false)
  const [isCompact, setIsCompact] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [charFilter, setCharFilter] = useState<string>('all')
  const [locFilter, setLocFilter] = useState<string>('all')
  const [chapterFilter, setChapterFilter] = useState<string>('all')

  // Selected card for keyboard workflow
  const [selectedSceneId, setSelectedSceneId] = useState<string | null>(null)

  // Collapsed chapters map
  const [collapsedChapters, setCollapsedChapters] = useState<Record<string, boolean>>({})

  // Modals
  const [isNewChapterOpen, setIsNewChapterOpen] = useState(false)
  const [sceneModalChapterId, setSceneModalChapterId] = useState<string | null>(null)
  const [deleteChapterTarget, setDeleteChapterTarget] = useState<Chapter | null>(null)
  const [renamingChapterId, setRenamingChapterId] = useState<string | null>(null)
  const [renamingTitle, setRenamingTitle] = useState('')

  // Drag state
  const [draggedSceneInfo, setDraggedSceneInfo] = useState<{ sceneId: string; chapterId: string } | null>(null)
  const [dropTargetInfo, setDropTargetInfo] = useState<{
    sceneId: string
    chapterId: string
    position: 'before' | 'after'
  } | null>(null)
  const [dropChapterTarget, setDropChapterTarget] = useState<string | null>(null)

  const containerRef = useRef<HTMLDivElement>(null)
  const activeFilterCount = [statusFilter, charFilter, locFilter, chapterFilter].filter((v) => v !== 'all').length
  const clearFilters = () => {
    setStatusFilter('all')
    setCharFilter('all')
    setLocFilter('all')
    setChapterFilter('all')
  }

  const chapters = project?.chapters || []
  const scenesRecord = project?.scenes || {}
  const characters = project?.characters || []
  const locations = project?.locations || []

  // Compute total statistics
  const { totalScenes, totalWords } = useMemo(() => {
    let count = 0
    let words = 0
    for (const chap of chapters) {
      const scList = scenesRecord[chap.id] || []
      count += scList.length
      for (const s of scList) {
        words += calculateWordCount(s.body || '')
      }
    }
    return { totalScenes: count, totalWords: words }
  }, [chapters, scenesRecord])

  // Filter scenes per chapter
  const filteredScenesByChapter = useMemo(() => {
    const result: Record<string, Scene[]> = {}
    const q = searchQuery.toLowerCase().trim()

    for (const chap of chapters) {
      if (chapterFilter !== 'all' && chap.id !== chapterFilter) {
        continue
      }
      const rawScenes = scenesRecord[chap.id] || []
      const filtered = rawScenes.filter((scene) => {
        // Query filter: title, synopsis, notes
        if (q) {
          const matchTitle = scene.title.toLowerCase().includes(q)
          const matchSyn = (scene.synopsis || '').toLowerCase().includes(q)
          const matchNote = (scene.notes || '').toLowerCase().includes(q)
          if (!matchTitle && !matchSyn && !matchNote) return false
        }
        // Status filter
        if (statusFilter !== 'all' && scene.status !== statusFilter) {
          return false
        }
        // Character filter (either POV or tagged characterIds)
        if (charFilter !== 'all') {
          const isPov = scene.povCharacterId === charFilter
          const isTagged = (scene.characterIds || []).includes(charFilter)
          if (!isPov && !isTagged) return false
        }
        // Location filter (either primary location or tagged locationIds)
        if (locFilter !== 'all') {
          const isPrimary = scene.primaryLocationId === locFilter
          const isTagged = (scene.locationIds || []).includes(locFilter)
          if (!isPrimary && !isTagged) return false
        }
        return true
      })
      result[chap.id] = filtered
    }
    return result
  }, [chapters, scenesRecord, chapterFilter, searchQuery, statusFilter, charFilter, locFilter])

  // Flat list of visible scenes for keyboard navigation
  const visibleScenesList = useMemo(() => {
    const list: { scene: Scene; chapter: Chapter }[] = []
    for (const chap of chapters) {
      if (chapterFilter !== 'all' && chap.id !== chapterFilter) continue
      const scenes = filteredScenesByChapter[chap.id] || []
      for (const sc of scenes) {
        list.push({ scene: sc, chapter: chap })
      }
    }
    return list
  }, [chapters, chapterFilter, filteredScenesByChapter])

  // Toggle chapter collapsed
  const toggleCollapse = (chapId: string) => {
    setCollapsedChapters((prev) => ({
      ...prev,
      [chapId]: !prev[chapId]
    }))
  }

  // Open scene in editor
  const handleOpenInEditor = (chapterId: string, sceneId: string) => {
    selectScene(chapterId, sceneId)
    setActiveSection('manuscript')
  }

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // If typing in an input/textarea, ignore
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        return
      }

      if (visibleScenesList.length === 0) return

      const currentIdx = visibleScenesList.findIndex((item) => item.scene.id === selectedSceneId)

      // Enter -> open selected scene
      if (e.key === 'Enter') {
        if (currentIdx !== -1) {
          e.preventDefault()
          const item = visibleScenesList[currentIdx]
          handleOpenInEditor(item.chapter.id, item.scene.id)
        }
        return
      }

      // Escape -> clear selection
      if (e.key === 'Escape') {
        setSelectedSceneId(null)
        return
      }

      // Arrow navigation
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault()
        const nextIdx = currentIdx < visibleScenesList.length - 1 ? currentIdx + 1 : 0
        setSelectedSceneId(visibleScenesList[nextIdx].scene.id)
        return
      }

      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault()
        const prevIdx = currentIdx > 0 ? currentIdx - 1 : visibleScenesList.length - 1
        setSelectedSceneId(visibleScenesList[prevIdx].scene.id)
        return
      }

      // 'N' or 'n' -> Quick create scene in active chapter
      if (e.key === 'n' || e.key === 'N') {
        if (currentIdx !== -1) {
          e.preventDefault()
          const chap = visibleScenesList[currentIdx].chapter
          quickCreateScene(chap.id)
        } else if (chapters.length > 0) {
          e.preventDefault()
          quickCreateScene(chapters[0].id)
        }
        return
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [visibleScenesList, selectedSceneId, chapters, quickCreateScene])

  // Drag & drop handlers
  const handleDragStart = (e: React.DragEvent, sceneId: string, chapterId: string) => {
    e.dataTransfer.setData('text/plain', JSON.stringify({ sceneId, chapterId }))
    e.dataTransfer.effectAllowed = 'move'
    setDraggedSceneInfo({ sceneId, chapterId })
  }

  const handleDragOverScene = (e: React.DragEvent, targetSceneId: string) => {
    e.preventDefault()
    e.stopPropagation()
    e.dataTransfer.dropEffect = 'move'

    if (!draggedSceneInfo || draggedSceneInfo.sceneId === targetSceneId) {
      setDropTargetInfo(null)
      return
    }

    // Determine if cursor is above or below middle of target card
    const targetRect = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const offset = e.clientY - targetRect.top
    const isUpperHalf = offset < targetRect.height / 2
    const position = isUpperHalf ? 'before' : 'after'

    // Find target chapter
    let foundChapId = ''
    for (const [cId, scList] of Object.entries(scenesRecord)) {
      if (scList.some((s) => s.id === targetSceneId)) {
        foundChapId = cId
        break
      }
    }

    setDropTargetInfo({
      sceneId: targetSceneId,
      chapterId: foundChapId,
      position
    })
    setDropChapterTarget(null)
  }

  const handleDragLeaveScene = (e: React.DragEvent) => {
    e.preventDefault()
    // Don't clear immediately to avoid flickering between child elements
  }

  const handleDragOverColumn = (e: React.DragEvent, chapterId: string) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    if (!draggedSceneInfo) return
    if (!dropTargetInfo) {
      setDropChapterTarget(chapterId)
    }
  }

  const handleDropOnScene = async (
    e: React.DragEvent,
    targetSceneId: string,
    targetChapterId: string
  ) => {
    e.preventDefault()
    e.stopPropagation()

    if (!draggedSceneInfo) return
    const { sceneId, chapterId: sourceChapterId } = draggedSceneInfo
    if (sceneId === targetSceneId) {
      setDraggedSceneInfo(null)
      setDropTargetInfo(null)
      setDropChapterTarget(null)
      return
    }

    const pos = dropTargetInfo?.position || 'after'
    const targetScenes = scenesRecord[targetChapterId] || []
    const targetIdx = targetScenes.findIndex((s) => s.id === targetSceneId)
    const finalIndex = pos === 'before' ? targetIdx : targetIdx + 1

    if (sourceChapterId === targetChapterId) {
      // Reorder within same chapter: locate target card in filtered list
      const currentIds = targetScenes.map((s) => s.id).filter((id) => id !== sceneId)
      const targetInFilteredIdx = currentIds.indexOf(targetSceneId)
      if (targetInFilteredIdx !== -1) {
        const insertAt = pos === 'before' ? targetInFilteredIdx : targetInFilteredIdx + 1
        currentIds.splice(insertAt, 0, sceneId)
        await reorderScenes(targetChapterId, currentIds)
      }
    } else {
      // Move across chapters
      await moveSceneToChapter(sourceChapterId, targetChapterId, sceneId, finalIndex)
    }

    setDraggedSceneInfo(null)
    setDropTargetInfo(null)
    setDropChapterTarget(null)
  }

  const handleDropOnColumn = async (e: React.DragEvent, targetChapterId: string) => {
    e.preventDefault()
    if (!draggedSceneInfo) return
    const { sceneId, chapterId: sourceChapterId } = draggedSceneInfo

    // Drop at end of target chapter
    const targetScenes = scenesRecord[targetChapterId] || []
    if (sourceChapterId === targetChapterId) {
      const currentIds = targetScenes.map((s) => s.id).filter((id) => id !== sceneId)
      currentIds.push(sceneId)
      await reorderScenes(targetChapterId, currentIds)
    } else {
      await moveSceneToChapter(sourceChapterId, targetChapterId, sceneId, targetScenes.length)
    }

    setDraggedSceneInfo(null)
    setDropTargetInfo(null)
    setDropChapterTarget(null)
  }

  // Chapter move left/right
  const handleMoveChapter = async (chapId: string, direction: 'left' | 'right') => {
    const idx = chapters.findIndex((c) => c.id === chapId)
    if (idx === -1) return
    const targetIdx = direction === 'left' ? idx - 1 : idx + 1
    if (targetIdx < 0 || targetIdx >= chapters.length) return

    const newOrder = [...chapters]
    const temp = newOrder[idx]
    newOrder[idx] = newOrder[targetIdx]
    newOrder[targetIdx] = temp

    await reorderChapters(newOrder.map((c) => c.id))
  }

  // Renaming chapter inline
  const startRenamingChapter = (chap: Chapter) => {
    setRenamingChapterId(chap.id)
    setRenamingTitle(chap.title)
  }

  const finishRenamingChapter = async (chapId: string) => {
    if (renamingTitle.trim() && renamingChapterId === chapId) {
      await updateChapter(chapId, renamingTitle.trim())
    }
    setRenamingChapterId(null)
    setRenamingTitle('')
  }

  if (!project) return null

  return (
    <div
      ref={containerRef}
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        width: '100%',
        backgroundColor: 'var(--bg-canvas)',
        overflow: 'hidden'
      }}
    >
      {/* Storyboard bar: one calm row, filters tucked away */}
      <style>{`
        .sb-bar-btn { display:inline-flex; align-items:center; gap:6px; height:30px; padding:0 11px; border-radius:7px;
          border:1px solid var(--border-subtle); background:transparent; color:var(--text-muted); font:500 12px var(--font-sans);
          cursor:pointer; transition: background-color .18s ease, color .18s ease, border-color .18s ease, transform .18s ease; }
        .sb-bar-btn:hover { background:var(--bg-surface-hover); color:var(--text-main); }
        .sb-bar-btn:active { transform: scale(.97); }
        .sb-bar-btn.on { background:var(--bg-surface-active); color:var(--text-main); border-color:var(--border-strong); }
        .sb-bar-primary { background:var(--accent); color:var(--accent-contrast); border-color:transparent; font-weight:600; }
        .sb-bar-primary:hover { background:var(--accent-hover); color:var(--accent-contrast); }
        .sb-seg { display:inline-flex; padding:2px; gap:2px; border:1px solid var(--border-subtle); border-radius:8px; }
        .sb-seg button { display:inline-flex; align-items:center; gap:5px; height:24px; padding:0 9px; border-radius:6px; border:none;
          background:transparent; color:var(--text-muted); font:500 11.5px var(--font-sans); cursor:pointer; transition: background-color .18s ease, color .18s ease; }
        .sb-seg button[aria-pressed="true"] { background:var(--bg-surface-active); color:var(--text-main); }
        .sb-filter-drawer { display:grid; transition: grid-template-rows .32s cubic-bezier(.16,1,.3,1), opacity .25s ease; }
        .sb-filter-drawer > div { overflow:hidden; min-height:0; }
        .sb-select { height:28px; padding:0 8px; border-radius:7px; border:1px solid var(--border-subtle); background:var(--bg-canvas);
          color:var(--text-muted); font:500 11.5px var(--font-sans); outline:none; max-width:170px; }
        .sb-select:focus-visible { border-color:var(--accent); }
        .sb-badge { min-width:16px; height:16px; padding:0 4px; border-radius:8px; background:var(--accent); color:var(--accent-contrast); font:700 10px/16px var(--font-sans); text-align:center; }
      `}</style>
      <div
        style={{
          padding: '12px 20px',
          backgroundColor: 'var(--bg-surface)',
          borderBottom: '1px solid var(--border-subtle)',
          flexShrink: 0
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
          <div style={{ minWidth: 0 }}>
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '19px', fontWeight: 600, margin: 0, color: 'var(--text-main)', letterSpacing: '-0.01em' }}>
              {t('storyboardView.title')}
            </h2>
            <div style={{ fontSize: '11.5px', color: 'var(--text-faint)', marginTop: 1 }}>
              {t('storyboardView.chaptersCount', { count: chapters.length })} · {t('storyboardView.scenesCount', { count: totalScenes })} · {t('storyboardView.wordsCount', { count: totalWords.toLocaleString() })}
            </div>
          </div>

          <div style={{ flex: 1 }} />

          <div
            style={{
              display: 'flex', alignItems: 'center', gap: 6, height: 30, padding: '0 10px', width: 190,
              border: '1px solid var(--border-subtle)', borderRadius: 7, background: 'var(--bg-canvas)'
            }}
          >
            <Search size={13} color="var(--text-faint)" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('storyboardView.searchPlaceholder')}
              style={{ border: 'none', outline: 'none', background: 'transparent', fontSize: 12, color: 'var(--text-main)', width: '100%' }}
            />
          </div>

          <button
            type="button"
            className={`sb-bar-btn ${isFiltersOpen || activeFilterCount > 0 ? 'on' : ''}`}
            aria-expanded={isFiltersOpen}
            onClick={() => setIsFiltersOpen((v) => !v)}
          >
            <SlidersHorizontal size={13} />
            <span>{tt("auto.45a6e90b")}</span>
            {activeFilterCount > 0 && <span className="sb-badge">{activeFilterCount}</span>}
          </button>

          <div className="sb-seg" role="group" aria-label={t('storyboardView.boardView')}>
            <button type="button" aria-pressed={!isCompact} onClick={() => setIsCompact(false)} title={t('storyboardView.boardView')}>
              <LayoutGrid size={12} />
              <span>{t('storyboardView.boardView')}</span>
            </button>
            <button type="button" aria-pressed={isCompact} onClick={() => setIsCompact(true)} title={t('storyboardView.compactView')}>
              <Columns3 size={12} />
              <span>{t('storyboardView.compactView')}</span>
            </button>
          </div>

          <button type="button" className="sb-bar-btn" onClick={() => setIsNewChapterOpen(true)}>
            <FolderPlus size={13} />
            <span>{t('storyboardView.newChapter')}</span>
          </button>

          <button
            type="button"
            className="sb-bar-btn sb-bar-primary"
            onClick={() => setActiveSection('manuscript')}
            title={tt("auto.0538f24f")}
          >
            <PenLine size={13} />
            <span>{tt("auto.7a643be9")}</span>
          </button>
        </div>

        <div className="sb-filter-drawer" style={{ gridTemplateRows: isFiltersOpen ? '1fr' : '0fr', opacity: isFiltersOpen ? 1 : 0 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', paddingTop: 12 }}>
              <select className="sb-select" value={chapterFilter} onChange={(e) => setChapterFilter(e.target.value)} aria-label={t('storyboardView.allChapters')}>
                <option value="all">{t('storyboardView.allChapters')} ({chapters.length})</option>
                {chapters.map((c) => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
              </select>
              <select className="sb-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label={t('storyboardView.allStatuses')}>
                <option value="all">{t('storyboardView.allStatuses')}</option>
                <option value="draft">{t('status.draft')}</option>
                <option value="in_progress">{t('status.in_progress')}</option>
                <option value="complete">{t('status.complete')}</option>
                <option value="needs_revision">{t('status.needs_revision')}</option>
                <option value="final">{t('status.final')}</option>
              </select>
              {characters.length > 0 && (
                <select className="sb-select" value={charFilter} onChange={(e) => setCharFilter(e.target.value)} aria-label={t('storyboardView.allCharacters')}>
                  <option value="all">{t('storyboardView.allCharacters')}</option>
                  {characters.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              )}
              {locations.length > 0 && (
                <select className="sb-select" value={locFilter} onChange={(e) => setLocFilter(e.target.value)} aria-label={t('storyboardView.allLocations')}>
                  <option value="all">{t('storyboardView.allLocations')}</option>
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </select>
              )}
              {activeFilterCount > 0 && (
                <button type="button" className="sb-bar-btn" onClick={clearFilters}>
                  <X size={12} />
                  <span>{tt("auto.03147dbc")}</span>
                </button>
              )}
              <div style={{ flex: 1 }} />
              <label
                title={t('storyboardView.chapterGoalLabel')}
                style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--text-muted)' }}
              >
                <Target size={13} color="var(--text-faint)" aria-hidden="true" />
                <span>{t('storyboardView.chapterGoalLabel')}</span>
                <input
                  type="number"
                  min={100}
                  step={500}
                  key={chapterWordGoal}
                  defaultValue={chapterWordGoal}
                  onBlur={(e) => setChapterWordGoal(Number(e.target.value))}
                  onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
                  aria-label={t('storyboardView.chapterGoalLabel')}
                  style={{ width: 64, border: 'none', borderBottom: '1px solid var(--border-subtle)', background: 'transparent', color: 'var(--text-main)', fontSize: 12, textAlign: 'right', outline: 'none' }}
                />
                <span>{t('storyboardView.chapterGoalUnit')}</span>
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Main Storyboard Canvas / Columns */}
      <div
        style={{
          flex: 1,
          overflowX: 'auto',
          overflowY: 'hidden',
          display: 'flex',
          padding: '16px',
          gap: '16px'
        }}
      >
        {chapters.length === 0 ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              margin: 'auto',
              color: 'var(--text-muted)',
              gap: '12px'
            }}
          >
            <BookOpen size={36} color="var(--text-faint)" />
            <div style={{ fontSize: '15px', fontWeight: 600 }}>{t('storyboardView.noChaptersTitle')}</div>
            <p style={{ fontSize: '13px', color: 'var(--text-faint)', maxWidth: '360px', textAlign: 'center' }}>
              {t('storyboardView.noChaptersDesc')}
            </p>
            <button
              onClick={() => setIsNewChapterOpen(true)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 14px',
                borderRadius: '6px',
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
                fontWeight: 600,
                fontSize: '13px',
                cursor: 'pointer',
                border: 'none'
              }}
            >
              <Plus size={15} />
              <span>{t('storyboardView.createChapter')}</span>
            </button>
          </div>
        ) : (
          <>
            {chapters.map((chapter, chapIdx) => {
            if (chapterFilter !== 'all' && chapter.id !== chapterFilter) return null

            const isCollapsed = !!collapsedChapters[chapter.id]
            const chapterScenes = filteredScenesByChapter[chapter.id] || []
            const rawScenes = scenesRecord[chapter.id] || []
            const chapWords = rawScenes.reduce((acc, s) => acc + calculateWordCount(s.body || ''), 0)
            const isColumnDropTarget = dropChapterTarget === chapter.id

            return (
              <div
                key={chapter.id}
                data-m
                onDragOver={(e) => handleDragOverColumn(e, chapter.id)}
                onDrop={(e) => handleDropOnColumn(e, chapter.id)}
                style={{
                  width: isCollapsed ? '60px' : isCompact ? '260px' : '310px',
                  minWidth: isCollapsed ? '60px' : isCompact ? '260px' : '310px',
                  display: 'flex',
                  flexDirection: 'column',
                  backgroundColor: isColumnDropTarget ? 'var(--bg-surface-active)' : 'var(--bg-canvas)',
                  border: isColumnDropTarget ? '1.5px dashed var(--accent)' : '1px solid var(--border-subtle)',
                  borderRadius: '8px',
                  maxHeight: '100%',
                  transition: 'width 0.2s ease, border-color 0.15s ease',
                  flexShrink: 0
                }}
              >
                {/* Chapter Column Header */}
                <div
                  style={{
                    padding: '10px 12px',
                    borderBottom: '1px solid var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface)',
                    borderTopLeftRadius: '7px',
                    borderTopRightRadius: '7px',
                    display: 'flex',
                    flexDirection: isCollapsed ? 'column' : 'row',
                    alignItems: isCollapsed ? 'center' : 'center',
                    justifyContent: 'space-between',
                    gap: '6px',
                    userSelect: 'none'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden', flex: 1 }}>
                    <button
                      onClick={() => toggleCollapse(chapter.id)}
                      title={isCollapsed ? tt('boardUi.expand') : tt('boardUi.collapse')}
                      style={{
                        color: 'var(--text-faint)',
                        backgroundColor: 'transparent',
                        border: 'none',
                        display: 'flex',
                        alignItems: 'center',
                        cursor: 'pointer',
                        padding: '2px'
                      }}
                    >
                      {isCollapsed ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
                    </button>

                    {!isCollapsed && (
                      <div style={{ overflow: 'hidden', flex: 1 }}>
                        {renamingChapterId === chapter.id ? (
                          <input
                            type="text"
                            value={renamingTitle}
                            onChange={(e) => setRenamingTitle(e.target.value)}
                            onBlur={() => finishRenamingChapter(chapter.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') finishRenamingChapter(chapter.id)
                              if (e.key === 'Escape') setRenamingChapterId(null)
                            }}
                            autoFocus
                            style={{
                              fontSize: '13px',
                              fontWeight: 700,
                              color: 'var(--text-main)',
                              backgroundColor: 'var(--bg-canvas)',
                              border: '1px solid var(--accent)',
                              borderRadius: '4px',
                              padding: '2px 6px',
                              width: '100%',
                              outline: 'none'
                            }}
                          />
                        ) : (
                          <div
                            onDoubleClick={() => startRenamingChapter(chapter)}
                            title={tt('boardUi.rename')}
                            style={{
                              fontSize: '13px',
                              fontWeight: 700,
                              color: 'var(--text-main)',
                              cursor: 'text'
                            }}
                            className="truncate"
                          >
                            {chapter.title}
                          </div>
                        )}
                        <div style={{ fontSize: '10.5px', color: 'var(--text-faint)', marginTop: '2px' }}>
                          {t('storyboardView.scenesCount', { count: chapterScenes.length })} · {t('storyboardView.wordsCount', { count: chapWords.toLocaleString() })}
                        </div>
                        {/* Chapter Word Target Progress Bar */}
                        <div
                          title={t('storyboardView.chapterGoalProgress', { goal: chapterWordGoal.toLocaleString(), percent: Math.min(100, Math.round((chapWords / chapterWordGoal) * 100)) })}
                          style={{
                            width: '100%',
                            height: '3px',
                            backgroundColor: 'var(--border-subtle)',
                            borderRadius: '2px',
                            marginTop: '5px',
                            overflow: 'hidden'
                          }}
                        >
                          <div
                            style={{
                              width: `${Math.min(100, Math.round((chapWords / chapterWordGoal) * 100))}%`,
                              height: '100%',
                              backgroundColor: chapWords >= chapterWordGoal ? 'var(--gold, var(--accent))' : 'var(--accent)',
                              transition: 'width 0.3s ease'
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {!isCollapsed && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                      {/* Move chapter left */}
                      {chapIdx > 0 && (
                        <button
                          onClick={() => handleMoveChapter(chapter.id, 'left')}
                          title={tt('boardUi.moveLeft')}
                          style={{
                            padding: '3px',
                            color: 'var(--text-faint)',
                            backgroundColor: 'transparent',
                            border: 'none',
                            cursor: 'pointer',
                            borderRadius: '3px',
                            display: 'flex',
                            alignItems: 'center'
                          }}
                        >
                          <MoveLeft size={12} />
                        </button>
                      )}

                      {/* Move chapter right */}
                      {chapIdx < chapters.length - 1 && (
                        <button
                          onClick={() => handleMoveChapter(chapter.id, 'right')}
                          title={tt('boardUi.moveRight')}
                          style={{
                            padding: '3px',
                            color: 'var(--text-faint)',
                            backgroundColor: 'transparent',
                            border: 'none',
                            cursor: 'pointer',
                            borderRadius: '3px',
                            display: 'flex',
                            alignItems: 'center'
                          }}
                        >
                          <MoveRight size={12} />
                        </button>
                      )}

                      {/* Add scene quick button */}
                      <button
                        onClick={() => quickCreateScene(chapter.id)}
                        title={tt('boardUi.quickScene')}
                        style={{
                          padding: '3px 6px',
                          borderRadius: '4px',
                          backgroundColor: 'var(--accent-dim)',
                          color: 'var(--accent)',
                          border: 'none',
                          fontSize: '11px',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '2px'
                        }}
                      >
                        <Plus size={12} />
                      </button>
                    </div>
                  )}

                  {/* Collapsed vertical text */}
                  {isCollapsed && (
                    <div
                      style={{
                        writingMode: 'vertical-rl',
                        transform: 'rotate(180deg)',
                        fontSize: '12px',
                        fontWeight: 600,
                        color: 'var(--text-muted)',
                        marginTop: '12px',
                        letterSpacing: '0.04em'
                      }}
                    >
                      {chapter.title} ({rawScenes.length})
                    </div>
                  )}
                </div>

                {/* Column Cards Container */}
                {!isCollapsed && (
                  <div
                    style={{
                      flex: 1,
                      overflowY: 'auto',
                      padding: '10px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px'
                    }}
                  >
                    {chapterScenes.map((scene) => {
                      const isDropTarget = dropTargetInfo?.sceneId === scene.id
                      const dropPos = isDropTarget ? dropTargetInfo.position : null

                      return (
                        <StoryboardCard
                          key={scene.id}
                          scene={scene}
                          chapter={chapter}
                          chapters={chapters}
                          characters={characters}
                          locations={locations}
                          isCompact={isCompact}
                          isSelected={selectedSceneId === scene.id}
                          onSelect={(sId) => setSelectedSceneId(sId)}
                          onOpenInEditor={handleOpenInEditor}
                          onUpdateScene={updateScene}
                          onDuplicateScene={duplicateScene}
                          onDeleteScene={deleteScene}
                          onMoveSceneToChapter={moveSceneToChapter}
                          onDragStart={handleDragStart}
                          onDragOver={handleDragOverScene}
                          onDragLeave={handleDragLeaveScene}
                          onDrop={handleDropOnScene}
                          isDropTarget={isDropTarget}
                          dropPosition={dropPos}
                        />
                      )
                    })}

                    {chapterScenes.length === 0 && (
                      <div
                        style={{
                          padding: '24px 12px',
                          textAlign: 'center',
                          borderRadius: '6px',
                          border: '1px dashed var(--border-subtle)',
                          color: 'var(--text-faint)',
                          fontSize: '12px'
                        }}
                      >
                        <p style={{ margin: '0 0 8px 0' }}>{t('storyboardView.noScenesInChapter')}</p>
                        <button
                          onClick={() => quickCreateScene(chapter.id)}
                          style={{
                            fontSize: '11px',
                            color: 'var(--accent)',
                            backgroundColor: 'transparent',
                            border: 'none',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}
                        >
                          <Plus size={12} />
                          <span>{t('storyboardView.newScene')}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}

          {chapters.length > 0 && (
            <div
              onClick={() => setIsNewChapterOpen(true)}
              style={{
                width: isCompact ? '200px' : '240px',
                minWidth: isCompact ? '200px' : '240px',
                height: '130px',
                borderRadius: '8px',
                border: '1px dashed var(--border-subtle)',
                backgroundColor: 'rgba(255, 255, 255, 0.02)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                cursor: 'pointer',
                color: 'var(--text-muted)',
                transition: 'all 0.15s ease',
                flexShrink: 0
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = 'var(--accent)';
                e.currentTarget.style.color = 'var(--accent)';
                e.currentTarget.style.backgroundColor = 'var(--accent-dim, rgba(var(--accent-rgb), 0.06))';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = 'var(--border-subtle)';
                e.currentTarget.style.color = 'var(--text-muted)';
                e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.02)';
              }}
            >
              <Plus size={20} />
              <span style={{ fontSize: '13px', fontWeight: 600 }}>{tt("auto.8ac42e65")}</span>
            </div>
          )}
          </>
        )}
      </div>

      {/* New Chapter Modal */}
      <CreateChapterModal
        isOpen={isNewChapterOpen}
        onClose={() => setIsNewChapterOpen(false)}
      />

      {/* New Scene Modal */}
      <CreateSceneModal
        isOpen={!!sceneModalChapterId}
        onClose={() => setSceneModalChapterId(null)}
        chapterId={sceneModalChapterId}
      />

      {/* Delete Chapter Modal */}
      {deleteChapterTarget && (
        <DeleteConfirmationModal
          isOpen={true}
          title={t("ui.deleteItem", { type: t("ui.typeChapter") })}
          itemName={deleteChapterTarget.title}
          itemType="Chapter"
          warningMessage={t("ui.deleteChapterWarn")}
          onConfirm={async () => {
            await deleteChapter(deleteChapterTarget.id)
            setDeleteChapterTarget(null)
          }}
          onClose={() => setDeleteChapterTarget(null)}
        />
      )}
    </div>
  )
}
