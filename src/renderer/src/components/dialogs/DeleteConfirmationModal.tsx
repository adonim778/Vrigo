import React from 'react'
import { useTranslation } from '../../i18n/i18nStore'
import { Modal } from '../common/Modal'
import { Button } from '../common/Button'
import { AlertTriangle } from 'lucide-react'

interface DeleteConfirmationModalProps {
  isOpen: boolean
  title: string
  itemName: string
  itemType?: 'Chapter' | 'Scene' | string
  warningMessage?: string
  zIndex?: number
  onConfirm: () => void
  onClose: () => void
}

export const DeleteConfirmationModal: React.FC<DeleteConfirmationModalProps> = ({
  isOpen,
  title,
  itemName,
  itemType,
  warningMessage,
  zIndex = 10000,
  onConfirm,
  onClose
}) => {
  const { t } = useTranslation()
  const typeLabel = itemType === 'Chapter' ? t('ui.typeChapter') : itemType === 'Scene' ? t('ui.typeScene') : itemType
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      maxWidth="420px"
      zIndex={zIndex}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('ui.cancel')}
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              onConfirm()
              onClose()
            }}
          >
            {t('ui.deleteItem', { type: typeLabel ?? '' })}
          </Button>
        </>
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
        <div style={{ fontSize: '13px', lineHeight: '1.5', color: 'var(--text-main)' }}>
          <p style={{ marginBottom: '8px' }}>
            {t('ui.confirmDelete', { name: itemName })}
          </p>
          <p style={{ color: 'var(--text-muted)', fontSize: '12px' }}>
            {warningMessage ||
              (itemType === 'Chapter'
                ? t('ui.deleteChapterWarn')
                : t('ui.deleteSceneWarn'))}
          </p>
        </div>
      </div>
    </Modal>
  )
}