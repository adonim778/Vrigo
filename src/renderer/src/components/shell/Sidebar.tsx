import { useAiEnabled } from '../../hooks/useAiEnabled'
import React, { useEffect, useRef, useState } from 'react'
import { ManuscriptTree } from '../manuscript/ManuscriptTree'
import { BookCover } from '../library/BookCover'
import { NavigationSection, useProjectStore } from '../../store/projectStore'
import { useUiStore } from '../../store/uiStore'
import { useSettingsStore } from '../../store/settingsStore'
import { useTranslation } from '../../i18n/i18nStore'
import { groupForSection } from './navGroups'
import {
  Sparkles, Settings as SettingsIcon, Search, ChevronLeft, ChevronRight,
  PenLine, LayoutGrid, Users, StickyNote, Clock, Activity, History, Download, FileUp, ShieldAlert, MoreHorizontal
} from 'lucide-react'

const CSS = `
.sb-btn {
  display: flex; align-items: center; justify-content: center; width: 38px; height: 38px;
  flex-shrink: 0; padding: 0; border: 0; border-radius: 9px;
  background: transparent; color: var(--text-muted); cursor: pointer;
  transition: background-color .15s ease, color .15s ease;
}
.sb-btn:hover, .sb-btn[aria-pressed='true'] { background: var(--bg-surface-hover); color: var(--text-main); }
.sb-btn[aria-current='page'] { background: var(--bg-surface-active); color: var(--text-main); }
.sb-btn:focus-visible, .sb-back:focus-visible, .sb-nav-btn:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.sb-back {
  display: flex; align-items: center; gap: 6px; align-self: flex-start;
  height: 32px; padding: 0 10px 0 6px; border: 0; border-radius: 8px;
  background: transparent; color: var(--text-muted); cursor: pointer;
  font: 500 12.5px var(--font-sans); transition: background-color .15s ease, color .15s ease;
}
.sb-back:hover { background: var(--bg-surface-hover); color: var(--text-main); }
.sb-book { display: flex; align-items: center; gap: 14px; padding: 14px 8px 4px; min-width: 0; }
.sb-book-title {
  font: 500 17px/1.25 var(--font-display); color: var(--text-main); letter-spacing: -0.01em;
  display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere;
}
.sb-book-meta { margin-top: 6px; font-size: 12px; color: var(--text-faint); font-variant-numeric: tabular-nums; }
.sb-nav { display: flex; flex-direction: column; gap: 2px; padding: 10px; border-top: 1px solid var(--border-subtle); }
.sb-nav-btn {
  display: flex; align-items: center; gap: 12px; width: 100%; height: 36px; flex-shrink: 0;
  padding: 0 10px; border: 0; border-radius: 9px; background: transparent; color: var(--text-muted);
  font: 500 13px var(--font-sans); text-align: start; cursor: pointer;
  transition: background-color .15s ease, color .15s ease;
}
.sb-nav-btn span.sb-nav-label { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.sb-nav-btn svg { flex-shrink: 0; color: var(--text-faint); transition: color .15s ease; }
.sb-nav-btn:hover, .sb-nav-btn[aria-expanded='true'] { background: var(--bg-surface-hover); color: var(--text-main); }
.sb-nav-btn[aria-current='page'] { background: var(--bg-surface-active); color: var(--text-main); }
.sb-nav-btn:hover svg, .sb-nav-btn[aria-current='page'] svg { color: var(--text-main); }
.sb-more { position: relative; }
.sb-menu {
  position: fixed; z-index: 80; min-width: 230px; padding: 6px;
  background: var(--bg-surface); border: 1px solid var(--border-strong); border-radius: 11px; box-shadow: 0 16px 40px -12px rgba(0,0,0,.55);
}
@media (max-height: 760px) {
  .sb-nav { padding: 6px 10px; gap: 1px; }
  .sb-nav-btn { height: 30px; }
}
`

const countWords = (text?: string): number => (text?.trim() ? text.trim().split(/\s+/).length : 0)

interface Entry {
  id: string
  icon: React.ReactNode
  label: string
  current: boolean
  onClick: () => void
  tour?: string
}

