import React from 'react'
import { useTranslation } from '../../i18n/i18nStore'
import { Character } from '../../types'
import { useProjectStore } from '../../store/projectStore'
import { User, X, ExternalLink } from 'lucide-react'

interface CharacterHoverCardProps {
  character: Character | null
  position: { x: number; y: number } | null
  onClose: () => void
  onMouseEnter?: () => void
  onMouseLeave?: () => void
}

export const CharacterHoverCard: React.FC<CharacterHoverCardProps> = ({
  character,
  position,
  onClose,
  onMouseEnter,
  onMouseLeave
}) => {
  const { t } = useTranslation()
  const setActiveSection = useProjectStore((s) => s.setActiveSection)

  if (!character || !position) return null

  const handleOpenInStoryBible = () => {
    setActiveSection('characters')
    onClose()
  }

  return (
    <div
      className="character-hover-card"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={{
        position: 'fixed',
        left: Math.max(16, Math.min(position.x, window.innerWidth - 280)),
        top: Math.max(16, Math.min(position.y + 12, window.innerHeight - 200)),
        width: '260px',
        backgroundColor: 'var(--bg-surface)',
        border: '1px solid var(--border-subtle)',
        borderRadius: '8px',
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.15)',
        padding: '12px 14px',
        zIndex: 120,
        animation: 'scaleIn 0.15s ease'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '6px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div
            style={{
              width: '24px',
              height: '24px',
              borderRadius: '50%',
              backgroundColor: 'rgba(16, 185, 129, 0.15)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#10b981'
            }}
          >
            <User size={14} />
          </div>
          <div>
            <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>
              {character.name}
            </div>
            {character.role && (
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                {character.role}
              </div>
            )}
          </div>
        </div>

        <button
          onClick={onClose}
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--text-faint)',
            cursor: 'pointer',
            padding: '2px'
          }}
        >
          <X size={14} />
        </button>
      </div>

      {character.description && (
        <p
          style={{
            fontSize: '12px',
            color: 'var(--text-muted)',
            lineHeight: 1.45,
            margin: '6px 0 10px 0',
            maxHeight: '60px',
            overflow: 'hidden',
            textOverflow: 'ellipsis'
          }}
        >
          {character.description}
        </p>
      )}

      {character.aliases && character.aliases.length > 0 && (
        <div style={{ fontSize: '11px', color: 'var(--text-faint)', marginBottom: '8px' }}>
          Takma Adlar: {character.aliases.join(', ')}
        </div>
      )}

      <button
        onClick={handleOpenInStoryBible}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '5px',
          width: '100%',
          justifyContent: 'center',
          padding: '5px 8px',
          borderRadius: '5px',
          border: '1px solid var(--border-subtle)',
          backgroundColor: 'var(--bg-canvas)',
          color: 'var(--text-main)',
          fontSize: '11.5px',
          cursor: 'pointer',
          transition: 'background-color 0.15s ease'
        }}
      >
        <ExternalLink size={12} />
        <span>{t('ui.viewInBible')}</span>
      </button>
    </div>
  )
}
