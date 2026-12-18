import React, { Suspense } from 'react'
import { useProjectStore } from '../../store/projectStore'
import { SceneInspector } from './SceneInspector'
import { ChapterInspector } from './ChapterInspector'
import { PlaceholderView } from './PlaceholderView'
import { useTranslation, tt } from '../../i18n/i18nStore'
import { groupForSection } from '../shell/navGroups'
import { ViewLoading } from '../common/ViewLoading'
import { useSectionDirection } from '../../hooks/useDirection'

// Secondary views load on first visit, which keeps the editor's start-up bundle small.
const CharactersView = React.lazy(() => import('../story/CharactersView').then((m) => ({ default: m.CharactersView })))
const RelationshipGraphView = React.lazy(() => import('../relations/RelationshipWebView').then((m) => ({ default: m.RelationshipWebView })))
const CardsView = React.lazy(() => import('../cards/CardsView').then((m) => ({ default: m.CardsView })))
const TimelineView = React.lazy(() => import('../timeline/TimelineView').then((m) => ({ default: m.TimelineView })))
const StoryboardView = React.lazy(() => import('../storyboard/StoryboardView').then((m) => ({ default: m.StoryboardView })))
const SnapshotsView = React.lazy(() => import('../snapshots/SnapshotsView').then((m) => ({ default: m.SnapshotsView })))
const InsightsView = React.lazy(() => import('../insights/InsightsView').then((m) => ({ default: m.InsightsView })))
const ExportView = React.lazy(() => import('../export/ExportView').then((m) => ({ default: m.ExportView })))
const WheelsView = React.lazy(() => import('../dice/StoryDiceView').then((m) => ({ default: m.StoryDiceView })))
const NameGeneratorView = React.lazy(() => import('../names/NamesView').then((m) => ({ default: m.NamesView })))

const MainContentView: React.FC = () => {
  const project = useProjectStore((s) => s.project)
  const activeSection = useProjectStore((s) => s.activeSection)
  const activeChapterId = useProjectStore((s) => s.activeChapterId)
  const activeSceneId = useProjectStore((s) => s.activeSceneId)

  if (!project) return null

  // Storyboard View
  if (activeSection === 'storyboard') {
    return <StoryboardView />
  }

  // Story Bible Views
  if (activeSection === 'characters') {
    return <CharactersView />
  }
  if (activeSection === 'relationships') {
    return <RelationshipGraphView />
  }
  if (activeSection === 'cards') return <CardsView />
  if (activeSection === 'notes') return <CardsView initialType="note" />
  if (activeSection === 'ideas') return <CardsView initialType="idea" />
  if (activeSection === 'locations') return <CardsView initialType="place" />
  if (activeSection === 'world') return <CardsView initialType="world" />
  if (activeSection === 'chekhov') return <CardsView initialType="clue" />
  if (activeSection === 'names') {
    return <NameGeneratorView />
  }

  // Timeline View
  if (activeSection === 'timeline') {
    return <TimelineView />
  }

  // Snapshots / Version History View
  if (activeSection === 'snapshots') {
    return <SnapshotsView />
  }

  if (activeSection === 'insights') {
    return <InsightsView />
  }

  // Export / Compile View
  if (activeSection === 'export') {
    return <ExportView />
  }

  // Wheels / Name Generator View
  if (activeSection === 'wheels') {
    return <WheelsView />
  }

  // Placeholder for future phases (research)
  if (activeSection !== 'manuscript') {
    return <PlaceholderView section={activeSection} />
  }

  // Active scene
  if (activeChapterId && activeSceneId) {
    const scenes = project.scenes[activeChapterId] || []
    const scene = scenes.find((s) => s.id === activeSceneId)
    if (scene) {
      return <SceneInspector key={scene.id} scene={scene} />
    }
  }

  // Active chapter overview
  if (activeChapterId) {
    const chapter = project.chapters.find((c) => c.id === activeChapterId)
    if (chapter) {
      return <ChapterInspector key={chapter.id} chapter={chapter} />
    }
  }

  // Empty fallback
  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'var(--text-muted)',
        fontSize: '14px'
      }}
    >
      Select a chapter or scene from the manuscript sidebar.
    </div>
  )
}