/** The book on top, its chapters under it, then the places inside the book. */
export const Sidebar: React.FC = () => {
  const project = useProjectStore((s) => s.project)
  const closeProject = useProjectStore((s) => s.closeProject)
  const activeSection = useProjectStore((s) => s.activeSection)
  const setActiveSection = useProjectStore((s) => s.setActiveSection)
  const { isSidebarCollapsed, toggleSidebar, isAiPanelOpen, toggleAiPanel, openSearch, openContinuityModal, openImportModal } = useUiStore()
  const { openSettings } = useSettingsStore()
  const animationsEnabled = useSettingsStore((s) => s.settings?.animationsEnabled)
  const { t } = useTranslation()
  const aiOn = useAiEnabled()

  // The "more" menu is fixed-positioned: the sidebar clips its overflow.
  const [menuAt, setMenuAt] = useState<{ left?: number; right?: number; bottom: number } | null>(null)
  const moreRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!menuAt) return
    const close = () => setMenuAt(null)
    const onDown = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) close()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', close)
    }
  }, [menuAt])

  const toggleMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (menuAt) return setMenuAt(null)
    const r = e.currentTarget.getBoundingClientRect()
    const bottom = Math.max(8, window.innerHeight - r.bottom)
    setMenuAt(document.documentElement.dir === 'rtl' ? { right: window.innerWidth - r.left + 8, bottom } : { left: r.right + 8, bottom })
  }

  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const shouldAnimate = animationsEnabled !== false && !prefersReduced

  const words = React.useMemo(
    () => (project ? Object.values(project.scenes).flat().reduce((n, s) => n + countWords(s.body), 0) : 0),
    [project]
  )

  const group = groupForSection(activeSection)?.id
  const to = (section: NavigationSection) => () => {
    setMenuAt(null)
    setActiveSection(section)
  }
  const places: Entry[] = [
    { id: 'manuscript', icon: <PenLine size={17} />, label: t('header.editor', 'Editör'), current: activeSection === 'manuscript', onClick: to('manuscript') },
    { id: 'storyboard', icon: <LayoutGrid size={17} />, label: t('navUi.board'), current: activeSection === 'storyboard', onClick: to('storyboard') },
    { id: 'characters', icon: <Users size={17} />, label: t('nav.groupCharacters', 'Karakterler'), current: group === 'characters', onClick: to('characters'), tour: 'nav-characters' },
    { id: 'cards', icon: <StickyNote size={17} />, label: t('nav.groupCards', 'Kartlar'), current: group === 'cards', onClick: to('cards'), tour: 'nav-cards' },
    { id: 'timeline', icon: <Clock size={17} />, label: t('nav.groupTimeline', 'Zaman çizelgesi'), current: group === 'timeline', onClick: to('timeline'), tour: 'nav-timeline' }
  ]
  const more: Entry[] = [
    { id: 'insights', icon: <Activity size={17} />, label: t('nav.groupInsights', 'Yazı merkezi'), current: group === 'insights', onClick: to('insights') },
    { id: 'history', icon: <History size={17} />, label: t('nav.history', 'Geçmiş'), current: group === 'history', onClick: to('snapshots') },
    { id: 'export', icon: <Download size={17} />, label: t('header.export', 'Dışa Aktar'), current: activeSection === 'export', onClick: to('export') },
    { id: 'import', icon: <FileUp size={17} />, label: t('import.title', 'İçe Aktar'), current: false, onClick: () => { setMenuAt(null); openImportModal() } },
    ...(aiOn
      ? [{ id: 'continuity', icon: <ShieldAlert size={17} />, label: t('nav.continuity', 'Tutarlılık Taraması'), current: false, onClick: () => { setMenuAt(null); openContinuityModal() } }]
      : [])
  ]
  const moreCurrent = more.find((m) => m.current)

  const back = t('header.backToLibrary', 'Kitaplığa dön')
  const tools = [
    { id: 'search', icon: <Search size={17} />, label: t('header.searchTitle', 'Genel arama (Ctrl+Shift+F)'), onClick: openSearch, tour: undefined, pressed: undefined },
    ...(aiOn
      ? [{ id: 'ai', icon: <Sparkles size={17} />, label: t('nav.aiAssistantTooltip', 'Yapay Zeka Yazı Asistanı (Ctrl+J)'), onClick: toggleAiPanel, tour: 'nav-ai', pressed: isAiPanelOpen }]
      : []),
    { id: 'settings', icon: <SettingsIcon size={17} />, label: t('nav.settings', 'Ayarlar'), onClick: () => openSettings('general'), tour: 'btn-theme', pressed: undefined }
  ]

  const buttons = tools.map((i) => (
    <button
      key={i.id}
      type="button"
      className="sb-btn"
      data-tour={i.tour}
      data-testid={`sidebar-${i.id}`}
      aria-pressed={i.pressed}
      title={i.label}
      aria-label={i.label}
      onClick={i.onClick}
    >
      {i.icon}
    </button>
  ))

  const anchor: React.CSSProperties = { position: 'absolute', inset: 0, pointerEvents: 'none' }
  const moreMenu = (railed: boolean) => (
    <div className="sb-more" ref={moreRef}>
      <button
        type="button"
        className={railed ? 'sb-btn' : 'sb-nav-btn'}
        data-testid="nav-more"
        aria-haspopup="menu"
        aria-expanded={Boolean(menuAt)}
        aria-current={moreCurrent ? 'page' : undefined}
        title={t('navUi.more')}
        aria-label={t('navUi.more')}
        onClick={toggleMenu}
      >
        <MoreHorizontal size={17} />
        {!railed && (
          <>
            <span className="sb-nav-label">{moreCurrent ? moreCurrent.label : t('navUi.more')}</span>
            <ChevronRight size={15} className="rtl-flip" />
          </>
        )}
      </button>
      {/* Guided-tour anchors for the places that live in this menu */}
      <span data-tour="nav-insights" style={anchor} />
      <span data-tour="nav-history" style={anchor} />
      <span data-tour="btn-export" style={anchor} />
      {menuAt && (
        <div className="sb-menu" role="menu" style={menuAt}>
          {more.map((e) => (
            <button
              key={e.id}
              type="button"
              role="menuitem"
              className="sb-nav-btn"
              data-testid={`nav-${e.id}`}
              aria-current={e.current ? 'page' : undefined}
              onClick={e.onClick}
            >
              {e.icon}
              <span className="sb-nav-label">{e.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )

  return (
    <aside
      aria-label={t('nav.sidebar', 'Kitap gezintisi')}
      style={{
        width: isSidebarCollapsed ? '56px' : '248px',
        minWidth: isSidebarCollapsed ? '56px' : '248px',
        backgroundColor: 'var(--bg-surface)',
        borderInlineEnd: '1px solid var(--border-subtle)',
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        flexShrink: 0,
        overflow: 'hidden',
        userSelect: 'none',
        transition: shouldAnimate ? 'width .18s cubic-bezier(.16,1,.3,1), min-width .18s cubic-bezier(.16,1,.3,1)' : 'none'
      }}
    >
      <style>{CSS}</style>

      {isSidebarCollapsed ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', padding: '10px 0', gap: 4 }}>
          <button type="button" className="sb-btn" onClick={closeProject} title={back} aria-label={back}>
            <ChevronLeft size={18} className="rtl-flip" />
          </button>
          <button
            type="button"
            className="sb-btn"
            onClick={toggleSidebar}
            title={t('sidebar.expand', 'Kenar çubuğunu genişlet (Ctrl+\\)')}
            aria-label={t('sidebar.expand', 'Kenar çubuğunu genişlet (Ctrl+\\)')}
          >
            <ChevronRight size={18} className="rtl-flip" />
          </button>
          <div style={{ width: 24, height: 1, flexShrink: 0, background: 'var(--border-subtle)', margin: '6px 0' }} />
          {places.map((e) => (
            <button
              key={e.id}
              type="button"
              className="sb-btn"
              data-tour={e.tour}
              data-testid={`nav-${e.id}`}
              aria-current={e.current ? 'page' : undefined}
              title={e.label}
              aria-label={e.label}
              onClick={e.onClick}
            >
              {e.icon}
            </button>
          ))}
          {moreMenu(true)}
          <div style={{ flex: 1 }} />
          {buttons}
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', flexDirection: 'column', padding: '10px 10px 18px' }}>
            <button type="button" className="sb-back" data-testid="sidebar-back" onClick={closeProject}>
              <ChevronLeft size={16} className="rtl-flip" />
              {t('settingsUi.backToLibrary')}
            </button>
            {project && (
              <div className="sb-book" data-testid="sidebar-book">
                <div style={{ flexShrink: 0 }}>
                  <BookCover title={project.metadata.title} author={project.metadata.author} cover={project.metadata.cover} id={project.metadata.id} width="52px" height="78px" />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div className="sb-book-title" title={project.metadata.title}>
                    {project.metadata.title}
                  </div>
                  <div className="sb-book-meta">
                    {words.toLocaleString()} {t('common.words')}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div
            data-tour="sidebar-manuscript"
            style={{ flex: '1 1 auto', minHeight: 72, display: 'flex', flexDirection: 'column', overflow: 'hidden', borderTop: '1px solid var(--border-subtle)' }}
          >
            <ManuscriptTree />
          </div>

          <nav className="sb-nav" data-tour="view-switcher" data-testid="sidebar-nav" aria-label={t('header.views', 'Görünüm')}>
            {places.map((e) => (
              <button
                key={e.id}
                type="button"
                className="sb-nav-btn"
                data-tour={e.tour}
                data-testid={`nav-${e.id}`}
                aria-current={e.current ? 'page' : undefined}
                onClick={e.onClick}
              >
                {e.icon}
                <span className="sb-nav-label">{e.label}</span>
              </button>
            ))}
            {moreMenu(false)}
          </nav>

          <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '8px 10px', borderTop: '1px solid var(--border-subtle)' }}>
            {buttons}
          </div>
        </>
      )}
    </aside>
  )
}
