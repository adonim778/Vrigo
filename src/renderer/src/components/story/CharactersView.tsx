import { useIndexDirection } from '../../hooks/useDirection'
import React, { useState, useRef, useCallback, useEffect } from 'react'
import { useProjectStore } from '../../store/projectStore'
import { Character, CharacterCustomField } from '../../types'
import {
  Users,
  Plus,
  Search,
  Trash2,
  Copy,
  BookOpen,
  ArrowRight,
  Clock,
  Sparkles,
  Share2,
  X,
  SlidersHorizontal,
  User
} from 'lucide-react'
import { ConfirmModal } from '../common/ConfirmModal'
import { ContextMenu } from '../common/ContextMenu'
import { useTranslation, tt } from '../../i18n/i18nStore'

export const CharactersView: React.FC = () => {
  const { t } = useTranslation()
  const project = useProjectStore((s) => s.project)
  const saveCharacter = useProjectStore((s) => s.saveCharacter)
  const deleteCharacter = useProjectStore((s) => s.deleteCharacter)
  const duplicateCharacter = useProjectStore((s) => s.duplicateCharacter)
  const getCharacterAppearances = useProjectStore((s) => s.getCharacterAppearances)
  const getEventsForCharacter = useProjectStore((s) => s.getEventsForCharacter)
  const navigateToEntity = useProjectStore((s) => s.navigateToEntity)
  const selectScene = useProjectStore((s) => s.selectScene)
  const setActiveSection = useProjectStore((s) => s.setActiveSection)
  const activeEntityId = useProjectStore((s) => s.activeEntityId)

  const characters = project?.characters || []

  const [selectedCharId, setSelectedCharId] = useState<string | null>(
    activeEntityId || (characters.length > 0 ? characters[0].id : null)
  )
  const [characterToDelete, setCharacterToDelete] = useState<Character | null>(null)
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; character: Character } | null>(null)
  const [newTraitInput, setNewTraitInput] = useState('')
  const [charTab, setCharTab] = useState<'identity' | 'mind' | 'past' | 'links'>('identity')
  const charDir = useIndexDirection(['identity', 'mind', 'past', 'links'].indexOf(charTab))

  React.useEffect(() => {
    if (activeEntityId && characters.some((c) => c.id === activeEntityId)) {
      setSelectedCharId(activeEntityId)
    }
  }, [activeEntityId, characters])

  const [searchQuery, setSearchQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')

  const activeChar = characters.find((c) => c.id === selectedCharId) || characters[0] || null

  const filteredCharacters = characters.filter((c) => {
    const matchesSearch =
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.role && c.role.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (c.description && c.description.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (c.personalityTraits && c.personalityTraits.some((pt) => pt.toLowerCase().includes(searchQuery.toLowerCase())))
    const matchesRole = roleFilter === 'all' || (c.role && c.role.toLowerCase() === roleFilter.toLowerCase())
    return matchesSearch && matchesRole
  })

  const appearances = activeChar ? getCharacterAppearances(activeChar.id) : []
  const characterEvents = activeChar ? getEventsForCharacter(activeChar.id) : []

  // Task 3: Seamless instant character creation (no floating modal!)
  const handleCreateQuickCharacter = async () => {
    if (!project) return
    const now = new Date().toISOString()
    const newChar: Character = {
      id: crypto.randomUUID ? crypto.randomUUID() : 'char_' + Date.now(),
      projectId: project.metadata.id,
      name: tt("auto.5429b594"),
      role: 'Supporting',
      aliases: [],
      description: '',
      tags: [],
      age: '',
      height: '',
      weight: '',
      hairColor: '',
      eyeColor: '',
      skinColor: '',
      customFields: [],
      personalityTraits: [],
      lore: '',
      createdAt: now,
      updatedAt: now
    }
    const saved = await saveCharacter(newChar)
    if (saved) {
      setSelectedCharId(saved.id)
    }
  }

  const handleDelete = (char: Character) => {
    setCharacterToDelete(char)
  }

  const handleConfirmDelete = async () => {
    if (!characterToDelete) return
    const char = characterToDelete
    const res = await deleteCharacter(char.id)
    if (res.success) {
      const remaining = characters.filter((c) => c.id !== char.id)
      setSelectedCharId(remaining.length > 0 ? remaining[0].id : null)
    }
    setCharacterToDelete(null)
  }

  const handleDuplicate = async (charId: string) => {
    const duplicated = await duplicateCharacter(charId)
    if (duplicated) {
      setSelectedCharId(duplicated.id)
    }
  }

  const autoSaveTimerRef = useRef<NodeJS.Timeout | null>(null)
  const pendingCharRef = useRef<Character | null>(null)

  const flushSave = useCallback(() => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current)
      autoSaveTimerRef.current = null
    }
    if (pendingCharRef.current) {
      saveCharacter(pendingCharRef.current)
      pendingCharRef.current = null
    }
  }, [saveCharacter])

  useEffect(() => {
    return () => {
      flushSave()
    }
  }, [flushSave])

  const handleSelectChar = (id: string) => {
    flushSave()
    setSelectedCharId(id)
  }

  const handleFieldChange = (field: keyof Character, value: any) => {
    if (!activeChar) return
    const updated: Character = {
      ...(pendingCharRef.current && pendingCharRef.current.id === activeChar.id ? pendingCharRef.current : activeChar),
      [field]: value,
      updatedAt: new Date().toISOString()
    }
    pendingCharRef.current = updated

    const currentChars = characters || []
    const idx = currentChars.findIndex((c) => c.id === updated.id)
    const nextChars = idx >= 0 ? currentChars.map((c) => (c.id === updated.id ? updated : c)) : [...currentChars, updated]
    if (project) {
      useProjectStore.setState({ project: { ...project, characters: nextChars } })
    }

    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current)
    }
    autoSaveTimerRef.current = setTimeout(() => {
      flushSave()
    }, 300)
  }

  // Task 5: Custom Fields Management
  const handleAddCustomField = () => {
    if (!activeChar) return
    const newField: CharacterCustomField = {
      id: crypto.randomUUID ? crypto.randomUUID() : 'cf_' + Date.now(),
      name: '',
      value: ''
    }
    const updated = [...(activeChar.customFields || []), newField]
    handleFieldChange('customFields', updated)
  }

  const handleUpdateCustomField = (id: string, name: string, value: string) => {
    if (!activeChar) return
    const updated = (activeChar.customFields || []).map((f) => (f.id === id ? { ...f, name, value } : f))
    handleFieldChange('customFields', updated)
  }

  const handleDeleteCustomField = (id: string) => {
    if (!activeChar) return
    const updated = (activeChar.customFields || []).filter((f) => f.id !== id)
    handleFieldChange('customFields', updated)
  }

  // Task 6: Personality Traits Management
  const handleAddTrait = (traitToAdd?: string) => {
    if (!activeChar) return
    const trait = (traitToAdd || newTraitInput).trim()
    if (!trait) return
    const currentTraits = activeChar.personalityTraits || []
    if (!currentTraits.includes(trait)) {
      handleFieldChange('personalityTraits', [...currentTraits, trait])
    }
    if (!traitToAdd) setNewTraitInput('')
  }

  const handleRemoveTrait = (traitToRemove: string) => {
    if (!activeChar) return
    const currentTraits = activeChar.personalityTraits || []
    handleFieldChange(
      'personalityTraits',
      currentTraits.filter((t) => t !== traitToRemove)
    )
  }

  return (
    <div style={{ display: 'flex', height: '100%', width: '100%', overflow: 'hidden' }}>
      {/* Master List Column */}
      <div
        style={{
          width: '320px',
          borderRight: '1px solid var(--border-subtle)',
          backgroundColor: 'var(--bg-surface)',
          display: 'flex',
          flexDirection: 'column',
          flexShrink: 0
        }}
      >
        {/* Header & Actions */}
        <div style={{ padding: '16px', borderBottom: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Users size={18} color="var(--accent)" />
              <h2 style={{ fontSize: '15px', fontWeight: 600, margin: 0, color: 'var(--text-main)' }}>
                {t('charactersView.title', 'Karakterler')}
              </h2>
            </div>
            {/* Task 3: Directly create character without modal */}
            <button
              type="button"
              onClick={handleCreateQuickCharacter}
              style={{
                padding: '5px 10px',
                borderRadius: '6px',
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
                fontSize: '12px',
                fontWeight: 500,
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                border: 'none',
                cursor: 'pointer',
                transition: 'opacity 0.15s ease'
              }}
            >
              <Plus size={14} /> {t('charactersView.newCharacter', 'Yeni')}
            </button>
          </div>

          {/* Search bar */}
          <div style={{ position: 'relative', marginBottom: '8px' }}>
            <Search
              size={13}
              style={{ position: 'absolute', left: '10px', top: '9px', color: 'var(--text-faint)' }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('charactersView.searchPlaceholder', 'Karakterlerde ara...')}
              style={{
                width: '100%',
                padding: '6px 10px 6px 30px',
                borderRadius: '6px',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-canvas)',
                fontSize: '12px',
                color: 'var(--text-main)',
                outline: 'none'
              }}
            />
          </div>

          {/* Role Filter */}
          <div style={{ display: 'flex', gap: '4px', overflowX: 'auto', paddingBottom: '2px' }}>
            {[
              { id: 'all', label: t('charactersView.filterAll', 'Tümü') },
              { id: 'Protagonist', label: t('charactersView.filterProtagonist', 'Başkarakter') },
              { id: 'Antagonist', label: t('charactersView.filterAntagonist', 'Karşıt Karakter') },
              { id: 'Supporting', label: t('charactersView.filterSupporting', 'Yan Karakter') }
            ].map(({ id: r, label }) => (
              <button
                key={r}
                type="button"
                onClick={() => setRoleFilter(r)}
                style={{
                  padding: '3px 8px',
                  borderRadius: '12px',
                  fontSize: '10px',
                  fontWeight: roleFilter === r ? 600 : 400,
                  backgroundColor: roleFilter === r ? 'var(--accent-dim, rgba(var(--accent-rgb), 0.15))' : 'transparent',
                  color: roleFilter === r ? 'var(--accent)' : 'var(--text-muted)',
                  border: '1px solid',
                  borderColor: roleFilter === r ? 'var(--accent)' : 'var(--border-subtle)',
                  cursor: 'pointer'
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Character List */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '8px' }}>
          {filteredCharacters.map((c) => {
            const isSelected = activeChar?.id === c.id
            const apps = getCharacterAppearances(c.id)
            return (
              <div
                key={c.id}
                data-m
                onClick={() => handleSelectChar(c.id)}
                onContextMenu={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  setSelectedCharId(c.id)
                  setContextMenu({
                    x: e.clientX,
                    y: e.clientY,
                    character: c
                  })
                }}
                style={{
                  padding: '10px 12px',
                  borderRadius: '6px',
                  marginBottom: '4px',
                  cursor: 'pointer',
                  backgroundColor: isSelected ? 'var(--bg-surface-active)' : 'transparent',
                  border: '1px solid',
                  borderColor: isSelected ? 'var(--border-subtle)' : 'transparent',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px',
                  transition: 'background-color 0.1s ease'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '13px', fontWeight: isSelected ? 600 : 500, color: 'var(--text-main)' }}>
                    {c.name}
                  </span>
                  {c.role && (
                    <span
                      style={{
                        fontSize: '10px',
                        padding: '1px 6px',
                        borderRadius: '4px',
                        backgroundColor: 'var(--bg-canvas)',
                        color: 'var(--text-muted)'
                      }}
                    >
                      {c.role}
                    </span>
                  )}
                </div>

                {/* Subtitle / summary */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11px', color: 'var(--text-faint)' }}>
                  <span className="truncate" style={{ maxWidth: '180px' }}>
                    {c.goals || c.description || t('charactersView.noNotes', 'Henüz not yok')}
                  </span>
                  <span>
                    {apps.length} {t('charactersView.scenesCount', 'sahne')}
                  </span>
                </div>

                {/* Task 6: Personality Traits Tags on Character Card */}
                {c.personalityTraits && c.personalityTraits.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '3px', marginTop: '2px' }}>
                    {c.personalityTraits.slice(0, 3).map((tr, i) => (
                      <span
                        key={i}
                        style={{
                          fontSize: '9.5px',
                          padding: '1px 5px',
                          borderRadius: '8px',
                          backgroundColor: 'var(--accent-dim, rgba(var(--accent-rgb), 0.12))',
                          color: 'var(--accent)',
                          fontWeight: 500
                        }}
                      >
                        {tr}
                      </span>
                    ))}
                    {c.personalityTraits.length > 3 && (
                      <span style={{ fontSize: '9px', color: 'var(--text-muted)' }}>
                        +{c.personalityTraits.length - 3}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )
          })}

          {filteredCharacters.length === 0 && (
            <div style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--text-faint)', fontSize: '12px' }}>
              {t('charactersView.noCharactersFound', 'Karakter bulunamadı.')}
            </div>
          )}
        </div>
      </div>

      {/* Detail / Editor Column */}
      {activeChar ? (
        <div style={{ flex: 1, overflowY: 'auto', padding: '32px 40px', maxWidth: '860px', margin: '0 auto' }}>
          {/* Header & Controls */}
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '24px' }}>
            <div style={{ flex: 1 }}>
              <input
                type="text"
                value={activeChar.name}
                onChange={(e) => handleFieldChange('name', e.target.value)}
                placeholder={t('charactersView.nameLabel', 'Karakter Adı')}
                style={{
                  fontSize: '24px',
                  fontWeight: 700,
                  color: 'var(--text-main)',
                  border: 'none',
                  background: 'transparent',
                  outline: 'none',
                  width: '100%',
                  fontFamily: 'var(--font-serif)'
                }}
              />
              <div style={{ display: 'flex', gap: '12px', marginTop: '8px', alignItems: 'center' }}>
                <select
                  value={activeChar.role || 'Supporting'}
                  onChange={(e) => handleFieldChange('role', e.target.value)}
                  style={{
                    padding: '5px 8px',
                    borderRadius: '4px',
                    border: '1px solid var(--border-subtle)',
                    backgroundColor: 'var(--bg-canvas)',
                    color: 'var(--text-main)',
                    fontSize: '12px',
                    outline: 'none'
                  }}
                >
                  <option value="Protagonist">{t('charactersView.filterProtagonist', 'Başkarakter')}</option>
                  <option value="Antagonist">{t('charactersView.filterAntagonist', 'Karşıt Karakter')}</option>
                  <option value="Supporting">{t('charactersView.filterSupporting', 'Yan Karakter')}</option>
                  <option value="Minor">{t('charactersView.filterMinor', 'Önemsiz / Figüran')}</option>
                  <option value="Other">{t('charactersView.filterOther', 'Diğer')}</option>
                </select>

                <input
                  type="text"
                  value={activeChar.occupation || ''}
                  onChange={(e) => handleFieldChange('occupation', e.target.value)}
                  placeholder={t('charactersView.occupationPlaceholder', 'Meslek / Unvan (ör. Dedektif)...')}
                  style={{
                    padding: '5px 8px',
                    borderRadius: '4px',
                    border: '1px solid var(--border-subtle)',
                    backgroundColor: 'var(--bg-canvas)',
                    color: 'var(--text-main)',
                    fontSize: '12px',
                    outline: 'none',
                    flex: 1,
                    maxWidth: '240px'
                  }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                onClick={() => handleDuplicate(activeChar.id)}
                title={t('charactersView.duplicateTitle', 'Karakteri Çoğalt')}
                style={{
                  padding: '6px 10px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-subtle)',
                  backgroundColor: 'var(--bg-canvas)',
                  color: 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontSize: '12px',
                  cursor: 'pointer'
                }}
              >
                <Copy size={13} /> {t('common.duplicate', 'Çoğalt')}
              </button>
              <button
                type="button"
                data-testid="character-delete-btn"
                onClick={() => handleDelete(activeChar)}
                title={t('charactersView.deleteTitle', 'Karakteri Sil')}
                style={{
                  padding: '6px 10px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-subtle)',
                  backgroundColor: 'var(--bg-canvas)',
                  color: '#ef4444',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontSize: '12px',
                  cursor: 'pointer'
                }}
              >
                <Trash2 size={13} /> {t('common.delete', 'Sil')}
              </button>
            </div>
          </div>

          {/* Section tabs */}
          <style>{`
            .char-tabs { display:flex; gap:2px; border-bottom:1px solid var(--border-subtle); margin:-8px 0 24px; }
            .char-tab { position:relative; padding:9px 14px; border:none; background:transparent; color:var(--text-muted); font:500 13px var(--font-sans); cursor:pointer; transition: color .2s ease; }
            .char-tab:hover { color:var(--text-main); }
            .char-tab[aria-selected="true"] { color:var(--text-main); }
            .char-tab::after { content:''; position:absolute; left:12px; right:12px; bottom:-1px; height:2px; background:var(--accent); border-radius:2px; transform:scaleX(0); transition: transform .25s cubic-bezier(.16,1,.3,1); }
            .char-tab[aria-selected="true"]::after { transform:scaleX(1); }
            .char-pane { animation: char-pane-in .35s cubic-bezier(.16,1,.3,1); }
            @keyframes char-pane-in { from { opacity:0; transform: translateY(6px); } to { opacity:1; transform:none; } }
          `}</style>
          <div className="char-tabs" role="tablist">
            {([
              ['identity', tt("auto.10fab3e4")],
              ['mind', tt("auto.250788e4")],
              ['past', tt("auto.fc29eb8a")],
              ['links', tt("auto.bceb2577")]
            ] as const).map(([id, label]) => (
              <button key={id} type="button" role="tab" className="char-tab" aria-selected={charTab === id} onClick={() => setCharTab(id)}>
                {label}
              </button>
            ))}
          </div>

          {/* Form Sections */}
          <div key={charTab} data-dir={charDir} className="char-pane" style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
            <div style={{ display: charTab === 'identity' ? 'contents' : 'none' }}>
            {/* Aliases & Tags */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, textTransform: 'none', color: 'var(--text-muted)', marginBottom: '5px' }}>
                  {t('character.aliases', 'Takma Adlar / Lakaplar')}
                </label>
                <input
                  type="text"
                  value={(activeChar.aliases || []).join(', ')}
                  onChange={(e) =>
                    handleFieldChange(
                      'aliases',
                      e.target.value.split(',').map((s) => s.trim()).filter(Boolean)
                    )
                  }
                  placeholder="Virgülle ayırarak yazın (ör. Gölge, Yargıç)"
                  style={{
                    width: '100%',
                    padding: '7px 10px',
                    borderRadius: '5px',
                    border: '1px solid var(--border-subtle)',
                    backgroundColor: 'var(--bg-canvas)',
                    color: 'var(--text-main)',
                    fontSize: '12.5px',
                    outline: 'none'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, textTransform: 'none', color: 'var(--text-muted)', marginBottom: '5px' }}>
                  {t('character.tags', 'Etiketler')}
                </label>
                <input
                  type="text"
                  value={(activeChar.tags || []).join(', ')}
                  onChange={(e) =>
                    handleFieldChange(
                      'tags',
                      e.target.value.split(',').map((s) => s.trim()).filter(Boolean)
                    )
                  }
                  placeholder="Etiketler (ör. Soylu, Casus, Büyücü)"
                  style={{
                    width: '100%',
                    padding: '7px 10px',
                    borderRadius: '5px',
                    border: '1px solid var(--border-subtle)',
                    backgroundColor: 'var(--bg-canvas)',
                    color: 'var(--text-main)',
                    fontSize: '12.5px',
                    outline: 'none'
                  }}
                />
              </div>
            </div>

            </div>
            <div style={{ display: charTab === 'identity' ? 'contents' : 'none' }}>
            {/* Task 4: Standard Physical Characteristics */}
            <div
              style={{
                padding: '16px',
                borderRadius: '8px',
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '14px' }}>
                <User size={15} color="var(--accent)" />
                <span style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'none', letterSpacing: '0', color: 'var(--text-muted)' }}>
                  {t('character.physicalAttributes', 'Fiziksel Özellikler')}
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                    {t('character.age', 'Yaş')}
                  </label>
                  <input
                    type="text"
                    value={activeChar.age || ''}
                    onChange={(e) => handleFieldChange('age', e.target.value)}
                    placeholder="ör. 28"
                    style={{
                      width: '100%',
                      padding: '6px 9px',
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
                    {t('character.height', 'Boy')}
                  </label>
                  <input
                    type="text"
                    value={activeChar.height || ''}
                    onChange={(e) => handleFieldChange('height', e.target.value)}
                    placeholder="ör. 182 cm"
                    style={{
                      width: '100%',
                      padding: '6px 9px',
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
                    {t('character.weight', 'Kilo')}
                  </label>
                  <input
                    type="text"
                    value={activeChar.weight || ''}
                    onChange={(e) => handleFieldChange('weight', e.target.value)}
                    placeholder="ör. 76 kg"
                    style={{
                      width: '100%',
                      padding: '6px 9px',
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
                    {t('character.hairColor', 'Saç Rengi')}
                  </label>
                  <input
                    type="text"
                    value={activeChar.hairColor || ''}
                    onChange={(e) => handleFieldChange('hairColor', e.target.value)}
                    placeholder="ör. Koyu Kahve"
                    style={{
                      width: '100%',
                      padding: '6px 9px',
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
                    {t('character.eyeColor', 'Göz Rengi')}
                  </label>
                  <input
                    type="text"
                    value={activeChar.eyeColor || ''}
                    onChange={(e) => handleFieldChange('eyeColor', e.target.value)}
                    placeholder="ör. Ela"
                    style={{
                      width: '100%',
                      padding: '6px 9px',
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
                    {t('character.skinColor', 'Ten Rengi')}
                  </label>
                  <input
                    type="text"
                    value={activeChar.skinColor || ''}
                    onChange={(e) => handleFieldChange('skinColor', e.target.value)}
                    placeholder="ör. Buğday"
                    style={{
                      width: '100%',
                      padding: '6px 9px',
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
            </div>

            </div>
            <div style={{ display: charTab === 'mind' ? 'contents' : 'none' }}>
            {/* Task 6: Personality Traits */}
            <div
              style={{
                padding: '16px',
                borderRadius: '8px',
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '10px' }}>
                <Sparkles size={15} color="var(--accent)" />
                <span style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'none', letterSpacing: '0', color: 'var(--text-muted)' }}>
                  {t('character.personalityTraits', 'Kişilik Özellikleri & Mizaç')}
                </span>
              </div>

              {/* Active Traits Chips */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
                {(activeChar.personalityTraits || []).map((trait, idx) => (
                  <span
                    key={idx}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '4px 10px',
                      borderRadius: '16px',
                      backgroundColor: 'var(--accent-dim, rgba(var(--accent-rgb), 0.15))',
                      border: '1px solid var(--accent)',
                      color: 'var(--accent)',
                      fontSize: '12px',
                      fontWeight: 500
                    }}
                  >
                    <span>{trait}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveTrait(trait)}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'inherit', display: 'flex' }}
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
                {(!activeChar.personalityTraits || activeChar.personalityTraits.length === 0) && (
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                    Henüz kişilik özelliği eklenmedi.
                  </span>
                )}
              </div>

              {/* Input to add trait */}
              <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
                <input
                  type="text"
                  value={newTraitInput}
                  onChange={(e) => setNewTraitInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      handleAddTrait()
                    }
                  }}
                  placeholder="Yeni kişilik özelliği (ör. Sevimli, Şeytani, Pasaklı, Sinsi, Züppe)..."
                  style={{
                    flex: 1,
                    padding: '6px 10px',
                    borderRadius: '5px',
                    border: '1px solid var(--border-subtle)',
                    backgroundColor: 'var(--bg-canvas)',
                    fontSize: '12px',
                    color: 'var(--text-main)',
                    outline: 'none'
                  }}
                />
                <button
                  type="button"
                  onClick={() => handleAddTrait()}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '5px',
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-contrast)',
                    fontSize: '12px',
                    fontWeight: 500,
                    border: 'none',
                    cursor: 'pointer'
                  }}
                >
                  + Ekle
                </button>
              </div>

              {/* Quick suggestion badges */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', alignItems: 'center' }}>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginRight: '2px' }}>Önerilenler:</span>
                {['Sevimli', 'Şeytani', 'Pasaklı', 'Sinsi', 'Züppe', 'Cesur', 'Gizemli', 'Sadık', 'Zeki', 'İnatçı', 'İdealist'].map(
                  (qTrait) => (
                    <button
                      key={qTrait}
                      type="button"
                      onClick={() => handleAddTrait(qTrait)}
                      disabled={(activeChar.personalityTraits || []).includes(qTrait)}
                      style={{
                        padding: '2px 7px',
                        borderRadius: '12px',
                        fontSize: '10.5px',
                        border: '1px solid var(--border-subtle)',
                        backgroundColor: (activeChar.personalityTraits || []).includes(qTrait) ? 'transparent' : 'var(--bg-canvas)',
                        color: (activeChar.personalityTraits || []).includes(qTrait) ? 'var(--text-faint)' : 'var(--text-muted)',
                        cursor: (activeChar.personalityTraits || []).includes(qTrait) ? 'default' : 'pointer',
                        opacity: (activeChar.personalityTraits || []).includes(qTrait) ? 0.45 : 1
                      }}
                    >
                      +{qTrait}
                    </button>
                  )
                )}
              </div>
            </div>

            </div>
            <div style={{ display: charTab === 'identity' ? 'contents' : 'none' }}>
            {/* Task 5: Custom Character Fields ("+ Özellik Ekle") */}
            <div
              style={{
                padding: '16px',
                borderRadius: '8px',
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                  <SlidersHorizontal size={15} color="var(--accent)" />
                  <span style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'none', letterSpacing: '0', color: 'var(--text-muted)' }}>
                    {t('character.customFields', 'Özel Nitelikler & Alanlar')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleAddCustomField}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '4px 10px',
                    borderRadius: '5px',
                    backgroundColor: 'var(--accent-dim, rgba(var(--accent-rgb), 0.15))',
                    border: '1px solid var(--accent)',
                    color: 'var(--accent)',
                    fontSize: '11.5px',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  <Plus size={13} />
                  <span>Özellik ekle</span>
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {(activeChar.customFields || []).map((field) => (
                  <div
                    key={field.id}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '180px 1fr 32px',
                      gap: '8px',
                      alignItems: 'center'
                    }}
                  >
                    <input
                      type="text"
                      value={field.name}
                      onChange={(e) => handleUpdateCustomField(field.id, e.target.value, field.value)}
                      placeholder="Alan Adı (ör. Ayakkabı No, Büyü Gücü)"
                      style={{
                        padding: '6px 10px',
                        borderRadius: '5px',
                        border: '1px solid var(--border-subtle)',
                        backgroundColor: 'var(--bg-canvas)',
                        fontSize: '12px',
                        color: 'var(--text-main)',
                        outline: 'none'
                      }}
                    />
                    <input
                      type="text"
                      value={field.value}
                      onChange={(e) => handleUpdateCustomField(field.id, field.name, e.target.value)}
                      placeholder="Değeri (ör. 43, Telepati, Klasik Gotik)"
                      style={{
                        padding: '6px 10px',
                        borderRadius: '5px',
                        border: '1px solid var(--border-subtle)',
                        backgroundColor: 'var(--bg-canvas)',
                        fontSize: '12px',
                        color: 'var(--text-main)',
                        outline: 'none'
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => handleDeleteCustomField(field.id)}
                      title="Özelliği Sil"
                      style={{
                        height: '30px',
                        width: '32px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: '5px',
                        border: '1px solid var(--border-subtle)',
                        backgroundColor: 'transparent',
                        color: '#ef4444',
                        cursor: 'pointer'
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
                {(!activeChar.customFields || activeChar.customFields.length === 0) && (
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontStyle: 'italic', padding: '4px 0' }}>
                    Henüz özel nitelik eklenmedi. &quot;+ Özellik Ekle&quot; butonuna basarak &quot;Giyim Tarzı&quot;, &quot;Büyü Gücü&quot; gibi istediğiniz alanları tanımlayabilirsiniz.
                  </div>
                )}
              </div>
            </div>

            </div>
            <div style={{ display: charTab === 'mind' ? 'contents' : 'none' }}>
            {/* Core Motivation & Goals */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, textTransform: 'none', color: 'var(--text-muted)', marginBottom: '6px' }}>
                  {t('charactersView.goalLabel', 'Özet / Temel Hedef')}
                </label>
                <textarea
                  rows={3}
                  value={activeChar.goals || ''}
                  onChange={(e) => handleFieldChange('goals', e.target.value)}
                  placeholder={t('charactersView.goalPlaceholder', 'Karakterin ana amacı veya motivasyonu...')}
                  style={{
                    width: '100%',
                    padding: '10px',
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

              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, textTransform: 'none', color: 'var(--text-muted)', marginBottom: '6px' }}>
                  {t('charactersView.fearLabel', 'Korku / Kusur / Zayıflık')}
                </label>
                <textarea
                  rows={3}
                  value={activeChar.fears || ''}
                  onChange={(e) => handleFieldChange('fears', e.target.value)}
                  placeholder={t('charactersView.fearPlaceholder', 'Karakteri ne engelliyor veya korkutuyor?')}
                  style={{
                    width: '100%',
                    padding: '10px',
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
            </div>

            </div>
            <div style={{ display: charTab === 'mind' ? 'contents' : 'none' }}>
            {/* Character Arc */}
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, textTransform: 'none', color: 'var(--text-muted)', marginBottom: '6px' }}>
                {t('charactersView.arcLabel', 'Karakter Gelişimi & Dönüşümü')}
              </label>
              <textarea
                rows={3}
                value={activeChar.characterArc || ''}
                onChange={(e) => handleFieldChange('characterArc', e.target.value)}
                placeholder={t('charactersView.arcPlaceholder', 'Karakter baştan sona nasıl bir değişim geçiriyor?')}
                style={{
                  width: '100%',
                  padding: '10px',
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

            </div>
            <div style={{ display: charTab === 'past' ? 'contents' : 'none' }}>
            {/* Appearance & Physical Description */}
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, textTransform: 'none', color: 'var(--text-muted)', marginBottom: '6px' }}>
                {t('charactersView.appearanceLabel', 'Görünüş & Duyusal Ayrıntılar')}
              </label>
              <textarea
                rows={3}
                value={activeChar.appearance || ''}
                onChange={(e) => handleFieldChange('appearance', e.target.value)}
                placeholder={t('charactersView.appearancePlaceholder', 'Belirgin özellikler, duruş, tavırlar, kıyafetler, izler...')}
                style={{
                  width: '100%',
                  padding: '10px',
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

            </div>
            <div style={{ display: charTab === 'past' ? 'contents' : 'none' }}>
            {/* Background & Biography */}
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, textTransform: 'none', color: 'var(--text-muted)', marginBottom: '6px' }}>
                {t('charactersView.backgroundLabel', 'Geçmiş & Arka Plan')}
              </label>
              <textarea
                rows={4}
                value={activeChar.background || ''}
                onChange={(e) => handleFieldChange('background', e.target.value)}
                placeholder={t('charactersView.backgroundPlaceholder', 'Geçmişi, aile kökleri, biçimlendirici olaylar...')}
                style={{
                  width: '100%',
                  padding: '10px',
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

            </div>
            <div style={{ display: charTab === 'past' ? 'contents' : 'none' }}>
            {/* Task 7: Character Lore */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                <BookOpen size={14} color="var(--accent)" />
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, textTransform: 'none', color: 'var(--text-muted)', letterSpacing: '0' }}>
                  {t('character.loreLabel', 'Lore & Geçmiş Hikâye / Mitoloji')}
                </label>
              </div>
              <textarea
                rows={5}
                value={activeChar.lore || ''}
                onChange={(e) => handleFieldChange('lore', e.target.value)}
                placeholder={t(
                  'character.lorePlaceholder',
                  'Karakterin derin evren geçmişi, soy kütüğü, kadim sırları, mitolojik veya tarihsel bağları...'
                )}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-subtle)',
                  backgroundColor: 'var(--bg-canvas)',
                  color: 'var(--text-main)',
                  fontSize: '13px',
                  lineHeight: '1.5',
                  outline: 'none',
                  resize: 'vertical'
                }}
              />
            </div>

            </div>
            <div style={{ display: charTab === 'links' ? 'contents' : 'none' }}>
            {/* Task 9: Relationships moved to Story Encyclopedia -> Relationship Graph */}
            <div
              style={{
                padding: '16px 20px',
                borderRadius: '8px',
                backgroundColor: 'var(--bg-surface)',
                border: '1.5px dashed var(--accent)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '16px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '8px',
                    backgroundColor: 'var(--accent-dim, rgba(var(--accent-rgb), 0.15))',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--accent)',
                    flexShrink: 0
                  }}
                >
                  <Share2 size={18} />
                </div>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>
                    {t('charactersView.relationshipGraphNoticeTitle', 'Karakter İlişkileri & İlişki Ağı')}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    {t(
                      'charactersView.relationshipGraphNoticeDesc',
                      'Karakterler arasındaki tüm bağlar görsel İlişki Ağı (Relationship Graph) ve İlişki İpi üzerinden yönetilmektedir.'
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => navigateToEntity('relationships')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 14px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-contrast)',
                  fontSize: '12px',
                  fontWeight: 600,
                  border: 'none',
                  cursor: 'pointer',
                  flexShrink: 0,
                  transition: 'opacity 0.15s ease'
                }}
              >
                <span>{t('charactersView.goToGraph', 'İlişki Ağına Git')}</span>
                <ArrowRight size={14} />
              </button>
            </div>

            </div>
            <div style={{ display: charTab === 'links' ? 'contents' : 'none' }}>
            {/* Derived Scene Appearances */}
            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                <BookOpen size={15} color="var(--accent)" />
                <h3 style={{ fontSize: '13px', fontWeight: 600, margin: 0, textTransform: 'none', color: 'var(--text-muted)' }}>
                  {t('charactersView.appearancesTitle', 'Müsveddedeki Görünümler')} ({appearances.length})
                </h3>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                {appearances.map(({ chapter, scene }) => (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => selectScene(chapter.id, scene.id)}
                    style={{
                      padding: '10px 14px',
                      borderRadius: '6px',
                      backgroundColor: 'var(--bg-canvas)',
                      border: '1px solid var(--border-subtle)',
                      textAlign: 'left',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                      cursor: 'pointer'
                    }}
                  >
                    <span style={{ fontSize: '11px', color: 'var(--text-faint)' }}>{chapter.title}</span>
                    <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>{scene.title}</span>
                  </button>
                ))}

                {appearances.length === 0 && (
                  <div style={{ color: 'var(--text-faint)', fontSize: '12px', fontStyle: 'italic', gridColumn: 'span 2' }}>
                    {t('charactersView.noAppearances', 'Bu karakter henüz hiçbir sahnede geçmiyor.')}
                  </div>
                )}
              </div>
            </div>

            </div>
            <div style={{ display: charTab === 'links' ? 'contents' : 'none' }}>
            {/* Narrative Timeline Events */}
            <div
              style={{
                padding: '20px',
                borderRadius: '8px',
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Clock size={15} color="#3b82f6" />
                <h3 style={{ fontSize: '13px', fontWeight: 600, margin: 0, textTransform: 'none', color: 'var(--text-muted)' }}>
                  {t('charactersView.timelineTitle', 'Kronoloji & Zaman Çizelgesi Olayları')} ({characterEvents.length})
                </h3>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                {characterEvents.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => navigateToEntity('timeline', undefined, undefined, ev.id)}
                    style={{
                      padding: '10px 14px',
                      borderRadius: '6px',
                      backgroundColor: 'var(--bg-canvas)',
                      border: '1px solid var(--border-subtle)',
                      textAlign: 'left',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                      cursor: 'pointer'
                    }}
                  >
                    <span style={{ fontSize: '11px', color: '#3b82f6', fontWeight: 600, fontFamily: 'var(--font-serif)' }}>
                      {ev.dateText}
                    </span>
                    <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>{ev.title}</span>
                  </button>
                ))}

                {characterEvents.length === 0 && (
                  <div style={{ color: 'var(--text-faint)', fontSize: '12px', fontStyle: 'italic', gridColumn: 'span 2' }}>
                    {t('charactersView.noTimelineEvents', 'Bu karakterle ilişkilendirilmiş zaman çizelgesi olayı yok.')}
                  </div>
                )}
              </div>
            </div>
            </div>
          </div>
        </div>
      ) : (
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '40px 24px',
            textAlign: 'center',
            backgroundColor: 'var(--bg-canvas)'
          }}
        >
          <div
            style={{
              width: '84px',
              height: '84px',
              borderRadius: '50%',
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              boxShadow: '0 8px 24px rgba(0,0,0,0.22), inset 0 1px 0 rgba(255,255,255,0.06)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent)',
              marginBottom: '20px'
            }}
          >
            <Users size={36} strokeWidth={1.5} />
          </div>

          <h3
            style={{
              fontFamily: 'var(--font-serif)',
              fontSize: '22px',
              fontWeight: 700,
              color: 'var(--text-main)',
              marginBottom: '10px',
              letterSpacing: '-0.01em'
            }}
          >
            {tt("auto.2a6f1c0d")}
          </h3>

          <p
            style={{
              fontSize: '13.5px',
              color: 'var(--text-muted)',
              maxWidth: '460px',
              lineHeight: 1.65,
              marginBottom: '24px'
            }}
          >
            {tt("auto.05646480")}
          </p>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', justifyContent: 'center' }}>
            <button
              type="button"
              onClick={handleCreateQuickCharacter}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 20px',
                borderRadius: '8px',
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
                border: 'none',
                fontWeight: 600,
                fontSize: '13px',
                cursor: 'pointer',
                boxShadow: '0 4px 14px var(--accent-dim)',
                transition: 'opacity 0.15s ease'
              }}
              onMouseEnter={(e) => (e.currentTarget.style.opacity = '0.9')}
              onMouseLeave={(e) => (e.currentTarget.style.opacity = '1')}
            >
              <Plus size={16} />
              {tt("auto.07e4e59c")}
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('wheels')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 18px',
                borderRadius: '8px',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-main)',
                border: '1px solid var(--border-subtle)',
                fontWeight: 500,
                fontSize: '13px',
                cursor: 'pointer',
                transition: 'background-color 0.15s ease'
              }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-surface-hover)')}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-surface)')}
            >
              <Sparkles size={15} color="var(--accent)" />
              {tt("auto.6d92f022")}
            </button>
          </div>
        </div>
      )}

      {/* Character Context Menu */}
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          onClose={() => setContextMenu(null)}
          items={[
            {
              label: t('charactersView.duplicate', 'Karakteri Çoğalt'),
              icon: <Copy size={14} />,
              onClick: () => handleDuplicate(contextMenu.character.id)
            },
            {
              separator: true
            },
            {
              label: t('charactersView.deleteCharacter', 'Karakteri Sil'),
              icon: <Trash2 size={14} />,
              danger: true,
              onClick: () => {
                setCharacterToDelete(contextMenu.character)
              }
            }
          ]}
        />
      )}

      {/* Delete Confirmation Modal */}
      {characterToDelete && (() => {
        const charToDeleteApps = getCharacterAppearances(characterToDelete.id)
        const charRelCount = (project?.characterRelationships || []).filter(
          (r) => r.sourceCharacterId === characterToDelete.id || r.targetCharacterId === characterToDelete.id
        ).length
        const details: string[] = []
        if (charRelCount > 0) details.push(`${charRelCount} ilişkisi`)
        if (charToDeleteApps.length > 0) details.push(`${charToDeleteApps.length} sahne bağlantısı`)
        const detailsText = details.length > 0 ? ` (${details.join(', ')} temizlenecektir)` : ''

        return (
          <ConfirmModal
            isOpen={Boolean(characterToDelete)}
            title={t('charactersView.deleteTitle', 'Karakteri Sil')}
            message={
              t(
                'charactersView.deleteConfirm',
                `"${characterToDelete.name}" adlı karakteri silmek istediğinizden emin misiniz?${detailsText} Roman metnine dokunulmaz.`,
                { name: characterToDelete.name }
              )
            }
            confirmLabel={t('common.delete', 'Sil')}
            variant="danger"
            onConfirm={handleConfirmDelete}
            onCancel={() => setCharacterToDelete(null)}
          />
        )
      })()}
    </div>
  )
}
