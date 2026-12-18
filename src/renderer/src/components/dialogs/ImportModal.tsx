import React, { useState } from 'react'
import { Modal } from '../common/Modal'
import { Button } from '../common/Button'
import { useTranslation } from '../../i18n/i18nStore'
import { useProjectStore } from '../../store/projectStore'
import { FolderOpen, CheckCircle2 } from 'lucide-react'

interface ImportModalProps {
  isOpen: boolean
  onClose: () => void
}

export const ImportModal: React.FC<ImportModalProps> = ({ isOpen, onClose }) => {
  const { t } = useTranslation()
  const project = useProjectStore((s) => s.project)
  const openProject = useProjectStore((s) => s.openProject)

  const [filePath, setFilePath] = useState('')
  const [targetMode, setTargetMode] = useState<'new' | 'existing'>('new')
  const [selectedChapterId, setSelectedChapterId] = useState<string>('')
  const [isImporting, setIsImporting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  if (!isOpen || !project) return null

  const handleChooseFile = async () => {
    setError(null)
    setSuccessMsg(null)
    try {
      const api = window.vrigoApi
      const res = await api.selectImportFile()
      if (res.success && res.data) {
        setFilePath(res.data)
      }
    } catch (err: any) {
      setError(err.message || 'Failed to select file.')
    }
  }

  const handleImport = async () => {
    if (!filePath) {
      setError('Please select a file to import.')
      return
    }

    setIsImporting(true)
    setError(null)
    setSuccessMsg(null)

    try {
      const api = window.vrigoApi
      const ext = filePath.split('.').pop()?.toLowerCase() || ''
      const format = ext === 'docx' ? 'docx' : ext === 'txt' ? 'txt' : 'md'

      const res = await api.importFile(project.path, {
        filePath,
        format,
        targetChapterId: targetMode === 'existing' ? selectedChapterId : undefined
      })

      if (res.success && res.data) {
        setSuccessMsg(
          t('import.successMsg', {
            sceneCount: res.data.sceneCount,
            wordCount: res.data.wordCount
          })
        )
        // Refresh project state
        await openProject(project.path)
        setTimeout(() => {
          onClose()
        }, 1200)
      } else {
        setError(res.error || 'Failed to import file.')
      }
    } catch (err: any) {
      setError(err.message || 'Error occurred during import.')
    } finally {
      setIsImporting(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('import.title')}
      maxWidth="540px"
      footer={
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', width: '100%' }}>
          <Button variant="ghost" onClick={onClose} disabled={isImporting}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="primary"
            onClick={handleImport}
            disabled={isImporting || !filePath}
          >
            {isImporting ? t('common.loading') : t('import.importBtn')}
          </Button>
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <p style={{ fontSize: '13px', color: 'var(--text-muted)', lineHeight: '1.5', margin: 0 }}>
          {t('import.subtitle')}
        </p>

        {error && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: '6px',
              backgroundColor: 'var(--status-revision-bg)',
              color: 'var(--status-revision-text)',
              fontSize: '12.5px'
            }}
          >
            {error}
          </div>
        )}

        {successMsg && (
          <div
            style={{
              padding: '12px 14px',
              borderRadius: '6px',
              backgroundColor: 'var(--status-complete-bg)',
              color: 'var(--status-complete-text)',
              fontSize: '13px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <CheckCircle2 size={16} />
            <span>{successMsg}</span>
          </div>
        )}

        {/* File Picker */}
        <div>
          <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
            {t('import.selectFile')}
          </label>
          <div style={{ display: 'flex', gap: '8px' }}>
            <div
              style={{
                flex: 1,
                padding: '8px 12px',
                borderRadius: '6px',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-surface)',
                color: filePath ? 'var(--text-main)' : 'var(--text-faint)',
                fontSize: '12.5px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap'
              }}
            >
              {filePath || 'No file chosen...'}
            </div>
            <Button
              variant="secondary"
              onClick={handleChooseFile}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}
            >
              <FolderOpen size={14} />
              <span>Browse</span>
            </Button>
          </div>
        </div>

        {/* Target Chapter Selection */}
        <div>
          <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
            {t('import.targetChapter')}
          </label>
          <div style={{ display: 'flex', gap: '10px', marginBottom: '10px' }}>
            <button
              type="button"
              onClick={() => setTargetMode('new')}
              style={{
                flex: 1,
                padding: '8px 12px',
                borderRadius: '6px',
                fontSize: '12.5px',
                border: `1.5px solid ${targetMode === 'new' ? 'var(--accent)' : 'var(--border-subtle)'}`,
                backgroundColor: targetMode === 'new' ? 'var(--bg-surface-active)' : 'var(--bg-surface)',
                color: targetMode === 'new' ? 'var(--accent)' : 'var(--text-main)',
                cursor: 'pointer'
              }}
            >
              {t('import.newChapter')}
            </button>
            <button
              type="button"
              onClick={() => {
                setTargetMode('existing')
                if (!selectedChapterId && project.chapters.length > 0) {
                  setSelectedChapterId(project.chapters[0].id)
                }
              }}
              style={{
                flex: 1,
                padding: '8px 12px',
                borderRadius: '6px',
                fontSize: '12.5px',
                border: `1.5px solid ${targetMode === 'existing' ? 'var(--accent)' : 'var(--border-subtle)'}`,
                backgroundColor: targetMode === 'existing' ? 'var(--bg-surface-active)' : 'var(--bg-surface)',
                color: targetMode === 'existing' ? 'var(--accent)' : 'var(--text-main)',
                cursor: 'pointer'
              }}
            >
              {t('import.currentChapter')}
            </button>
          </div>

          {targetMode === 'existing' && (
            <select
              value={selectedChapterId}
              onChange={(e) => setSelectedChapterId(e.target.value)}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: '6px',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-main)',
                fontSize: '13px'
              }}
            >
              {project.chapters.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.title}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>
    </Modal>
  )
}
