import React, { useState } from 'react'
import { Modal } from '../common/Modal'
import { Button } from '../common/Button'
import { useProjectStore } from '../../store/projectStore'
import { useTranslation, tt } from '../../i18n/i18nStore'
import { SceneStatus } from '../../types'

interface CreateSceneModalProps {
  isOpen: boolean
  onClose: () => void
  chapterId: string | null
}

export const CreateSceneModal: React.FC<CreateSceneModalProps> = ({
  isOpen,
  onClose,
  chapterId
}) => {
  const { t } = useTranslation()
  const [title, setTitle] = useState('')
  const [synopsis, setSynopsis] = useState('')
  const [status, setStatus] = useState<SceneStatus>('draft')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const createScene = useProjectStore((s) => s.createScene)
  const project = useProjectStore((s) => s.project)

  const currentChapter = project?.chapters.find((c) => c.id === chapterId)
  const existingScenes = chapterId ? project?.scenes[chapterId] || [] : []

  const prefix = tt("auto.07e18edd")
  const defaultSceneTitle = `${prefix} ${String(existingScenes.length + 1).padStart(2, '0')}`

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!chapterId) return

    const sceneTitle = title.trim() || defaultSceneTitle

    setIsSubmitting(true)
    const success = await createScene(chapterId, sceneTitle, synopsis, status)
    setIsSubmitting(false)

    if (success) {
      setTitle('')
      setSynopsis('')
      setStatus('draft')
      onClose()
    }
  }

  const modalTitle = t('manuscriptView.newSceneIn', '"{chapter}" İçinde Yeni Sahne', {
    chapter: currentChapter?.title || t('common.chapters', 'Bölüm')
  })

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={modalTitle}
      maxWidth="460px"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={isSubmitting}>
            {t('common.cancel', 'İptal')}
          </Button>
          <Button variant="primary" onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting
              ? t('manuscriptView.creating', 'Oluşturuluyor...')
              : t('manuscriptView.createSceneButton', 'Sahne Oluştur')}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div>
          <label
            style={{
              display: 'block',
              fontSize: '12px',
              fontWeight: 600,
              textTransform: 'none',
              letterSpacing: '0',
              color: 'var(--text-muted)',
              marginBottom: '6px'
            }}
          >
            {t('manuscriptView.sceneTitle', 'Sahne Başlığı')}
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={defaultSceneTitle}
            autoFocus
            style={{
              width: '100%',
              padding: '8px 12px',
              borderRadius: '6px',
              border: '1px solid var(--border-subtle)',
              backgroundColor: 'var(--bg-canvas)',
              color: 'var(--text-main)',
              fontSize: '14px',
              outline: 'none'
            }}
          />
        </div>

        <div>
          <label
            style={{
              display: 'block',
              fontSize: '12px',
              fontWeight: 600,
              textTransform: 'none',
              letterSpacing: '0',
              color: 'var(--text-muted)',
              marginBottom: '6px'
            }}
          >
            {t('manuscriptView.synopsisBrief', 'Sahne Özeti / Kısa Bilgi')}
          </label>
          <textarea
            value={synopsis}
            onChange={(e) => setSynopsis(e.target.value)}
            rows={2}
            placeholder={t('manuscriptView.synopsisPlaceholder', 'Bu sahnede neler yaşanıyor?')}
            style={{
              width: '100%',
              padding: '8px 12px',
              borderRadius: '6px',
              border: '1px solid var(--border-subtle)',
              backgroundColor: 'var(--bg-canvas)',
              color: 'var(--text-main)',
              fontSize: '14px',
              outline: 'none',
              resize: 'vertical'
            }}
          />
        </div>

        <div>
          <label
            style={{
              display: 'block',
              fontSize: '12px',
              fontWeight: 600,
              textTransform: 'none',
              letterSpacing: '0',
              color: 'var(--text-muted)',
              marginBottom: '6px'
            }}
          >
            {t('manuscriptView.initialStatus', 'Başlangıç Durumu')}
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as SceneStatus)}
            style={{
              width: '100%',
              padding: '8px 12px',
              borderRadius: '6px',
              border: '1px solid var(--border-subtle)',
              backgroundColor: 'var(--bg-canvas)',
              color: 'var(--text-main)',
              fontSize: '14px',
              outline: 'none'
            }}
          >
            <option value="draft">{t('status.draft', 'Taslak')}</option>
            <option value="in_progress">{t('status.in_progress', 'Yazılıyor')}</option>
            <option value="complete">{t('status.complete', 'Tamamlandı')}</option>
            <option value="needs_revision">{t('status.needs_revision', 'Revizyon Gerekli')}</option>
            <option value="final">{t('status.final', 'Final')}</option>
          </select>
        </div>
      </form>
    </Modal>
  )
}
