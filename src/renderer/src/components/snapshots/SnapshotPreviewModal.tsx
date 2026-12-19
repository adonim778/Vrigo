import React, { useState } from 'react'
import { useTranslation, tt } from '../../i18n/i18nStore'
import { Snapshot, SnapshotIndexItem, calculateWordCount } from '../../types'
import { X, BookOpen, Clock, ArrowLeftRight } from 'lucide-react'

interface SnapshotPreviewModalProps {
  snapshot: Snapshot | null
  indexItem: SnapshotIndexItem | null
  isOpen: boolean
  onClose: () => void
  onRestore: (snapshotId: string) => void
}

export const SnapshotPreviewModal: React.FC<SnapshotPreviewModalProps> = ({
  snapshot,
  indexItem,
  isOpen,
  onClose,
  onRestore
}) => {
  const { t } = useTranslation()
  const [selectedChapterId, setSelectedChapterId] = useState<string>('')
  const [selectedSceneId, setSelectedSceneId] = useState<string>('')

  if (!isOpen || !snapshot || !indexItem) return null

  // Ensure selection defaults
  const currentChapterId = selectedChapterId || snapshot.chapters[0]?.id || ''
  const scenesInChapter = snapshot.scenes[currentChapterId] || []
  const currentSceneId = selectedSceneId || scenesInChapter[0]?.id || ''
  const currentScene = scenesInChapter.find((s) => s.id === currentSceneId) || scenesInChapter[0]

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.65)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 110,
        padding: '24px'
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        style={{
          width: '92%',
          maxWidth: '1080px',
          height: '84vh',
          backgroundColor: 'var(--bg-surface)',
          borderRadius: '12px',
          border: '1px solid var(--border-subtle)',
          boxShadow: '0 24px 60px rgba(0,0,0,0.25)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column'
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '14px 20px',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: 'var(--bg-canvas)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '4px 10px',
                borderRadius: '6px',
                backgroundColor: 'var(--accent-dim)',
                color: 'var(--accent)',
                fontSize: '12px',
                fontWeight: 600
              }}
            >
              <Clock size={14} />
              <span>{t("ui.previewingSnapshot")}</span>
            </div>
            <div>
              <h2 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>
                {indexItem.label || tt('snapshotsView.defaultName', undefined, { date: new Date(indexItem.createdAt).toLocaleString(tt("auto.27b977bb")) })}
              </h2>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                {tt('snapshotsView.recorded', undefined, { date: new Date(indexItem.createdAt).toLocaleString(tt("auto.27b977bb")), words: indexItem.wordCount.toLocaleString(), chapters: indexItem.chapterCount, scenes: indexItem.sceneCount })}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              type="button"
              onClick={() => {
                onClose()
                onRestore(indexItem.id)
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 14px',
                borderRadius: '6px',
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
                fontSize: '13px',
                fontWeight: 600,
                border: 'none',
                cursor: 'pointer'
              }}
            >
              <ArrowLeftRight size={14} />
              <span>{t("ui.restoreSnapshot")}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '6px',
                borderRadius: '6px',
                color: 'var(--text-muted)',
                border: 'none',
                background: 'transparent',
                cursor: 'pointer'
              }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Browser Body */}
        <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
          {/* Left Navigation: Chapters & Scenes in Snapshot */}
          <div
            style={{
              width: '260px',
              borderRight: '1px solid var(--border-subtle)',
              backgroundColor: 'var(--bg-canvas)',
              overflowY: 'auto',
              padding: '12px'
            }}
          >
            <div
              style={{
                fontSize: '10.5px',
                fontWeight: 700,
                textTransform: 'none',
                letterSpacing: '0',
                color: 'var(--text-faint)',
                marginBottom: '8px',
                paddingLeft: '4px'
              }}
            >
              {tt('snapshotsView.manuscript')}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {snapshot.chapters.map((ch, chIdx) => {
                const isChActive = ch.id === currentChapterId
                const chScenes = snapshot.scenes[ch.id] || []
                return (
                  <div key={ch.id} style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedChapterId(ch.id)
                        if (chScenes[0]) setSelectedSceneId(chScenes[0].id)
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '6px 8px',
                        borderRadius: '5px',
                        fontSize: '12px',
                        fontWeight: 600,
                        color: isChActive ? 'var(--accent)' : 'var(--text-main)',
                        backgroundColor: isChActive ? 'var(--bg-surface-active)' : 'transparent',
                        textAlign: 'left',
                        border: 'none',
                        cursor: 'pointer'
                      }}
                    >
                      <BookOpen size={13} style={{ flexShrink: 0 }} />
                      <span className="truncate">{ch.title || `Chapter ${chIdx + 1}`}</span>
                    </button>

                    <div style={{ paddingLeft: '16px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                      {chScenes.map((sc, scIdx) => {
                        const isScActive = sc.id === currentScene?.id
                        return (
                          <button
                            key={sc.id}
                            type="button"
                            onClick={() => {
                              setSelectedChapterId(ch.id)
                              setSelectedSceneId(sc.id)
                            }}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '4px 8px',
                              borderRadius: '4px',
                              fontSize: '11.5px',
                              color: isScActive ? 'var(--accent)' : 'var(--text-muted)',
                              backgroundColor: isScActive ? 'var(--bg-surface-active)' : 'transparent',
                              fontWeight: isScActive ? 600 : 400,
                              textAlign: 'left',
                              border: 'none',
                              cursor: 'pointer'
                            }}
                          >
                            <span className="truncate">{sc.title || `Scene ${scIdx + 1}`}</span>
                            <span style={{ fontSize: '10px', color: 'var(--text-faint)' }}>
                              {calculateWordCount(sc.body || '')}w
                            </span>
                          </button>
                        )
                      })}
                      {chScenes.length === 0 && (
                        <div style={{ fontSize: '11px', color: 'var(--text-faint)', fontStyle: 'italic', padding: '2px 8px' }}>
                          {tt('snapshotsView.noScenes')}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Right Reader Area: Selected Scene prose */}
          <div
            style={{
              flex: 1,
              backgroundColor: 'var(--bg-surface)',
              overflowY: 'auto',
              padding: '36px 48px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center'
            }}
          >
            {currentScene ? (
              <div style={{ maxWidth: '680px', width: '100%' }}>
                <div style={{ borderBottom: '1px solid var(--border-subtle)', paddingBottom: '14px', marginBottom: '24px' }}>
                  <div style={{ fontSize: '12px', color: 'var(--text-faint)', textTransform: 'none', letterSpacing: '0' }}>
                    {snapshot.chapters.find((c) => c.id === currentScene.chapterId)?.title}
                  </div>
                  <h1 style={{ fontSize: '24px', fontWeight: 700, color: 'var(--text-main)', marginTop: '4px', marginBottom: '8px' }}>
                    {currentScene.title}
                  </h1>
                  <div style={{ display: 'flex', gap: '16px', fontSize: '12px', color: 'var(--text-muted)' }}>
                    <span>{tt('chapterUi.words', undefined, { count: calculateWordCount(currentScene.body || '') })}</span>
                    <span>{tt('snapshotsView.status', undefined, { status: tt(`status.${currentScene.status}`, currentScene.status) })}</span>
                    {currentScene.synopsis && <span>{tt('snapshotsView.synopsis', undefined, { text: currentScene.synopsis })}</span>}
                  </div>
                </div>

                {/* Prose Content (read-only) */}
                <div
                  style={{
                    fontSize: '15px',
                    lineHeight: 1.8,
                    color: 'var(--text-main)',
                    fontFamily: 'var(--font-serif, Georgia, serif)',
                    whiteSpace: 'pre-wrap'
                  }}
                >
                  {currentScene.body ? (
                    currentScene.body
                  ) : (
                    <div style={{ fontStyle: 'italic', color: 'var(--text-faint)' }}>
                      {tt('snapshotsView.noProse')}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div style={{ color: 'var(--text-muted)', fontSize: '14px', margin: 'auto' }}>
                {tt('snapshotsView.pickScene')}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