const PURPOSE: Record<string, [string, string]> = {"characters": ["auto.dffdeb15", "auto.c0c40e68"], "relationships": ["auto.3e545d62", "auto.423e188b"], "names": ["auto.0597f9cd", "auto.56e72a6a"], "wheels": ["auto.913fccda", "auto.1c9191e5"], "locations": ["auto.3b93aeda", "auto.21ad871a"], "world": ["auto.33f008d0", "auto.f3023435"], "timeline": ["auto.049aa39d", "auto.5be217f2"], "notes": ["auto.b63e725a", "auto.8b138b94"], "ideas": ["auto.f1279ec5", "auto.c364faa5"], "chekhov": ["auto.a540de7c", "auto.91880085"]}

const PurposeStrip: React.FC<{ section: string; isTr: boolean }> = ({ section }) => {
  const key = `vrigo_purpose_${section}`
  const [hidden, setHidden] = React.useState(() => {
    try {
      return localStorage.getItem(key) === '1'
    } catch {
      return false
    }
  })
  React.useEffect(() => {
    try {
      setHidden(localStorage.getItem(key) === '1')
    } catch {
      setHidden(false)
    }
  }, [key])
  const info = PURPOSE[section]
  if (!info || hidden) return null
  const [head, body] = [tt(info[0]), tt(info[1])]
  return (
    <div className="hub-purpose">
      <span>
        <b>{head}</b> {body}
      </span>
      <button
        type="button"
        aria-label={tt("auto.3efff688")}
        title={tt("auto.3efff688")}
        onClick={() => {
          try {
            localStorage.setItem(key, '1')
          } catch {}
          setHidden(true)
        }}
      >
        ×
      </button>
    </div>
  )
}

const TABS_CSS = `
.hub-purpose { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 20px; font: 400 12.5px/1.5 var(--font-sans); color: var(--text-muted); background: var(--bg-surface); border-bottom: 1px solid var(--border-subtle); animation: hub-purpose-in .4s cubic-bezier(.16,1,.3,1); }
.hub-purpose b { color: var(--text-main); font-weight: 600; }
.hub-purpose button { border: 0; background: transparent; color: var(--text-faint); font-size: 16px; line-height: 1; cursor: pointer; padding: 2px 6px; border-radius: 5px; transition: color .15s ease, background-color .15s ease; }
.hub-purpose button:hover { color: var(--text-main); background: var(--bg-surface-hover); }
@keyframes hub-purpose-in { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
.hub-tabs { display: flex; gap: 4px; padding: 0 20px; border-bottom: 1px solid var(--border-subtle); background: var(--bg-surface); flex-shrink: 0; overflow-x: auto; }
.hub-tab { position: relative; height: 42px; padding: 0 12px; border: 0; background: none; color: var(--text-muted);
  font: 500 13px var(--font-sans); cursor: pointer; white-space: nowrap; transition: color .15s ease; }
.hub-tab:hover { color: var(--text-main); }
.hub-tab[aria-selected="true"] { color: var(--text-main); }
.hub-tab::after { content: ""; position: absolute; left: 10px; right: 10px; bottom: -1px; height: 2px; background: var(--text-main); border-radius: 2px; transform: scaleX(0); transition: transform .35s cubic-bezier(.16,1,.3,1); }
.hub-tab[aria-selected="true"]::after { transform: scaleX(1); }
.hub-tab:focus-visible { outline: none; box-shadow: inset var(--focus-ring); border-radius: 6px; }
`

export const MainContent: React.FC = () => {
  const activeSection = useProjectStore((s) => s.activeSection)
  const setActiveSection = useProjectStore((s) => s.setActiveSection)
  const { t, language } = useTranslation()
  const group = groupForSection(activeSection)
  const dir = useSectionDirection(activeSection)

  if (!group || group.tabs.length < 2) {
    return (
      <div key={activeSection} data-dir={dir} className="view-enter vt-main" style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        <Suspense fallback={<ViewLoading />}>
          <MainContentView />
        </Suspense>
      </div>
    )
  }

  return (
    <div className="vt-main" style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      <style>{TABS_CSS}</style>
      <div className="hub-tabs" role="tablist" aria-label={t(group.labelKey, group.fallback)}>
        {group.tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            className="hub-tab"
            data-tour={tab.id === "names" ? "nav-names" : undefined}
            aria-selected={activeSection === tab.id}
            onClick={() => setActiveSection(tab.id)}
          >
            {t(tab.labelKey, tab.fallback)}
          </button>
        ))}
      </div>
      <PurposeStrip section={activeSection} isTr={language === 'tr'} />
      <div key={activeSection} data-dir={dir} className="view-enter" style={{ flex: 1, minHeight: 0, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <Suspense fallback={<ViewLoading />}>
          <MainContentView />
        </Suspense>
      </div>
    </div>
  )
}
