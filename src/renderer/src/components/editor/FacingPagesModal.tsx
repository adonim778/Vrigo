import React, { useState, useMemo, useEffect } from 'react'
import { useProjectStore } from '../../store/projectStore'
import { useTranslation, tt } from '../../i18n/i18nStore'
import { ChevronLeft, ChevronRight, BookOpen, X, ZoomIn, ZoomOut } from 'lucide-react'

interface FacingPagesModalProps {
  isOpen: boolean
  onClose: () => void
}

interface BookPage {
  pageNumber: number
  chapterTitle: string
  isChapterStart: boolean
  paragraphs: string[]
}

export const FacingPagesModal: React.FC<FacingPagesModalProps> = ({ isOpen, onClose }) => {
  const { language } = useTranslation()
  const isTr = language === 'tr'
  const project = useProjectStore((s) => s.project)

  const [currentSpreadIndex, setCurrentSpreadIndex] = useState(0)
  const [scale, setScale] = useState(1)

  // Compile entire manuscript text into paginated virtual spreads
  const pages = useMemo<BookPage[]>(() => {
    if (!isOpen || !project) return []

    const compiledPages: BookPage[] = []
    let pageNum = 1
    const linesPerPage = 28 // Approximate standard novel trade paperback page

    const chapters = [...(project.chapters || [])].sort((a, b) => a.order - b.order)

    for (const chap of chapters) {
      const scenes = [...(project.scenes[chap.id] || [])].sort((a, b) => a.order - b.order)
      let isFirstSceneInChapter = true

      let currentPageParagraphs: string[] = []
      let currentLineCount = 0

      for (const scene of scenes) {
        const text = scene.body || ''
        const paragraphs = text
          .split(/\n+/)
          .map((p) => p.trim())
          .filter(Boolean)

        for (const p of paragraphs) {
          // Approximate lines needed for this paragraph (avg 65 chars per line)
          const neededLines = Math.max(1, Math.ceil(p.length / 65))

          if (currentLineCount + neededLines > linesPerPage && currentPageParagraphs.length > 0) {
            compiledPages.push({
              pageNumber: pageNum++,
              chapterTitle: chap.title,
              isChapterStart: isFirstSceneInChapter && compiledPages.length === 0,
              paragraphs: currentPageParagraphs
            })
            currentPageParagraphs = []
            currentLineCount = 0
            isFirstSceneInChapter = false
          }

          currentPageParagraphs.push(p)
          currentLineCount += neededLines
        }
      }

      if (currentPageParagraphs.length > 0) {
        compiledPages.push({
          pageNumber: pageNum++,
          chapterTitle: chap.title,
          isChapterStart: isFirstSceneInChapter,
          paragraphs: currentPageParagraphs
        })
      }
    }

    if (compiledPages.length === 0) {
      compiledPages.push({
        pageNumber: 1,
        chapterTitle: tt('pagesUi.opening'),
        isChapterStart: true,
        paragraphs: [tt("auto.e95ff436")]
      })
    }

    return compiledPages
  }, [project, isTr])

  // Total spreads (pairs of pages: 0-1, 2-3, ...)
  const totalSpreads = Math.ceil(pages.length / 2)

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault()
        setCurrentSpreadIndex((prev) => Math.min(prev + 1, totalSpreads - 1))
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault()
        setCurrentSpreadIndex((prev) => Math.max(prev - 1, 0))
      } else if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [isOpen, totalSpreads, onClose])

  if (!isOpen || !project) return null

  const leftPageIndex = currentSpreadIndex * 2
  const rightPageIndex = currentSpreadIndex * 2 + 1
  const leftPage = pages[leftPageIndex] || null
  const rightPage = pages[rightPageIndex] || null

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        backgroundColor: 'rgba(15, 13, 11, 0.88)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '20px 32px'
      }}
    >
      {/* Top Header Bar */}
      <div
        style={{
          width: '100%',
          maxWidth: '1280px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          color: '#e5ded5',
          padding: '8px 0',
          borderBottom: '1px solid rgba(255, 255, 255, 0.1)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <BookOpen size={20} color="var(--accent, var(--accent))" />
          <span style={{ fontSize: '15px', fontWeight: 600, fontFamily: 'var(--font-serif)' }}>
            {project.metadata.title} — {tt("auto.4ea6ed95")}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {/* Zoom controls */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: '6px', padding: '2px 6px' }}>
            <button
              onClick={() => setScale((s) => Math.max(0.7, Number((s - 0.1).toFixed(1))))}
              title={tt("auto.b0c5392d")}
              style={{ background: 'none', border: 'none', color: '#e5ded5', cursor: 'pointer', padding: '4px' }}
            >
              <ZoomOut size={15} />
            </button>
            <span style={{ fontSize: '12px', minWidth: '40px', textAlign: 'center' }}>
              {Math.round(scale * 100)}%
            </span>
            <button
              onClick={() => setScale((s) => Math.min(1.4, Number((s + 0.1).toFixed(1))))}
              title={tt("auto.e0a2df82")}
              style={{ background: 'none', border: 'none', color: '#e5ded5', cursor: 'pointer', padding: '4px' }}
            >
              <ZoomIn size={15} />
            </button>
          </div>

          <button
            onClick={onClose}
            style={{
              background: 'rgba(255,255,255,0.08)',
              border: 'none',
              borderRadius: '6px',
              color: '#e5ded5',
              cursor: 'pointer',
              padding: '6px 12px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '13px'
            }}
          >
            <X size={15} />
            <span>{tt("auto.9b798aa9")}</span>
          </button>
        </div>
      </div>

      {/* Main Book Spread Container */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flex: 1,
          width: '100%',
          overflow: 'hidden',
          padding: '16px 0'
        }}
      >
        <div
          style={{
            display: 'flex',
            transform: `scale(${scale})`,
            transformOrigin: 'center center',
            transition: 'transform 0.15s ease',
            boxShadow: '0 25px 60px rgba(0,0,0,0.55), 0 5px 20px rgba(0,0,0,0.3)',
            borderRadius: '4px',
            overflow: 'hidden'
          }}
        >
          {/* Sol Sayfa (Even Page / Verso) */}
          <div
            style={{
              width: '440px',
              height: '620px',
              backgroundColor: '#fbf0d9',
              color: '#2b231f',
              padding: '48px 44px 44px 52px',
              boxSizing: 'border-box',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              fontFamily: 'var(--font-serif, "Georgia", serif)',
              position: 'relative',
              borderRight: '1px solid rgba(0,0,0,0.08)',
              background: 'linear-gradient(to right, #f7ebd0 0%, #fbf0d9 12%, #fbf0d9 92%, #ebdcc0 100%)'
            }}
          >
            {/* Running Header */}
            <div
              style={{
                fontSize: '10.5px',
                textTransform: 'none',
                letterSpacing: '0',
                color: '#7a6a58',
                textAlign: 'center',
                borderBottom: '1px solid rgba(122, 106, 88, 0.25)',
                paddingBottom: '8px',
                marginBottom: '16px'
              }}
            >
              {project.metadata.title}
            </div>

            {/* Page Content */}
            <div style={{ flex: 1, overflow: 'hidden', fontSize: '13px', lineHeight: 1.75 }}>
              {leftPage ? (
                <>
                  {leftPage.isChapterStart && (
                    <div style={{ textAlign: 'center', margin: '20px 0 24px 0' }}>
                      <h3 style={{ fontSize: '16px', fontWeight: 700, margin: 0, letterSpacing: '0.05em' }}>
                        {leftPage.chapterTitle}
                      </h3>
                      <div style={{ width: '32px', height: '1px', backgroundColor: '#a89478', margin: '8px auto 0' }} />
                    </div>
                  )}
                  {leftPage.paragraphs.map((p, idx) => (
                    <p
                      key={idx}
                      style={{
                        margin: '0 0 8px 0',
                        textIndent: idx === 0 && leftPage.isChapterStart ? '0' : '22px',
                        textAlign: 'justify'
                      }}
                    >
                      {idx === 0 && leftPage.isChapterStart ? (
                        <>
                          <span
                            style={{
                              float: 'left',
                              fontSize: '34px',
                              lineHeight: '28px',
                              paddingRight: '6px',
                              paddingTop: '4px',
                              fontFamily: 'serif',
                              fontWeight: 700,
                              color: 'var(--accent, #b45309)'
                            }}
                          >
                            {p.charAt(0)}
                          </span>
                          {p.slice(1)}
                        </>
                      ) : (
                        p
                      )}
                    </p>
                  ))}
                </>
              ) : (
                <div style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center', color: '#9c8c7c' }}>
                  —
                </div>
              )}
            </div>

            {/* Page Number (Outside Corner) */}
            <div style={{ fontSize: '11px', color: '#7a6a58', textAlign: 'left', marginTop: '12px' }}>
              {leftPage ? leftPage.pageNumber : ''}
            </div>
          </div>

          {/* Orta Cilt / Kitap Sırtı Gölgesi (Gutter Spine) */}
          <div
            style={{
              width: '18px',
              height: '620px',
              background: 'linear-gradient(to right, #ebdcc0 0%, #caa985 45%, #bfa07e 50%, #caa985 55%, #ebdcc0 100%)',
              boxShadow: 'inset 0 0 10px rgba(0,0,0,0.25)',
              zIndex: 2
            }}
          />

          {/* Sağ Sayfa (Odd Page / Recto) */}
          <div
            style={{
              width: '440px',
              height: '620px',
              backgroundColor: '#fbf0d9',
              color: '#2b231f',
              padding: '48px 52px 44px 44px',
              boxSizing: 'border-box',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              fontFamily: 'var(--font-serif, "Georgia", serif)',
              position: 'relative',
              background: 'linear-gradient(to left, #f7ebd0 0%, #fbf0d9 12%, #fbf0d9 92%, #ebdcc0 100%)'
            }}
          >
            {/* Running Header */}
            <div
              style={{
                fontSize: '10.5px',
                textTransform: 'none',
                letterSpacing: '0',
                color: '#7a6a58',
                textAlign: 'center',
                borderBottom: '1px solid rgba(122, 106, 88, 0.25)',
                paddingBottom: '8px',
                marginBottom: '16px'
              }}
            >
              {rightPage?.chapterTitle || project.metadata.title}
            </div>

            {/* Page Content */}
            <div style={{ flex: 1, overflow: 'hidden', fontSize: '13px', lineHeight: 1.75 }}>
              {rightPage ? (
                <>
                  {rightPage.isChapterStart && (
                    <div style={{ textAlign: 'center', margin: '20px 0 24px 0' }}>
                      <h3 style={{ fontSize: '16px', fontWeight: 700, margin: 0, letterSpacing: '0.05em' }}>
                        {rightPage.chapterTitle}
                      </h3>
                      <div style={{ width: '32px', height: '1px', backgroundColor: '#a89478', margin: '8px auto 0' }} />
                    </div>
                  )}
                  {rightPage.paragraphs.map((p, idx) => (
                    <p
                      key={idx}
                      style={{
                        margin: '0 0 8px 0',
                        textIndent: idx === 0 && rightPage.isChapterStart ? '0' : '22px',
                        textAlign: 'justify'
                      }}
                    >
                      {idx === 0 && rightPage.isChapterStart ? (
                        <>
                          <span
                            style={{
                              float: 'left',
                              fontSize: '34px',
                              lineHeight: '28px',
                              paddingRight: '6px',
                              paddingTop: '4px',
                              fontFamily: 'serif',
                              fontWeight: 700,
                              color: 'var(--accent, #b45309)'
                            }}
                          >
                            {p.charAt(0)}
                          </span>
                          {p.slice(1)}
                        </>
                      ) : (
                        p
                      )}
                    </p>
                  ))}
                </>
              ) : (
                <div style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center', color: '#9c8c7c' }}>
                  —
                </div>
              )}
            </div>

            {/* Page Number (Outside Corner) */}
            <div style={{ fontSize: '11px', color: '#7a6a58', textAlign: 'right', marginTop: '12px' }}>
              {rightPage ? rightPage.pageNumber : ''}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Spread Navigation */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '20px',
          color: '#e5ded5',
          padding: '12px 24px',
          backgroundColor: 'rgba(255,255,255,0.06)',
          borderRadius: '24px',
          backdropFilter: 'blur(12px)'
        }}
      >
        <button
          onClick={() => setCurrentSpreadIndex((prev) => Math.max(prev - 1, 0))}
          disabled={currentSpreadIndex === 0}
          style={{
            background: 'none',
            border: 'none',
            color: currentSpreadIndex === 0 ? '#666' : '#e5ded5',
            cursor: currentSpreadIndex === 0 ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '13px'
          }}
        >
          <ChevronLeft size={16} />
          <span>{tt("auto.6ed3a1f8")}</span>
        </button>

        <span style={{ fontSize: '13px', fontWeight: 500, minWidth: '120px', textAlign: 'center' }}>
          {tt("auto.c83aa79b")} {currentSpreadIndex + 1} / {totalSpreads}
          <span style={{ fontSize: '11px', opacity: 0.65, marginLeft: '6px' }}>
            ({leftPage ? leftPage.pageNumber : ''}-{rightPage ? rightPage.pageNumber : ''} / {pages.length})
          </span>
        </span>

        <button
          onClick={() => setCurrentSpreadIndex((prev) => Math.min(prev + 1, totalSpreads - 1))}
          disabled={currentSpreadIndex >= totalSpreads - 1}
          style={{
            background: 'none',
            border: 'none',
            color: currentSpreadIndex >= totalSpreads - 1 ? '#666' : '#e5ded5',
            cursor: currentSpreadIndex >= totalSpreads - 1 ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '13px'
          }}
        >
          <span>{tt("auto.bb6f477f")}</span>
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  )
}
