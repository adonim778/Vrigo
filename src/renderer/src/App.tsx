import React, { Suspense, useEffect, useState } from 'react'
import { useProjectStore } from './store/projectStore'
import { useRecentStore } from './store/recentStore'
import { useUiStore } from './store/uiStore'
import { useThemeStore } from './store/themeStore'
import { useSettingsStore } from './store/settingsStore'
import { useTutorialStore } from './store/tutorialStore'
import { useI18nStore } from './i18n/i18nStore'
import { LibraryView } from './components/library/LibraryView'
import { AppShell } from './components/shell/AppShell'
import { ErrorDialog } from './components/dialogs/ErrorDialog'
import { ErrorBoundary } from './components/common/ErrorBoundary'
import { InteractiveTour } from './components/tutorial/InteractiveTour'
import { BookOpeningAnimation } from './components/animation/BookOpeningAnimation'
import { NewBookOnboardingModal } from './components/dialogs/NewBookOnboardingModal'
import { UpdateWizardModal } from './components/update/UpdateWizardModal'
import { InstallationDetectionResult } from './types'
import { executeSaveFlush } from './services/saveCoordinator'
import { startMcpBridge } from './services/mcpBridge'
import { FirstRunAiChoice } from './components/welcome/FirstRunAiChoice'

const SettingsModal = React.lazy(() => import('./components/settings/SettingsModal').then((m) => ({ default: m.SettingsModal })))

export const App: React.FC = () => {
  const [showUpdateWizard, setShowUpdateWizard] = useState(false)
  const [detectionData, setDetectionData] = useState<InstallationDetectionResult | null>(null)
  const project = useProjectStore((s) => s.project)
  const error = useProjectStore((s) => s.error)
  const clearError = useProjectStore((s) => s.clearError)
  const initTheme = useThemeStore((s) => s.initTheme)
  const initLanguage = useI18nStore((s) => s.initLanguage)
  const t = useI18nStore((s) => s.t)
  // Strings written through tt() are read at render time, so a language change re-renders the whole screen.
  const language = useI18nStore((s) => s.language)
  const animationsEnabled = useSettingsStore((s) => s.settings?.animationsEnabled)

  const newlyCreatedProjectForOpening = useUiStore((s) => s.newlyCreatedProjectForOpening)
  const setNewlyCreatedProjectForOpening = useUiStore((s) => s.setNewlyCreatedProjectForOpening)
  const openOnboardingModal = useUiStore((s) => s.openOnboardingModal)
  const isSettingsOpen = useSettingsStore((s) => s.isSettingsOpen)

  useEffect(() => {
    ;(window as any).useProjectStore = useProjectStore
    ;(window as any).useRecentStore = useRecentStore
    ;(window as any).useSettingsStore = useSettingsStore
    ;(window as any).useUiStore = useUiStore
    ;(window as any).useTutorialStore = useTutorialStore
    useSettingsStore.getState().loadSettings()
    initTheme()
    initLanguage()

    // Automatic startup update/migration check
    const checkUpdates = async () => {
      try {
        const api = window.vrigoApi
        if (api?.detectInstallation) {
          const res = await api.detectInstallation()
          if (res?.success && res.data && res.data.isUpdate) {
            setDetectionData(res.data)
            setShowUpdateWizard(true)
          }
        }
      } catch {
        // ignore
      }
    }
    checkUpdates()
  }, [])

  // Controlled close protocol: flush unsaved editor state before window closes
  useEffect(() => {
    const api = window.vrigoApi
    if (api?.onPrepareToClose) {
      const unsubscribe = api.onPrepareToClose(async () => {
        return await executeSaveFlush()
      })
      return () => unsubscribe()
    }
  }, [])

  // Tool calls from external AI clients (Settings > AI connections)
  useEffect(() => startMcpBridge(), [])

  useEffect(() => {
    document.documentElement.setAttribute('data-animations', animationsEnabled === false ? 'false' : 'true')
  }, [animationsEnabled])

  const handleOpeningAnimationComplete = (projId: string) => {
    setNewlyCreatedProjectForOpening(null)
    try {
      const shown = localStorage.getItem('vrigo_onboarding_shown_' + projId)
      if (shown !== 'true') {
        openOnboardingModal(projId)
      }
    } catch {}
  }

  return (
    <div className="app-root-container">
      {!project && <div className="app-global-ambient-glow" aria-hidden="true" />}
      <div className="app-content-layer" key={language}>
        {project ? <AppShell /> : <LibraryView />}
      </div>
      <ErrorBoundary
        fallbackTitle={t("ui.settingsErrTitle")}
        fallbackMessage={t("ui.settingsErrMsg")}
        onReset={() => useSettingsStore.getState().closeSettings()}
      >
        {isSettingsOpen && (
          <Suspense fallback={null}>
            <SettingsModal />
          </Suspense>
        )}
      </ErrorBoundary>
      <InteractiveTour />
      <FirstRunAiChoice />
      <NewBookOnboardingModal />

      <UpdateWizardModal
        isOpen={showUpdateWizard}
        detectionData={detectionData}
        onClose={() => setShowUpdateWizard(false)}
        onUpdateCompleted={() => {
          useRecentStore.getState().loadRecent()
        }}
      />

      {newlyCreatedProjectForOpening && (
        <BookOpeningAnimation
          info={newlyCreatedProjectForOpening}
          onComplete={() => handleOpeningAnimationComplete(newlyCreatedProjectForOpening.id)}
        />
      )}

      {!project && <ErrorDialog error={error} onClose={clearError} />}
    </div>
  )
}
