import React from 'react'
import { Modal } from './Modal'
import { Button } from './Button'
import { AlertTriangle } from 'lucide-react'
import { useTranslation } from '../../i18n/i18nStore'

export interface ConfirmModalProps {
  isOpen: boolean
  title?: string
  message: React.ReactNode
  confirmLabel?: string
  cancelLabel?: string
  variant?: 'danger' | 'primary'
  isProcessing?: boolean
  zIndex?: number
  onConfirm: () => void | Promise<void>
  onCancel: () => void
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  confirmLabel,
  cancelLabel,
  variant = 'danger',
  isProcessing = false,
  zIndex = 10000,
  onConfirm,
  onCancel
}) => {
  const { t } = useTranslation()

  if (!isOpen) return null

  return (
    <Modal
      isOpen={isOpen}
      onClose={onCancel}
      title={title || t('common.confirm', 'Onayla')}
      maxWidth="440px"
      zIndex={zIndex}
      footer={
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', width: '100%' }}>
          <Button variant="ghost" onClick={onCancel} disabled={isProcessing} data-testid="confirm-cancel-btn">
            {cancelLabel || t('common.cancel', 'İptal')}
          </Button>
          <Button variant={variant} onClick={onConfirm} disabled={isProcessing} data-testid="confirm-ok-btn">
            {isProcessing ? t('common.loading', 'Yükleniyor...') : (confirmLabel || t('common.confirm', 'Onayla'))}
          </Button>
        </div>
      }
    >
      <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start' }}>
        <div
          style={{
            padding: '8px',
            borderRadius: '50%',
            backgroundColor: variant === 'danger' ? 'var(--status-revision-bg)' : 'var(--accent-dim)',
            color: variant === 'danger' ? 'var(--status-revision-text)' : 'var(--accent)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}
        >
          <AlertTriangle size={20} />
        </div>
        <div style={{ fontSize: '13.5px', lineHeight: '1.5', color: 'var(--text-main)', flex: 1 }}>
          {message}
        </div>
      </div>
    </Modal>
  )
}
