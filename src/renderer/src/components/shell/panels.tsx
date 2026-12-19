/**
 * The panels a writer can place in either dock. Each one is self-contained and reads what it
 * needs from the stores, so the same panel works on the left or on the right.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity, AlignLeft, BarChart3, BookMarked, ChevronRight, Clock, Download, FileUp, History, LayoutGrid, ListTree,
  Menu as MenuIcon, MoreHorizontal, Pause, PenLine, Play, Plus, RotateCcw, StickyNote, Target, Timer, Users
} from 'lucide-react'
import { ManuscriptTree } from '../manuscript/ManuscriptTree'
import { BookCover } from '../library/BookCover'
import { NavigationSection, useProjectStore } from '../../store/projectStore'
import { useUiStore } from '../../store/uiStore'
import { type PanelId } from '../../store/layoutStore'
import { useTranslation } from '../../i18n/i18nStore'
import { countWords, dayKey, readLog } from '../../utils/insights'
import { groupForSection } from './navGroups'

interface Entry {
  id: string
  icon: React.ReactNode
  label: string
  current: boolean
  onClick: () => void
  tour?: string
}

/** The places inside a book. `railed` draws icons only, for a narrow dock. */
export const MenuPanel: React.FC<{ railed?: boolean; side?: 'left' | 'right' }> = ({ railed = false, side = 'left' }) => {
  const activeSection = useProjectStore((s) => s.activeSection)
  const setActiveSection = useProjectStore((s) => s.setActiveSection)
  const { openImportModal } = useUiStore()
  const { t } = useTranslation()

  // Fixed-positioned: the dock clips its overflow.
  const [menuAt, setMenuAt] = useState<{ left?: number; right?: number; top: number } | null>(null)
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
    { id: 'import', icon: <FileUp size={17} />, label: t('import.title', 'İçe Aktar'), current: false, onClick: () => { setMenuAt(null); openImportModal() } }
  ]
  const moreCurrent = more.find((m) => m.current)

  const toggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (menuAt) return setMenuAt(null)
    const r = e.currentTarget.getBoundingClientRect()
    const height = more.length * 38 + 16
    const top = Math.max(8, Math.min(r.top, window.innerHeight - height - 8))
    const opensRight = (side === 'left') !== (document.documentElement.dir === 'rtl')
    setMenuAt(opensRight ? { left: r.right + 8, top } : { right: window.innerWidth - r.left + 8, top })
  }

  const button = (e: Entry) => (
    <button
      key={e.id}
      type="button"
      className={railed ? 'dk-icon' : 'dk-item'}
      data-tour={e.tour}
      data-testid={`nav-${e.id}`}
      aria-current={e.current ? 'page' : undefined}
      title={railed ? e.label : undefined}
      aria-label={e.label}
      onClick={e.onClick}
    >
      {e.icon}
      {!railed && <span className="dk-label">{e.label}</span>}
    </button>
  )

  const anchor: React.CSSProperties = { position: 'absolute', inset: 0, pointerEvents: 'none' }
  return (
    <nav className={railed ? 'dk-nav dk-nav-rail' : 'dk-nav'} data-tour="view-switcher" data-testid="sidebar-nav" aria-label={t('header.views', 'Görünüm')}>
      {places.map(button)}
      <div ref={moreRef} style={{ position: 'relative' }}>
        <button
          type="button"
          className={railed ? 'dk-icon' : 'dk-item'}
          data-testid="nav-more"
          aria-haspopup="menu"
          aria-expanded={Boolean(menuAt)}
          aria-current={moreCurrent ? 'page' : undefined}
          title={railed ? t('navUi.more') : undefined}
          aria-label={t('navUi.more')}
          onClick={toggle}
        >
          <MoreHorizontal size={17} />
          {!railed && (
            <>
              <span className="dk-label">{moreCurrent ? moreCurrent.label : t('navUi.more')}</span>
              <ChevronRight size={15} className="rtl-flip" />
            </>
          )}
        </button>
        {/* Guided-tour anchors for the places that live in this menu */}
        <span data-tour="nav-insights" style={anchor} />
        <span data-tour="nav-history" style={anchor} />
        <span data-tour="btn-export" style={anchor} />
        {menuAt && (
          <div className="dk-menu" role="menu" style={menuAt}>
            {more.map((e) => (
              <button key={e.id} type="button" role="menuitem" className="dk-item" data-testid={`nav-${e.id}`} aria-current={e.current ? 'page' : undefined} onClick={e.onClick}>
                {e.icon}
                <span className="dk-label">{e.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </nav>
  )
}

const PanelTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => <div className="dk-title">{children}</div>

const BookPanel: React.FC = () => {
  const project = useProjectStore((s) => s.project)
  const { t } = useTranslation()
  const words = useMemo(() => (project ? Object.values(project.scenes).flat().reduce((n, s) => n + countWords(s.body || ''), 0) : 0), [project])
  if (!project) return null
  return (
    <div className="dk-book" data-testid="panel-book-body">
      <div style={{ flexShrink: 0 }}>
        <BookCover title={project.metadata.title} author={project.metadata.author} cover={project.metadata.cover} id={project.metadata.id} width="52px" height="78px" />
      </div>
      <div style={{ minWidth: 0 }}>
        <div className="dk-book-title" title={project.metadata.title}>{project.metadata.title}</div>
        <div className="dk-muted" style={{ marginTop: 6 }}>{words.toLocaleString()} {t('common.words')}</div>
      </div>
    </div>
  )
}

const CharactersPanel: React.FC = () => {
  const characters = useProjectStore((s) => s.project?.characters)
  const navigate = useProjectStore((s) => s.navigateToEntity)
  const { t } = useTranslation()
  return (
    <div className="dk-pad">
      <PanelTitle>{t('panels.characters')}</PanelTitle>
      {!characters?.length && <div className="dk-muted">{t('panels.charactersEmpty')}</div>}
      {characters?.map((c) => (
        <button key={c.id} type="button" className="dk-row" onClick={() => navigate('characters', undefined, undefined, c.id)}>
          <span className="dk-avatar">{(c.name || '?').trim().charAt(0).toLocaleUpperCase()}</span>
          <span className="dk-label">{c.name}</span>
        </button>
      ))}
    </div>
  )
}

const NotesPanel: React.FC = () => {
  const project = useProjectStore((s) => s.project)
  const saveNote = useProjectStore((s) => s.saveNote)
  const setActiveSection = useProjectStore((s) => s.setActiveSection)
  const { t } = useTranslation()
  const [text, setText] = useState('')
  if (!project) return null
  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    const title = text.trim()
    if (!title) return
    const now = new Date().toISOString()
    const saved = await saveNote({ id: `note_${Date.now()}`, projectId: project.metadata.id, title, content: '', tags: [], createdAt: now, updatedAt: now })
    if (saved) setText('')
  }
  return (
    <div className="dk-pad">
      <PanelTitle>{t('panels.notes')}</PanelTitle>
      {(project.notes || []).slice(0, 12).map((n) => (
        <button key={n.id} type="button" className="dk-row" onClick={() => setActiveSection('notes')}>
          <StickyNote size={14} />
          <span className="dk-label">{n.title}</span>
        </button>
      ))}
      <form className="dk-add" onSubmit={add}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t('panels.notesAdd')} aria-label={t('panels.notesAdd')} data-testid="panel-notes-input" />
        <button type="submit" aria-label={t('panels.notesAdd')}><Plus size={15} /></button>
      </form>
    </div>
  )
}

const GoalPanel: React.FC = () => {
  const projectId = useProjectStore((s) => s.project?.metadata.id)
  const { t } = useTranslation()
  const [, tick] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => tick((n) => n + 1), 5000)
    return () => window.clearInterval(id)
  }, [])
  if (!projectId) return null
  const log: any = readLog(projectId)
  const today = Math.max(0, Number((log?.days ?? log)?.[dayKey()]) || 0)
  const goal = parseInt(localStorage.getItem('vrigo_daily_goal') || '', 10) || 500
  const pct = Math.min(1, today / goal)
  const r = 26
  const len = 2 * Math.PI * r
  return (
    <div className="dk-pad">
      <PanelTitle>{t('panels.goal')}</PanelTitle>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r={r} fill="none" stroke="var(--bg-surface-active)" strokeWidth="7" />
          <circle cx="32" cy="32" r={r} fill="none" stroke="var(--accent)" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${len * pct} ${len}`} transform="rotate(-90 32 32)" style={{ transition: 'stroke-dasharray .4s ease' }} />
        </svg>
        <div>
          <div className="dk-big">{today.toLocaleString()}</div>
          <div className="dk-muted">{t('panels.goalOf', { goal: goal.toLocaleString() })}</div>
        </div>
      </div>
    </div>
  )
}

const TimerPanel: React.FC = () => {
  const { t } = useTranslation()
  const [minutes, setMinutes] = useState(25)
  const [left, setLeft] = useState(25 * 60)
  const [running, setRunning] = useState(false)
  const endsAt = useRef(0)
  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => {
      const rest = Math.max(0, Math.round((endsAt.current - Date.now()) / 1000))
      setLeft(rest)
      if (rest === 0) setRunning(false)
    }, 250)
    return () => window.clearInterval(id)
  }, [running])
  const start = () => {
    const from = left > 0 ? left : minutes * 60
    endsAt.current = Date.now() + from * 1000
    setLeft(from)
    setRunning(true)
  }
  const pick = (m: number) => {
    setRunning(false)
    setMinutes(m)
    setLeft(m * 60)
  }
  const mm = String(Math.floor(left / 60)).padStart(2, '0')
  const ss = String(left % 60).padStart(2, '0')
  return (
    <div className="dk-pad">
      <PanelTitle>{t('panels.timer')}</PanelTitle>
      <div className="dk-clock" role="timer">{mm}:{ss}</div>
      <div className="dk-controls">
        <button type="button" className="dk-icon" onClick={running ? () => setRunning(false) : start} title={t(running ? 'panels.timerPause' : 'panels.timerStart')} aria-label={t(running ? 'panels.timerPause' : 'panels.timerStart')}>
          {running ? <Pause size={17} /> : <Play size={17} />}
        </button>
        <button type="button" className="dk-icon" onClick={() => pick(minutes)} title={t('panels.timerReset')} aria-label={t('panels.timerReset')}>
          <RotateCcw size={16} />
        </button>
        <span style={{ flex: 1 }} />
        {[15, 25, 45].map((m) => (
          <button key={m} type="button" className="dk-chip" aria-pressed={minutes === m} onClick={() => pick(m)}>{m}</button>
        ))}
      </div>
    </div>
  )
}

const StatsPanel: React.FC = () => {
  const project = useProjectStore((s) => s.project)
  const chapterId = useProjectStore((s) => s.activeChapterId)
  const sceneId = useProjectStore((s) => s.activeSceneId)
  const { t } = useTranslation()
  if (!project) return null
  const scenes = Object.values(project.scenes).flat()
  const inChapter = chapterId ? project.scenes[chapterId] || [] : []
  const scene = inChapter.find((s) => s.id === sceneId)
  const sum = (list: typeof scenes) => list.reduce((n, s) => n + countWords(s.body || ''), 0)
  const book = sum(scenes)
  const rows: Array<[string, string]> = [
    [t('panels.statScene'), sum(scene ? [scene] : []).toLocaleString()],
    [t('panels.statChapter'), sum(inChapter).toLocaleString()],
    [t('panels.statBook'), book.toLocaleString()],
    [t('panels.statChapters'), String(project.chapters.length)],
    [t('panels.statScenes'), String(scenes.length)],
    [t('panels.statReading'), t('panels.minutes', { n: Math.max(1, Math.round(book / 220)) })]
  ]
  return (
    <div className="dk-pad">
      <PanelTitle>{t('panels.stats')}</PanelTitle>
      <dl className="dk-stats">
        {rows.map(([k, v]) => (
          <React.Fragment key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </React.Fragment>
        ))}
      </dl>
    </div>
  )
}

const SynopsisPanel: React.FC = () => {
  const project = useProjectStore((s) => s.project)
  const chapterId = useProjectStore((s) => s.activeChapterId)
  const sceneId = useProjectStore((s) => s.activeSceneId)
  const { t } = useTranslation()
  const scene = chapterId ? project?.scenes[chapterId]?.find((s) => s.id === sceneId) : undefined
  return (
    <div className="dk-pad">
      <PanelTitle>{t('panels.synopsis')}</PanelTitle>
      {scene?.synopsis?.trim() ? <p className="dk-text">{scene.synopsis}</p> : <div className="dk-muted">{t('panels.synopsisEmpty')}</div>}
      {scene?.notes?.trim() && <p className="dk-text dk-muted" style={{ marginTop: 10 }}>{scene.notes}</p>}
    </div>
  )
}

export const PANELS: Record<PanelId, { icon: React.ReactNode; labelKey: string; Body: React.FC }> = {
  chapters: { icon: <ListTree size={16} />, labelKey: 'panels.chapters', Body: () => <ManuscriptTree /> },
  menu: { icon: <MenuIcon size={16} />, labelKey: 'panels.menu', Body: () => <MenuPanel /> },
  book: { icon: <BookMarked size={16} />, labelKey: 'panels.book', Body: BookPanel },
  characters: { icon: <Users size={16} />, labelKey: 'panels.characters', Body: CharactersPanel },
  notes: { icon: <StickyNote size={16} />, labelKey: 'panels.notes', Body: NotesPanel },
  goal: { icon: <Target size={16} />, labelKey: 'panels.goal', Body: GoalPanel },
  timer: { icon: <Timer size={16} />, labelKey: 'panels.timer', Body: TimerPanel },
  stats: { icon: <BarChart3 size={16} />, labelKey: 'panels.stats', Body: StatsPanel },
  synopsis: { icon: <AlignLeft size={16} />, labelKey: 'panels.synopsis', Body: SynopsisPanel }
}
