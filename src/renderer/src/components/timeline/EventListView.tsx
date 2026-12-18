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
  Edit2,
  Copy,
  Trash2
} from 'lucide-react'
import { useTranslation } from '../../i18n/i18nStore'

interface EventListViewProps {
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

export const EventListView: React.FC<EventListViewProps> = ({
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

  // Sort events by year ascending, then order
  const sortedEvents = useMemo(() => {
    return [...events].sort((a, b) => {
      const yrA = a.year ?? 999999
      const yrB = b.year ?? 999999
      if (yrA !== yrB) return yrA - yrB
      return (a.order ?? 0) - (b.order ?? 0)
    })
  }, [events])

  if (sortedEvents.length === 0) {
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
          -
        </p>
      </div>
    )
  }

  return (
    <div style={{ overflowX: 'auto', overflowY: 'auto', height: '100%', padding: '16px 24px' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
        <thead>
          <tr
            style={{
              borderBottom: '1px solid var(--border-subtle)',
              fontSize: '11px',
              fontWeight: 700,
              textTransform: 'none',
              letterSpacing: '0',
              color: 'var(--text-muted)'
            }}
          >
            <th style={{ padding: '10px 14px', width: '180px' }}>{t('timelineView.dateText')}</th>
            <th style={{ padding: '10px 14px', width: '110px' }}>-</th>
            <th style={{ padding: '10px 14px' }}>{t('timelineView.eventTitle')}</th>
            <th style={{ padding: '10px 14px', width: '160px' }}>{t('timelineView.connectedCharacters')}</th>
            <th style={{ padding: '10px 14px', width: '150px' }}>{t('timelineView.connectedLocation')}</th>
            <th style={{ padding: '10px 14px', width: '180px' }}>{t('timelineView.connectedScenes')}</th>
            <th style={{ padding: '10px 14px', width: '90px', textAlign: 'right' }}>-</th>
          </tr>
        </thead>
        <tbody>
          {sortedEvents.map((ev) => {
            const isSelected = ev.id === selectedEventId
            return (
              <tr
                key={ev.id}
                onClick={() => onSelectEvent(ev.id)}
                style={{
                  borderBottom: '1px solid var(--border-subtle)',
                  backgroundColor: isSelected ? 'var(--bg-surface-active)' : 'transparent',
                  cursor: 'pointer',
                  transition: 'background-color 0.1s'
                }}
              >
                {/* Date & Year */}
                <td style={{ padding: '12px 14px', verticalAlign: 'top' }}>
                  <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-main)', fontFamily: 'var(--font-serif)' }}>
                    {ev.dateText}
                  </div>
                  {ev.endDateText && (
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      to {ev.endDateText}
                    </div>
                  )}
                  {ev.year !== null && ev.year !== undefined && (
                    <div style={{ fontSize: '10px', color: 'var(--text-faint)', marginTop: '2px' }}>
                      Year: {ev.year}
                    </div>
                  )}
                </td>

                {/* Precision */}
                <td style={{ padding: '12px 14px', verticalAlign: 'top' }}>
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
                </td>

                {/* Title & Summary */}
                <td style={{ padding: '12px 14px', verticalAlign: 'top' }}>
                  <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-main)', marginBottom: '3px' }}>
                    {ev.title}
                  </div>
                  {ev.description && (
                    <div
                      style={{
                        fontSize: '12px',
                        color: 'var(--text-muted)',
                        lineHeight: 1.4,
                        maxHeight: '36px',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}
                    >
                      {ev.description}
                    </div>
                  )}
                </td>

                {/* Characters */}
                <td style={{ padding: '12px 14px', verticalAlign: 'top' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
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
                            fontSize: '11px',
                            color: '#10b981',
                            backgroundColor: 'rgba(16, 185, 129, 0.1)',
                            padding: '2px 6px',
                            borderRadius: '3px',
                            cursor: onNavigateToCharacter ? 'pointer' : 'default'
                          }}
                        >
                          {char.name}
                        </span>
                      )
                    })}
                  </div>
                </td>

                {/* Locations */}
                <td style={{ padding: '12px 14px', verticalAlign: 'top' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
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
                            fontSize: '11px',
                            color: '#f59e0b',
                            backgroundColor: 'rgba(245, 158, 11, 0.1)',
                            padding: '2px 6px',
                            borderRadius: '3px',
                            cursor: onNavigateToLocation ? 'pointer' : 'default'
                          }}
                        >
                          {loc.name}
                        </span>
                      )
                    })}
                  </div>
                </td>

                {/* Scenes */}
                <td style={{ padding: '12px 14px', verticalAlign: 'top' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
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
                            fontSize: '10px',
                            color: 'var(--accent)',
                            backgroundColor: 'var(--bg-canvas)',
                            border: '1px solid var(--border-subtle)',
                            padding: '2px 6px',
                            borderRadius: '3px',
                            cursor: onNavigateToScene ? 'pointer' : 'default'
                          }}
                        >
                          {item.chapter.title} — {item.scene.title}
                        </span>
                      )
                    })}
                  </div>
                </td>

                {/* Actions */}
                <td style={{ padding: '12px 14px', verticalAlign: 'top', textAlign: 'right' }}>
                  <div style={{ display: 'inline-flex', gap: '4px' }}>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        onEditEvent(ev)
                      }}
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
                      style={{ padding: '4px', color: 'var(--text-muted)' }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
