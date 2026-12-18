import { recordWords, totalWords } from '../../utils/insights'
import { useAiEnabled } from '../../hooks/useAiEnabled'
import { useSettingsStore } from '../../store/settingsStore'
import React, { Suspense, useEffect, useState } from 'react'
import { Header } from './Header'
import { Sidebar } from './Sidebar'
import { MainContent } from '../editor/MainContent'
import { ErrorDialog } from '../dialogs/ErrorDialog'
import { AiAssistantModal } from '../ai/AiAssistantModal'
import { FacingPagesModal } from '../editor/FacingPagesModal'
import { ToastContainer } from '../common/ToastContainer'
import { CommandPalette } from './CommandPalette'
import { useProjectStore } from '../../store/projectStore'
import { useUiStore } from '../../store/uiStore'
import { migratePlainTextToDoc } from '../../types'

// Opened on demand, so they stay out of the start-up bundle.
const SearchModal = React.lazy(() => import('../search/SearchModal').then((m) => ({ default: m.SearchModal })))
const AiChatPanel = React.lazy(() => import('../ai/AiChatPanel').then((m) => ({ default: m.AiChatPanel })))
const ContinuityModal = React.lazy(() => import('../ai/ContinuityModal').then((m) => ({ default: m.ContinuityModal })))
const ImportModal = React.lazy(() => import('../dialogs/ImportModal').then((m) => ({ default: m.ImportModal })))

const CHROME_MS = 520
const CHROME_EASE = 'cubic-bezier(0.16, 1, 0.3, 1)'

