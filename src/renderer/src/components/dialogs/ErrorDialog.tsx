import React from 'react'
import { Modal } from '../common/Modal'
import { Button } from '../common/Button'
import { AlertTriangle } from 'lucide-react'
import { useTranslation } from '../../i18n/i18nStore'

interface ErrorDialogProps {
  error: string | null
  zIndex?: number
  onClose: () => void
}

export const ErrorDialog: React.FC<ErrorDialogProps> = ({ error, onClose, zIndex = 10000 }) => {
  const { t } = useTranslation()
  if (!error) return null

  return (
    <Modal
      isOpen={!!error}
      onClose={onClose}
      title={t('common.error', 'Bildirim')}
      maxWidth="420px"
      zIndex={zIndex}
      footer={
        <Button variant="primary" onClick={onClose}>
          {t('common.done', 'Anladım')}
        </Button>
      }
    >
      <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start' }}>
        <div
          style={{
            padding: '8px',
            borderRadius: '50%',
            backgroundColor: 'var(--status-revision-bg)',
            color: 'var(--status-revision-text)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}
        >
          <AlertTriangle size={20} />
        </div>
        <div style={{ fontSize: '14px', lineHeight: '1.5', color: 'var(--text-main)' }}>
          {error}
        </div>
      </div>
    </Modal>
  )
}
