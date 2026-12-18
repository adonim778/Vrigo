import React, { useState, useEffect } from 'react'
import { Settings as SettingsIcon } from 'lucide-react'
import { useProjectStore } from '../../store/projectStore'
import { useRecentStore } from '../../store/recentStore'
import { useSettingsStore } from '../../store/settingsStore'
import { useTranslation } from '../../i18n/i18nStore'
import { FullLibraryView } from './FullLibraryView'
import { BookshelfSwitcher } from './BookshelfSwitcher'
import { CreateProjectModal } from '../dialogs/CreateProjectModal'
import { VrigoLogo } from '../common/VrigoLogo'

/** The home screen: the writer's books and nothing else. */
export const LibraryView: React.FC = () => {
  const { t } = useTranslation()
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)

  const recentProjects = useRecentStore((s) => s.recentProjects)
  const folders = useRecentStore((s) => s.folders)
  const loadRecent = useRecentStore((s) => s.loadRecent)
  const openProject = useProjectStore((s) => s.openProject)
  const openSettings = useSettingsStore((s) => s.openSettings)

  useEffect(() => {
    loadRecent()
  }, [])

  // A book opens where the writer left it. Password prompts happen in FullLibraryView, before this is called.
  const handleOpenBook = async (projectPath: string) => {
    const book = recentProjects.find((b) => b.path === projectPath)
    await openProject(projectPath, book?.lastChapterId, book?.lastSceneId)
  }

  return (
    <div
      className="library-view-container"
      style={{
        height: '100vh',
        width: '100vw',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: 'var(--library-bg-canvas, var(--bg-canvas))',
        overflow: 'hidden',
        color: 'var(--text-main)',
        fontFamily: 'var(--font-sans)',
        position: 'relative'
      }}
    >
      <header
        data-tour="lib-rail"
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: '14px 22px', flexShrink: 0, userSelect: 'none' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <VrigoLogo size={24} withText={false} />
          <span style={{ fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 500, letterSpacing: '-0.01em' }}>Vrigo</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ width: 200 }}>
            <BookshelfSwitcher />
          </div>
          <button
            type="button"
            className="lib-icon-btn"
            data-tour="lib-settings"
            data-testid="library-settings"
            title={t('settings.title', 'Ayarlar')}
            aria-label={t('settings.title', 'Ayarlar')}
            onClick={() => openSettings('general')}
          >
            <SettingsIcon size={18} strokeWidth={1.8} />
          </button>
        </div>
      </header>

      <div
        className="library-main-content"
        style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', minWidth: 0, position: 'relative' }}
      >
        <FullLibraryView
          projects={recentProjects}
          folders={folders}
          onOpenBook={handleOpenBook}
          onCreateBook={() => setIsCreateModalOpen(true)}
          onOpenExisting={() => void openProject()}
        />
      </div>

      {isCreateModalOpen && (
        <CreateProjectModal isOpen={isCreateModalOpen} onClose={() => setIsCreateModalOpen(false)} />
      )}
    </div>
  )
}

export default LibraryView
