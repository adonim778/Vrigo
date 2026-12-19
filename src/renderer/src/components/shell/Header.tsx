/**
 * What used to be a second bar above the editor. These two pieces now sit inside the editor's
 * own toolbar row, so there is a single bar on screen.
 */

import { useAiEnabled } from '../../hooks/useAiEnabled'
import React from 'react'
import { ChevronUp, PanelRight } from 'lucide-react'
import { useProjectStore } from '../../store/projectStore'
import { useUiStore } from '../../store/uiStore'
import { useLayoutStore } from '../../store/layoutStore'
import { useTranslation } from '../../i18n/i18nStore'
import { AiWarningsPopover } from '../ai/AiWarningsPopover'
import { useAiWarnings } from '../../hooks/useAiWarnings'

const CSS = `
.hdr-ghost { display: inline-flex; align-items: center; justify-content: center; height: 30px; min-width: 30px; padding: 0 6px; flex-shrink: 0;
  border: 0; border-radius: var(--ui-radius, 8px); background: transparent; color: var(--text-muted); cursor: pointer;
  transition: background-color .15s ease, color .15s ease; }
.hdr-ghost:hover, .hdr-ghost[aria-pressed='true'] { background: var(--bg-surface-hover); color: var(--text-main); }
.hdr-ghost:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.header-brand-button { color: var(--text-muted); }
.hdr-where { display: flex; align-items: center; gap: 7px; min-width: 0; font: 500 12.5px var(--font-sans); color: var(--text-faint); }
.hdr-where span { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.hdr-where .hdr-here { color: var(--text-muted); }
.hdr-where i { font-style: normal; }
@media (max-width: 900px) { .hdr-where span:first-child, .hdr-where i { display: none; } }
@media (max-width: 640px) { .hdr-where { display: none; } }
`

/** Chapter / scene, shown at the start of the editor bar. */
export const EditorBarStart: React.FC = () => {
  const project = useProjectStore((s) => s.project)
  const activeChapterId = useProjectStore((s) => s.activeChapterId)
  const activeSceneId = useProjectStore((s) => s.activeSceneId)
  const chapter = activeChapterId ? project?.chapters.find((c) => c.id === activeChapterId) : null
  const scene = activeChapterId && activeSceneId ? project?.scenes[activeChapterId]?.find((s) => s.id === activeSceneId) : null
  if (!chapter) return null
  return (
    <div className="hdr-where">
      <style>{CSS}</style>
      <span>{chapter.title}</span>
      {scene && (
        <>
          <i aria-hidden="true">/</i>
          <span className="hdr-here">{scene.title}</span>
        </>
      )}
    </div>
  )
}

/** Warnings, scene details and "hide this bar", shown at the end of the editor bar. */
export const EditorBarEnd: React.FC = () => {
  const project = useProjectStore((s) => s.project)
  const activeChapterId = useProjectStore((s) => s.activeChapterId)
  const activeSceneId = useProjectStore((s) => s.activeSceneId)
  const { isContextPanelOpen, toggleContextPanel } = useUiStore()
  const setToolbarHeight = useLayoutStore((s) => s.setToolbarHeight)
  const { t } = useTranslation()
  const aiOn = useAiEnabled()

  const scene =
    activeChapterId && activeSceneId ? project?.scenes[activeChapterId]?.find((s) => s.id === activeSceneId) : null
  const { warnings, dismissWarning, dismissAllWarnings } = useAiWarnings(
    scene?.id,
    scene?.title,
    scene?.body,
    project?.characters || [],
    project?.path
  )

  return (
    <>
      <style>{CSS}</style>
      {aiOn && (
        <AiWarningsPopover
          warnings={warnings}
          onDismissWarning={dismissWarning}
          onDismissAllWarnings={dismissAllWarnings}
          currentSceneText={scene?.body || ''}
        />
      )}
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
      <button type="button" className="hdr-ghost header-brand-button" data-testid="toolbar-hide" onClick={() => setToolbarHeight(0)} title={t('layoutUi.hideToolbar')} aria-label={t('layoutUi.hideToolbar')}>
        <ChevronUp size={16} />
      </button>
    </>
  )
}
