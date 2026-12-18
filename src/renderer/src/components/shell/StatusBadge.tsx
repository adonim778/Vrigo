import React from 'react'
import { SceneStatus } from '../../types'
import { useTranslation } from '../../i18n/i18nStore'

export const STATUS_STYLE_CONFIG: Record<
  SceneStatus,
  { bgVar: string; textVar: string }
> = {
  draft: {
    bgVar: 'var(--status-draft-bg)',
    textVar: 'var(--status-draft-text)'
  },
  in_progress: {
    bgVar: 'var(--status-inprogress-bg)',
    textVar: 'var(--status-inprogress-text)'
  },
  complete: {
    bgVar: 'var(--status-complete-bg)',
    textVar: 'var(--status-complete-text)'
  },
  needs_revision: {
    bgVar: 'var(--status-revision-bg)',
    textVar: 'var(--status-revision-text)'
  },
  final: {
    bgVar: 'var(--status-final-bg)',
    textVar: 'var(--status-final-text)'
  }
}

export const StatusBadge: React.FC<{ status: SceneStatus; size?: 'sm' | 'md' }> = ({
  status,
  size = 'sm'
}) => {
  const { t } = useTranslation()
  const styleConfig = STATUS_STYLE_CONFIG[status] || STATUS_STYLE_CONFIG.draft
  const isSmall = size === 'sm'

  const labels: Record<SceneStatus, string> = {
    draft: t('status.draft', 'Taslak'),
    in_progress: t('status.in_progress', 'Yazılıyor'),
    complete: t('status.complete', 'Tamamlandı'),
    needs_revision: t('status.needs_revision', 'Revizyon Gerekli'),
    final: t('status.final', 'Final')
  }

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: isSmall ? '2px 6px' : '3px 8px',
        fontSize: isSmall ? '11px' : '12px',
        fontWeight: 500,
        borderRadius: '4px',
        backgroundColor: styleConfig.bgVar,
        color: styleConfig.textVar,
        whiteSpace: 'nowrap',
        letterSpacing: '0.02em',
        lineHeight: 1.2
      }}
    >
      {labels[status] || labels.draft}
    </span>
  )
}
