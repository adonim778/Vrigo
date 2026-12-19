import React, { useState, useRef, useCallback } from 'react'
import { Scene, SceneStatus, calculateWordCount, Character, Location } from '../../types'
import { useProjectStore } from '../../store/projectStore'
import { useUiStore } from '../../store/uiStore'
import { useTranslation, tt } from '../../i18n/i18nStore'
import { X, FileText, Info, Clock, Users, MapPin, Plus, Tag, Palette, History, GripVertical, Sparkles } from 'lucide-react'
import { CharacterModal } from '../story/CharacterModal'
import { LocationModal } from '../story/LocationModal'
import { CharacterExtractionModal } from '../ai/CharacterExtractionModal'

interface ContextPanelProps {
  scene: Scene
}

export const ContextPanel: React.FC<ContextPanelProps> = ({ scene }) => {
  const { t } = useTranslation()
  const { isContextPanelOpen, setContextPanelOpen } = useUiStore()
  const project = useProjectStore((s) => s.project)
  const updateScene = useProjectStore((s) => s.updateScene)
  const saveCharacter = useProjectStore((s) => s.saveCharacter)
  const saveLocation = useProjectStore((s) => s.saveLocation)
  const addCharacterToScene = useProjectStore((s) => s.addCharacterToScene)
  const removeCharacterFromScene = useProjectStore((s) => s.removeCharacterFromScene)
  const addLocationToScene = useProjectStore((s) => s.addLocationToScene)
  const removeLocationFromScene = useProjectStore((s) => s.removeLocationFromScene)
  const setActiveSection = useProjectStore((s) => s.setActiveSection)

  const [isCharModalOpen, setIsCharModalOpen] = useState(false)
  const [isLocModalOpen, setIsLocModalOpen] = useState(false)
  const [selectedCharId, setSelectedCharId] = useState('')
  const [selectedLocId, setSelectedLocId] = useState('')
  const [extractionCharName, setExtractionCharName] = useState<string | null>(null)

  // Resizable panel state
  const [panelWidth, setPanelWidth] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('vrigo_context_panel_width')
      if (saved) {
        const parsed = parseInt(saved, 10)
        if (!isNaN(parsed) && parsed >= 200 && parsed <= 520) return parsed
      }
    } catch (_) {}
    return 290
  })
  const [isDragging, setIsDragging] = useState(false)
  const isDraggingRef = useRef(false)
  const startDragRef = useRef<{ startX: number; startWidth: number }>({ startX: 0, startWidth: 290 })

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    setIsDragging(true)
    isDraggingRef.current = true
    startDragRef.current = { startX: e.clientX, startWidth: panelWidth }
    document.body.style.userSelect = 'none'
    document.body.style.cursor = 'col-resize'

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!isDraggingRef.current) return
      const deltaX = startDragRef.current.startX - moveEvent.clientX
      const newWidth = startDragRef.current.startWidth + deltaX
      const maxSafeWidth = Math.min(520, window.innerWidth - 360)

      if (newWidth < 150) {
        // User dragged all the way right to collapse
        setContextPanelOpen(false)
        return
      }

      const clamped = Math.max(200, Math.min(maxSafeWidth, newWidth))
      setPanelWidth(clamped)
    }

    const handleMouseUp = () => {
      setIsDragging(false)
      isDraggingRef.current = false
      document.body.style.userSelect = ''
      document.body.style.cursor = ''
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
      setPanelWidth((cur) => {
        try {
          localStorage.setItem('vrigo_context_panel_width', String(cur))
        } catch (_) {}
        return cur
      })
    }

    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)
  }, [panelWidth, setContextPanelOpen])

  if (!isContextPanelOpen) return null

  const chapter = project?.chapters.find((c) => c.id === scene.chapterId)
  const words = calculateWordCount(scene.body || '')
  const charactersCount = scene.body?.length || 0
  const readingTimeMinutes = Math.max(1, Math.ceil(words / 225))

  const allCharacters = project?.characters || []
  const allLocations = project?.locations || []
  const activeCharIds = scene.characterIds || []
  const activeLocIds = scene.locationIds || []

  const activeCharacters = allCharacters.filter((c) => activeCharIds.includes(c.id))
  const availableCharacters = allCharacters.filter((c) => !activeCharIds.includes(c.id))

  const activeLocations = allLocations.filter((l) => activeLocIds.includes(l.id))
  const availableLocations = allLocations.filter((l) => !activeLocIds.includes(l.id))

  const handleStatusChange = (newStatus: SceneStatus) => {
    updateScene({
      ...scene,
      status: newStatus
    })
  }

  const handleSynopsisChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    updateScene({
      ...scene,
      synopsis: e.target.value
    })
  }

  const handleAddExistingCharacter = async (charId: string) => {
    if (!charId) return
    await addCharacterToScene(scene.chapterId, scene.id, charId)
    setSelectedCharId('')
  }

  const handleAddExistingLocation = async (locId: string) => {
    if (!locId) return
    await addLocationToScene(scene.chapterId, scene.id, locId)
    setSelectedLocId('')
  }

  const handleQuickCreateChar = async (newChar: Character) => {
    const saved = await saveCharacter(newChar)
    if (saved) {
      await addCharacterToScene(scene.chapterId, scene.id, saved.id)
    }
    return saved
  }

  const handleQuickCreateLoc = async (newLoc: Location) => {
    const saved = await saveLocation(newLoc)
    if (saved) {
      await addLocationToScene(scene.chapterId, scene.id, saved.id)
    }
    return saved
  }

  return (
    <aside
      style={{
        width: `${panelWidth}px`,
        position: 'relative',
        backgroundColor: 'var(--bg-surface)',
        borderLeft: '1px solid var(--border-subtle)',
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        flexShrink: 0,
        zIndex: 5,
        boxShadow: '-2px 0 12px rgba(0, 0, 0, 0.03)',
        transition: isDragging ? 'none' : 'width 0.12s ease'
      }}
    >
      {/* Draggable Resize Handle */}
      <div
        onMouseDown={handleMouseDown}
        title={t('editor.dragResizePanel', 'Genişliği ayarlamak için sürükleyin')}
        style={{
          position: 'absolute',
          left: '-5px',
          top: 0,
          bottom: 0,
          width: '10px',
          cursor: 'col-resize',
          zIndex: 30,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          userSelect: 'none'
        }}
      >
        <div
          style={{
            width: '4px',
            height: '32px',
            borderRadius: '2px',
            backgroundColor: isDragging ? 'var(--accent)' : 'var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            opacity: isDragging ? 1 : 0.6,
            transition: 'all 0.15s ease'
          }}
        >
          <GripVertical size={12} color={isDragging ? '#ffffff' : 'var(--text-muted)'} />
        </div>
      </div>

      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 16px',
          borderBottom: '1px solid var(--border-subtle)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <FileText size={15} color="var(--accent)" />
          <span
            style={{
              fontSize: '11px',
              fontWeight: 700,
              textTransform: 'none',
              letterSpacing: '0',
              color: 'var(--text-muted)'
            }}
          >
            {t('editor.sceneDetails', 'Sahne Detayları')}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setContextPanelOpen(false)}
          title={t('common.close', 'Kapat')}
          style={{
            padding: '4px',
            color: 'var(--text-muted)',
            borderRadius: '4px',
            display: 'flex',
            alignItems: 'center'
          }}
        >
          <X size={15} />
        </button>
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        {/* Status selector */}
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
            {t('editor.status', 'Durum')}
          </label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {[
              { value: 'draft' as SceneStatus, label: t('editor.statusDraft', 'Taslak'), color: 'var(--status-draft-text, #9ca3af)' },
              { value: 'in_progress' as SceneStatus, label: t('editor.statusInProgress', 'Yazılıyor'), color: '#f59e0b' },
              { value: 'complete' as SceneStatus, label: t('editor.statusComplete', 'Tamamlandı'), color: '#10b981' },
              { value: 'needs_revision' as SceneStatus, label: t('editor.statusRevision', 'Revizyon Gerekli'), color: '#ef4444' },
              { value: 'final' as SceneStatus, label: t('editor.statusFinal', 'Nihai'), color: '#8b5cf6' }
            ].map((opt) => {
              const isSelected = scene.status === opt.value
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleStatusChange(opt.value)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '6px 10px',
                    borderRadius: '5px',
                    fontSize: '12px',
                    color: isSelected ? 'var(--text-main)' : 'var(--text-muted)',
                    backgroundColor: isSelected ? 'var(--bg-surface-active)' : 'transparent',
                    fontWeight: isSelected ? 600 : 400,
                    textAlign: 'left',
                    transition: 'all 0.1s'
                  }}
                >
                  <span
                    style={{
                      width: '7px',
                      height: '7px',
                      borderRadius: '50%',
                      backgroundColor: opt.color
                    }}
                  />
                  <span>{opt.label}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Synopsis */}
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
            {t('editor.synopsis', 'Özet')}
          </label>
          <textarea
            value={scene.synopsis || ''}
            onChange={handleSynopsisChange}
            rows={4}
            placeholder={t('editor.synopsisPlaceholder', 'Bu sahnede ne gerçekleşiyor? Ana dönüm noktalarını, karakter hedeflerini veya kurgu notlarını buraya ekleyin...')}
            style={{
              width: '100%',
              padding: '10px',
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

        {/* Characters in Scene */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Users size={13} color="var(--accent)" />
              <label
                style={{
                  fontSize: '11px',
                  fontWeight: 600,
                  textTransform: 'none',
                  letterSpacing: '0',
                  color: 'var(--text-muted)'
                }}
              >
                {t('nav.characters', 'Karakterler')} ({activeCharacters.length})
              </label>
            </div>
            <button
              type="button"
              onClick={() => setIsCharModalOpen(true)}
              title={t('common.create', 'Yeni Karakter Ekle')}
              style={{
                fontSize: '11px',
                color: 'var(--accent)',
                display: 'flex',
                alignItems: 'center',
                gap: '2px',
                padding: '2px 6px',
                borderRadius: '4px',
                backgroundColor: 'var(--accent-dim)'
              }}
            >
              <Plus size={12} /> {t('common.create', 'Yeni')}
            </button>
          </div>

          {/* Tagged character chips */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: availableCharacters.length > 0 ? '8px' : '0px' }}>
            {activeCharacters.map((char) => (
              <span
                key={char.id}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '3px 8px',
                  borderRadius: '12px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: '11px',
                  color: 'var(--text-main)'
                }}
              >
                <span>{char.name}</span>
                <button
                  type="button"
                  onClick={() => setExtractionCharName(char.name)}
                  title={t('editor.fillCardAi', 'Metinden Karakter Kartını Doldur (AI)')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    color: 'var(--accent)',
                    padding: '0 2px',
                    cursor: 'pointer',
                    background: 'none',
                    border: 'none'
                  }}
                >
                  <Sparkles size={11} />
                </button>
                <button
                  type="button"
                  onClick={() => removeCharacterFromScene(scene.chapterId, scene.id, char.id)}
                  title={t('common.delete', 'Sahneden çıkar')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    color: 'var(--text-faint)',
                    padding: '0 2px'
                  }}
                >
                  <X size={11} />
                </button>
              </span>
            ))}
            {activeCharacters.length === 0 && (
              <span style={{ fontSize: '12px', color: 'var(--text-faint)', fontStyle: 'italic' }}>
                {t('editor.noCharactersTagged', 'Henüz etiketlenmiş karakter yok.')}
              </span>
            )}
          </div>

          {/* Quick select existing character */}
          {availableCharacters.length > 0 && (
            <select
              value={selectedCharId}
              onChange={(e) => handleAddExistingCharacter(e.target.value)}
              style={{
                width: '100%',
                padding: '6px 8px',
                borderRadius: '5px',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-muted)',
                fontSize: '11px',
                outline: 'none',
                marginTop: '4px'
              }}
            >
              <option value="">+ {t('editor.tagExistingChar', 'Mevcut karakteri etiketle...')}</option>
              {availableCharacters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.role ? `(${c.role})` : ''}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Location / Setting in Scene */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <MapPin size={13} color="var(--accent)" />
              <label
                style={{
                  fontSize: '11px',
                  fontWeight: 600,
                  textTransform: 'none',
                  letterSpacing: '0',
                  color: 'var(--text-muted)'
                }}
              >
                {t('nav.locations', 'Mekânlar')} ({activeLocations.length})
              </label>
            </div>
            <button
              type="button"
              onClick={() => setIsLocModalOpen(true)}
              title={t('common.create', 'Yeni Mekân Ekle')}
              style={{
                fontSize: '11px',
                color: 'var(--accent)',
                display: 'flex',
                alignItems: 'center',
                gap: '2px',
                padding: '2px 6px',
                borderRadius: '4px',
                backgroundColor: 'var(--accent-dim)'
              }}
            >
              <Plus size={12} /> {t('common.create', 'Yeni')}
            </button>
          </div>

          {/* Tagged location chips */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: availableLocations.length > 0 ? '8px' : '0px' }}>
            {activeLocations.map((loc) => (
              <span
                key={loc.id}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '3px 8px',
                  borderRadius: '12px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: '11px',
                  color: 'var(--text-main)'
                }}
              >
                <span>{loc.name}</span>
                <button
                  type="button"
                  onClick={() => removeLocationFromScene(scene.chapterId, scene.id, loc.id)}
                  title={t('common.delete', 'Sahneden çıkar')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    color: 'var(--text-faint)',
                    padding: '0 2px'
                  }}
                >
                  <X size={11} />
                </button>
              </span>
            ))}
            {activeLocations.length === 0 && (
              <span style={{ fontSize: '12px', color: 'var(--text-faint)', fontStyle: 'italic' }}>
                {t('editor.noLocationsTagged', 'Henüz etiketlenmiş mekân yok.')}
              </span>
            )}
          </div>

          {/* Quick select existing location */}
          {availableLocations.length > 0 && (
            <select
              value={selectedLocId}
              onChange={(e) => handleAddExistingLocation(e.target.value)}
              style={{
                width: '100%',
                padding: '6px 8px',
                borderRadius: '5px',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-muted)',
                fontSize: '11px',
                outline: 'none',
                marginTop: '4px'
              }}
            >
              <option value="">+ {t('editor.tagExistingLoc', 'Mevcut mekânı etiketle...')}</option>
              {availableLocations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} {l.type ? `(${l.type})` : ''}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Storyboard Planning Metadata */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingTop: '4px', borderTop: '1px solid var(--border-subtle)' }}>
          <div style={{ fontSize: '11px', fontWeight: 600, textTransform: 'none', letterSpacing: '0', color: 'var(--text-muted)' }}>
            {t('nav.storyboard', 'Hikâye Panosu')} & {t('nav.planning', 'Planlama')}
          </div>

          {/* POV Character */}
          <div>
            <label style={{ display: 'block', fontSize: '10.5px', color: 'var(--text-faint)', marginBottom: '4px' }}>
              {t('editor.povCharacter', 'Bakış Açısı (POV)')}
            </label>
            <select
              value={scene.povCharacterId || ''}
              onChange={(e) => updateScene({ ...scene, povCharacterId: e.target.value || null })}
              style={{
                width: '100%',
                padding: '6px 8px',
                borderRadius: '5px',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-main)',
                fontSize: '11.5px',
                outline: 'none'
              }}
            >
              <option value="">({t('common.none', 'Hiçbiri')} / {t('editor.objectivePov', 'Nesnel')})</option>
              {allCharacters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.role ? `(${c.role})` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Primary Setting / Location */}
          <div>
            <label style={{ display: 'block', fontSize: '10.5px', color: 'var(--text-faint)', marginBottom: '4px' }}>
              {t('editor.location', 'Ana Mekân')}
            </label>
            <select
              value={scene.primaryLocationId || ''}
              onChange={(e) => updateScene({ ...scene, primaryLocationId: e.target.value || null })}
              style={{
                width: '100%',
                padding: '6px 8px',
                borderRadius: '5px',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-main)',
                fontSize: '11.5px',
                outline: 'none'
              }}
            >
              <option value="">({t('common.none', 'Hiçbiri')} / {t('editor.unspecifiedLoc', 'Belirtilmedi')})</option>
              {allLocations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} {l.type ? `(${l.type})` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Card Accent Color */}
          <div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10.5px', color: 'var(--text-faint)', marginBottom: '4px' }}>
              <Palette size={11} />
              <span>{t('editor.cardColor', 'Kart Vurgu Rengi')}</span>
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              {[
                { label: t('common.none', 'Hiçbiri'), val: '' },
                { label: tt('sceneColor.red'), val: '#ef4444' },
                { label: tt('sceneColor.amber'), val: '#f59e0b' },
                { label: tt('sceneColor.green'), val: '#10b981' },
                { label: tt('sceneColor.blue'), val: '#3b82f6' },
                { label: tt('sceneColor.purple'), val: '#8b5cf6' },
                { label: tt('sceneColor.rose'), val: '#ec4899' }
              ].map((c) => {
                const isSelected = (scene.color || '') === c.val
                return (
                  <button
                    key={c.val || 'empty'}
                    type="button"
                    onClick={() => updateScene({ ...scene, color: c.val || null })}
                    title={c.label}
                    style={{
                      width: '20px',
                      height: '20px',
                      borderRadius: '50%',
                      backgroundColor: c.val || 'var(--bg-canvas)',
                      border: isSelected ? '2px solid var(--accent)' : '1px solid var(--border-subtle)',
                      cursor: 'pointer',
                      fontSize: '8px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--text-faint)'
                    }}
                  >
                    {!c.val && 'Ø'}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Short Planning Note */}
          <div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10.5px', color: 'var(--text-faint)', marginBottom: '4px' }}>
              <Tag size={11} />
              <span>{t('editor.notes', 'Sahne Notları')}</span>
            </label>
            <input
              type="text"
              value={scene.notes || ''}
              onChange={(e) => updateScene({ ...scene, notes: e.target.value || null })}
              placeholder={t('editor.notesPlaceholder', 'örn: Mektubun gizemini bu sahnede hissettir...')}
              style={{
                width: '100%',
                padding: '6px 8px',
                borderRadius: '5px',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-main)',
                fontSize: '11.5px',
                outline: 'none'
              }}
            />
          </div>
        </div>

        {/* Scene Statistics */}
        <div
          style={{
            padding: '12px',
            borderRadius: '6px',
            backgroundColor: 'var(--bg-canvas)',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)' }}>
            <Info size={13} />
            <span>{t('common.statistics', 'İstatistikler')}</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '12px' }}>
            <div>
              <div style={{ color: 'var(--text-faint)', fontSize: '10px' }}>{t('editor.wordsLabel', 'kelime').toUpperCase()}</div>
              <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>{words.toLocaleString()}</div>
            </div>
            <div>
              <div style={{ color: 'var(--text-faint)', fontSize: '10px' }}>{t('editor.charactersLabel', 'karakter').toUpperCase()}</div>
              <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>{charactersCount.toLocaleString()}</div>
            </div>
            <div>
              <div style={{ color: 'var(--text-faint)', fontSize: '10px' }}>{t('editor.readingTime', 'dk okuma').toUpperCase()}</div>
              <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>~{readingTimeMinutes} {t('editor.readingTime', 'dk okuma')}</div>
            </div>
            <div>
              <div style={{ color: 'var(--text-faint)', fontSize: '10px' }}>{t('editor.chapter', 'Bölüm').toUpperCase()}</div>
              <div style={{ fontWeight: 600, color: 'var(--text-main)' }} className="truncate">
                {chapter?.title || t('editor.chapter', 'Bölüm')}
              </div>
            </div>
          </div>
          <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '6px', marginTop: '2px', fontSize: '11px', color: 'var(--text-faint)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <Clock size={11} />
              <span>{t('common.created', 'Oluşturulma')}: {new Date(scene.createdAt).toLocaleDateString()}</span>
            </div>
            <button
              type="button"
              onClick={() => setActiveSection('snapshots')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                color: 'var(--accent)',
                backgroundColor: 'transparent',
                border: 'none',
                cursor: 'pointer',
                fontSize: '11px',
                padding: '2px 4px',
                borderRadius: '3px'
              }}
              title={t('snapshots.title', 'Sürüm Geçmişi & Proje Yedekleri')}
            >
              <History size={11} />
              <span>{t('nav.history', 'Geçmiş')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Quick Creation Modals */}
      <CharacterModal
        isOpen={isCharModalOpen}
        onClose={() => setIsCharModalOpen(false)}
        onSave={handleQuickCreateChar}
      />
      <LocationModal
        isOpen={isLocModalOpen}
        onClose={() => setIsLocModalOpen(false)}
        onSave={handleQuickCreateLoc}
      />
      {extractionCharName && (
        <CharacterExtractionModal
          isOpen={Boolean(extractionCharName)}
          onClose={() => setExtractionCharName(null)}
          characterName={extractionCharName}
          sceneText={scene.body || ''}
        />
      )}
    </aside>
  )
}
