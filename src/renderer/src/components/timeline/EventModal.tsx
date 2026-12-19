import React, { useState, useMemo } from 'react'
import { Modal } from '../common/Modal'
import { Button } from '../common/Button'
import {
  TimelineEvent,
  TimelineDatePrecision,
  TimelineRelativeRelation,
  Character,
  Location,
  Chapter,
  Scene
} from '../../types'
import { AlertTriangle, Users, MapPin, BookOpen } from 'lucide-react'
import { useTranslation, tt } from '../../i18n/i18nStore'

interface EventModalProps {
  isOpen: boolean
  onClose: () => void
  onSave: (event: TimelineEvent) => Promise<void>
  initialEvent?: TimelineEvent | null
  projectId: string
  existingEvents: TimelineEvent[]
  characters: Character[]
  locations: Location[]
  chapters: Chapter[]
  scenesRecord: Record<string, Scene[]>
}

const PRECISION_OPTIONS: { id: TimelineDatePrecision; label: string; hint: string }[] = [
  { id: 'exact', get label() { return tt('timelineUi.precisionOpt.exact') }, get hint() { return tt('timelineUi.precisionHint.exact') } },
  { id: 'day', get label() { return tt('timelineUi.precisionOpt.day') }, get hint() { return tt('timelineUi.precisionHint.day') } },
  { id: 'month', get label() { return tt('timelineUi.precisionOpt.month') }, get hint() { return tt('timelineUi.precisionHint.month') } },
  { id: 'year', get label() { return tt('timelineUi.precisionOpt.year') }, get hint() { return tt('timelineUi.precisionHint.year') } },
  { id: 'approximate', get label() { return tt('timelineUi.precisionOpt.approximate') }, get hint() { return tt('timelineUi.precisionHint.approximate') } },
  { id: 'relative', get label() { return tt('timelineUi.precisionOpt.relative') }, get hint() { return tt('timelineUi.precisionHint.relative') } },
  { id: 'unknown', get label() { return tt('timelineUi.precisionOpt.unknown') }, get hint() { return tt('timelineUi.precisionHint.unknown') } }
]

