import React, { useState } from 'react'
import { useTranslation, tt } from '../../i18n/i18nStore'
import { Chapter, calculateWordCount } from '../../types'
import { useProjectStore } from '../../store/projectStore'
import { StatusBadge } from '../shell/StatusBadge'
import { CreateSceneModal } from '../dialogs/CreateSceneModal'
import { Plus, Folder, FileText, Zap } from 'lucide-react'
import { Button } from '../common/Button'

interface ChapterInspectorProps {
  chapter: Chapter
}

export const ChapterInspector: React.FC<ChapterInspectorProps> = ({ chapter }) => {
  const { t } = useTranslation()
  const project = useProjectStore((s) => s.project)
  const updateChapter = useProjectStore((s) => s.updateChapter)
  const selectScene = useProjectStore((s) => s.selectScene)
  const quickCreateScene = useProjectStore((s) => s.quickCreateScene)

  const [title, setTitle] = useState(chapter.title)
  const [isSceneModalOpen, setIsSceneModalOpen] = useState(false)

  const scenes = project?.scenes[chapter.id] || []

  const handleBlurTitle = () => {
    if (title.trim() && title !== chapter.title) {
      updateChapter(chapter.id, title.trim())
    }
  }

  const totalWords = scenes.reduce((acc, s) => {
    return acc + calculateWordCount(s.body || '')
  }, 0)

  return (
    <div
      style={{
        flex: 1,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: 'var(--bg-canvas)',
        overflowY: 'auto',
        padding: 'clamp(16px, 3.5vw, 32px)'
      }}
    >
      <div style={{ maxWidth: '800px', width: '100%', margin: '0 auto' }}>
        {/* Chapter Header Card */}
        <div
          style={{
            padding: '24px',
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '8px',
            marginBottom: '24px'
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '11px',
              fontWeight: 700,
              textTransform: 'none',
              letterSpacing: '0',
              color: 'var(--text-muted)',
              marginBottom: '8px'
            }}
          >
            <Folder size={14} color="var(--accent)" />
            <span>{t("ui.chapterOverview")}</span>
          </div>

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={handleBlurTitle}
            placeholder={t("ui.chapterTitlePlaceholder")}
            style={{
              fontSize: '24px',
              fontWeight: 700,
              color: 'var(--text-main)',
              border: 'none',
              outline: 'none',
              backgroundColor: 'transparent',
              width: '100%',
              marginBottom: '12px'
            }}
          />

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '16px 24px',
              fontSize: '13px',
              color: 'var(--text-muted)'
            }}
          >
            <span>{tt('chapterUi.scenes', undefined, { count: scenes.length })}</span>
            <span>{tt('chapterUi.words', undefined, { count: totalWords.toLocaleString() })}</span>
            <span>{tt('chapterUi.created', undefined, { date: new Date(chapter.createdAt).toLocaleDateString(tt("auto.27b977bb")) })}</span>
          </div>
        </div>

        {/* Scenes List Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '14px'
          }}
        >
          <h3 style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-main)' }}>
            {tt('chapterUi.scenesHere')}
          </h3>
          <div style={{ display: 'flex', gap: '8px' }}>
            <Button
              variant="secondary"
              size="sm"
              icon={<Zap size={14} />}
              onClick={() => quickCreateScene(chapter.id)}
            >
              {tt('chapterUi.quickAdd')}
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={<Plus size={14} />}
              onClick={() => setIsSceneModalOpen(true)}
            >
              {t("ui.newSceneEllipsis")}
            </Button>
          </div>
        </div>

        {/* Scenes cards */}
        {scenes.length === 0 ? (
          <div
            style={{
              padding: '32px',
              textAlign: 'center',
              backgroundColor: 'var(--bg-surface)',
              border: '1px dashed var(--border-subtle)',
              borderRadius: '8px',
              color: 'var(--text-muted)'
            }}
          >
            <p style={{ marginBottom: '12px' }}>{t("ui.chapterNoScenes")}</p>
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
              <Button
                variant="primary"
                size="sm"
                icon={<Zap size={14} />}
                onClick={() => quickCreateScene(chapter.id)}
              >
                {t("ui.quickAddScene")}
              </Button>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {scenes.map((scene) => {
              const sceneWords = calculateWordCount(scene.body || '')
              return (
                <div
                  key={scene.id}
                  onClick={() => selectScene(chapter.id, scene.id)}
                  style={{
                    padding: '14px 18px',
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    transition: 'background-color 0.15s ease'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = 'var(--bg-surface-hover)'
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'var(--bg-surface)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, overflow: 'hidden' }}>
                    <FileText size={16} color="var(--accent)" style={{ flexShrink: 0 }} />
                    <div style={{ overflow: 'hidden', flex: 1 }}>
                      <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-main)' }}>
                        {scene.title}
                      </div>
                      {scene.synopsis && (
                        <div
                          style={{
                            fontSize: '12px',
                            color: 'var(--text-muted)',
                            marginTop: '2px',
                            maxWidth: '520px'
                          }}
                          className="truncate"
                        >
                          {scene.synopsis}
                        </div>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexShrink: 0 }}>
                    {sceneWords > 0 && (
                      <span
                        style={{
                          fontSize: '12px',
                          color: 'var(--text-faint)',
                          fontVariantNumeric: 'tabular-nums'
                        }}
                      >
                        {tt('chapterUi.words', undefined, { count: sceneWords.toLocaleString() })}
                      </span>
                    )}
                    <StatusBadge status={scene.status} />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <CreateSceneModal
        isOpen={isSceneModalOpen}
        onClose={() => setIsSceneModalOpen(false)}
        chapterId={chapter.id}
      />
    </div>
  )
}
