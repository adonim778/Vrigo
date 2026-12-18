import React, { useMemo, useState } from 'react'
import { ArrowRight, BookOpen, FileUp, FolderOpen, Plus } from 'lucide-react'
import { RecentProject } from '../../types'
import { useTranslation, tt } from '../../i18n/i18nStore'
import { HomeToday } from './HomeToday'
import { BookCover } from './BookCover'
import { getGreeting, GreetingData } from './greetingUtils'
import { createSampleBook } from '../../services/sampleBook'
import { useRecentStore } from '../../store/recentStore'
import { showToast } from '../../store/toastStore'

export interface RecentNoteItem {
  id: string
  title: string
  content: string
  date?: string
  createdAt?: string
  updatedAt?: string
}

export interface HomeDashboardViewProps {
  recentProjects: RecentProject[]
  notes?: (RecentNoteItem | any)[]
  onOpenBook: (path: string) => void
  onNavigateToLibrary: () => void
  onCreateBook: () => void
  onImportExport: () => void
  onOpenFolder: () => void
  onOpenSettings?: () => void
  authorName?: string
  onResumeRecent?: (book: RecentProject) => void
  onBookContextMenu?: (e: React.MouseEvent, book: RecentProject) => void
  className?: string
  style?: React.CSSProperties
}

const CSS = `
.hd-root { --hd-gap: 28px; }
.hd-btn {
  display: inline-flex; align-items: center; gap: 8px;
  height: 38px; padding: 0 16px; border-radius: 8px;
  font: 600 13px var(--font-sans); cursor: pointer;
  border: 1px solid var(--border-strong); background: transparent; color: var(--text-main);
  transition: background-color .15s ease, border-color .15s ease;
}
.hd-btn:focus-visible, .hd-cover:focus-visible, .hd-link:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.hd-btn--primary { background: var(--accent); color: var(--accent-contrast); border-color: transparent; }
.hd-btn--icon { width: 38px; padding: 0; justify-content: center; color: var(--text-muted); }
.hd-link {
  display: inline-flex; align-items: center; gap: 6px; border: 0; background: none; padding: 4px 2px;
  color: var(--text-muted); font: 500 13px var(--font-sans); cursor: pointer; border-radius: 4px;
}
.hd-hero-cover { transition: transform .45s cubic-bezier(.16,1,.3,1), filter .45s ease; }
.hd-hero-cover:hover { transform: translateY(-3px); filter: drop-shadow(0 22px 30px rgba(0,0,0,.5)) !important; }
.hd-cover {
  display: flex; flex-direction: column; gap: 10px; flex: 0 0 auto; width: 132px;
  border: 0; background: none; padding: 0; text-align: left; cursor: pointer; color: inherit; border-radius: 6px;
}
.hd-cover .hd-cover-art { transition: transform .45s cubic-bezier(.16,1,.3,1), filter .45s ease; }
.hd-cover:hover .hd-cover-art { transform: translateY(-3px); filter: drop-shadow(0 16px 22px rgba(0,0,0,.5)) !important; }
.hd-shelf { display: flex; gap: 22px; overflow-x: auto; padding: 8px 4px 18px; scroll-snap-type: x proximity; }
.hd-shelf > * { scroll-snap-align: start; }
.hd-progress { height: 2px; background: var(--border-subtle); border-radius: 2px; overflow: hidden; }
.hd-progress > span { display: block; height: 100%; background: var(--text-muted); }
@media (max-width: 760px) {
  .hd-hero { flex-direction: column; align-items: flex-start !important; }
  .hd-head { flex-direction: column; align-items: flex-start !important; }
}
@media (prefers-reduced-motion: reduce) {
  .hd-hero-cover, .hd-cover .hd-cover-art { transition: none; }
  .hd-hero-cover:hover, .hd-cover:hover .hd-cover-art { transform: none; }
}
`

