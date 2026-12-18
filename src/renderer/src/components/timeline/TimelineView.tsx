import React, { useState, useMemo, useEffect } from 'react'
import { useProjectStore } from '../../store/projectStore'
import { TimelineEvent } from '../../types'
import { ChronologyView } from './ChronologyView'
import { EventListView } from './EventListView'
import { EventModal } from './EventModal'
import {
  Clock,
  List,
  Plus,
  Search,
  Users,
  MapPin,
  Edit2,
  Copy,
  Trash2,
  ArrowRight
} from 'lucide-react'
import { ConfirmModal } from '../common/ConfirmModal'
import { useTranslation } from '../../i18n/i18nStore'

export const TimelineView: React.FC = () => {
  const { t } = useTranslation()
  const project = useProjectStore((s) => s.project)
  const activeEntityId = useProjectStore((s) => s.activeEntityId)
  const saveTimelineEvent = useProjectStore((s) => s.saveTimelineEvent)
  const deleteTimelineEvent = useProjectStore((s) => s.deleteTimelineEvent)
  const duplicateTimelineEvent = useProjectStore((s) => s.duplicateTimelineEvent)
  const navigateToEntity = useProjectStore((s) => s.navigateToEntity)

  const events = project?.timelineEvents || []
  const characters = project?.characters || []
  const locations = project?.locations || []
  const chapters = project?.chapters || []
  const scenesRecord = project?.scenes || {}

  // View state
  const [viewMode, setViewMode] = useState<'chronology' | 'list'>('chronology')
  const [searchQuery, setSearchQuery] = useState('')
  const [charFilter, setCharFilter] = useState('all')
  const [locFilter, setLocFilter] = useState('all')
  const [selectedEventId, setSelectedEventId] = useState<string | null>(
    activeEntityId || (events.length > 0 ? events[0].id : null)
  )
  const [eventToDelete, setEventToDelete] = useState<TimelineEvent | null>(null)

  // Modals
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingEvent, setEditingEvent] = useState<TimelineEvent | null>(null)

  useEffect(() => {
    if (activeEntityId && events.some((e) => e.id === activeEntityId)) {
      setSelectedEventId(activeEntityId)
    }
  }, [activeEntityId, events])

  // Filtered events
  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      const q = searchQuery.toLowerCase()
      const matchesQuery =
        !q ||
        (ev.title || '').toLowerCase().includes(q) ||
        (ev.description || '').toLowerCase().includes(q) ||
        (ev.dateText || '').toLowerCase().includes(q) ||
        (ev.tags || []).some((t) => (t || '').toLowerCase().includes(q))

      const matchesChar = charFilter === 'all' || (ev.characterIds || []).includes(charFilter)
      const matchesLoc = locFilter === 'all' || (ev.locationIds || []).includes(locFilter)

      return matchesQuery && matchesChar && matchesLoc
    })
  }, [events, searchQuery, charFilter, locFilter])

  // Active selected event object
  const activeEvent = useMemo(() => {
    return events.find((e) => e.id === selectedEventId) || (events.length > 0 ? events[0] : null)
  }, [events, selectedEventId])

  // Handlers
  const handleOpenCreateModal = () => {
    setEditingEvent(null)
    setIsModalOpen(true)
  }

  const handleOpenEditModal = (event: TimelineEvent) => {
    setEditingEvent(event)
    setIsModalOpen(true)
  }

  const handleSaveEvent = async (event: TimelineEvent) => {
    const saved = await saveTimelineEvent(event)
    if (saved) {
      setSelectedEventId(saved.id)
    }
  }

  const handleDuplicateEvent = async (eventId: string) => {
    const duplicated = await duplicateTimelineEvent(eventId)
    if (duplicated) {
      setSelectedEventId(duplicated.id)
    }
  }

  const handleDeleteEvent = (event: TimelineEvent) => {
    setEventToDelete(event)
  }

  const handleConfirmDelete = async () => {
    if (!eventToDelete) return
    const res = await deleteTimelineEvent(eventToDelete.id)
    if (res.success) {
      const remaining = events.filter((e) => e.id !== eventToDelete.id)
      setSelectedEventId(remaining.length > 0 ? remaining[0].id : null)
    }
    setEventToDelete(null)
  }

  const handleNavigateToScene = (chapterId: string, sceneId: string) => {
    navigateToEntity('manuscript', chapterId, sceneId)
  }

  const handleNavigateToCharacter = (charId: string) => {
    navigateToEntity('characters', undefined, undefined, charId)
  }

  const handleNavigateToLocation = (locId: string) => {
    navigateToEntity('locations', undefined, undefined, locId)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', width: '100%', overflow: 'hidden' }}>
      {/* Top Header Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 24px',
          borderBottom: '1px solid var(--border-subtle)',
          backgroundColor: 'var(--bg-surface)',
          flexShrink: 0,
          flexWrap: 'wrap',
          whiteSpace: 'nowrap',
          gap: '10px 16px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Clock size={18} color="var(--accent)" />
            <h1 style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-main)', margin: 0 }}>
              {t('timelineView.title')}
            </h1>
          </div>
          <span
            style={{
              fontSize: '11px',
              padding: '2px 8px',
              borderRadius: '12px',
              backgroundColor: 'var(--bg-canvas)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-muted)'
            }}
          >
            {events.length}
          </span>
        </div>

        {/* Filters & View Switcher */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {/* Search Input */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '5px 10px',
              borderRadius: '5px',
              border: '1px solid var(--border-subtle)',
              backgroundColor: 'var(--bg-canvas)'
            }}
          >
            <Search size={13} color="var(--text-muted)" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('timelineView.searchEvents')}
              style={{
                border: 'none',
                background: 'transparent',
                outline: 'none',
                fontSize: '12px',
                color: 'var(--text-main)',
                width: '130px'
              }}
            />
          </div>

          {/* Character Filter */}
          {characters.length > 0 && (
            <select
              value={charFilter}
              onChange={(e) => setCharFilter(e.target.value)}
              style={{
                padding: '5px 8px',
                borderRadius: '5px',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-canvas)',
                fontSize: '12px',
                color: 'var(--text-main)',
                outline: 'none'
              }}
            >
              <option value="all">{t('storyboardView.allCharacters')}</option>
              {characters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}

          {/* Location Filter */}
          {locations.length > 0 && (
            <select
              value={locFilter}
              onChange={(e) => setLocFilter(e.target.value)}
              style={{
                padding: '5px 8px',
                borderRadius: '5px',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-canvas)',
                fontSize: '12px',
                color: 'var(--text-main)',
                outline: 'none'
              }}
            >
              <option value="all">{t('storyboardView.allLocations')}</option>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          )}

          {/* View Switcher */}
          <div
            style={{
              display: 'flex',
              borderRadius: '5px',
              border: '1px solid var(--border-subtle)',
              backgroundColor: 'var(--bg-canvas)',
              overflow: 'hidden'
            }}
          >
            <button
              type="button"
              onClick={() => setViewMode('chronology')}
              title={t('timelineUi.chronology')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                padding: '5px 9px',
                fontSize: '12px',
                backgroundColor: viewMode === 'chronology' ? 'var(--bg-surface-active)' : 'transparent',
                color: viewMode === 'chronology' ? 'var(--accent)' : 'var(--text-muted)',
                fontWeight: viewMode === 'chronology' ? 600 : 400
              }}
            >
              <Clock size={13} /> {t('timelineView.title')}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              title={t('timelineUi.list')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                padding: '5px 9px',
                fontSize: '12px',
                backgroundColor: viewMode === 'list' ? 'var(--bg-surface-active)' : 'transparent',
                color: viewMode === 'list' ? 'var(--accent)' : 'var(--text-muted)',
                fontWeight: viewMode === 'list' ? 600 : 400
              }}
            >
              <List size={13} /> {t('storyboardView.boardView')}
            </button>
          </div>

          {/* New Event Button */}
          <button
            type="button"
            onClick={handleOpenCreateModal}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              borderRadius: '5px',
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-contrast)',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            <Plus size={14} /> {t('timelineView.newEvent')}
          </button>
        </div>
      </div>

      {/* Main Dual Area: View on left, Detail Drawer on right */}
      <div style={{ display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden' }}>
        {/* Active View Column */}
        <div style={{ flex: 1, minWidth: 0, height: '100%', overflowY: 'auto' }}>
          {viewMode === 'chronology' ? (
            <ChronologyView
              events={filteredEvents}
              selectedEventId={selectedEventId}
              onSelectEvent={setSelectedEventId}
              onEditEvent={handleOpenEditModal}
              onDuplicateEvent={handleDuplicateEvent}
              onDeleteEvent={handleDeleteEvent}
              characters={characters}
              locations={locations}
              chapters={chapters}
              scenesRecord={scenesRecord}
              onNavigateToScene={handleNavigateToScene}
              onNavigateToCharacter={handleNavigateToCharacter}
              onNavigateToLocation={handleNavigateToLocation}
            />
          ) : (
            <EventListView
              events={filteredEvents}
              selectedEventId={selectedEventId}
              onSelectEvent={setSelectedEventId}
              onEditEvent={handleOpenEditModal}
              onDuplicateEvent={handleDuplicateEvent}
              onDeleteEvent={handleDeleteEvent}
              characters={characters}
              locations={locations}
              chapters={chapters}
              scenesRecord={scenesRecord}
              onNavigateToScene={handleNavigateToScene}
              onNavigateToCharacter={handleNavigateToCharacter}
              onNavigateToLocation={handleNavigateToLocation}
            />
          )}
        </div>

        {/* Selected Event Detail Drawer */}
        {activeEvent && (
          <div
            style={{
              width: '320px',
              borderLeft: '1px solid var(--border-subtle)',
              backgroundColor: 'var(--bg-surface)',
              display: 'flex',
              flexDirection: 'column',
              flexShrink: 0,
              height: '100%',
              overflowY: 'auto'
            }}
          >
            {/* Drawer Header */}
            <div
              style={{
                padding: '16px 20px',
                borderBottom: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}
            >
              <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'none', color: 'var(--text-muted)' }}>
                {t('timelineUi.inspector')}
              </div>
              <div style={{ display: 'flex', gap: '4px' }}>
                <button
                  type="button"
                  onClick={() => handleOpenEditModal(activeEvent)}
                  title={t('timelineUi.edit')}
                  style={{ padding: '4px', color: 'var(--text-muted)' }}
                >
                  <Edit2 size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => handleDuplicateEvent(activeEvent.id)}
                  title={t('timelineUi.duplicate')}
                  style={{ padding: '4px', color: 'var(--text-muted)' }}
                >
                  <Copy size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteEvent(activeEvent)}
                  title={t('timelineUi.delete')}
                  style={{ padding: '4px', color: 'var(--text-muted)' }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>

            {/* Drawer Content */}
            <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <h2 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-main)', margin: '0 0 4px 0' }}>
                  {activeEvent.title}
                </h2>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px' }}>
                  <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--accent)', fontFamily: 'var(--font-serif)' }}>
                    {activeEvent.dateText}
                  </span>
                  <span
                    style={{
                      fontSize: '11px',
                      padding: '1px 6px',
                      borderRadius: '10px',
                      backgroundColor: 'var(--bg-canvas)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-muted)'
                    }}
                  >
                    {t('timelineUi.precision.' + (activeEvent.precision || 'unknown'), activeEvent.precision)}
                  </span>
                </div>
              </div>

              {activeEvent.description && (
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 600, textTransform: 'none', color: 'var(--text-muted)', marginBottom: '4px' }}>
                    {t('timelineUi.summary')}
                  </div>
                  <p style={{ fontSize: '13px', color: 'var(--text-main)', lineHeight: 1.6, margin: 0 }}>
                    {activeEvent.description}
                  </p>
                </div>
              )}

              {/* Related Characters */}
              {(activeEvent.characterIds || []).length > 0 && (
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 600, textTransform: 'none', color: 'var(--text-muted)', marginBottom: '6px' }}>
                    {t('timelineUi.characters')}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                    {activeEvent.characterIds.map((cId) => {
                      const c = characters.find((char) => char.id === cId)
                      if (!c) return null
                      return (
                        <button
                          key={cId}
                          type="button"
                          onClick={() => handleNavigateToCharacter(cId)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '3px 8px',
                            borderRadius: '4px',
                            backgroundColor: 'rgba(16, 185, 129, 0.1)',
                            border: '1px solid rgba(16, 185, 129, 0.25)',
                            color: '#10b981',
                            fontSize: '11px',
                            cursor: 'pointer'
                          }}
                        >
                          <Users size={11} /> {c.name}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Related Locations */}
              {(activeEvent.locationIds || []).length > 0 && (
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 600, textTransform: 'none', color: 'var(--text-muted)', marginBottom: '6px' }}>
                    {t('timelineUi.locations')}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                    {activeEvent.locationIds.map((lId) => {
                      const l = locations.find((loc) => loc.id === lId)
                      if (!l) return null
                      return (
                        <button
                          key={lId}
                          type="button"
                          onClick={() => handleNavigateToLocation(lId)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '3px 8px',
                            borderRadius: '4px',
                            backgroundColor: 'rgba(245, 158, 11, 0.1)',
                            border: '1px solid rgba(245, 158, 11, 0.25)',
                            color: '#f59e0b',
                            fontSize: '11px',
                            cursor: 'pointer'
                          }}
                        >
                          <MapPin size={11} /> {l.name}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Related Manuscript Scenes */}
              {(activeEvent.sceneIds || []).length > 0 && (
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 600, textTransform: 'none', color: 'var(--text-muted)', marginBottom: '6px' }}>
                    {t('timelineUi.scenes')}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {activeEvent.sceneIds.map((sId) => {
                      let foundChapter: any = null
                      let foundScene: any = null
                      for (const chap of chapters) {
                        const sc = (scenesRecord[chap.id] || []).find((s) => s.id === sId)
                        if (sc) {
                          foundChapter = chap
                          foundScene = sc
                          break
                        }
                      }
                      if (!foundScene) return null

                      return (
                        <div
                          key={sId}
                          style={{
                            padding: '8px 10px',
                            borderRadius: '6px',
                            backgroundColor: 'var(--bg-canvas)',
                            border: '1px solid var(--border-subtle)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between'
                          }}
                        >
                          <div>
                            <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-main)' }}>
                              {foundScene.title}
                            </div>
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                              {foundChapter?.title || 'Chapter'}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleNavigateToScene(foundChapter.id, foundScene.id)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '4px 8px',
                              borderRadius: '4px',
                              backgroundColor: 'var(--bg-surface)',
                              border: '1px solid var(--border-subtle)',
                              color: 'var(--accent)',
                              fontSize: '11px',
                              fontWeight: 600,
                              cursor: 'pointer'
                            }}
                          >
                            Open <ArrowRight size={11} />
                          </button>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Event Modal */}
      {isModalOpen && (
        <EventModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onSave={handleSaveEvent}
          initialEvent={editingEvent}
          projectId={project?.metadata.id || ''}
          existingEvents={events}
          characters={characters}
          locations={locations}
          chapters={chapters}
          scenesRecord={scenesRecord}
        />
      )}

      {/* Delete Confirmation Modal */}
      {eventToDelete && (
        <ConfirmModal
          isOpen={Boolean(eventToDelete)}
          title={t('common.delete', 'Olayı Sil')}
          message={t('timelineView.deleteEventConfirm', 'Bu olayı zaman çizelgesinden silmek istediğinizden emin misiniz?')}
          confirmLabel={t('common.delete', 'Sil')}
          variant="danger"
          onConfirm={handleConfirmDelete}
          onCancel={() => setEventToDelete(null)}
        />
      )}
    </div>
  )
}
