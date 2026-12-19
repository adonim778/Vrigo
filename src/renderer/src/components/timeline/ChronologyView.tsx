import { tt } from '../../i18n/i18nStore'
import React, { useMemo } from 'react'
import {
  TimelineEvent,
  Character,
  Location,
  Chapter,
  Scene
} from '../../types'
import {
  Clock,
  Users,
  MapPin,
  BookOpen,
  Edit2,
  Copy,
  Trash2,
  AlertTriangle,
  Tag
} from 'lucide-react'
import { useTranslation } from '../../i18n/i18nStore'

interface ChronologyViewProps {
  events: TimelineEvent[]
  selectedEventId: string | null
  onSelectEvent: (eventId: string) => void
  onEditEvent: (event: TimelineEvent) => void
  onDuplicateEvent: (eventId: string) => void
  onDeleteEvent: (event: TimelineEvent) => void
  characters: Character[]
  locations: Location[]
  chapters: Chapter[]
  scenesRecord: Record<string, Scene[]>
  onNavigateToScene?: (chapterId: string, sceneId: string) => void
  onNavigateToCharacter?: (charId: string) => void
  onNavigateToLocation?: (locId: string) => void
}

export const ChronologyView: React.FC<ChronologyViewProps> = ({
  events,
  selectedEventId,
  onSelectEvent,
  onEditEvent,
  onDuplicateEvent,
  onDeleteEvent,
  characters,
  locations,
  chapters,
  scenesRecord,
  onNavigateToScene,
  onNavigateToCharacter,
  onNavigateToLocation
}) => {
  const { t } = useTranslation()
  // Maps for fast entity lookups
  const charMap = useMemo(() => new Map(characters.map((c) => [c.id, c])), [characters])
  const locMap = useMemo(() => new Map(locations.map((l) => [l.id, l])), [locations])
  const sceneMap = useMemo(() => {
    const map = new Map<string, { chapter: Chapter; scene: Scene }>()
    for (const chapter of chapters) {
      const scenes = scenesRecord[chapter.id] || []
      for (const scene of scenes) {
        map.set(scene.id, { chapter, scene })
      }
    }
    return map
  }, [chapters, scenesRecord])

  // Group events by year or cluster
  const groupedEvents = useMemo(() => {
    const groups: { title: string; year: number | null; events: TimelineEvent[] }[] = []
    const yearMap = new Map<number, TimelineEvent[]>()
    const undated: TimelineEvent[] = []

    for (const ev of events) {
      if (typeof ev.year === 'number' && !isNaN(ev.year)) {
        if (!yearMap.has(ev.year)) {
          yearMap.set(ev.year, [])
        }
        yearMap.get(ev.year)!.push(ev)
      } else {
        undated.push(ev)
      }
    }

    // Sort years ascending
    const sortedYears = Array.from(yearMap.keys()).sort((a, b) => a - b)
    for (const yr of sortedYears) {
      const yrEvents = yearMap.get(yr)!
      yrEvents.sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      groups.push({
        title: String(yr),
        year: yr,
        events: yrEvents
      })
    }

    if (undated.length > 0) {
      undated.sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      groups.push({
        title: t('timelineView.relativeAndUndated', 'Tarihsiz & Göreli Olaylar'),
        year: null,
        events: undated
      })
    }

    return groups
  }, [events, t])

  if (events.length === 0) {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          color: 'var(--text-muted)',
          gap: '12px',
          padding: '32px'
        }}
      >
        <Clock size={36} color="var(--text-faint)" />
        <p style={{ fontSize: '14px', maxWidth: '400px', textAlign: 'center', lineHeight: 1.6 }}>
          {t('timelineView.noEventsMatchFilter', 'Seçili filtreyle eşleşen zaman çizelgesi olayı bulunamadı. Kronolojiyi görmek için kurgusal olaylar ekleyin.')}
        </p>
      </div>
    )
  }

  return (
    <div style={{ padding: '24px 32px', overflowY: 'auto', height: '100%' }}>
      {groupedEvents.map((group) => (
        <div key={group.title} style={{ marginBottom: '36px' }}>
          {/* Group Year Header */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '16px',
              marginBottom: '20px'
            }}
          >
            <span
              style={{
                fontSize: '18px',
                fontWeight: 700,
                fontFamily: 'var(--font-serif)',
                color: 'var(--text-main)',
                letterSpacing: '0.04em'
              }}
            >
              {group.title}
            </span>
            <div
              style={{
                flex: 1,
                height: '1px',
                backgroundColor: 'var(--border-subtle)'
              }}
            />
          </div>

          {/* Chronological Spine */}
          <div
            style={{
              position: 'relative',
              marginLeft: '12px',
              paddingLeft: '24px',
              borderLeft: '2px solid var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px'
            }}
          >
            {group.events.map((ev) => {
              const isSelected = ev.id === selectedEventId

              // Check for conflict
              let hasConflict = false
              if (ev.relativeRelation && ev.relativeToEventId) {
                const target = events.find((e) => e.id === ev.relativeToEventId)
                if (target && typeof target.year === 'number' && typeof ev.year === 'number') {
                  if (ev.relativeRelation === 'after' && ev.year < target.year) hasConflict = true
                  if (ev.relativeRelation === 'before' && ev.year > target.year) hasConflict = true
                }
              }

              return (
                <div
                  key={ev.id}
                  style={{ position: 'relative' }}
                  onClick={() => onSelectEvent(ev.id)}
                >
                  {/* Spine Node Dot */}
                  <div
                    style={{
                      position: 'absolute',
                      left: '-31px',
                      top: '16px',
                      width: '12px',
                      height: '12px',
                      borderRadius: '50%',
                      backgroundColor: isSelected ? 'var(--accent)' : 'var(--bg-surface)',
                      border: `2px solid ${isSelected ? 'var(--accent)' : 'var(--border-subtle)'}`,
                      transition: 'all 0.15s ease',
                      zIndex: 2
                    }}
                  />

                  {/* Event Card */}
                  <div
                    style={{
                      backgroundColor: isSelected ? 'var(--bg-surface-active)' : 'var(--bg-surface)',
                      border: `1px solid ${isSelected ? 'var(--accent)' : 'var(--border-subtle)'}`,
                      borderRadius: '8px',
                      padding: '14px 18px',
                      cursor: 'pointer',
                      transition: 'border-color 0.15s, background-color 0.15s',
                      boxShadow: isSelected ? '0 2px 8px rgba(0,0,0,0.06)' : 'none'
                    }}
                  >
                    {/* Top Row: Date, Precision, Badges, Actions */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginBottom: '8px'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontSize: '13px',
                            fontWeight: 600,
                            color: 'var(--accent)',
                            fontFamily: 'var(--font-serif)'
                          }}
                        >
                          {ev.dateText}
                          {ev.endDateText && ` — ${ev.endDateText}`}
                        </span>

                        <span
                          style={{
                            fontSize: '11px',
                            padding: '2px 8px',
                            borderRadius: '12px',
                            backgroundColor: 'var(--bg-canvas)',
                            border: '1px solid var(--border-subtle)',
                            color: 'var(--text-muted)',
                            textTransform: 'capitalize'
                          }}
                        >
                          {tt('timelineUi.precision.' + (ev.precision || 'unknown'), ev.precision)}
                        </span>

                        {hasConflict && (
                          <span
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '11px',
                              padding: '2px 8px',
                              borderRadius: '12px',
                              backgroundColor: 'rgba(245, 158, 11, 0.15)',
                              color: '#d97706',
                              fontWeight: 600
                            }}
                          >
                            <AlertTriangle size={11} /> {t('timelineView.conflict', 'Çelişki')}
                          </span>
                        )}
                      </div>

                      {/* Quick Actions */}
                      <div style={{ display: 'flex', gap: '4px' }}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onEditEvent(ev)
                          }}
                          title={tt('timelineUi.editEvent')}
                          style={{ padding: '4px', color: 'var(--text-muted)' }}
                        >
                          <Edit2 size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onDuplicateEvent(ev.id)
                          }}
                          title={tt('timelineUi.duplicateEvent')}
                          style={{ padding: '4px', color: 'var(--text-muted)' }}
                        >
                          <Copy size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onDeleteEvent(ev)
                          }}
                          title={tt('timelineUi.deleteEvent')}
                          style={{ padding: '4px', color: 'var(--text-muted)' }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    {/* Title */}
                    <div
                      style={{
                        fontSize: '15px',
                        fontWeight: 600,
                        color: 'var(--text-main)',
                        marginBottom: ev.description ? '6px' : '10px'
                      }}
                    >
                      {ev.title}
                    </div>

                    {/* Description snippet */}
                    {ev.description && (
                      <p
                        style={{
                          fontSize: '13px',
                          color: 'var(--text-muted)',
                          lineHeight: 1.5,
                          marginBottom: '10px'
                        }}
                      >
                        {ev.description}
                      </p>
                    )}

                    {/* Relationship Pills */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                      {/* Characters */}
                      {(ev.characterIds || []).map((cId) => {
                        const char = charMap.get(cId)
                        if (!char) return null
                        return (
                          <span
                            key={cId}
                            onClick={(e) => {
                              if (onNavigateToCharacter) {
                                e.stopPropagation()
                                onNavigateToCharacter(cId)
                              }
                            }}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '2px 8px',
                              borderRadius: '4px',
                              backgroundColor: 'rgba(16, 185, 129, 0.1)',
                              border: '1px solid rgba(16, 185, 129, 0.25)',
                              color: '#10b981',
                              fontSize: '11px',
                              cursor: onNavigateToCharacter ? 'pointer' : 'default'
                            }}
                          >
                            <Users size={11} /> {char.name}
                          </span>
                        )
                      })}

                      {/* Locations */}
                      {(ev.locationIds || []).map((lId) => {
                        const loc = locMap.get(lId)
                        if (!loc) return null
                        return (
                          <span
                            key={lId}
                            onClick={(e) => {
                              if (onNavigateToLocation) {
                                e.stopPropagation()
                                onNavigateToLocation(lId)
                              }
                            }}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '2px 8px',
                              borderRadius: '4px',
                              backgroundColor: 'rgba(245, 158, 11, 0.1)',
                              border: '1px solid rgba(245, 158, 11, 0.25)',
                              color: '#f59e0b',
                              fontSize: '11px',
                              cursor: onNavigateToLocation ? 'pointer' : 'default'
                            }}
                          >
                            <MapPin size={11} /> {loc.name}
                          </span>
                        )
                      })}

                      {/* Scenes */}
                      {(ev.sceneIds || []).map((sId) => {
                        const item = sceneMap.get(sId)
                        if (!item) return null
                        return (
                          <span
                            key={sId}
                            onClick={(e) => {
                              if (onNavigateToScene) {
                                e.stopPropagation()
                                onNavigateToScene(item.chapter.id, item.scene.id)
                              }
                            }}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '2px 8px',
                              borderRadius: '4px',
                              backgroundColor: 'var(--bg-canvas)',
                              border: '1px solid var(--border-subtle)',
                              color: 'var(--accent)',
                              fontSize: '11px',
                              cursor: onNavigateToScene ? 'pointer' : 'default'
                            }}
                          >
                            <BookOpen size={11} /> {item.chapter.title} — {item.scene.title}
                          </span>
                        )
                      })}

                      {/* Tags */}
                      {(ev.tags || []).map((tag) => (
                        <span
                          key={tag}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                            padding: '1px 6px',
                            borderRadius: '3px',
                            backgroundColor: 'var(--bg-surface)',
                            border: '1px solid var(--border-subtle)',
                            color: 'var(--text-faint)',
                            fontSize: '10px'
                          }}
                        >
                          <Tag size={9} /> {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