export const EventModal: React.FC<EventModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialEvent,
  projectId,
  existingEvents,
  characters,
  locations,
  chapters,
  scenesRecord
}) => {
  const { t } = useTranslation()
  const [title, setTitle] = useState(initialEvent?.title || '')
  const [description, setDescription] = useState(initialEvent?.description || '')
  const [dateText, setDateText] = useState(initialEvent?.dateText || '')
  const [endDateText, setEndDateText] = useState(initialEvent?.endDateText || '')
  const [precision, setPrecision] = useState<TimelineDatePrecision>(initialEvent?.precision || 'exact')
  const [yearInput, setYearInput] = useState<string>(
    initialEvent?.year !== undefined && initialEvent?.year !== null ? String(initialEvent.year) : ''
  )
  const [relativeRelation, setRelativeRelation] = useState<TimelineRelativeRelation | ''>(
    initialEvent?.relativeRelation || ''
  )
  const [relativeToEventId, setRelativeToEventId] = useState<string>(
    initialEvent?.relativeToEventId || ''
  )
  const [selectedCharIds, setSelectedCharIds] = useState<string[]>(initialEvent?.characterIds || [])
  const [selectedLocIds, setSelectedLocIds] = useState<string[]>(initialEvent?.locationIds || [])
  const [selectedSceneIds, setSelectedSceneIds] = useState<string[]>(initialEvent?.sceneIds || [])
  const [tagsInput, setTagsInput] = useState<string>((initialEvent?.tags || []).join(', '))
  const [isSaving, setIsSaving] = useState(false)

  React.useEffect(() => {
    if (isOpen) {
      setTitle(initialEvent?.title || '')
      setDescription(initialEvent?.description || '')
      setDateText(initialEvent?.dateText || '')
      setEndDateText(initialEvent?.endDateText || '')
      setPrecision(initialEvent?.precision || 'exact')
      setYearInput(
        initialEvent?.year !== undefined && initialEvent?.year !== null ? String(initialEvent.year) : ''
      )
      setRelativeRelation(initialEvent?.relativeRelation || '')
      setRelativeToEventId(initialEvent?.relativeToEventId || '')
      setSelectedCharIds(initialEvent?.characterIds || [])
      setSelectedLocIds(initialEvent?.locationIds || [])
      setSelectedSceneIds(initialEvent?.sceneIds || [])
      setTagsInput((initialEvent?.tags || []).join(', '))
    }
  }, [isOpen, initialEvent])

  const conflictWarning = useMemo(() => {
    if (!relativeRelation || !relativeToEventId) return null
    const target = existingEvents.find((e) => e.id === relativeToEventId)
    if (!target) return null

    const parsedYear = yearInput.trim() ? parseInt(yearInput.trim(), 10) : null
    if (parsedYear !== null && !isNaN(parsedYear) && typeof target.year === 'number') {
      if (relativeRelation === 'after' && parsedYear < target.year) {
        return `Conflict: Marked as occurring AFTER "${target.title}" (${target.year}), but has an earlier year (${parsedYear}).`
      }
      if (relativeRelation === 'before' && parsedYear > target.year) {
        return `Conflict: Marked as occurring BEFORE "${target.title}" (${target.year}), but has a later year (${parsedYear}).`
      }
    }
    return null
  }, [relativeRelation, relativeToEventId, yearInput, existingEvents])

  const allScenes = useMemo(() => {
    const list: { chapter: Chapter; scene: Scene }[] = []
    for (const chapter of chapters) {
      const scenes = scenesRecord[chapter.id] || []
      for (const scene of scenes) {
        list.push({ chapter, scene })
      }
    }
    return list
  }, [chapters, scenesRecord])

  const handleDateTextBlur = () => {
    if (!yearInput.trim()) {
      const match = dateText.match(/\b(1\d{3}|20\d{2}|2100)\b/)
      if (match) {
        setYearInput(match[1])
      }
    }
  }

  const handleToggleChar = (charId: string) => {
    setSelectedCharIds((prev) =>
      prev.includes(charId) ? prev.filter((id) => id !== charId) : [...prev, charId]
    )
  }

  const handleToggleLoc = (locId: string) => {
    setSelectedLocIds((prev) =>
      prev.includes(locId) ? prev.filter((id) => id !== locId) : [...prev, locId]
    )
  }

  const handleToggleScene = (sceneId: string) => {
    setSelectedSceneIds((prev) =>
      prev.includes(sceneId) ? prev.filter((id) => id !== sceneId) : [...prev, sceneId]
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return

    setIsSaving(true)
    try {
      const parsedYear = yearInput.trim() ? parseInt(yearInput.trim(), 10) : null
      const tags = tagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)

      const eventData: TimelineEvent = {
        id: initialEvent?.id || '',
        projectId,
        title: title.trim(),
        description: description.trim(),
        dateText: dateText.trim() || 'Unknown',
        endDateText: endDateText.trim() || undefined,
        precision,
        year: parsedYear !== null && !isNaN(parsedYear) ? parsedYear : null,
        order: initialEvent?.order ?? 0,
        relativeToEventId: relativeToEventId || null,
        relativeRelation: (relativeRelation as TimelineRelativeRelation) || null,
        characterIds: selectedCharIds,
        locationIds: selectedLocIds,
        sceneIds: selectedSceneIds,
        tags,
        createdAt: initialEvent?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }

      await onSave(eventData)
      onClose()
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={initialEvent ? t('common.edit') : t('timelineView.newEvent')}
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div>
          <label
            style={{
              display: 'block',
              fontSize: '12px',
              fontWeight: 600,
              color: 'var(--text-muted)',
              marginBottom: '6px'
            }}
          >
            {t('timelineView.eventTitle')} *
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="..."
            required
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

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <div>
            <label
              style={{
                display: 'block',
                fontSize: '12px',
                fontWeight: 600,
                color: 'var(--text-muted)',
                marginBottom: '6px'
              }}
            >
              {t('timelineView.dateText')} *
            </label>
            <input
              type="text"
              value={dateText}
              onChange={(e) => setDateText(e.target.value)}
              onBlur={handleDateTextBlur}
              placeholder={tt('timelineUi.precisionHint.relative')}
              required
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
                fontSize: '12px',
                fontWeight: 600,
                color: 'var(--text-muted)',
                marginBottom: '6px'
              }}
            >
              {tt('timelineUi.precisionLabel')}
            </label>
            <select
              value={precision}
              onChange={(e) => setPrecision(e.target.value as TimelineDatePrecision)}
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
              {PRECISION_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label} ({opt.hint})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <div>
            <label
              style={{
                display: 'block',
                fontSize: '12px',
                fontWeight: 600,
                color: 'var(--text-muted)',
                marginBottom: '6px'
              }}
            >
              {t('timelineView.year')}
            </label>
            <input
              type="number"
              value={yearInput}
              onChange={(e) => setYearInput(e.target.value)}
              placeholder="1987"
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
                fontSize: '12px',
                fontWeight: 600,
                color: 'var(--text-muted)',
                marginBottom: '6px'
              }}
            >
              End Date Range (Optional)
            </label>
            <input
              type="text"
              value={endDateText}
              onChange={(e) => setEndDateText(e.target.value)}
              placeholder="e.g. Late November 1987, 1994"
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
        </div>

        <div
          style={{
            padding: '12px',
            borderRadius: '6px',
            backgroundColor: 'var(--bg-surface)',
            border: '1px dashed var(--border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}
        >
          <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
            Relative Chronology (Optional)
          </span>
          <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: '8px' }}>
            <select
              value={relativeRelation}
              onChange={(e) => setRelativeRelation(e.target.value as TimelineRelativeRelation | '')}
              style={{
                padding: '6px 10px',
                borderRadius: '5px',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-main)',
                fontSize: '12px',
                outline: 'none'
              }}
            >
              <option value="">{tt('timelineUi.noRelation')}</option>
              <option value="after">{tt('timelineUi.after')}</option>
              <option value="before">{tt('timelineUi.before')}</option>
              <option value="during">{tt('timelineUi.during')}</option>
            </select>

            <select
              value={relativeToEventId}
              onChange={(e) => setRelativeToEventId(e.target.value)}
              disabled={!relativeRelation}
              style={{
                padding: '6px 10px',
                borderRadius: '5px',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-main)',
                fontSize: '12px',
                outline: 'none',
                opacity: relativeRelation ? 1 : 0.5
              }}
            >
              <option value="">{tt('timelineUi.pickTarget')}</option>
              {existingEvents
                .filter((ev) => ev.id !== initialEvent?.id)
                .map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} ({ev.dateText})
                  </option>
                ))}
            </select>
          </div>

          {conflictWarning && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 12px',
                borderRadius: '5px',
                backgroundColor: 'rgba(245, 158, 11, 0.12)',
                border: '1px solid rgba(245, 158, 11, 0.3)',
                color: '#d97706',
                fontSize: '12px',
                fontWeight: 500
              }}
            >
              <AlertTriangle size={15} style={{ flexShrink: 0 }} />
              <span>{conflictWarning}</span>
            </div>
          )}
        </div>

        <div>
          <label
            style={{
              display: 'block',
              fontSize: '12px',
              fontWeight: 600,
              color: 'var(--text-muted)',
              marginBottom: '6px'
            }}
          >
            {t('timelineView.eventDescription')}
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="..."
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

        {characters.length > 0 && (
          <div>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '12px',
                fontWeight: 600,
                color: 'var(--text-muted)',
                marginBottom: '6px'
              }}
            >
              <Users size={13} /> {t('timelineView.connectedCharacters')}
            </label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', maxHeight: '90px', overflowY: 'auto' }}>
              {characters.map((c) => {
                const isSelected = selectedCharIds.includes(c.id)
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleToggleChar(c.id)}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '16px',
                      fontSize: '12px',
                      border: '1px solid',
                      borderColor: isSelected ? 'var(--accent)' : 'var(--border-subtle)',
                      backgroundColor: isSelected ? 'var(--accent)' : 'var(--bg-canvas)',
                      color: isSelected ? '#fff' : 'var(--text-main)',
                      cursor: 'pointer'
                    }}
                  >
                    {c.name}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {locations.length > 0 && (
          <div>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '12px',
                fontWeight: 600,
                color: 'var(--text-muted)',
                marginBottom: '6px'
              }}
            >
              <MapPin size={13} /> {t('timelineView.connectedLocation')}
            </label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', maxHeight: '90px', overflowY: 'auto' }}>
              {locations.map((l) => {
                const isSelected = selectedLocIds.includes(l.id)
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => handleToggleLoc(l.id)}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '16px',
                      fontSize: '12px',
                      border: '1px solid',
                      borderColor: isSelected ? '#f59e0b' : 'var(--border-subtle)',
                      backgroundColor: isSelected ? '#f59e0b' : 'var(--bg-canvas)',
                      color: isSelected ? '#fff' : 'var(--text-main)',
                      cursor: 'pointer'
                    }}
                  >
                    {l.name}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {allScenes.length > 0 && (
          <div>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '12px',
                fontWeight: 600,
                color: 'var(--text-muted)',
                marginBottom: '6px'
              }}
            >
              <BookOpen size={13} /> {t('timelineView.connectedScenes')}
            </label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', maxHeight: '100px', overflowY: 'auto' }}>
              {allScenes.map(({ chapter, scene }) => {
                const isSelected = selectedSceneIds.includes(scene.id)
                return (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => handleToggleScene(scene.id)}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '6px',
                      fontSize: '11px',
                      border: '1px solid',
                      borderColor: isSelected ? 'var(--accent)' : 'var(--border-subtle)',
                      backgroundColor: isSelected ? 'var(--bg-surface-active)' : 'var(--bg-canvas)',
                      color: isSelected ? 'var(--accent)' : 'var(--text-muted)',
                      fontWeight: isSelected ? 600 : 400,
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    {chapter.title} — {scene.title}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <div>
          <label
            style={{
              display: 'block',
              fontSize: '12px',
              fontWeight: 600,
              color: 'var(--text-muted)',
              marginBottom: '6px'
            }}
          >
            Tags (comma separated)
          </label>
          <input
            type="text"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="e.g. turning-point, flashback, mystery, clue"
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

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
          <Button variant="ghost" onClick={onClose} disabled={isSaving}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="primary" disabled={isSaving || !title.trim()}>
            {isSaving ? t('common.loading') : initialEvent ? t('common.save') : t('common.create')}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