export const AppShell: React.FC = () => {
  const error = useProjectStore((s) => s.error)
  const clearError = useProjectStore((s) => s.clearError)
  const goToNextScene = useProjectStore((s) => s.goToNextScene)
  const goToPreviousScene = useProjectStore((s) => s.goToPreviousScene)
  const project = useProjectStore((s) => s.project)
  const activeChapterId = useProjectStore((s) => s.activeChapterId)
  const activeSceneId = useProjectStore((s) => s.activeSceneId)
  const updateScene = useProjectStore((s) => s.updateScene)

  const {
    isFocusMode,
    isSidebarCollapsed,
    toggleFocusMode,
    setFocusMode,
    toggleSidebar,
    toggleContextPanel,
    openSearch,
    isSearchOpen,
    isFacingPagesOpen,
    isAiModalOpen,
    closeAiModal,
    isAiPanelOpen,
    isAiPanelWide,
    setAiPanelOpen,
    toggleAiPanel,
    isContinuityModalOpen,
    closeContinuityModal,
    isImportModalOpen,
    closeImportModal
  } = useUiStore()

  // Daily word log for the Writing hub: checks the book total every few seconds.
  const projectIdForLog = project?.metadata.id
  useEffect(() => {
    if (!projectIdForLog) return
    // Only the project that owns this log may feed it: while a book is being closed or swapped the store
    // already holds another project (or none), and counting that one would credit its whole length as written today.
    const tick = () => {
      const current = useProjectStore.getState().project
      if (current?.metadata.id === projectIdForLog) recordWords(projectIdForLog, totalWords(current))
    }
    tick()
    const id = window.setInterval(tick, 6000)
    return () => {
      tick()
      window.clearInterval(id)
    }
  }, [projectIdForLog])

  useEffect(() => {
    ;(window as any).useProjectStore = useProjectStore
    ;(window as any).useUiStore = useUiStore
  }, [])

  const [windowWidth, setWindowWidth] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : 1200))

  useEffect(() => {
    const handleResize = () => {
      const w = window.innerWidth
      setWindowWidth(w)
      if (w < 960 && !useUiStore.getState().isSidebarCollapsed) {
        useUiStore.getState().setSidebarCollapsed(true)
      }
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  // Global writer shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // F11: Full Zen Focus Mode toggle
      if (e.key === 'F11') {
        e.preventDefault()
        toggleFocusMode()
        return
      }

      // Escape: leave focus mode
      if (e.key === 'Escape' && isFocusMode) {
        e.preventDefault()
        setFocusMode(false)
        return
      }

      // Ctrl+\: Toggle Manuscript Sidebar
      if (e.ctrlKey && e.key === '\\') {
        e.preventDefault()
        toggleSidebar()
        return
      }

      // Alt+S: Toggle Right Context Panel
      if (e.altKey && (e.key === 's' || e.key === 'S')) {
        e.preventDefault()
        toggleContextPanel()
        return
      }

      // Ctrl+Shift+F / Cmd+Shift+F: Global Search (even in Focus Mode)
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'F' || e.key === 'f')) {
        e.preventDefault()
        openSearch()
        return
      }

      // Ctrl+K / Cmd+K: Command palette
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault()
        useUiStore.getState().toggleCommandPalette()
        return
      }

      // Ctrl+J / Cmd+J: Toggle AI Panel
      if ((e.ctrlKey || e.metaKey) && (e.key === 'j' || e.key === 'J')) {
        e.preventDefault()
        if (useSettingsStore.getState().settings?.ai?.enabled !== false) toggleAiPanel()
        return
      }

      // Alt+Down / Alt+Up: Move to Next / Previous Scene
      if (e.altKey && e.key === 'ArrowDown') {
        e.preventDefault()
        goToNextScene()
        return
      }

      if (e.altKey && e.key === 'ArrowUp') {
        e.preventDefault()
        goToPreviousScene()
        return
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [
    isFocusMode,
    toggleFocusMode,
    setFocusMode,
    toggleSidebar,
    toggleContextPanel,
    toggleAiPanel,
    openSearch,
    goToNextScene,
    goToPreviousScene
  ])

  const immersive = isFocusMode
  const aiOn = useAiEnabled()

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        width: '100%',
        overflow: 'hidden'
      }}
    >
      <div
        style={{
          display: 'flex',
          flex: 1,
          minWidth: 0,
          minHeight: 0,
          overflow: 'hidden',
          marginRight: isAiPanelOpen ? (windowWidth < 1000 ? '0px' : `${Math.min(isAiPanelWide ? 620 : 440, Math.round(windowWidth * 0.44))}px`) : '0px',
          transition: 'margin-right 0.22s cubic-bezier(0.16, 1, 0.3, 1)'
        }}
      >
        {/* Chrome that empties out when focus mode starts */}
        <div
          aria-hidden={immersive}
          style={{
            flexShrink: 0,
            width: immersive ? 0 : isSidebarCollapsed ? 56 : 248,
            opacity: immersive ? 0 : 1,
            overflow: 'hidden',
            visibility: immersive ? 'hidden' : 'visible',
            transition: `width ${CHROME_MS}ms ${CHROME_EASE}, opacity ${CHROME_MS * 0.7}ms ease, visibility 0s linear ${immersive ? CHROME_MS : 0}ms`
          }}
        >
          <Sidebar />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, minHeight: 0 }}>
          <div
            aria-hidden={immersive}
            style={{
              flexShrink: 0,
              height: immersive ? 0 : 48,
              opacity: immersive ? 0 : 1,
              overflow: immersive ? 'hidden' : 'visible', // visible so the menu and warnings popovers can drop below the bar
              visibility: immersive ? 'hidden' : 'visible',
              transition: `height ${CHROME_MS}ms ${CHROME_EASE}, opacity ${CHROME_MS * 0.7}ms ease, visibility 0s linear ${immersive ? CHROME_MS : 0}ms`
            }}
          >
            <Header />
          </div>
          <div style={{ display: 'flex', flex: 1, minWidth: 0, minHeight: 0, overflow: 'hidden' }}>
            <MainContent />
          </div>
        </div>
      </div>

      {isSearchOpen && (
        <Suspense fallback={null}>
          <SearchModal />
        </Suspense>
      )}
      {error && <ErrorDialog error={error} onClose={clearError} />}

      {/* Modern Slide-in AI Writing Assistant Panel */}
      {isAiPanelOpen && aiOn && (
        <Suspense fallback={null}>
          <AiChatPanel isOpen={isAiPanelOpen} onClose={() => setAiPanelOpen(false)} />
        </Suspense>
      )}

      {/* AI Assistant Modal (Legacy / Quick Actions) */}
      {isAiModalOpen && (
        <AiAssistantModal
          isOpen={isAiModalOpen}
          onClose={closeAiModal}
          selectedText={window.getSelection()?.toString() || ''}
          currentSceneText={
            project && activeChapterId && activeSceneId
              ? project.scenes[activeChapterId]?.find((s) => s.id === activeSceneId)?.body || ''
              : ''
          }
          onApplyText={async (newText, mode) => {
            if (!activeChapterId || !activeSceneId || !project) return
            const currentScene = project.scenes[activeChapterId]?.find((s) => s.id === activeSceneId)
            if (!currentScene) return
            const body = mode === 'replace' ? newText : `${currentScene.body}\n\n${newText}`
            await updateScene({ ...currentScene, body, content: migratePlainTextToDoc(body) })
          }}
        />
      )}

      {/* Narrative Continuity Check Modal */}
      {isContinuityModalOpen && (
        <Suspense fallback={null}>
          <ContinuityModal isOpen={isContinuityModalOpen} onClose={closeContinuityModal} />
        </Suspense>
      )}

      {/* Manuscript Import Modal */}
      {isImportModalOpen && (
        <Suspense fallback={null}>
          <ImportModal isOpen={isImportModalOpen} onClose={closeImportModal} />
        </Suspense>
      )}

      {/* Real Print Facing Pages Spread Preview */}
      {isFacingPagesOpen && (
        <FacingPagesModal
          isOpen={isFacingPagesOpen}
          onClose={() => useUiStore.getState().setFacingPagesOpen(false)}
        />
      )}

      {/* Global Notifications & Toasts */}
      <ToastContainer />
      <CommandPalette />
    </div>
  )
}