export const HomeDashboardView: React.FC<HomeDashboardViewProps> = ({
  recentProjects,
  onOpenBook,
  onNavigateToLibrary,
  onCreateBook,
  onImportExport,
  onOpenFolder,
  authorName,
  onResumeRecent,
  className,
  style
}) => {
  const { language, t } = useTranslation()
  const [creatingSample, setCreatingSample] = useState(false)
  const trySample = async () => {
    setCreatingSample(true)
    try {
      const path = await createSampleBook(language)
      await useRecentStore.getState().loadRecent()
      onOpenBook(path)
    } catch (err: any) {
      showToast({ type: 'error', message: err?.message || String(err) })
      setCreatingSample(false)
    }
  }
  const greetingData = useMemo<GreetingData>(() => getGreeting(), [language])

  const activeProjects = useMemo(() => {
    const unarchived = recentProjects.filter((b) => !b.isArchived)
    return unarchived.length > 0 ? unarchived : recentProjects
  }, [recentProjects])

  const mostRecent = activeProjects[0] ?? null
  const shelf = useMemo(() => activeProjects.slice(mostRecent ? 1 : 0, 16), [activeProjects, mostRecent])
  const totalWords = useMemo(
    () => activeProjects.reduce((sum, b) => sum + (typeof b.totalWordCount === 'number' ? b.totalWordCount : 0), 0),
    [activeProjects]
  )

  const formatRelativeTime = (dateStr?: string): string => {
    if (!dateStr) return ''
    const past = new Date(dateStr).getTime()
    if (Number.isNaN(past)) return ''
    const hours = Math.round((Date.now() - past) / 3600000)
    if (hours < 1) return tt("auto.0d6d301b")
    if (hours < 24) return tt("auto.eeac2fa8", undefined, { p0: hours })
    if (hours < 48) return tt("auto.72cb1e4f")
    const days = Math.round(hours / 24)
    return tt("auto.6bdb02ed", undefined, { p0: days })
  }

  const resume = (book: RecentProject) => (onResumeRecent ? onResumeRecent(book) : onOpenBook(book.path))
  const number = (n: number) => n.toLocaleString(tt("auto.27b977bb"))

  const name = authorName || (tt("auto.d4c949af"))
  const heroWords = mostRecent
    ? typeof mostRecent.totalWordCount === 'number' && mostRecent.totalWordCount > 0
      ? mostRecent.totalWordCount
      : mostRecent.lastSceneWords || 0
    : 0
  const lastPlace = mostRecent
    ? [mostRecent.lastChapterTitle, mostRecent.lastSceneTitle].filter(Boolean).join(' · ')
    : ''

  return (
    <div
      className={`hd-root home-dashboard-view ${className || ''}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--hd-gap)',
        width: '100%',
        maxWidth: '1180px',
        margin: '0 auto',
        padding: '24px 40px 64px',
        boxSizing: 'border-box',
        color: 'var(--text-main)',
        ...style
      }}
    >
      <style>{CSS}</style>

      {/* Header: greeting + the things you can do before opening a book */}
      <header
        className="hd-head"
        style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: '24px' }}
      >
        <div>
          <h1
            style={{
              margin: 0,
              fontFamily: 'var(--font-display)',
              fontWeight: 500,
              fontSize: '40px',
              lineHeight: 1.1,
              letterSpacing: '-0.025em'
            }}
          >
            {greetingData.timeGreeting}, {name}.
          </h1>
          <p style={{ margin: '10px 0 0', fontSize: '14px', color: 'var(--text-muted)' }}>
            {mostRecent
              ? tt(activeProjects.length === 1 ? "auto.f372c71f" : "auto.12f8d623", undefined, { p0: number(activeProjects.length), p1: number(totalWords) })
              : tt("auto.2ed86827")}
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            className="hd-btn hd-btn--icon"
            onClick={onOpenFolder}
            title={tt("auto.13e10b21")}
            aria-label={tt("auto.13e10b21")}
          >
            <FolderOpen size={16} />
          </button>
          <button
            type="button"
            className="hd-btn hd-btn--icon"
            onClick={onImportExport}
            title={tt("auto.c7e23826")}
            aria-label={tt("auto.c7e23826")}
          >
            <FileUp size={16} />
          </button>
          <button type="button" className="hd-btn hd-btn--primary" data-tour="lib-new-book" onClick={onCreateBook}>
            <Plus size={16} />
            {tt("auto.a8c0b223")}
          </button>
        </div>
      </header>

      {mostRecent ? (
        <>
          {/* Resume: the one thing most visits are for */}
          <section
            className="hd-hero"
            aria-label={tt("auto.ebab77a7")}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '40px',
              padding: '24px 0',
              borderTop: '1px solid var(--border-subtle)',
              borderBottom: '1px solid var(--border-subtle)'
            }}
          >
            <div
              className="hd-hero-cover"
              style={{ flexShrink: 0, filter: 'drop-shadow(0 18px 28px rgba(0,0,0,.45))' }}
            >
              <BookCover
                title={mostRecent.title}
                author={mostRecent.author}
                cover={mostRecent.cover}
                id={mostRecent.id}
                width="136px"
                height="204px"
                onClick={() => resume(mostRecent)}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', minWidth: 0, flex: 1 }}>
              <span style={{ fontSize: '13px', color: 'var(--text-faint)' }}>
                {tt("auto.4602ff80")}
                {mostRecent.lastOpenedAt ? ` · ${formatRelativeTime(mostRecent.lastOpenedAt)}` : ''}
              </span>
              <h2
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-display)',
                  fontWeight: 500,
                  fontSize: '38px',
                  lineHeight: 1.12,
                  letterSpacing: '-0.02em',
                  overflowWrap: 'anywhere'
                }}
              >
                {mostRecent.title}
              </h2>
              {lastPlace && (
                <p style={{ margin: 0, fontSize: '15px', color: 'var(--text-muted)', fontFamily: 'var(--font-serif)' }}>
                  {lastPlace}
                </p>
              )}
              {heroWords > 0 && (
                <div style={{ maxWidth: '360px' }}>
                  <div className="hd-progress" aria-hidden="true">
                    <span style={{ width: `${Math.min(100, Math.round((heroWords / 80000) * 100))}%` }} />
                  </div>
                  <div style={{ marginTop: '8px', fontSize: '12.5px', color: 'var(--text-faint)' }}>
                    {tt("auto.2867cec3", undefined, { p0: number(heroWords) })}
                  </div>
                </div>
              )}
              <div style={{ marginTop: '10px' }}>
                <button type="button" className="hd-btn hd-btn--primary" onClick={() => resume(mostRecent)}>
                  {tt("auto.2742d83e")}
                  <ArrowRight size={16} />
                </button>
              </div>
            </div>
          </section>

          {shelf.length > 0 && (
            <section aria-label={tt("auto.bf0d704f")}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'baseline',
                  justifyContent: 'space-between',
                  marginBottom: '8px'
                }}
              >
                <h3
                  style={{
                    margin: 0,
                    fontFamily: 'var(--font-display)',
                    fontWeight: 500,
                    fontSize: '22px',
                    letterSpacing: '-0.01em'
                  }}
                >
                  {tt("auto.588258d9")}
                </h3>
                <button type="button" className="hd-link" onClick={onNavigateToLibrary}>
                  {tt("auto.6fc75e8f")}
                  <ArrowRight size={14} />
                </button>
              </div>
              <div className="hd-shelf">
                {shelf.map((book) => (
                  <button key={book.id} data-m type="button" className="hd-cover" onClick={() => onOpenBook(book.path)}>
                    <div className="hd-cover-art" style={{ filter: 'drop-shadow(0 10px 16px rgba(0,0,0,.4))' }}>
                      <BookCover
                        title={book.title}
                        author={book.author}
                        cover={book.cover}
                        id={book.id}
                        width="132px"
                        height="198px"
                      />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div
                        className="hd-cover-title"
                        style={{
                          fontSize: '13px',
                          fontWeight: 600,
                          color: 'var(--text-muted)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {book.title}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-faint)', marginTop: '2px' }}>
                        {formatRelativeTime(book.lastOpenedAt)}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          <HomeToday books={recentProjects} />
        </>
      ) : (
        <section
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-start',
            gap: '18px',
            padding: '56px 0',
            borderTop: '1px solid var(--border-subtle)'
          }}
        >
          <h2
            style={{
              margin: 0,
              fontFamily: 'var(--font-display)',
              fontWeight: 500,
              fontSize: '52px',
              lineHeight: 1.05,
              letterSpacing: '-0.03em',
              maxWidth: '640px'
            }}
          >
            {tt("auto.ed56dee1")}
          </h2>
          <p style={{ margin: 0, fontSize: '16px', color: 'var(--text-muted)', maxWidth: '480px', lineHeight: 1.6 }}>
            {tt("auto.21e19330")}
          </p>
          <div style={{ display: 'flex', gap: '10px', marginTop: '8px' }}>
            <button type="button" className="hd-btn hd-btn--primary" onClick={onCreateBook}>
              <Plus size={16} />
              {tt("auto.4d37daf6")}
            </button>
            <button type="button" className="hd-btn" data-testid="home-sample-book" disabled={creatingSample} onClick={() => void trySample()}>
              <BookOpen size={16} />
              {t('homeUi.trySample')}
            </button>
            <button type="button" className="hd-btn" onClick={onOpenFolder}>
              <FolderOpen size={16} />
              {tt("auto.13e10b21")}
            </button>
          </div>
        </section>
      )}
    </div>
  )
}
