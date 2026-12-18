import React, { useState } from 'react'
import { Character } from '../../types'
import { X, User, Plus } from 'lucide-react'
import { useTranslation } from '../../i18n/i18nStore'

interface CharacterModalProps {
  isOpen: boolean
  onClose: () => void
  onSave: (character: Character) => Promise<Character | null>
  initialRole?: string
  initialName?: string
}

export const CharacterModal: React.FC<CharacterModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialRole = 'Supporting',
  initialName = ''
}) => {
  const { t } = useTranslation()
  const [name, setName] = useState(initialName)
  const [role, setRole] = useState(initialRole)
  const [description, setDescription] = useState('')
  const [goal, setGoal] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  React.useEffect(() => {
    if (isOpen) {
      setName(initialName || '')
      setRole(initialRole || 'Supporting')
      setDescription('')
      setGoal('')
      setError(null)
    }
  }, [isOpen, initialName, initialRole])

  if (!isOpen) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError(t('charactersView.nameRequired', 'Karakter adı zorunludur.'))
      return
    }

    setIsSaving(true)
    setError(null)

    const now = new Date().toISOString()
    const newChar: Character = {
      id: crypto.randomUUID ? crypto.randomUUID() : 'char_' + Date.now(),
      projectId: '',
      name: name.trim(),
      role: role.trim() || undefined,
      aliases: [],
      description: description.trim() || '',
      goals: goal.trim() || undefined,
      tags: [],
      createdAt: now,
      updatedAt: now
    }

    const saved = await onSave(newChar)
    setIsSaving(false)

    if (saved) {
      setName('')
      setDescription('')
      setGoal('')
      onClose()
    } else {
      setError(t('charactersView.saveError', 'Karakter kaydedilemedi.'))
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        backdropFilter: 'blur(3px)'
      }}
      onClick={onClose}
    >
      <div
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderRadius: '8px',
          width: '100%',
          maxWidth: '440px',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.3), 0 10px 10px -5px rgba(0, 0, 0, 0.2)',
          border: '1px solid var(--border-subtle)',
          overflow: 'hidden'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 18px',
            borderBottom: '1px solid var(--border-subtle)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <User size={16} color="var(--accent)" />
            <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: 'var(--text-main)' }}>
              {t('charactersView.modalTitle', 'Yeni Karakter')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '4px',
              color: 'var(--text-muted)',
              borderRadius: '4px',
              display: 'flex',
              alignItems: 'center'
            }}
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {error && (
            <div
              style={{
                padding: '8px 12px',
                borderRadius: '6px',
                backgroundColor: 'rgba(239, 68, 68, 0.1)',
                color: '#ef4444',
                fontSize: '12px'
              }}
            >
              {error}
            </div>
          )}

          <div>
            <label
              style={{
                display: 'block',
                fontSize: '11px',
                fontWeight: 600,
                textTransform: 'none',
                letterSpacing: '0',
                color: 'var(--text-muted)',
                marginBottom: '6px'
              }}
            >
              {t('charactersView.nameLabel', 'Karakter Adı')} *
            </label>
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('charactersView.namePlaceholder', 'ör. Ali Yılmaz')}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: '6px',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-main)',
                fontSize: '13px',
                outline: 'none'
              }}
            />
          </div>

          <div>
            <label
              style={{
                display: 'block',
                fontSize: '11px',
                fontWeight: 600,
                textTransform: 'none',
                letterSpacing: '0',
                color: 'var(--text-muted)',
                marginBottom: '6px'
              }}
            >
              {t('charactersView.roleLabel', 'Rol / Konum')}
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: '6px',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-main)',
                fontSize: '13px',
                outline: 'none'
              }}
            >
              <option value="Protagonist">{t('charactersView.filterProtagonist', 'Başkarakter')}</option>
              <option value="Antagonist">{t('charactersView.filterAntagonist', 'Karşıt Karakter')}</option>
              <option value="Supporting">{t('charactersView.filterSupporting', 'Yan Karakter')}</option>
              <option value="Minor">{t('charactersView.filterMinor', 'Önemsiz / Figüran')}</option>
              <option value="Other">{t('charactersView.filterOther', 'Diğer')}</option>
            </select>
          </div>

          <div>
            <label
              style={{
                display: 'block',
                fontSize: '11px',
                fontWeight: 600,
                textTransform: 'none',
                letterSpacing: '0',
                color: 'var(--text-muted)',
                marginBottom: '6px'
              }}
            >
              {t('charactersView.goalLabel', 'Özet / Temel Hedef')}
            </label>
            <input
              type="text"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder={t('charactersView.goalPlaceholder', 'Karakterin ana amacı veya motivasyonu...')}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: '6px',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-main)',
                fontSize: '13px',
                outline: 'none'
              }}
            />
          </div>

          <div>
            <label
              style={{
                display: 'block',
                fontSize: '11px',
                fontWeight: 600,
                textTransform: 'none',
                letterSpacing: '0',
                color: 'var(--text-muted)',
                marginBottom: '6px'
              }}
            >
              {t('charactersView.descriptionLabel', 'Açıklama / Notlar')}
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t('charactersView.descriptionPlaceholder', 'Fiziksel özellikler, kişilik veya geçmiş notları...')}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: '6px',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-main)',
                fontSize: '13px',
                outline: 'none',
                resize: 'vertical'
              }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '8px 14px',
                borderRadius: '6px',
                fontSize: '12px',
                color: 'var(--text-muted)',
                backgroundColor: 'transparent',
                border: '1px solid var(--border-subtle)'
              }}
            >
              {t('common.cancel', 'İptal')}
            </button>
            <button
              type="submit"
              disabled={isSaving}
              style={{
                padding: '8px 16px',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: 500,
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                border: 'none',
                opacity: isSaving ? 0.7 : 1
              }}
            >
              <Plus size={14} />
              {isSaving ? t('common.loading', 'Kaydediliyor...') : t('charactersView.createButton', 'Karakter Oluştur')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
