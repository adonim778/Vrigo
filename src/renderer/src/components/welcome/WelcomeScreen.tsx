import React, { useState, useEffect } from 'react'
import { THEMES, isLightTheme } from '../../../../shared/themes'
import {
  Book,
  Plus,
  FolderOpen,
  Clock,
  Trash2,
  ShieldCheck,
  Sun,
  Moon,
  Monitor,
  Feather,
  ArrowRight
} from 'lucide-react'
import { useProjectStore } from '../../store/projectStore'
import { useRecentStore } from '../../store/recentStore'
import { useThemeStore } from '../../store/themeStore'
import { CreateProjectModal } from '../dialogs/CreateProjectModal'

export const WelcomeScreen: React.FC = () => {
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const openProject = useProjectStore((s) => s.openProject)
  const { recentProjects, loadRecent, removeRecent } = useRecentStore()
  const { theme, setTheme } = useThemeStore()

  useEffect(() => {
    loadRecent()
  }, [])

  const mostRecent = recentProjects.length > 0 ? recentProjects[0] : null

  const handleOpenExisting = async () => {
    await openProject()
  }

  const handleOpenRecent = async (projectPath: string) => {
    await openProject(projectPath)
  }

  const handleResumeRecent = async () => {
    if (mostRecent) {
      await openProject(mostRecent.path, mostRecent.lastChapterId, mostRecent.lastSceneId)
    }
  }

  const cycleTheme = () => {
    const order: Array<typeof theme> = ['system', ...THEMES.map((t) => t.id)]
    setTheme(order[(order.indexOf(theme) + 1) % order.length])
  }

  const ThemeIcon = theme === 'system' ? Monitor : isLightTheme(theme) ? Sun : Moon

  return (
    <div
      style={{
        height: '100%',
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: 'var(--bg-canvas)',
        overflowY: 'auto'
      }}
    >
      {/* Top utility bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          padding: '16px 24px'
        }}
      >
        <button
          onClick={cycleTheme}
          title={`Theme: ${theme}`}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            padding: '6px 10px',
            borderRadius: '6px',
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-muted)',
            fontSize: '12px',
            cursor: 'pointer'
          }}
        >
          <ThemeIcon size={14} />
          <span style={{ textTransform: 'capitalize' }}>{theme}</span>
        </button>
      </div>

      {/* Center hero */}
      <div
        style={{
          maxWidth: '680px',
          width: '100%',
          margin: '0 auto',
          padding: '16px 20px 60px 20px',
          display: 'flex',
          flexDirection: 'column'
        }}
      >
        {/* Brand Header */}
        <div style={{ textAlign: 'center', marginBottom: '32px' }}>
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '12px',
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              margin: '0 auto 16px auto',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 12px rgba(0,0,0,0.04)'
            }}
          >
            <Book size={28} color="var(--accent)" />
          </div>

          <h1
            style={{
              fontSize: '28px',
              fontWeight: 700,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: 'var(--text-main)',
              marginBottom: '8px'
            }}
          >
            VRIGO
          </h1>
          <p
            className="font-serif"
            style={{
              fontSize: '16px',
              fontStyle: 'italic',
              color: 'var(--text-muted)'
            }}
          >
            The Local-First Studio for Novelists
          </p>
        </div>

        {/* Continue Writing Hero Card */}
        {mostRecent && (
          <div
            onClick={handleResumeRecent}
            style={{
              padding: '18px 22px',
              borderRadius: '10px',
              backgroundColor: 'var(--bg-surface)',
              border: '1.5px solid var(--accent)',
              boxShadow: '0 4px 16px rgba(0, 0, 0, 0.04)',
              cursor: 'pointer',
              marginBottom: '28px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              transition: 'transform 0.12s ease'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = 'translateY(-1px)'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'translateY(0)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', overflow: 'hidden' }}>
              <div
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-contrast)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}
              >
                <Feather size={20} />
              </div>
              <div style={{ overflow: 'hidden' }}>
                <div
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    color: 'var(--accent)',
                    marginBottom: '2px'
                  }}
                >
                  Continue Writing
                </div>
                <div
                  style={{
                    fontSize: '15px',
                    fontWeight: 700,
                    color: 'var(--text-main)'
                  }}
                  className="truncate"
                >
                  {mostRecent.title}
                </div>
                <div
                  style={{
                    fontSize: '12px',
                    color: 'var(--text-muted)',
                    marginTop: '2px'
                  }}
                  className="truncate"
                >
                  {mostRecent.lastChapterTitle ? `${mostRecent.lastChapterTitle}` : 'Manuscript'}
                  {mostRecent.lastSceneTitle ? ` / ${mostRecent.lastSceneTitle}` : ''}
                  {mostRecent.lastSceneWords !== undefined && mostRecent.lastSceneWords > 0
                    ? ` • ${mostRecent.lastSceneWords.toLocaleString()} words`
                    : ''}
                </div>
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '12.5px',
                fontWeight: 600,
                color: 'var(--accent)',
                padding: '8px 14px',
                borderRadius: '6px',
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-subtle)',
                flexShrink: 0,
                marginLeft: '12px'
              }}
            >
              <span>Resume</span>
              <ArrowRight size={14} />
            </div>
          </div>
        )}

        {/* Primary Action Buttons */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '16px',
            marginBottom: '36px'
          }}
        >
          <div
            onClick={() => setIsCreateModalOpen(true)}
            style={{
              padding: '20px',
              borderRadius: '8px',
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-start',
              gap: '12px',
              transition: 'border-color 0.15s, transform 0.15s'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = 'var(--accent)'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = 'var(--border-subtle)'
            }}
          >
            <div
              style={{
                padding: '8px',
                borderRadius: '6px',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--accent)'
              }}
            >
              <Plus size={20} />
            </div>
            <div>
              <div style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-main)' }}>
                New Book
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                Start a new project folder on your drive
              </div>
            </div>
          </div>

          <div
            onClick={handleOpenExisting}
            style={{
              padding: '20px',
              borderRadius: '8px',
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-start',
              gap: '12px',
              transition: 'border-color 0.15s, transform 0.15s'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = 'var(--accent)'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = 'var(--border-subtle)'
            }}
          >
            <div
              style={{
                padding: '8px',
                borderRadius: '6px',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--accent)'
              }}
            >
              <FolderOpen size={20} />
            </div>
            <div>
              <div style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-main)' }}>
                Open Book
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                Open an existing Vrigo project directory
              </div>
            </div>
          </div>
        </div>

        {/* Recent Projects List */}
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              marginBottom: '12px'
            }}
          >
            <Clock size={15} color="var(--text-faint)" />
            <h2
              style={{
                fontSize: '12px',
                fontWeight: 700,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: 'var(--text-muted)'
              }}
            >
              Recent Projects
            </h2>
          </div>

          {recentProjects.length === 0 ? (
            <div
              style={{
                padding: '32px',
                textAlign: 'center',
                backgroundColor: 'var(--bg-surface)',
                border: '1px dashed var(--border-subtle)',
                borderRadius: '8px',
                color: 'var(--text-muted)',
                fontSize: '13px'
              }}
            >
              No recent projects found. Create or open a book above to begin.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {recentProjects.map((item) => (
                <div
                  key={item.path}
                  onClick={() => handleOpenRecent(item.path)}
                  style={{
                    padding: '12px 16px',
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '6px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                    transition: 'background-color 0.15s ease'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = 'var(--bg-surface-hover)'
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'var(--bg-surface)'
                  }}
                >
                  <div style={{ overflow: 'hidden', marginRight: '16px' }}>
                    <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-main)' }}>
                      {item.title}
                    </div>
                    <div
                      style={{
                        fontSize: '11px',
                        color: 'var(--text-muted)',
                        marginTop: '2px'
                      }}
                      className="truncate"
                    >
                      {item.author} &bull; {item.path}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                    <span style={{ fontSize: '11px', color: 'var(--text-faint)' }}>
                      {new Date(item.lastOpenedAt).toLocaleDateString()}
                    </span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        removeRecent(item.path)
                      }}
                      title="Remove from recent list"
                      style={{
                        padding: '4px',
                        color: 'var(--text-faint)',
                        borderRadius: '4px'
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Local-first trust badge */}
        <div
          style={{
            marginTop: '48px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            fontSize: '12px',
            color: 'var(--text-faint)'
          }}
        >
          <ShieldCheck size={16} />
          <span>Local-first &bull; 100% offline &bull; No cloud accounts or subscriptions</span>
        </div>
      </div>

      <CreateProjectModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
      />
    </div>
  )
}
