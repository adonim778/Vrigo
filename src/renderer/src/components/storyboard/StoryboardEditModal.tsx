import React, { useState } from 'react'
import { Modal } from '../common/Modal'
import { Button } from '../common/Button'
import { Scene, SceneStatus, Character, Location, Chapter } from '../../types'
import { User, MapPin, Tag, Palette } from 'lucide-react'
import { useTranslation } from '../../i18n/i18nStore'

interface StoryboardEditModalProps {
  isOpen: boolean
  onClose: () => void
  onSave: (updatedScene: Scene) => Promise<void>
  scene: Scene
  chapters: Chapter[]
  characters: Character[]
  locations: Location[]
  onMoveToChapter?: (targetChapterId: string) => Promise<void>
}

const STATUS_OPTIONS: { value: SceneStatus; labelKey: string; color: string }[] = [
  { value: 'draft', labelKey: 'status.draft', color: 'var(--status-draft-text, #9ca3af)' },
  { value: 'in_progress', labelKey: 'status.in_progress', color: '#f59e0b' },
  { value: 'complete', labelKey: 'status.complete', color: '#10b981' },
  { value: 'needs_revision', labelKey: 'status.needs_revision', color: '#ef4444' },
  { value: 'final', labelKey: 'status.final', color: '#8b5cf6' }
]

const COLOR_PRESETS = [
  { label: 'None', value: '' },
  { label: 'Red', value: '#ef4444' },
  { label: 'Amber', value: '#f59e0b' },
  { label: 'Green', value: '#10b981' },
  { label: 'Blue', value: '#3b82f6' },
  { label: 'Purple', value: '#8b5cf6' },
  { label: 'Rose', value: '#ec4899' },
  { label: 'Slate', value: '#64748b' }
]

