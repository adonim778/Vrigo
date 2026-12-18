import { useAiEnabled } from '../../hooks/useAiEnabled'
import React from 'react'
import { ChevronLeft, PanelRight } from 'lucide-react'
import { useProjectStore } from '../../store/projectStore'
import { useUiStore } from '../../store/uiStore'
import { useTranslation } from '../../i18n/i18nStore'
import { AiWarningsPopover } from '../ai/AiWarningsPopover'
import { useAiWarnings } from '../../hooks/useAiWarnings'

const CSS = `
.hdr { height: 48px; display: flex; align-items: center; gap: 8px; padding: 0 12px 0 20px; flex-shrink: 0;
  background: var(--bg-surface); border-bottom: 1px solid var(--border-subtle); user-select: none; position: relative; z-index: 40; }
.hdr-ghost { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 32px; min-width: 32px; padding: 0 8px;
  border: 0; border-radius: 8px; background: transparent; color: var(--text-muted); cursor: pointer;
  font: 500 13px var(--font-sans); transition: background-color .15s ease, color .15s ease; }
.hdr-ghost:hover, .hdr-ghost[aria-pressed='true'] { background: var(--bg-surface-hover); color: var(--text-main); }
.hdr-ghost:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.hdr-where { display: flex; align-items: center; gap: 8px; min-width: 0; font: 500 13px var(--font-sans); color: var(--text-muted); }
.hdr-where span { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.hdr-where .hdr-here { color: var(--text-main); }
.hdr-where i { font-style: normal; color: var(--text-faint); }
.hdr-right { display: flex; align-items: center; gap: 2px; flex: 1 1 0; justify-content: flex-end; min-width: 0; }
@media (max-width: 900px) { .hdr { gap: 6px; } }
@media (max-width: 640px) { .hdr { padding: 0 8px; } }
`

/** Says where the writer is in the manuscript; navigation itself lives in the sidebar. */
export const Header: React.FC = () => {
  const project = useProjectStore((s) => s.project)
  const activeChapterId = useProjectStore((s) => s.activeChapterId)
  const activeSceneId = useProjectStore((s) => s.activeSceneId)
  const activeSection = useProjectStore((s) => s.activeSection)
  const closeProject = useProjectStore((s) => s.closeProject)
  const { isContextPanelOpen, toggleContextPanel, isSidebarCollapsed } = useUiStore()
  const { t } = useTranslation()
  const aiOn = useAiEnabled()

  const chapter = activeChapterId ? project?.chapters.find((c) => c.id === activeChapterId) : null
  const currentScene =
    activeChapterId && activeSceneId ? project?.scenes[activeChapterId]?.find((s) => s.id === activeSceneId) : null

  const { warnings, dismissWarning, dismissAllWarnings } = useAiWarnings(
    currentScene?.id,
    currentScene?.title,
    currentScene?.body,
    project?.characters || [],
    project?.path
  )

  const back = t('header.backToLibrary', 'Kitaplığa dön')

  return (
    <header className="hdr">
      <style>{CSS}</style>

      {isSidebarCollapsed && (
        <button type="button" className="hdr-ghost header-brand-button" onClick={closeProject} title={back} aria-label={back}>
          <ChevronLeft size={17} className="rtl-flip" />
        </button>
      )}

      {activeSection === 'manuscript' && chapter && (
        <div className="hdr-where">
          <span>{chapter.title}</span>
          {currentScene && (
            <>
              <i aria-hidden="true">/</i>
              <span className="hdr-here">{currentScene.title}</span>
            </>
          )}
        </div>
      )}

      <div className="hdr-right">
        {aiOn && (
          <AiWarningsPopover
            warnings={warnings}
            onDismissWarning={dismissWarning}
            onDismissAllWarnings={dismissAllWarnings}
            currentSceneText={currentScene?.body || ''}
          />
        )}
        {currentScene && (
          <button
            type="button"
            data-tour="btn-context-panel"
            className="hdr-ghost"
            aria-pressed={isContextPanelOpen}
            onClick={toggleContextPanel}
            title={t('header.detailsTitle', 'Sahne ayrıntıları (Alt+S)')}
            aria-label={t('header.detailsTitle', 'Sahne ayrıntıları (Alt+S)')}
          >
            <PanelRight size={16} />
          </button>
        )}
      </div>
    </header>
  )
}
