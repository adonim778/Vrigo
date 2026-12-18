import React, { useState } from 'react'
import { useTranslation } from '../../i18n/i18nStore'
import { Modal } from '../common/Modal'
import { Button } from '../common/Button'
import { useProjectStore } from '../../store/projectStore'

interface CreateChapterModalProps {
  isOpen: boolean
  onClose: () => void
}

export const CreateChapterModal: React.FC<CreateChapterModalProps> = ({ isOpen, onClose }) => {
  const { t } = useTranslation()
  const [title, setTitle] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const createChapter = useProjectStore((s) => s.createChapter)
  const chaptersCount = useProjectStore((s) => s.project?.chapters.length || 0)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const chapterTitle = title.trim() || `Chapter ${String(chaptersCount + 1).padStart(2, '0')}`

    setIsSubmitting(true)
    const success = await createChapter(chapterTitle)
    setIsSubmitting(false)

    if (success) {
      setTitle('')
      onClose()
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t("ui.createChapterTitle")}
      maxWidth="420px"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={isSubmitting}>
            {t("ui.cancel")}
          </Button>
          <Button variant="primary" onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting ? t("ui.creating") : t("ui.createChapter")}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit}>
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
          {t("ui.chapterTitleLabel")}
        </label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={`Chapter ${String(chaptersCount + 1).padStart(2, '0')}`}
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
      </form>
    </Modal>
  )
}