export const StoryboardEditModal: React.FC<StoryboardEditModalProps> = ({
  isOpen,
  onClose,
  onSave,
  scene,
  chapters,
  characters,
  locations,
  onMoveToChapter
}) => {
  const { t } = useTranslation()
  const [title, setTitle] = useState(scene.title)
  const [synopsis, setSynopsis] = useState(scene.synopsis || '')
  const [status, setStatus] = useState<SceneStatus>(scene.status)
  const [povCharacterId, setPovCharacterId] = useState(scene.povCharacterId || '')
  const [primaryLocationId, setPrimaryLocationId] = useState(scene.primaryLocationId || '')
  const [color, setColor] = useState(scene.color || '')
  const [notes, setNotes] = useState(scene.notes || '')
  const [goal, setGoal] = useState(scene.goal || '')
  const [conflict, setConflict] = useState(scene.conflict || '')
  const [outcome, setOutcome] = useState(scene.outcome || '')
  const [targetChapterId, setTargetChapterId] = useState(scene.chapterId)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      if (targetChapterId !== scene.chapterId && onMoveToChapter) {
        await onMoveToChapter(targetChapterId)
      }

      await onSave({
        ...scene,
        title: title.trim() || 'Untitled Scene',
        synopsis,
        status,
        povCharacterId: povCharacterId || null,
        primaryLocationId: primaryLocationId || null,
        color: color || null,
        notes: notes || null,
        goal: goal || null,
        conflict: conflict || null,
        outcome: outcome || null
      })
      onClose()
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`${t('common.edit')}: ${scene.title}`}
      maxWidth="520px"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={isSubmitting}>
            {t('common.cancel')}
          </Button>
          <Button variant="primary" onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting ? t('common.loading') : t('common.save')}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {/* Title */}
        <div>
          <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, textTransform: 'none', letterSpacing: '0', color: 'var(--text-muted)', marginBottom: '6px' }}>
            Scene Title
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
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

        {/* Chapter assignment */}
        <div>
          <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, textTransform: 'none', letterSpacing: '0', color: 'var(--text-muted)', marginBottom: '6px' }}>
            Chapter
          </label>
          <select
            value={targetChapterId}
            onChange={(e) => setTargetChapterId(e.target.value)}
            style={{
              width: '100%',
              padding: '8px 10px',
              borderRadius: '6px',
              border: '1px solid var(--border-subtle)',
              backgroundColor: 'var(--bg-canvas)',
              color: 'var(--text-main)',
              fontSize: '13px',
              outline: 'none'
            }}
          >
            {chapters.map((ch) => (
              <option key={ch.id} value={ch.id}>
                {ch.title}
              </option>
            ))}
          </select>
        </div>

        {/* Status */}
        <div>
          <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, textTransform: 'none', letterSpacing: '0', color: 'var(--text-muted)', marginBottom: '6px' }}>
            Status
          </label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {STATUS_OPTIONS.map((opt) => {
              const isSelected = status === opt.value
              return (
                <button
                  type="button"
                  key={opt.value}
                  onClick={() => setStatus(opt.value)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '5px 10px',
                    borderRadius: '5px',
                    border: '1px solid',
                    borderColor: isSelected ? opt.color : 'var(--border-subtle)',
                    backgroundColor: isSelected ? 'var(--bg-surface-active)' : 'transparent',
                    color: isSelected ? 'var(--text-main)' : 'var(--text-muted)',
                    fontSize: '12px',
                    cursor: 'pointer'
                  }}
                >
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: opt.color }} />
                  <span>{t(opt.labelKey)}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Synopsis */}
        <div>
          <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, textTransform: 'none', letterSpacing: '0', color: 'var(--text-muted)', marginBottom: '6px' }}>
            Synopsis / Narrative Outline
          </label>
          <textarea
            value={synopsis}
            onChange={(e) => setSynopsis(e.target.value)}
            rows={3}
            placeholder="Key narrative turning points and events in this scene..."
            style={{
              width: '100%',
              padding: '8px 12px',
              borderRadius: '6px',
              border: '1px solid var(--border-subtle)',
              backgroundColor: 'var(--bg-canvas)',
              color: 'var(--text-main)',
              fontSize: '13px',
              lineHeight: 1.5,
              outline: 'none',
              resize: 'vertical'
            }}
          />
        </div>

        {/* POV Character & Location row */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', fontWeight: 600, textTransform: 'none', letterSpacing: '0', color: 'var(--text-muted)', marginBottom: '6px' }}>
              <User size={12} color="var(--accent)" />
              <span>POV Character</span>
            </label>
            <select
              value={povCharacterId}
              onChange={(e) => setPovCharacterId(e.target.value)}
              style={{
                width: '100%',
                padding: '7px 10px',
                borderRadius: '6px',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-main)',
                fontSize: '12.5px',
                outline: 'none'
              }}
            >
              <option value="">(None / Objective)</option>
              {characters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.role ? `(${c.role})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', fontWeight: 600, textTransform: 'none', letterSpacing: '0', color: 'var(--text-muted)', marginBottom: '6px' }}>
              <MapPin size={12} color="var(--accent)" />
              <span>Primary Location</span>
            </label>
            <select
              value={primaryLocationId}
              onChange={(e) => setPrimaryLocationId(e.target.value)}
              style={{
                width: '100%',
                padding: '7px 10px',
                borderRadius: '6px',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-main)',
                fontSize: '12.5px',
                outline: 'none'
              }}
            >
              <option value="">(None / Unspecified)</option>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} {l.type ? `(${l.type})` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Color Strip Label */}
        <div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', fontWeight: 600, textTransform: 'none', letterSpacing: '0', color: 'var(--text-muted)', marginBottom: '6px' }}>
            <Palette size={12} color="var(--accent)" />
            <span>Card Accent Color</span>
          </label>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {COLOR_PRESETS.map((p) => {
              const isSelected = color === p.value
              return (
                <button
                  type="button"
                  key={p.label}
                  onClick={() => setColor(p.value)}
                  title={p.label}
                  style={{
                    width: '24px',
                    height: '24px',
                    borderRadius: '50%',
                    backgroundColor: p.value || 'var(--bg-canvas)',
                    border: isSelected ? '2px solid var(--accent)' : '1px solid var(--border-subtle)',
                    boxShadow: isSelected ? '0 0 0 2px var(--bg-surface)' : 'none',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '9px',
                    color: 'var(--text-faint)'
                  }}
                >
                  {!p.value && 'Ø'}
                </button>
              )
            })}
          </div>
        </div>

        {/* Short Planning Note */}
        <div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', fontWeight: 600, textTransform: 'none', letterSpacing: '0', color: 'var(--text-muted)', marginBottom: '6px' }}>
            <Tag size={12} color="var(--accent)" />
            <span>Planning Note / Focus</span>
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Needs foreshadowing for Chapter 4; reveal sword..."
            style={{
              width: '100%',
              padding: '7px 10px',
              borderRadius: '6px',
              border: '1px solid var(--border-subtle)',
              backgroundColor: 'var(--bg-canvas)',
              color: 'var(--text-main)',
              fontSize: '12.5px',
              outline: 'none'
            }}
          />
        </div>
        {/* Swain's Triad Scene Planning (Goal, Conflict, Outcome) */}
        <div style={{ padding: '10px 12px', borderRadius: '6px', backgroundColor: 'rgba(0,0,0,0.02)', border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'none', letterSpacing: '0', color: 'var(--accent)' }}>
            Sahne Kurgu Triadı (Hedef - Çatışma - Sonuç)
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
              🎯 Sahne Amacı (Karakter bu sahnede ne elde etmek istiyor?)
            </label>
            <input
              type="text"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="ör. Gizli mektubu çalmak; gerçeği itiraf ettirmek..."
              style={{
                width: '100%',
                padding: '6px 10px',
                borderRadius: '5px',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-main)',
                fontSize: '12px',
                outline: 'none'
              }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
              ⚡ Çatışma & Engel (Amaca ulaşırken karşısına çıkan iç/dış engel ne?)
            </label>
            <input
              type="text"
              value={conflict}
              onChange={(e) => setConflict(e.target.value)}
              placeholder="ör. Muhafızların nöbet değişimi erken başladı; kendi korkusu..."
              style={{
                width: '100%',
                padding: '6px 10px',
                borderRadius: '5px',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-main)',
                fontSize: '12px',
                outline: 'none'
              }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
              🏁 Sonuç & Durum Değişikliği (Sahne bittiğinde ne oldu?)
            </label>
            <input
              type="text"
              value={outcome}
              onChange={(e) => setOutcome(e.target.value)}
              placeholder="ör. Mektubu çaldı ama yakalandı; yeni bir şüpheli öğrendi..."
              style={{
                width: '100%',
                padding: '6px 10px',
                borderRadius: '5px',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-main)',
                fontSize: '12px',
                outline: 'none'
              }}
            />
          </div>
        </div>
      </form>
    </Modal>
  )
}
