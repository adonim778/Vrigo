import React, { useState, useEffect, useRef, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { useProjectStore } from '../../store/projectStore'
import { useUiStore } from '../../store/uiStore'
import { searchIndex, SearchCategory, SearchResult } from '../../../../shared/search/SearchService'
import {
  buildTurkishSearchRegex,
  buildExactStandaloneRegex,
  countMatchesInString,
  countMatchesInAST,
  extractVariationsFromString,
  extractVariationsFromAST
} from '../../../../shared/search/searchReplaceUtils'
import { ConfirmModal } from '../common/ConfirmModal'
import { useTranslation, tt } from '../../i18n/i18nStore'
import {
  Search,
  Replace,
  Sparkles,
  X,
  FileText,
  Users,
  MapPin,
  Lightbulb,
  Globe,
  Clock,
  CornerDownLeft,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  CheckCircle2
} from 'lucide-react'

type SearchModalMode = 'search' | 'replace' | 'clean'
type SearchScope = 'all' | 'chapter' | 'scene'

const CATEGORY_TABS: { id: SearchCategory; label: string; icon: React.ReactNode }[] = [
  { id: 'all', get label() { return tt('searchUi.scope.all') }, icon: <Search size={12} /> },
  { id: 'manuscript', get label() { return tt('searchUi.scope.manuscript') }, icon: <FileText size={12} /> },
  { id: 'characters', get label() { return tt('searchUi.scope.characters') }, icon: <Users size={12} /> },
  { id: 'locations', get label() { return tt('searchUi.scope.locations') }, icon: <MapPin size={12} /> },
  { id: 'ideas', get label() { return tt('searchUi.scope.ideas') }, icon: <Lightbulb size={12} /> },
  { id: 'notes', get label() { return tt('searchUi.scope.notes') }, icon: <FileText size={12} /> },
  { id: 'world', get label() { return tt('searchUi.scope.world') }, icon: <Globe size={12} /> },
  { id: 'timeline', get label() { return tt('searchUi.scope.timeline') }, icon: <Clock size={12} /> }
]

export const SearchModal: React.FC = () => {
  const { t } = useTranslation()
  const { isSearchOpen, closeSearch, setSearchHighlightQuery, clearSearchHighlightQuery } = useUiStore()
  const project = useProjectStore((s) => s.project)
  const activeChapterId = useProjectStore((s) => s.activeChapterId)
  const activeSceneId = useProjectStore((s) => s.activeSceneId)
  const navigateToEntity = useProjectStore((s) => s.navigateToEntity)

  const batchReplaceInManuscript = useProjectStore((s) => s.batchReplaceInManuscript)
  const batchCleanManuscript = useProjectStore((s) => s.batchCleanManuscript)
  const undoLastBatchSnapshot = useProjectStore((s) => s.undoLastBatchSnapshot)
  const lastBatchSnapshotId = useProjectStore((s) => s.lastBatchSnapshotId)

  // Mode: search | replace | clean
  const [mode, setMode] = useState<SearchModalMode>('search')

  // Search Mode States
  const [query, setQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<SearchCategory>('all')
  const [selectedIndex, setSelectedIndex] = useState(0)

  // Replace Mode States
  const [findText, setFindText] = useState('')
  const [replaceText, setReplaceText] = useState('')
  const [scope, setScope] = useState<SearchScope>('all')
  const [wholeWord, setWholeWord] = useState(true)
  const [matchSuffixes, setMatchSuffixes] = useState(true)
  const [caseSensitive, setCaseSensitive] = useState(false)
  const [selectedMatchIndex, setSelectedMatchIndex] = useState(0)

  // Confirmation Modal States
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean
    title: string
    message: React.ReactNode
    confirmLabel: string
    variant: 'danger' | 'primary'
    onConfirm: () => Promise<void>
  }>({
    isOpen: false,
    title: '',
    message: '',
    confirmLabel: '',
    variant: 'primary',
    onConfirm: async () => {}
  })

  // Status message (e.g. replaced count, undo success)
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'info' | 'error'
    text: string
    canUndo?: boolean
  } | null>(null)

  const inputRef = useRef<HTMLInputElement>(null)
  const findInputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  // Re-index only when search modal is actively open and project changes
  useEffect(() => {
    if (project && isSearchOpen) {
      searchIndex.buildIndex(project)
    }
  }, [project, isSearchOpen])

  // Focus input when modal opens or mode changes
  useEffect(() => {
    if (isSearchOpen) {
      setSelectedIndex(0)
      setStatusBanner(null)
      setTimeout(() => {
        if (mode === 'search') {
          inputRef.current?.focus()
        } else if (mode === 'replace') {
          findInputRef.current?.focus()
        }
      }, 50)
    }
  }, [isSearchOpen, mode])

  // Global Search results
  const results = useMemo(() => {
    if (mode !== 'search' || !query.trim()) return []
    return searchIndex.search(query, selectedCategory, 40)
  }, [mode, query, selectedCategory, project])

  // Reset selectedIndex when results change
  useEffect(() => {
    setSelectedIndex(0)
  }, [results])

  // Scroll active item into view in search mode
  useEffect(() => {
    if (listRef.current && mode === 'search') {
      const activeEl = listRef.current.children[selectedIndex] as HTMLElement
      if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest' })
      }
    }
  }, [selectedIndex, mode])

  // Manuscript matches & distinct variations for Find & Replace
  const { replaceMatches, variations, exactMatchesCount } = useMemo(() => {
    if (mode !== 'replace' || !findText.trim() || !project) {
      return { replaceMatches: [], variations: {}, exactMatchesCount: 0 }
    }

    const searchRegex = buildTurkishSearchRegex(findText, {
      wholeWord,
      matchSuffixes,
      caseSensitive
    })
    const exactRegex = wholeWord
      ? buildExactStandaloneRegex(findText, { caseSensitive })
      : buildTurkishSearchRegex(findText, { wholeWord: false, caseSensitive })

    if (!searchRegex) {
      return { replaceMatches: [], variations: {}, exactMatchesCount: 0 }
    }

    const list: Array<{
      chapterId: string
      chapterTitle: string
      sceneId: string
      sceneTitle: string
      count: number
      exactCount: number
      variations: Record<string, number>
      snippet: string
    }> = []

    const globalVars: Record<string, number> = {}
    let totalExact = 0

    for (const chap of project.chapters) {
      if (scope === 'chapter' && chap.id !== activeChapterId) continue

      const scenes = project.scenes[chap.id] || []
      for (const scn of scenes) {
        if (scope === 'scene' && scn.id !== activeSceneId) continue

        let count = 0
        let exactCount = 0
        let sceneVars: Record<string, number> = {}

        if (scn.content) {
          count = countMatchesInAST(scn.content, searchRegex)
          exactCount = exactRegex ? countMatchesInAST(scn.content, exactRegex) : count
          sceneVars = extractVariationsFromAST(scn.content, searchRegex)
        } else {
          count = countMatchesInString(scn.body || '', searchRegex)
          exactCount = exactRegex ? countMatchesInString(scn.body || '', exactRegex) : count
          sceneVars = extractVariationsFromString(scn.body || '', searchRegex)
        }

        if (count > 0) {
          totalExact += exactCount
          for (const [k, v] of Object.entries(sceneVars)) {
            globalVars[k] = (globalVars[k] || 0) + v
          }

          // Extract snippet
          const body = scn.body || ''
          const matchIdx = body.search(searchRegex)
          let snippet = ''
          if (matchIdx !== -1) {
            const start = Math.max(0, matchIdx - 35)
            const end = Math.min(body.length, matchIdx + findText.length + 55)
            snippet = (start > 0 ? '…' : '') + body.substring(start, end).replace(/\s+/g, ' ') + (end < body.length ? '…' : '')
          } else {
            snippet = body.substring(0, 80).replace(/\s+/g, ' ') + '…'
          }

          list.push({
            chapterId: chap.id,
            chapterTitle: chap.title,
            sceneId: scn.id,
            sceneTitle: scn.title,
            count,
            exactCount,
            variations: sceneVars,
            snippet
          })
        }
      }
    }

    return { replaceMatches: list, variations: globalVars, exactMatchesCount: totalExact }
  }, [mode, findText, scope, wholeWord, matchSuffixes, caseSensitive, project, activeChapterId, activeSceneId])

  const totalReplaceMatches = useMemo(() => {
    return replaceMatches.reduce((acc, curr) => acc + curr.count, 0)
  }, [replaceMatches])

  const handleSelectResult = (result: SearchResult) => {
    const { section, chapterId, sceneId, entityId } = result.targetRef
    navigateToEntity(section, chapterId, sceneId, entityId)
    if (section === 'manuscript' && sceneId && query.trim()) {
      setSearchHighlightQuery(query.trim())
    }
    closeSearch()
  }

  const handleSelectReplaceMatch = (m: (typeof replaceMatches)[0]) => {
    // Navigate without stealing focus to background editor while modal is active
    navigateToEntity('manuscript', m.chapterId, m.sceneId)
  }

  // Action: Replace single match (current active selection or first match)
  const handleReplaceSingle = async (e?: React.MouseEvent, overrideMatch?: (typeof replaceMatches)[0]) => {
    if (e) {
      e.stopPropagation()
      e.preventDefault()
    }
    if (replaceMatches.length === 0) return
    const targetMatch = overrideMatch || replaceMatches[selectedMatchIndex] || replaceMatches[0]

    const result = await batchReplaceInManuscript({
      findText,
      replaceText,
      scope: 'scene',
      chapterId: targetMatch.chapterId,
      sceneId: targetMatch.sceneId,
      wholeWord,
      matchSuffixes: false,
      caseSensitive
    })

    if (result && result.totalReplacements > 0) {
      setStatusBanner({
        type: 'success',
        text: `1 ${t('searchReplace.matchesFound', 'eşleşme değiştirildi.')}`,
        canUndo: true
      })
    }
  }

  // Action: Replace All with ConfirmModal
  const handleReplaceAllClick = (e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation()
      e.preventDefault()
    }
    if (totalReplaceMatches === 0) return

    const targetReplaceCount = exactMatchesCount > 0 ? exactMatchesCount : totalReplaceMatches
    const variationKeys = Object.keys(variations).filter((v) => v !== findText)

    setConfirmModal({
      isOpen: true,
      title: t('searchReplace.confirmReplaceAllTitle', 'Toplu Değiştirmeyi Onayla'),
      variant: 'primary',
      confirmLabel: t('searchReplace.replaceAllBtn', 'Tümünü Değiştir'),
      message: (
        <div>
          <p style={{ margin: '0 0 8px 0', lineHeight: 1.5 }}>
            {tt('searchReplace.confirmSummary', undefined, { count: targetReplaceCount, find: findText, replace: replaceText })}
          </p>
          {variationKeys.length > 0 && (
            <p style={{ margin: '0 0 10px 0', fontSize: '12px', color: 'var(--text-muted)', lineHeight: 1.4 }}>
              <em>{tt('searchReplace.variationsNote', undefined, { list: variationKeys.slice(0, 4).join(', ') + (variationKeys.length > 4 ? tt('searchReplace.etc') : '') })}</em>
            </p>
          )}
          <div
            style={{
              padding: '8px 12px',
              backgroundColor: 'var(--bg-canvas)',
              borderRadius: '6px',
              fontSize: '12.5px',
              border: '1px solid var(--border-subtle)'
            }}
          >
            <div>
              <span style={{ color: 'var(--text-muted)' }}>{t('searchReplace.findLabel', 'Bul')}: </span>
              <strong style={{ color: 'var(--accent)' }}>"{findText}"</strong>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)' }}>{t('searchReplace.replaceLabel', 'Değiştir')}: </span>
              <strong style={{ color: 'var(--severity-low, #10b981)' }}>"{replaceText}"</strong>
            </div>
          </div>
        </div>
      ),
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }))
        const res = await batchReplaceInManuscript({
          findText,
          replaceText,
          scope,
          chapterId: activeChapterId || undefined,
          sceneId: activeSceneId || undefined,
          wholeWord,
          matchSuffixes: false,
          caseSensitive
        })

        if (res) {
          setStatusBanner({
            type: 'success',
            text: `${res.totalReplacements} ${t('searchReplace.replaceAllSuccess', 'kelime başarıyla değiştirildi.')} (${res.affectedScenes} ${t('searchReplace.scenesAffected', 'sahne etkilendi')})`,
            canUndo: true
          })
        }
      }
    })
  }

  // Action: Text Cleaning Click
  const handleCleanClick = (cleanType: 'extra_blank_lines' | 'excessive_spaces', e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation()
      e.preventDefault()
    }
    const isBlank = cleanType === 'extra_blank_lines'
    const title = isBlank
      ? t('searchReplace.cleanExtraBlankLinesTitle', 'Ekstra Boş Satırları Temizle')
      : t('searchReplace.cleanExcessiveSpacesTitle', 'Gereksiz Boşlukları Temizle')

    const message = isBlank
      ? t('searchReplace.confirmCleanBlankLinesMsg', "Gereksiz boş satırlar temizlenecek. Öncesinde güvenlik snapshot'ı alınacaktır. Devam etmek istiyor musunuz?")
      : t('searchReplace.confirmCleanSpacesMsg', "Gereksiz ardışık boşluklar temizlenecek. Öncesinde güvenlik snapshot'ı alınacaktır. Devam etmek istiyor musunuz?")

    setConfirmModal({
      isOpen: true,
      title,
      variant: 'primary',
      confirmLabel: t('searchReplace.cleanBtn', 'Temizle'),
      message,
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }))
        const res = await batchCleanManuscript({
          cleanType,
          scope,
          chapterId: activeChapterId || undefined,
          sceneId: activeSceneId || undefined
        })

        if (res) {
          setStatusBanner({
            type: 'success',
            text: `${t('searchReplace.cleanSuccess', 'Temizleme işlemi başarıyla tamamlandı.')} (${res.cleanedCount} öğe, ${res.affectedScenes} sahne)`,
            canUndo: true
          })
        }
      }
    })
  }

  // Action: Undo Last Batch Operation
  const handleUndo = async () => {
    const success = await undoLastBatchSnapshot()
    if (success) {
      setStatusBanner({
        type: 'info',
        text: t('searchReplace.undoSuccess', 'Yapılan değişiklikler önceki anlık görüntüye başarıyla geri döndürüldü.'),
        canUndo: false
      })
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      closeSearch()
    } else if (mode === 'search') {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        if (results.length > 0) {
          setSelectedIndex((prev) => (prev + 1) % results.length)
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        if (results.length > 0) {
          setSelectedIndex((prev) => (prev - 1 + results.length) % results.length)
        }
      } else if (e.key === 'Enter') {
        e.preventDefault()
        if (results.length > 0 && results[selectedIndex]) {
          handleSelectResult(results[selectedIndex])
        }
      }
    }
  }

  const getCategoryBadge = (cat: SearchCategory) => {
    switch (cat) {
      case 'manuscript':
        return { label: tt('searchUi.kind.prose'), color: 'var(--accent)' }
      case 'characters':
        return { label: tt('searchUi.kind.character'), color: 'var(--highlight-character, #10b981)' }
      case 'locations':
        return { label: tt('searchUi.kind.location'), color: 'var(--severity-medium, #f59e0b)' }
      case 'ideas':
        return { label: tt('searchUi.kind.idea'), color: '#8b5cf6' }
      case 'notes':
        return { label: tt('searchUi.kind.note'), color: '#06b6d4' }
      case 'world':
        return { label: tt('searchUi.scope.world'), color: '#ec4899' }
      case 'timeline':
        return { label: tt('searchUi.scope.timeline'), color: '#3b82f6' }
      default:
        return { label: tt('searchUi.kind.item'), color: 'var(--text-muted)' }
    }
  }

  if (!isSearchOpen || typeof document === 'undefined') return null

  const searchModalContent = (
    <>
      <div
        style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.55)',
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'center',
          paddingTop: '9vh',
          zIndex: 2000,
          backdropFilter: 'blur(4px)',
          pointerEvents: 'auto'
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            e.stopPropagation()
            closeSearch()
          }
        }}
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) e.stopPropagation()
        }}
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) e.stopPropagation()
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={
            mode === 'search'
              ? t('searchReplace.tabSearch', 'Genel Arama')
              : mode === 'replace'
                ? t('searchReplace.tabFindReplace', 'Bul & Değiştir')
                : t('searchReplace.tabCleanText', 'Metin Temizleme')
          }
          style={{
            width: '100%',
            maxWidth: '680px',
            backgroundColor: 'var(--bg-surface)',
            borderRadius: '10px',
            border: '1px solid var(--border-subtle)',
            boxShadow: '0 25px 40px -10px rgba(0, 0, 0, 0.35), 0 10px 15px -5px rgba(0, 0, 0, 0.2)',
            display: 'flex',
            flexDirection: 'column',
            maxHeight: '78vh',
            overflow: 'hidden',
            pointerEvents: 'auto'
          }}
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={handleKeyDown}
        >
          {/* Top Mode Header Tabs */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '8px 14px',
              backgroundColor: 'var(--bg-canvas)',
              borderBottom: '1px solid var(--border-subtle)'
            }}
          >
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                data-testid="tab-global-search"
                onClick={() => setMode('search')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 12px',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: mode === 'search' ? 600 : 500,
                  backgroundColor: mode === 'search' ? 'var(--bg-surface)' : 'transparent',
                  color: mode === 'search' ? 'var(--accent)' : 'var(--text-muted)',
                  border: '1px solid',
                  borderColor: mode === 'search' ? 'var(--border-subtle)' : 'transparent',
                  cursor: 'pointer'
                }}
              >
                <Search size={13} />
                <span>{t('searchReplace.tabSearch', 'Genel Arama')}</span>
              </button>

              <button
                type="button"
                data-testid="tab-find-replace"
                onClick={() => setMode('replace')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 12px',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: mode === 'replace' ? 600 : 500,
                  backgroundColor: mode === 'replace' ? 'var(--bg-surface)' : 'transparent',
                  color: mode === 'replace' ? 'var(--accent)' : 'var(--text-muted)',
                  border: '1px solid',
                  borderColor: mode === 'replace' ? 'var(--border-subtle)' : 'transparent',
                  cursor: 'pointer'
                }}
              >
                <Replace size={13} />
                <span>{t('searchReplace.tabFindReplace', 'Bul & Değiştir')}</span>
              </button>

              <button
                type="button"
                data-testid="tab-clean-text"
                onClick={() => setMode('clean')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 12px',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: mode === 'clean' ? 600 : 500,
                  backgroundColor: mode === 'clean' ? 'var(--bg-surface)' : 'transparent',
                  color: mode === 'clean' ? 'var(--accent)' : 'var(--text-muted)',
                  border: '1px solid',
                  borderColor: mode === 'clean' ? 'var(--border-subtle)' : 'transparent',
                  cursor: 'pointer'
                }}
              >
                <Sparkles size={13} />
                <span>{t('searchReplace.tabCleanText', 'Metin Temizleme')}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={closeSearch}
              style={{
                color: 'var(--text-faint)',
                padding: '4px',
                borderRadius: '4px',
                display: 'flex',
                alignItems: 'center',
                cursor: 'pointer'
              }}
            >
              <X size={15} />
            </button>
          </div>

          {/* Status / Notification Banner */}
          {statusBanner && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 16px',
                backgroundColor:
                  statusBanner.type === 'success'
                    ? 'var(--accent-dim)'
                    : 'var(--bg-canvas)',
                borderBottom: '1px solid var(--border-subtle)',
                fontSize: '12px',
                color: 'var(--text-main)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <CheckCircle2 size={14} color="var(--accent)" />
                <span>{statusBanner.text}</span>
              </div>

              {statusBanner.canUndo && lastBatchSnapshotId && (
                <button
                  type="button"
                  data-testid="undo-batch-btn"
                  onClick={handleUndo}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '3px 8px',
                    borderRadius: '4px',
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--accent)',
                    fontWeight: 600,
                    cursor: 'pointer',
                    fontSize: '11px'
                  }}
                >
                  <RotateCcw size={12} />
                  <span>{t('searchReplace.undoBtn', 'Geri Al (Undo)')}</span>
                </button>
              )}
            </div>
          )}

          {/* ================= MODE 1: GLOBAL SEARCH ================= */}
          {mode === 'search' && (
            <>
              {/* Search Input Bar */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  padding: '14px 18px',
                  borderBottom: '1px solid var(--border-subtle)',
                  gap: '12px'
                }}
              >
                <Search size={18} color="var(--accent)" />
                <input
                  ref={inputRef}
                  type="text"
                  role="combobox"
                  aria-label={tt('searchUi.dialog')}
                  aria-expanded={results.length > 0}
                  aria-controls="vrigo-search-listbox"
                  aria-activedescendant={results.length > 0 ? `vrigo-search-option-${selectedIndex}` : undefined}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={tt('searchUi.placeholder')}
                  style={{
                    flex: 1,
                    fontSize: '15px',
                    color: 'var(--text-main)',
                    backgroundColor: 'transparent',
                    border: 'none',
                    outline: 'none',
                    fontFamily: 'inherit'
                  }}
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('')
                      clearSearchHighlightQuery()
                    }}
                    style={{
                      color: 'var(--text-faint)',
                      padding: '2px',
                      display: 'flex',
                      alignItems: 'center'
                    }}
                  >
                    <X size={15} />
                  </button>
                )}
                <span
                  style={{
                    fontSize: '10px',
                    padding: '2px 6px',
                    borderRadius: '4px',
                    backgroundColor: 'var(--bg-canvas)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-faint)'
                  }}
                >
                  ESC
                </span>
              </div>

              {/* Category Filters Bar */}
              <div
                style={{
                  display: 'flex',
                  gap: '4px',
                  padding: '8px 16px',
                  backgroundColor: 'var(--bg-canvas)',
                  borderBottom: '1px solid var(--border-subtle)',
                  overflowX: 'auto'
                }}
              >
                {CATEGORY_TABS.map((tab) => {
                  const isSelected = selectedCategory === tab.id
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSelectedCategory(tab.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '3px 9px',
                        borderRadius: '12px',
                        fontSize: '11px',
                        fontWeight: isSelected ? 600 : 400,
                        backgroundColor: isSelected ? 'var(--bg-surface)' : 'transparent',
                        color: isSelected ? 'var(--accent)' : 'var(--text-muted)',
                        border: '1px solid',
                        borderColor: isSelected ? 'var(--border-subtle)' : 'transparent',
                        cursor: 'pointer'
                      }}
                    >
                      {tab.icon}
                      <span>{tab.label}</span>
                    </button>
                  )
                })}
              </div>

              {/* Search Results List */}
              <div
                ref={listRef}
                role="listbox"
                id="vrigo-search-listbox"
                aria-label={tt('searchUi.results')}
                style={{
                  flex: 1,
                  overflowY: 'auto',
                  padding: '8px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '2px'
                }}
              >
                {results.map((item, index) => {
                  const isSelected = index === selectedIndex
                  const badge = getCategoryBadge(item.category)

                  return (
                    <div
                      key={`${item.id}-${index}`}
                      role="option"
                      id={`vrigo-search-option-${index}`}
                      aria-selected={isSelected}
                      onClick={() => handleSelectResult(item)}
                      onMouseEnter={() => setSelectedIndex(index)}
                      style={{
                        padding: '10px 14px',
                        borderRadius: '6px',
                        backgroundColor: isSelected ? 'var(--bg-surface-active)' : 'transparent',
                        border: '1px solid',
                        borderColor: isSelected ? 'var(--border-subtle)' : 'transparent',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px',
                        transition: 'background-color 0.1s'
                      }}
                    >
                      {/* Header row: title, subtitle, badge */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
                          <span
                            style={{
                              fontSize: '13px',
                              fontWeight: 600,
                              color: 'var(--text-main)',
                              fontFamily: item.category === 'manuscript' ? 'var(--font-serif)' : 'inherit'
                            }}
                            className="truncate"
                          >
                            {item.title}
                          </span>
                          {item.subtitle && (
                            <span
                              style={{
                                fontSize: '11px',
                                color: 'var(--text-muted)'
                              }}
                              className="truncate"
                            >
                              — {item.subtitle}
                            </span>
                          )}
                        </div>

                        <span
                          style={{
                            fontSize: '9.5px',
                            padding: '1px 6px',
                            borderRadius: '4px',
                            backgroundColor: 'var(--bg-canvas)',
                            border: '1px solid var(--border-subtle)',
                            color: badge.color,
                            fontWeight: 600,
                            textTransform: 'none',
                            letterSpacing: '0',
                            flexShrink: 0
                          }}
                        >
                          {badge.label}
                        </span>
                      </div>

                      {/* Excerpt match row */}
                      {item.excerpt && (item.excerpt.match || item.excerpt.suffix) && (
                        <div
                          style={{
                            fontSize: '12px',
                            color: 'var(--text-muted)',
                            lineHeight: 1.45,
                            fontFamily: item.category === 'manuscript' ? 'var(--font-serif)' : 'inherit'
                          }}
                        >
                          <span>{item.excerpt.prefix}</span>
                          {item.excerpt.match && (
                            <strong
                              style={{
                                color: 'var(--text-main)',
                                backgroundColor: 'var(--accent-dim)',
                                padding: '0 2px',
                                borderRadius: '2px'
                              }}
                            >
                              {item.excerpt.match}
                            </strong>
                          )}
                          <span>{item.excerpt.suffix}</span>
                        </div>
                      )}
                    </div>
                  )
                })}

                {query.trim() && results.length === 0 && (
                  <div style={{ textAlign: 'center', padding: '36px 16px', color: 'var(--text-muted)' }}>
                    <p style={{ margin: '0 0 6px 0', fontSize: '13px' }}>
                      No matches found for <strong style={{ color: 'var(--text-main)' }}>"{query}"</strong>
                    </p>
                    <p style={{ margin: 0, fontSize: '11px', color: 'var(--text-faint)' }}>
                      Try adjusting spelling or selecting "All" categories.
                    </p>
                  </div>
                )}

                {!query.trim() && (
                  <div
                    style={{
                      padding: '24px 20px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '12px',
                      color: 'var(--text-muted)'
                    }}
                  >
                    <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-faint)', textTransform: 'none' }}>
                      {tt('searchUi.emptyTitle')}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <FileText size={14} color="var(--accent)" />
                        <span>{tt('searchUi.emptyProse')}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Users size={14} color="#10b981" />
                        <span>{tt('searchUi.emptyCharacters')}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <MapPin size={14} color="#f59e0b" />
                        <span>{tt('searchUi.emptyLocations')}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Lightbulb size={14} color="#8b5cf6" />
                        <span>{tt('searchUi.emptyIdeas')}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <FileText size={14} color="#06b6d4" />
                        <span>{tt('searchUi.emptyNotes')}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Globe size={14} color="#ec4899" />
                        <span>{tt('searchUi.emptyWorld')}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {/* ================= MODE 2: FIND & REPLACE ================= */}
          {mode === 'replace' && (
            <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
              {/* Inputs section */}
              <div
                style={{
                  padding: '16px 20px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                  borderBottom: '1px solid var(--border-subtle)',
                  backgroundColor: 'var(--bg-canvas)'
                }}
              >
                {/* Find Row */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ width: '60px', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                    {t('searchReplace.findLabel', 'Bul')}:
                  </span>
                  <div
                    style={{
                      flex: 1,
                      display: 'flex',
                      alignItems: 'center',
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '6px',
                      padding: '6px 10px',
                      gap: '8px'
                    }}
                  >
                    <Search size={14} color="var(--accent)" />
                    <input
                      ref={findInputRef}
                      type="text"
                      data-testid="find-input"
                      value={findText}
                      onChange={(e) => setFindText(e.target.value)}
                      placeholder={t('searchReplace.findPlaceholder', 'Aranacak kelime veya ifade...')}
                      style={{
                        flex: 1,
                        fontSize: '13px',
                        color: 'var(--text-main)',
                        backgroundColor: 'transparent',
                        border: 'none',
                        outline: 'none',
                        fontFamily: 'inherit'
                      }}
                    />
                    {findText && (
                      <button
                        type="button"
                        onClick={() => setFindText('')}
                        style={{ color: 'var(--text-faint)', padding: '2px', display: 'flex' }}
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Replace Row */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ width: '60px', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                    {t('searchReplace.replaceLabel', 'Değiştir')}:
                  </span>
                  <div
                    style={{
                      flex: 1,
                      display: 'flex',
                      alignItems: 'center',
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '6px',
                      padding: '6px 10px',
                      gap: '8px'
                    }}
                  >
                    <Replace size={14} color="#10b981" />
                    <input
                      type="text"
                      data-testid="replace-input"
                      value={replaceText}
                      onChange={(e) => setReplaceText(e.target.value)}
                      placeholder={t('searchReplace.replacePlaceholder', 'Yeni kelime veya ifade...')}
                      style={{
                        flex: 1,
                        fontSize: '13px',
                        color: 'var(--text-main)',
                        backgroundColor: 'transparent',
                        border: 'none',
                        outline: 'none',
                        fontFamily: 'inherit'
                      }}
                    />
                    {replaceText && (
                      <button
                        type="button"
                        onClick={() => setReplaceText('')}
                        style={{ color: 'var(--text-faint)', padding: '2px', display: 'flex' }}
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Scope & Options Row */}
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    paddingTop: '4px'
                  }}
                >
                  {/* Scope Selector */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                      {t('searchReplace.scopeLabel', 'Kapsam')}:
                    </span>
                    <select
                      value={scope}
                      data-testid="search-scope-select"
                      onChange={(e) => setScope(e.target.value as SearchScope)}
                      style={{
                        fontSize: '11.5px',
                        padding: '3px 8px',
                        borderRadius: '4px',
                        backgroundColor: 'var(--bg-surface)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-main)',
                        outline: 'none',
                        cursor: 'pointer'
                      }}
                    >
                      <option value="all">{t('searchReplace.scopeAll', 'Tüm Kitap (Tüm Bölümler)')}</option>
                      <option value="chapter">{t('searchReplace.scopeChapter', 'Mevcut Bölüm')}</option>
                      <option value="scene">{t('searchReplace.scopeScene', 'Mevcut Sahne')}</option>
                    </select>
                  </div>

                  {/* Checkboxes: WholeWord, Suffix, CaseSensitive */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '11.5px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        data-testid="checkbox-match-suffixes"
                        checked={matchSuffixes}
                        onChange={(e) => setMatchSuffixes(e.target.checked)}
                      />
                      <span title={t('searchReplace.matchSuffixesHint', "Ahmet arandığında Ahmet'in, Ahmet'e vb. eşleşir; Ahmetcan eşleşmez")}>
                        {t('searchReplace.matchSuffixes', "Türkçe Ekleri Dahil Et ('in, 'e)")}
                      </span>
                    </label>

                    <label style={{ display: 'flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        data-testid="checkbox-whole-word"
                        checked={wholeWord}
                        onChange={(e) => setWholeWord(e.target.checked)}
                      />
                      <span>{t('searchReplace.wholeWord', 'Tam Sözcük')}</span>
                    </label>

                    <label style={{ display: 'flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        data-testid="checkbox-case-sensitive"
                        checked={caseSensitive}
                        onChange={(e) => setCaseSensitive(e.target.checked)}
                      />
                      <span>{t('searchReplace.caseSensitive', 'Büyük/Küçük Harf')}</span>
                    </label>
                  </div>
                </div>

                {/* Actions Row */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '4px' }}>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    {findText.trim() ? (
                      <span data-testid="replace-match-count">
                        <strong style={{ color: 'var(--accent)' }}>{totalReplaceMatches}</strong> {t('searchReplace.matchesFound', 'eşleşme bulundu')} ({replaceMatches.length} {t('searchReplace.scenesAffected', 'sahne')})
                      </span>
                    ) : (
                      <span>{t('searchReplace.findPlaceholder', 'Aranacak kelimeyi girin...')}</span>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      data-testid="replace-current-btn"
                      disabled={totalReplaceMatches === 0}
                      onClick={handleReplaceSingle}
                      style={{
                        padding: '6px 12px',
                        fontSize: '12px',
                        fontWeight: 600,
                        borderRadius: '6px',
                        backgroundColor: 'var(--bg-surface)',
                        border: '1px solid var(--border-subtle)',
                        color: totalReplaceMatches === 0 ? 'var(--text-faint)' : 'var(--text-main)',
                        cursor: totalReplaceMatches === 0 ? 'not-allowed' : 'pointer'
                      }}
                    >
                      {t('searchReplace.replaceCurrentBtn', 'Değiştir')}
                    </button>

                    <button
                      type="button"
                      data-testid="replace-all-btn"
                      disabled={totalReplaceMatches === 0}
                      onClick={handleReplaceAllClick}
                      style={{
                        padding: '6px 14px',
                        fontSize: '12px',
                        fontWeight: 600,
                        borderRadius: '6px',
                        backgroundColor: totalReplaceMatches === 0 ? 'var(--bg-surface)' : 'var(--accent)',
                        border: '1px solid transparent',
                        color: totalReplaceMatches === 0 ? 'var(--text-faint)' : '#ffffff',
                        cursor: totalReplaceMatches === 0 ? 'not-allowed' : 'pointer'
                      }}
                    >
                      {t('searchReplace.replaceAllBtn', 'Tümünü Değiştir')}
                    </button>
                  </div>
                </div>

                {/* Match Variations Breakdown Chips */}
                {Object.keys(variations).length > 1 && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      flexWrap: 'wrap',
                      padding: '8px 12px',
                      backgroundColor: 'var(--bg-canvas)',
                      borderRadius: '6px',
                      border: '1px solid var(--border-subtle)',
                      fontSize: '11.5px',
                      marginTop: '6px'
                    }}
                  >
                    <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>
                      {t('searchReplace.variationsFound', 'Varyasyonlar:')}
                    </span>
                    {Object.entries(variations).map(([vTerm, vCount]) => {
                      const isCurrent = findText.trim() === vTerm
                      return (
                        <button
                          key={vTerm}
                          type="button"
                          data-testid={`variation-chip-${vTerm}`}
                          onClick={(e) => {
                            e.stopPropagation()
                            e.preventDefault()
                            setFindText(vTerm)
                          }}
                          onMouseDown={(e) => e.stopPropagation()}
                          title={tt('searchReplace.moveToFind', undefined, { term: vTerm })}
                          style={{
                            padding: '2px 8px',
                            borderRadius: '12px',
                            fontSize: '11px',
                            fontWeight: isCurrent ? 700 : 500,
                            backgroundColor: isCurrent ? 'var(--accent)' : 'var(--bg-surface)',
                            color: isCurrent ? '#ffffff' : 'var(--text-main)',
                            border: `1px solid ${isCurrent ? 'var(--accent)' : 'var(--border-subtle)'}`,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}
                        >
                          <span>{vTerm}</span>
                          <span style={{ opacity: 0.85, fontSize: '10px' }}>({vCount})</span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Matches List */}
              <div
                style={{
                  flex: 1,
                  overflowY: 'auto',
                  padding: '10px 16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px'
                }}
              >
                {replaceMatches.map((m, idx) => {
                  const isSelected = idx === selectedMatchIndex
                  return (
                    <div
                      key={`${m.chapterId}-${m.sceneId}-${idx}`}
                      data-testid={`replace-match-item-${idx}`}
                      role="button"
                      tabIndex={0}
                      aria-label={tt('searchReplace.matchesIn', undefined, { title: m.sceneTitle, count: m.count })}
                      onClick={(e) => {
                        e.stopPropagation()
                        setSelectedMatchIndex(idx)
                        handleSelectReplaceMatch(m)
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          setSelectedMatchIndex(idx)
                          handleSelectReplaceMatch(m)
                        }
                      }}
                      onMouseDown={(e) => e.stopPropagation()}
                      style={{
                        padding: '10px 14px',
                        borderRadius: '6px',
                        backgroundColor: isSelected ? 'var(--bg-surface-active)' : 'transparent',
                        border: '1px solid',
                        borderColor: isSelected ? 'var(--border-subtle)' : 'var(--border-subtle)',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>
                            {m.sceneTitle}
                          </span>
                          <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                            — {m.chapterTitle}
                          </span>
                        </div>

                        <span
                          style={{
                            fontSize: '11px',
                            padding: '1px 7px',
                            borderRadius: '10px',
                            backgroundColor: 'var(--accent-dim)',
                            color: 'var(--accent)',
                            fontWeight: 600
                          }}
                        >
                          {m.count} {t('searchReplace.matchCountBadge', 'eşleşme')}
                        </span>
                      </div>

                      <div
                        style={{
                          fontSize: '12px',
                          color: 'var(--text-muted)',
                          lineHeight: 1.4,
                          fontFamily: 'var(--font-serif)'
                        }}
                      >
                        {m.snippet}
                      </div>

                      {/* Scene Variations and Inline Action */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', paddingTop: '4px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                          {Object.entries(m.variations).map(([vTerm, vCount]) => (
                            <button
                              type="button"
                              key={vTerm}
                              onClick={(e) => {
                                e.stopPropagation()
                                e.preventDefault()
                                setFindText(vTerm)
                              }}
                              onMouseDown={(e) => e.stopPropagation()}
                              title={tt('searchReplace.clickToSearch', undefined, { term: vTerm })}
                              style={{
                                fontSize: '10.5px',
                                padding: '1px 6px',
                                borderRadius: '4px',
                                backgroundColor: 'var(--bg-canvas)',
                                border: '1px solid var(--border-subtle)',
                                color: 'var(--accent)',
                                cursor: 'pointer'
                              }}
                            >
                              {vTerm} ({vCount})
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          data-testid={`replace-in-scene-${idx}`}
                          onClick={(e) => handleReplaceSingle(e, m)}
                          onMouseDown={(e) => e.stopPropagation()}
                          title={tt('searchReplace.replaceInScene')}
                          style={{
                            padding: '3px 8px',
                            fontSize: '11px',
                            fontWeight: 600,
                            borderRadius: '4px',
                            backgroundColor: 'var(--bg-canvas)',
                            border: '1px solid var(--border-subtle)',
                            color: 'var(--text-main)',
                            cursor: 'pointer'
                          }}
                        >
                          {t('searchReplace.replaceThisBtn', 'Bu Sahnede Değiştir')}
                        </button>
                      </div>
                    </div>
                  )
                })}

                {findText.trim() && replaceMatches.length === 0 && (
                  <div style={{ textAlign: 'center', padding: '36px 16px', color: 'var(--text-muted)' }}>
                    <p style={{ margin: '0 0 6px 0', fontSize: '13px' }}>
                      {t('searchReplace.noMatches', 'Eşleşen sonuç bulunamadı.')}
                    </p>
                    <p style={{ margin: 0, fontSize: '11px', color: 'var(--text-faint)' }}>
                      {tt('searchReplace.tryOther')}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= MODE 3: TEXT CLEANING ================= */}
          {mode === 'clean' && (
            <div style={{ display: 'flex', flexDirection: 'column', padding: '20px', gap: '16px', flex: 1, overflowY: 'auto' }}>
              {/* Scope Selector */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '10px 14px',
                  backgroundColor: 'var(--bg-canvas)',
                  borderRadius: '6px',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                  {t('searchReplace.scopeLabel', 'Kapsam')}:
                </span>
                <select
                  value={scope}
                  data-testid="clean-scope-select"
                  onChange={(e) => setScope(e.target.value as SearchScope)}
                  style={{
                    fontSize: '12px',
                    padding: '4px 10px',
                    borderRadius: '4px',
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-main)',
                    outline: 'none',
                    cursor: 'pointer'
                  }}
                >
                  <option value="all">{t('searchReplace.scopeAll', 'Tüm Kitap (Tüm Bölümler)')}</option>
                  <option value="chapter">{t('searchReplace.scopeChapter', 'Mevcut Bölüm')}</option>
                  <option value="scene">{t('searchReplace.scopeScene', 'Mevcut Sahne')}</option>
                </select>
              </div>

              {/* Option 1: Clean Extra Blank Lines */}
              <div
                style={{
                  padding: '16px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Sparkles size={16} color="var(--accent)" />
                    <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-main)' }}>
                      {t('searchReplace.cleanExtraBlankLinesTitle', 'Ekstra Boş Satırları Temizle')}
                    </span>
                  </div>

                  <button
                    type="button"
                    data-testid="clean-blank-lines-btn"
                    onClick={(e) => handleCleanClick('extra_blank_lines', e)}
                    onMouseDown={(e) => e.stopPropagation()}
                    style={{
                      padding: '6px 14px',
                      borderRadius: '6px',
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-contrast)',
                      fontSize: '12px',
                      fontWeight: 600,
                      border: 'none',
                      cursor: 'pointer'
                    }}
                  >
                    {t('searchReplace.cleanBtn', 'Temizle')}
                  </button>
                </div>

                <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                  {t('searchReplace.cleanExtraBlankLinesDesc', 'Art arda gelen boş paragrafları ve gereksiz satır boşluklarını kaldırarak standart paragraf düzenine indirir. Sahne ayraçlarına (✦ ✦ ✦) ve başlıklara dokunulmaz.')}
                </p>
              </div>

              {/* Option 2: Clean Excessive Spaces */}
              <div
                style={{
                  padding: '16px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Sparkles size={16} color="#10b981" />
                    <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-main)' }}>
                      {t('searchReplace.cleanExcessiveSpacesTitle', 'Gereksiz Boşlukları Temizle')}
                    </span>
                  </div>

                  <button
                    type="button"
                    data-testid="clean-spaces-btn"
                    onClick={(e) => handleCleanClick('excessive_spaces', e)}
                    onMouseDown={(e) => e.stopPropagation()}
                    style={{
                      padding: '6px 14px',
                      borderRadius: '6px',
                      backgroundColor: '#10b981',
                      color: '#ffffff',
                      fontSize: '12px',
                      fontWeight: 600,
                      border: 'none',
                      cursor: 'pointer'
                    }}
                  >
                    {t('searchReplace.cleanBtn', 'Temizle')}
                  </button>
                </div>

                <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                  {t('searchReplace.cleanExcessiveSpacesDesc', 'Kelimeler arasındaki 2 veya daha fazla ardışık boşluğu tek boşluğa indirir ve satır sonu boşluklarını temizler.')}
                </p>
              </div>
            </div>
          )}

          {/* Footer shortcuts helper */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '8px 16px',
              borderTop: '1px solid var(--border-subtle)',
              backgroundColor: 'var(--bg-canvas)',
              fontSize: '11px',
              color: 'var(--text-faint)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <ArrowUp size={11} /> <ArrowDown size={11} /> {tt('searchUi.navigate')}
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <CornerDownLeft size={11} /> {tt('searchReplace.selectOpen')}
              </span>
              <span>{tt('searchReplace.escClose')}</span>
            </div>

            {mode === 'search' && results.length > 0 && (
              <span>
                {tt('searchReplace.matchCount', undefined, { count: results.length })}
              </span>
            )}
            {mode === 'replace' && (
              <span>
                {totalReplaceMatches} {t('searchReplace.matchCountBadge', 'eşleşme')}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Confirmation Modal */}
      <ConfirmModal
        isOpen={confirmModal.isOpen}
        title={confirmModal.title}
        message={confirmModal.message}
        confirmLabel={confirmModal.confirmLabel}
        variant={confirmModal.variant}
        zIndex={10000}
        onConfirm={confirmModal.onConfirm}
        onCancel={() => setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
      />
    </>
  )

  return createPortal(searchModalContent, document.body)
}

