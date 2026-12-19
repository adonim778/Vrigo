import React, { useState, useRef } from 'react'
import {
  Sparkles,
  Dices,
  UserPlus,
  Share2,
  Users,
  Plus,
  Trash2,
  RefreshCw,
  CheckCircle2,
  GitFork,
  User
} from 'lucide-react'
import { useProjectStore } from '../../store/projectStore'
import { Character, CharacterRelationship, CharacterCustomField } from '../../types'
import { tt } from '../../i18n/i18nStore'
import {
  generateFullCharacterCard,
  generateRandomName,
  generateRandomPhysical,
  generateRandomPersonality,
  generateRandomLore,
  generateRelative,
  generateConnectedCharacter,
  calculateBirthYearFromAge,
  calculateAgeFromBirthYear,
  getCurrentYear,
  GenderType,
  CONNECTED_RELATION_TYPES
} from '../../../../shared/story/characterGenerator'

export const CharacterCardGenerator: React.FC = () => {
  const currentYear = getCurrentYear()

  const project = useProjectStore((s) => s.project)
  const saveCharacter = useProjectStore((s) => s.saveCharacter)
  const saveRelationship = useProjectStore((s) => s.saveRelationship)

  // Gender selection for generator
  const [selectedGender, setSelectedGender] = useState<GenderType>('unisex')
  const [generationMode, setGenerationMode] = useState<'fill_empty' | 'overwrite'>('fill_empty')

  // Card form state
  const [card, setCard] = useState<Partial<Character>>(() => {
    return generateFullCharacterCard({ gender: 'unisex', currentYear })
  })

  // Custom fields
  const [customFields, setCustomFields] = useState<CharacterCustomField[]>([])
  const [newFieldName, setNewFieldName] = useState('')
  const [newFieldValue, setNewFieldValue] = useState('')

  // Toast
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const showToast = (msg: string) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current)
    setToastMsg(msg)
    toastTimeoutRef.current = setTimeout(() => setToastMsg(null), 3000)
  }

  // Saved state
  const [savedCharacterId, setSavedCharacterId] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  // Story connection modal state
  const [showConnectModal, setShowConnectModal] = useState(false)
  const [connectTab, setConnectTab] = useState<'relative' | 'connected'>('relative')
  const [selectedRelativeType, setSelectedRelativeType] = useState<string>('random')
  const [selectedConnectedType, setSelectedConnectedType] = useState<string>('random')
  const [lastConnectedResult, setLastConnectedResult] = useState<{
    newChar: Character
    relationType: string
  } | null>(null)

  // Keep full name synced when firstName or surname changes
  const updateNameField = (first: string, last: string) => {
    const full = `${first.trim()} ${last.trim()}`.trim()
    setCard((prev) => ({ ...prev, firstName: first, surname: last, name: full }))
  }

  // Sync age and birthYear
  const handleAgeChange = (val: string) => {
    const calculatedYear = calculateBirthYearFromAge(val, currentYear)
    setCard((prev) => ({
      ...prev,
      age: val,
      birthYear: calculatedYear !== null ? String(calculatedYear) : prev.birthYear
    }))
  }

  const handleBirthYearChange = (val: string) => {
    const calculatedAge = calculateAgeFromBirthYear(val, currentYear)
    setCard((prev) => ({
      ...prev,
      birthYear: val,
      age: calculatedAge !== null ? String(calculatedAge) : prev.age
    }))
  }

  // Selective & Full Random Generators (PROTECTING user inputs by default)
  const handleGenerateFull = (overrideAll = false) => {
    const shouldOverride = overrideAll || generationMode === 'overwrite'
    const existing = shouldOverride ? {} : card
    const generated = generateFullCharacterCard({ existing, gender: selectedGender, currentYear })
    setCard(generated)
    showToast(tt("auto.4b720660"))
  }

  const handleGenerateNamesOnly = () => {
    const { firstName, surname, fullName } = generateRandomName(selectedGender)
    setCard((prev) => ({ ...prev, firstName, surname, name: fullName }))
    showToast(tt("auto.8e55c314"))
  }

  const handleGeneratePhysicalOnly = (override = true) => {
    const phys = generateRandomPhysical(selectedGender)
    setCard((prev) => ({
      ...prev,
      height: override || !prev.height ? phys.height : prev.height,
      weight: override || !prev.weight ? phys.weight : prev.weight,
      hairColor: override || !prev.hairColor ? phys.hairColor : prev.hairColor,
      hairType: override || !prev.hairType ? phys.hairType : prev.hairType,
      eyeColor: override || !prev.eyeColor ? phys.eyeColor : prev.eyeColor,
      skinColor: override || !prev.skinColor ? phys.skinColor : prev.skinColor,
      bodyType: override || !prev.bodyType ? phys.bodyType : prev.bodyType,
      facialFeatures: override || !prev.facialFeatures ? phys.facialFeatures : prev.facialFeatures,
      distinguishingFeatures: override || !prev.distinguishingFeatures ? phys.distinguishingFeatures : prev.distinguishingFeatures
    }))
    showToast(tt("auto.e6415948"))
  }

  const handleGeneratePersonalityOnly = (override = true) => {
    const pers = generateRandomPersonality()
    setCard((prev) => ({
      ...prev,
      characteristicTraits: override || !prev.characteristicTraits ? pers.characteristicTraits : prev.characteristicTraits,
      personality: override || !prev.personality ? pers.personality : prev.personality,
      strengths: override || !prev.strengths ? pers.strengths : prev.strengths,
      weaknesses: override || !prev.weaknesses ? pers.weaknesses : prev.weaknesses,
      habits: override || !prev.habits ? pers.habits : prev.habits,
      fears: override || !prev.fears ? pers.fears : prev.fears,
      desires: override || !prev.desires ? pers.desires : prev.desires,
      values: override || !prev.values ? pers.values : prev.values,
      speechStyle: override || !prev.speechStyle ? pers.speechStyle : prev.speechStyle
    }))
    showToast(tt("auto.bfafacbd"))
  }

  const handleGenerateLoreOnly = () => {
    const lore = generateRandomLore({
      name: card.name,
      occupation: card.occupation,
      hometown: card.hometown,
      currentResidence: card.currentResidence,
      age: card.age
    })
    setCard((prev) => ({ ...prev, lore }))
    showToast(tt("auto.2b275799"))
  }

  // Add custom field
  const handleAddCustomField = () => {
    if (!newFieldName.trim()) return
    const newField: CharacterCustomField = {
      id: 'field_' + Date.now(),
      name: newFieldName.trim(),
      value: newFieldValue.trim()
    }
    setCustomFields((prev) => [...prev, newField])
    setNewFieldName('')
    setNewFieldValue('')
  }

  const handleRemoveCustomField = (id: string) => {
    setCustomFields((prev) => prev.filter((f) => f.id !== id))
  }

  // Save Character to Project
  const handleSaveToProject = async (): Promise<Character | null> => {
    if (!project) {
      showToast(tt("auto.320ca22f"))
      return null
    }

    if (!card.name?.trim()) {
      showToast(tt("auto.a825e11f"))
      return null
    }

    setIsSaving(true)
    try {
      const charId = savedCharacterId || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'char_' + Date.now())
      const toSave: Character = {
        ...card,
        id: charId,
        projectId: project.metadata.id,
        name: card.name.trim(),
        aliases: card.aliases || [],
        description: card.description || `${tt('charUi.generatedDesc', undefined, { age: card.age || '?', job: card.occupation || '' })} ${card.characteristicTraits || ''}`.trim(),
        role: card.role || 'Supporting',
        tags: card.tags || [tt('charUi.generatedTag')],
        customFields,
        createdAt: card.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
      } as Character

      const saved = await saveCharacter(toSave)
      if (saved) {
        setSavedCharacterId(saved.id)
        showToast(tt("auto.793046ea", undefined, { p0: saved.name }))
        return saved
      }
      return null
    } finally {
      setIsSaving(false)
    }
  }

  // Akraba Üret (Relative Generation)
  const handleCreateRelative = async () => {
    if (!project) {
      showToast(tt("auto.320ca22f"))
      return
    }

    let baseChar: Character | null = null
    if (savedCharacterId) {
      baseChar = project.characters.find((c) => c.id === savedCharacterId) || null
    }
    if (!baseChar) {
      baseChar = await handleSaveToProject()
    }
    if (!baseChar) return

    const relType = selectedRelativeType === 'random' ? undefined : selectedRelativeType
    const { newCharacter, relationshipType, description } = generateRelative(baseChar, relType)

    const savedNewChar = await saveCharacter(newCharacter)
    if (!savedNewChar) {
      showToast(tt("auto.474fc6b4"))
      return
    }

    const relId = 'rel_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)
    const newRelationship: CharacterRelationship = {
      id: relId,
      projectId: project.metadata.id,
      sourceCharacterId: baseChar.id,
      targetCharacterId: savedNewChar.id,
      type: relationshipType,
      description,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }

    await saveRelationship(newRelationship)

    setLastConnectedResult({
      newChar: savedNewChar,
      relationType: relationshipType
    })

    showToast(
      tt("auto.5909530f", undefined, { p0: savedNewChar.name, p1: relationshipType })
    )
  }

  // Bağlantılı Karakter Üret (Connected Character Generation)
  const handleCreateConnected = async () => {
    if (!project) {
      showToast(tt("auto.320ca22f"))
      return
    }

    let baseChar: Character | null = null
    if (savedCharacterId) {
      baseChar = project.characters.find((c) => c.id === savedCharacterId) || null
    }
    if (!baseChar) {
      baseChar = await handleSaveToProject()
    }
    if (!baseChar) return

    const relType = selectedConnectedType === 'random' ? undefined : selectedConnectedType
    const { newCharacter, relationshipType, description } = generateConnectedCharacter(baseChar, relType)

    const savedNewChar = await saveCharacter(newCharacter)
    if (!savedNewChar) {
      showToast(tt("auto.70dfff3f"))
      return
    }

    const relId = 'rel_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)
    const newRelationship: CharacterRelationship = {
      id: relId,
      projectId: project.metadata.id,
      sourceCharacterId: baseChar.id,
      targetCharacterId: savedNewChar.id,
      type: relationshipType,
      description,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }

    await saveRelationship(newRelationship)

    setLastConnectedResult({
      newChar: savedNewChar,
      relationType: relationshipType
    })

    showToast(
      tt("auto.67c93039", undefined, { p0: savedNewChar.name, p1: relationshipType })
    )
  }

  const baseAgeNum = parseInt(card.age || '0', 10)
  const initials = (card.name || 'K')
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '24px',
        padding: '24px 32px',
        maxWidth: '1200px',
        margin: '0 auto',
        width: '100%',
        color: 'var(--text-main)',
        boxSizing: 'border-box'
      }}
    >
      {/* Toast Notification */}
      {toastMsg && (
        <div
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            backgroundColor: 'var(--accent)',
            color: 'var(--accent-contrast)',
            padding: '10px 18px',
            borderRadius: '8px',
            fontSize: '13.5px',
            fontWeight: 600,
            boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <CheckCircle2 size={16} />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Top Banner & Primary Actions Bar */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          padding: '16px 20px',
          borderRadius: '12px',
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
          boxShadow: '0 2px 10px rgba(0,0,0,0.03)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '8px',
              backgroundColor: 'var(--accent-faint, rgba(200, 160, 80, 0.12))',
              color: 'var(--accent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <Sparkles size={18} />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 700 }}>
              {tt("auto.6939ff85")}
            </h2>
            <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
              {tt("auto.a452e685")}
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {/* Gender Filter */}
          <div
            style={{
              display: 'flex',
              backgroundColor: 'var(--bg-canvas)',
              borderRadius: '6px',
              border: '1px solid var(--border-subtle)',
              padding: '2px',
              gap: '2px'
            }}
          >
            {(['unisex', 'female', 'male'] as GenderType[]).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setSelectedGender(g)}
                style={{
                  padding: '5px 10px',
                  borderRadius: '4px',
                  border: 'none',
                  fontSize: '11px',
                  fontWeight: selectedGender === g ? 600 : 400,
                  backgroundColor: selectedGender === g ? 'var(--accent)' : 'transparent',
                  color: selectedGender === g ? '#ffffff' : 'var(--text-muted)',
                  cursor: 'pointer'
                }}
              >
                {g === 'unisex' ? (tt("auto.59747626")) : g === 'female' ? (tt("auto.903643ee")) : (tt("auto.96f3c7ce"))}
              </button>
            ))}
          </div>

          {/* Mode Selector (Fill empty vs Overwrite all) */}
          <select
            value={generationMode}
            onChange={(e) => setGenerationMode(e.target.value as any)}
            style={{
              padding: '6px 10px',
              borderRadius: '6px',
              border: '1px solid var(--border-subtle)',
              backgroundColor: 'var(--bg-canvas)',
              fontSize: '11px',
              color: 'var(--text-muted)',
              outline: 'none',
              cursor: 'pointer'
            }}
            title={tt("auto.c56f96f0")}
          >
            <option value="fill_empty">{tt("auto.ed6f87c1")}</option>
            <option value="overwrite">{tt("auto.d3454705")}</option>
          </select>

          {/* Primary Action: Karakteri Rastgele Oluştur */}
          <button
            type="button"
            onClick={() => handleGenerateFull(false)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 14px',
              borderRadius: '6px',
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-contrast)',
              border: 'none',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            <Dices size={14} />
            <span>{tt("auto.d615ebfd")}</span>
          </button>

          {/* Connect to Story */}
          <button
            type="button"
            onClick={() => setShowConnectModal(true)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 14px',
              borderRadius: '6px',
              backgroundColor: 'var(--vrigo-gold, var(--accent))',
              color: '#000000',
              border: 'none',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            <GitFork size={14} />
            <span>{tt("auto.70f5e57f")}</span>
          </button>

          {/* Save to Project Button */}
          <button
            type="button"
            onClick={handleSaveToProject}
            disabled={isSaving}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 14px',
              borderRadius: '6px',
              backgroundColor: savedCharacterId ? '#10b981' : 'var(--bg-canvas)',
              color: savedCharacterId ? '#ffffff' : 'var(--text-main)',
              border: '1px solid var(--border-subtle)',
              fontSize: '12px',
              fontWeight: 600,
              cursor: isSaving ? 'not-allowed' : 'pointer'
            }}
          >
            <UserPlus size={14} />
            <span>
              {savedCharacterId
                ? (tt("auto.9361fa1c"))
                : (tt("auto.71c580f7"))}
            </span>
          </button>
        </div>
      </div>

      {/* Character Dossier Header Profile */}
      <div
        style={{
          padding: '20px 24px',
          borderRadius: '12px',
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          gap: '20px',
          flexWrap: 'wrap'
        }}
      >
        <div
          style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            backgroundColor: 'var(--accent-faint, rgba(200, 160, 80, 0.15))',
            color: 'var(--accent)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '22px',
            fontWeight: 700,
            fontFamily: 'var(--font-serif)',
            flexShrink: 0,
            border: '2px solid var(--accent-subtle, rgba(200, 160, 80, 0.3))'
          }}
        >
          {initials || <User size={28} />}
        </div>

        <div style={{ flex: 1, minWidth: '240px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <h1
              style={{
                margin: 0,
                fontSize: '24px',
                fontWeight: 700,
                color: 'var(--text-main)',
                fontFamily: 'var(--font-serif)'
              }}
            >
              {card.name || (tt("auto.20f54cad"))}
            </h1>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 600,
                padding: '2px 8px',
                borderRadius: '10px',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--accent)',
                border: '1px solid var(--border-subtle)'
              }}
            >
              {card.role || 'Supporting'}
            </span>
          </div>
          <div style={{ display: 'flex', gap: '14px', marginTop: '6px', fontSize: '12px', color: 'var(--text-muted)', flexWrap: 'wrap' }}>
            <span>{card.age ? `${card.age} ${tt("auto.ffb5f671")}` : (tt("auto.ebb5093f"))}</span>
            <span>•</span>
            <span>{card.occupation || (tt("auto.78675029"))}</span>
            <span>•</span>
            <span>{card.currentResidence || card.hometown || (tt("auto.41f01226"))}</span>
          </div>
        </div>

        {/* Quick selective section buttons */}
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleGenerateNamesOnly}
            style={{
              padding: '5px 10px',
              borderRadius: '6px',
              backgroundColor: 'var(--bg-canvas)',
              border: '1px solid var(--border-subtle)',
              fontSize: '11px',
              color: 'var(--text-main)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px'
            }}
          >
            <RefreshCw size={11} color="var(--accent)" />
            <span>{tt("auto.65d3bace")}</span>
          </button>
          <button
            type="button"
            onClick={() => handleGeneratePhysicalOnly(true)}
            style={{
              padding: '5px 10px',
              borderRadius: '6px',
              backgroundColor: 'var(--bg-canvas)',
              border: '1px solid var(--border-subtle)',
              fontSize: '11px',
              color: 'var(--text-main)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px'
            }}
          >
            <RefreshCw size={11} color="var(--accent)" />
            <span>{tt("auto.5471daae")}</span>
          </button>
          <button
            type="button"
            onClick={() => handleGeneratePersonalityOnly(true)}
            style={{
              padding: '5px 10px',
              borderRadius: '6px',
              backgroundColor: 'var(--bg-canvas)',
              border: '1px solid var(--border-subtle)',
              fontSize: '11px',
              color: 'var(--text-main)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px'
            }}
          >
            <RefreshCw size={11} color="var(--accent)" />
            <span>{tt("auto.0eaa476f")}</span>
          </button>
          <button
            type="button"
            onClick={handleGenerateLoreOnly}
            style={{
              padding: '5px 10px',
              borderRadius: '6px',
              backgroundColor: 'var(--bg-canvas)',
              border: '1px solid var(--border-subtle)',
              fontSize: '11px',
              color: 'var(--text-main)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px'
            }}
          >
            <RefreshCw size={11} color="var(--accent)" />
            <span>{tt("auto.a35ce987")}</span>
          </button>
        </div>
      </div>

      {/* Large Dossier Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
          gap: '20px',
          alignItems: 'start'
        }}
      >
        {/* ========================================================================= */}
        {/* SECTION 1: KİMLİK (IDENTITY)                                              */}
        {/* ========================================================================= */}
        <div
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '10px',
            padding: '18px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px'
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderBottom: '1px solid var(--border-subtle)',
              paddingBottom: '8px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{ width: '3px', height: '14px', backgroundColor: 'var(--accent)', borderRadius: '2px' }} />
              <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 700 }}>
                {tt("auto.c0050296")}
              </h3>
            </div>
            <button
              type="button"
              onClick={handleGenerateNamesOnly}
              title={tt("auto.f96da822")}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--accent)',
                cursor: 'pointer',
                padding: '4px',
                display: 'flex',
                alignItems: 'center'
              }}
            >
              <Dices size={15} />
            </button>
          </div>

          {/* İsim & Soyisim */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                {tt("auto.e9466e25")}
              </label>
              <input
                type="text"
                value={card.firstName || ''}
                onChange={(e) => updateNameField(e.target.value, card.surname || '')}
                placeholder={tt("auto.cd7aeb88")}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  fontSize: '12.5px',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                {tt("auto.da73cc0f")}
              </label>
              <input
                type="text"
                value={card.surname || ''}
                onChange={(e) => updateNameField(card.firstName || '', e.target.value)}
                placeholder={tt("auto.2e960d6c")}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  fontSize: '12.5px',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>
          </div>

          {/* Tam Ad */}
          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
              {tt("auto.c917cfec")}
            </label>
            <input
              type="text"
              value={card.name || ''}
              onChange={(e) => setCard((prev) => ({ ...prev, name: e.target.value }))}
              placeholder={tt("auto.c400bca5")}
              style={{
                width: '100%',
                padding: '7px 10px',
                borderRadius: '6px',
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-main)',
                fontSize: '12.5px',
                fontWeight: 600,
                boxSizing: 'border-box',
                outline: 'none'
              }}
            />
          </div>

          {/* Yaş & Doğum Yılı */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                {tt("auto.6ad63872")}
              </label>
              <input
                type="number"
                min="1"
                max="120"
                value={card.age || ''}
                onChange={(e) => handleAgeChange(e.target.value)}
                placeholder="28"
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  fontSize: '12.5px',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                {tt("auto.0d73b392")}
              </label>
              <input
                type="number"
                min="1850"
                max={currentYear}
                value={card.birthYear || ''}
                onChange={(e) => handleBirthYearChange(e.target.value)}
                placeholder={String(currentYear - 28)}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  fontSize: '12.5px',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>
          </div>

          {/* Rol Seçimi */}
          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
              {tt("auto.9cfae2b1")}
            </label>
            <select
              value={card.role || 'Supporting'}
              onChange={(e) => setCard((prev) => ({ ...prev, role: e.target.value }))}
              style={{
                width: '100%',
                padding: '7px 10px',
                borderRadius: '6px',
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-main)',
                fontSize: '12.5px',
                boxSizing: 'border-box',
                outline: 'none'
              }}
            >
              <option value="Protagonist">{tt("auto.6b576a2d")}</option>
              <option value="Antagonist">{tt("auto.f57d1f5d")}</option>
              <option value="Supporting">{tt("auto.f60860bf")}</option>
              <option value="Minor">{tt("auto.1946569e")}</option>
              <option value="Other">{tt("auto.43f708ea")}</option>
            </select>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* SECTION 2: FİZİKSEL ÖZELLİKLER (PHYSICAL)                                 */}
        {/* ========================================================================= */}
        <div
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '10px',
            padding: '18px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px'
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderBottom: '1px solid var(--border-subtle)',
              paddingBottom: '8px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{ width: '3px', height: '14px', backgroundColor: '#3b82f6', borderRadius: '2px' }} />
              <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 700 }}>
                {tt("auto.aa0df4b1")}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => handleGeneratePhysicalOnly(true)}
              title={tt("auto.4a079e84")}
              style={{ background: 'none', border: 'none', color: '#3b82f6', cursor: 'pointer', padding: '4px', display: 'flex', alignItems: 'center' }}
            >
              <Dices size={15} />
            </button>
          </div>

          {/* Boy & Kilo */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                {tt("auto.1db22465")}
              </label>
              <input
                type="text"
                value={card.height || ''}
                onChange={(e) => setCard((prev) => ({ ...prev, height: e.target.value }))}
                placeholder="178 cm"
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  fontSize: '12.5px',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                {tt("auto.716aca76")}
              </label>
              <input
                type="text"
                value={card.weight || ''}
                onChange={(e) => setCard((prev) => ({ ...prev, weight: e.target.value }))}
                placeholder="74 kg"
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  fontSize: '12.5px',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>
          </div>

          {/* Saç Rengi & Saç Tipi */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                {tt("auto.49fa9d2a")}
              </label>
              <input
                type="text"
                value={card.hairColor || ''}
                onChange={(e) => setCard((prev) => ({ ...prev, hairColor: e.target.value }))}
                placeholder={tt("auto.65c73684")}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  fontSize: '12.5px',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                {tt("auto.c729ee90")}
              </label>
              <input
                type="text"
                value={card.hairType || ''}
                onChange={(e) => setCard((prev) => ({ ...prev, hairType: e.target.value }))}
                placeholder={tt("auto.7643973b")}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  fontSize: '12.5px',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>
          </div>

          {/* Göz Rengi & Ten Rengi */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                {tt("auto.74fdc4b9")}
              </label>
              <input
                type="text"
                value={card.eyeColor || ''}
                onChange={(e) => setCard((prev) => ({ ...prev, eyeColor: e.target.value }))}
                placeholder={tt("auto.b28d6b0b")}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  fontSize: '12.5px',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                {tt("auto.ecd2ad14")}
              </label>
              <input
                type="text"
                value={card.skinColor || ''}
                onChange={(e) => setCard((prev) => ({ ...prev, skinColor: e.target.value }))}
                placeholder={tt("auto.0b42fe8a")}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  fontSize: '12.5px',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>
          </div>

          {/* Vücut Tipi & Yüz Özellikleri */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                {tt("auto.20edcb01")}
              </label>
              <input
                type="text"
                value={card.bodyType || ''}
                onChange={(e) => setCard((prev) => ({ ...prev, bodyType: e.target.value }))}
                placeholder={tt("auto.2551766b")}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  fontSize: '12.5px',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                {tt("auto.7062fd6b")}
              </label>
              <input
                type="text"
                value={card.facialFeatures || ''}
                onChange={(e) => setCard((prev) => ({ ...prev, facialFeatures: e.target.value }))}
                placeholder={tt("auto.cd342403")}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  fontSize: '12.5px',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>
          </div>

          {/* Ayırt Edici Fiziksel Özellikler */}
          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
              {tt("auto.df77e8d1")}
            </label>
            <input
              type="text"
              value={card.distinguishingFeatures || ''}
              onChange={(e) => setCard((prev) => ({ ...prev, distinguishingFeatures: e.target.value }))}
              placeholder={tt("auto.0833b3e1")}
              style={{
                width: '100%',
                padding: '7px 10px',
                borderRadius: '6px',
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-main)',
                fontSize: '12.5px',
                boxSizing: 'border-box',
                outline: 'none'
              }}
            />
          </div>
        </div>

        {/* ========================================================================= */}
        {/* SECTION 3: KARAKTER & PSİKOLOJİ (PERSONALITY)                              */}
        {/* ========================================================================= */}
        <div
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '10px',
            padding: '18px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px'
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderBottom: '1px solid var(--border-subtle)',
              paddingBottom: '8px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{ width: '3px', height: '14px', backgroundColor: '#10b981', borderRadius: '2px' }} />
              <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 700 }}>
                {tt("auto.8e6f9e04")}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => handleGeneratePersonalityOnly(true)}
              title={tt("auto.71c94a46")}
              style={{ background: 'none', border: 'none', color: '#10b981', cursor: 'pointer', padding: '4px', display: 'flex', alignItems: 'center' }}
            >
              <Dices size={15} />
            </button>
          </div>

          {/* Karakteristik Özellikler */}
          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
              {tt("auto.aaf8717f")}
            </label>
            <input
              type="text"
              value={card.characteristicTraits || ''}
              onChange={(e) => setCard((prev) => ({ ...prev, characteristicTraits: e.target.value }))}
              placeholder={tt("auto.511ee4e0")}
              style={{
                width: '100%',
                padding: '7px 10px',
                borderRadius: '6px',
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-main)',
                fontSize: '12.5px',
                boxSizing: 'border-box',
                outline: 'none'
              }}
            />
          </div>

          {/* Kişilik (Ayrıntılı) */}
          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
              {tt("auto.734c8619")}
            </label>
            <textarea
              rows={2}
              value={card.personality || ''}
              onChange={(e) => setCard((prev) => ({ ...prev, personality: e.target.value }))}
              placeholder={tt("auto.186c6874")}
              style={{
                width: '100%',
                padding: '7px 10px',
                borderRadius: '6px',
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-main)',
                fontSize: '12px',
                lineHeight: 1.5,
                resize: 'vertical',
                boxSizing: 'border-box',
                outline: 'none'
              }}
            />
          </div>

          {/* Güçlü & Zayıf Yönler */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                {tt("auto.88f9d51a")}
              </label>
              <input
                type="text"
                value={card.strengths || ''}
                onChange={(e) => setCard((prev) => ({ ...prev, strengths: e.target.value }))}
                placeholder={tt("auto.5601ffab")}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  fontSize: '12.5px',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                {tt("auto.53413ead")}
              </label>
              <input
                type="text"
                value={card.weaknesses || ''}
                onChange={(e) => setCard((prev) => ({ ...prev, weaknesses: e.target.value }))}
                placeholder={tt("auto.b8c2d4f6")}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  fontSize: '12.5px',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>
          </div>

          {/* Alışkanlıklar & Korkular */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                {tt("auto.961068ba")}
              </label>
              <input
                type="text"
                value={card.habits || ''}
                onChange={(e) => setCard((prev) => ({ ...prev, habits: e.target.value }))}
                placeholder={tt("auto.b3fe059b")}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  fontSize: '12.5px',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                {tt("auto.e4714d72")}
              </label>
              <input
                type="text"
                value={card.fears || ''}
                onChange={(e) => setCard((prev) => ({ ...prev, fears: e.target.value }))}
                placeholder={tt("auto.122565b9")}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  fontSize: '12.5px',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>
          </div>

          {/* İstekler & Değerler */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                {tt("auto.79e86f0f")}
              </label>
              <input
                type="text"
                value={card.desires || ''}
                onChange={(e) => setCard((prev) => ({ ...prev, desires: e.target.value }))}
                placeholder={tt("auto.5e8fcdcf")}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  fontSize: '12.5px',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                {tt("auto.d9738cc0")}
              </label>
              <input
                type="text"
                value={card.values || ''}
                onChange={(e) => setCard((prev) => ({ ...prev, values: e.target.value }))}
                placeholder={tt("auto.a9ded3c2")}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  fontSize: '12.5px',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>
          </div>

          {/* Konuşma Biçimi */}
          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
              {tt("auto.27263136")}
            </label>
            <input
              type="text"
              value={card.speechStyle || ''}
              onChange={(e) => setCard((prev) => ({ ...prev, speechStyle: e.target.value }))}
              placeholder={tt("auto.7c8dcc78")}
              style={{
                width: '100%',
                padding: '7px 10px',
                borderRadius: '6px',
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-main)',
                fontSize: '12.5px',
                boxSizing: 'border-box',
                outline: 'none'
              }}
            />
          </div>
        </div>

        {/* ========================================================================= */}
        {/* SECTION 4: EK BİLGİLER & LORE                                             */}
        {/* ========================================================================= */}
        <div
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '10px',
            padding: '18px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px'
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderBottom: '1px solid var(--border-subtle)',
              paddingBottom: '8px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{ width: '3px', height: '14px', backgroundColor: '#8b5cf6', borderRadius: '2px' }} />
              <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 700 }}>
                {tt("auto.68fd05cf")}
              </h3>
            </div>
            <button
              type="button"
              onClick={handleGenerateLoreOnly}
              title={tt("auto.893bf1e0")}
              style={{ background: 'none', border: 'none', color: '#8b5cf6', cursor: 'pointer', padding: '4px', display: 'flex', alignItems: 'center' }}
            >
              <Dices size={15} />
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            {/* Meslek */}
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                {tt("auto.29573723")}
              </label>
              <input
                type="text"
                value={card.occupation || ''}
                onChange={(e) => setCard((prev) => ({ ...prev, occupation: e.target.value }))}
                placeholder={tt("auto.5120cc29")}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  fontSize: '12.5px',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>

            {/* Eğitim */}
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                {tt("auto.ca2db1a2")}
              </label>
              <input
                type="text"
                value={card.education || ''}
                onChange={(e) => setCard((prev) => ({ ...prev, education: e.target.value }))}
                placeholder={tt("auto.8973e8e7")}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  fontSize: '12.5px',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            {/* Memleket */}
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                {tt("auto.2418be56")}
              </label>
              <input
                type="text"
                value={card.hometown || ''}
                onChange={(e) => setCard((prev) => ({ ...prev, hometown: e.target.value }))}
                placeholder={tt("auto.b335cb28")}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  fontSize: '12.5px',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>

            {/* Yaşadığı Yer */}
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                {tt("auto.270776f1")}
              </label>
              <input
                type="text"
                value={card.currentResidence || ''}
                onChange={(e) => setCard((prev) => ({ ...prev, currentResidence: e.target.value }))}
                placeholder={tt("auto.697f9c34")}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  fontSize: '12.5px',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            {/* İlgi Alanları */}
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                {tt("auto.02bf9e1d")}
              </label>
              <input
                type="text"
                value={card.interests || ''}
                onChange={(e) => setCard((prev) => ({ ...prev, interests: e.target.value }))}
                placeholder={tt("auto.cc63fb75")}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  fontSize: '12.5px',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>

            {/* Yetenekler */}
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                {tt("auto.01446cfb")}
              </label>
              <input
                type="text"
                value={card.skills || ''}
                onChange={(e) => setCard((prev) => ({ ...prev, skills: e.target.value }))}
                placeholder={tt("auto.89647e08")}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  fontSize: '12.5px',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>
          </div>

          {/* Lore / Geçmiş */}
          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
              {tt("auto.30260115")}
            </label>
            <textarea
              rows={3}
              value={card.lore || ''}
              onChange={(e) => setCard((prev) => ({ ...prev, lore: e.target.value }))}
              placeholder={tt("auto.fb0224f8")}
              style={{
                width: '100%',
                padding: '7px 10px',
                borderRadius: '6px',
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-main)',
                fontSize: '12px',
                lineHeight: 1.5,
                boxSizing: 'border-box',
                outline: 'none',
                resize: 'vertical'
              }}
            />
          </div>

          {/* Custom Fields */}
          <div style={{ marginTop: '4px', borderTop: '1px dashed var(--border-subtle)', paddingTop: '10px' }}>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, marginBottom: '6px' }}>
              {tt("auto.7c12f553")}
            </label>

            {customFields.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '8px' }}>
                {customFields.map((cf) => (
                  <div
                    key={cf.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      backgroundColor: 'var(--bg-canvas)',
                      padding: '4px 10px',
                      borderRadius: '6px',
                      border: '1px solid var(--border-subtle)'
                    }}
                  >
                    <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--accent)', minWidth: '90px' }}>
                      {cf.name}:
                    </span>
                    <span style={{ fontSize: '12px', color: 'var(--text-main)', flex: 1 }}>{cf.value}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveCustomField(cf.id)}
                      title={tt("auto.a97d0a85")}
                      style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0 }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
              <input
                type="text"
                placeholder={tt("auto.c92d0810")}
                value={newFieldName}
                onChange={(e) => setNewFieldName(e.target.value)}
                style={{
                  width: '140px',
                  padding: '5px 8px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  fontSize: '11.5px',
                  outline: 'none'
                }}
              />
              <input
                type="text"
                placeholder={tt("auto.f8c61d93")}
                value={newFieldValue}
                onChange={(e) => setNewFieldValue(e.target.value)}
                style={{
                  flex: 1,
                  padding: '5px 8px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  fontSize: '11.5px',
                  outline: 'none'
                }}
              />
              <button
                type="button"
                onClick={handleAddCustomField}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '5px 10px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-contrast)',
                  border: 'none',
                  fontSize: '11.5px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                <Plus size={12} />
                <span>{tt("auto.1c4536ed")}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MODAL: KARAKTERİ HİKÂYEYE BAĞLA (AKRABA & BAĞLANTILI KARAKTER ÜRET)        */}
      {/* ========================================================================= */}
      {showConnectModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10000,
            backdropFilter: 'blur(4px)'
          }}
          onClick={() => setShowConnectModal(false)}
        >
          <div
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '16px',
              padding: '24px',
              maxWidth: '540px',
              width: '90%',
              boxShadow: '0 20px 48px rgba(0,0,0,0.3)',
              display: 'flex',
              flexDirection: 'column',
              gap: '18px'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <GitFork size={20} color="var(--vrigo-gold, var(--accent))" />
                <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 700 }}>
                  {tt("auto.0dc4ed38")}
                </h3>
              </div>
              <p style={{ margin: '4px 0 0 0', fontSize: '12.5px', color: 'var(--text-muted)' }}>
                {tt("auto.8bc3aa8f", undefined, { p0: card.name || "—" })}
              </p>
            </div>

            {/* Mode Tabs */}
            <div
              style={{
                display: 'flex',
                backgroundColor: 'var(--bg-canvas)',
                borderRadius: '8px',
                padding: '3px',
                border: '1px solid var(--border-subtle)'
              }}
            >
              <button
                type="button"
                onClick={() => setConnectTab('relative')}
                style={{
                  flex: 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  padding: '8px 12px',
                  borderRadius: '6px',
                  border: 'none',
                  fontSize: '12.5px',
                  fontWeight: connectTab === 'relative' ? 700 : 500,
                  backgroundColor: connectTab === 'relative' ? 'var(--bg-surface)' : 'transparent',
                  color: connectTab === 'relative' ? 'var(--accent)' : 'var(--text-muted)',
                  cursor: 'pointer'
                }}
              >
                <Users size={14} />
                <span>{tt("auto.8935df35")}</span>
              </button>

              <button
                type="button"
                onClick={() => setConnectTab('connected')}
                style={{
                  flex: 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  padding: '8px 12px',
                  borderRadius: '6px',
                  border: 'none',
                  fontSize: '12.5px',
                  fontWeight: connectTab === 'connected' ? 700 : 500,
                  backgroundColor: connectTab === 'connected' ? 'var(--bg-surface)' : 'transparent',
                  color: connectTab === 'connected' ? 'var(--accent)' : 'var(--text-muted)',
                  cursor: 'pointer'
                }}
              >
                <Share2 size={14} />
                <span>{tt("auto.124413c5")}</span>
              </button>
            </div>

            {/* TAB CONTENT: AKRABA ÜRET */}
            {connectTab === 'relative' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                  {tt("auto.94f25fd5")}
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 600, marginBottom: '6px' }}>
                    {tt("auto.0f4d2a04")}
                  </label>
                  <select
                    value={selectedRelativeType}
                    onChange={(e) => setSelectedRelativeType(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '6px',
                      backgroundColor: 'var(--bg-canvas)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-main)',
                      fontSize: '12.5px',
                      outline: 'none'
                    }}
                  >
                    <option value="random">{tt("auto.248070c2")}</option>
                    <option value="Anne">{tt("auto.828bfc11")}</option>
                    <option value="Baba">{tt("auto.eaa44715")}</option>
                    <option value="Kız Kardeş">{tt("auto.15cc5fa2")}</option>
                    <option value="Erkek Kardeş">{tt("auto.01b2263f")}</option>
                    {baseAgeNum >= 18 && (
                      <>
                        <option value="Kızı">{tt("auto.cf744cb8")}</option>
                        <option value="Oğlu">{tt("auto.bef886bf")}</option>
                      </>
                    )}
                    <option value="Kuzen">{tt("auto.371a81b8")}</option>
                    <option value="Teyze">{tt("auto.7ff38e97")}</option>
                    <option value="Amca">{tt("auto.6f998cb1")}</option>
                    <option value="Dayı">{tt("auto.1485928f")}</option>
                    <option value="Hala">{tt("auto.5f93f0a2")}</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleCreateRelative}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    padding: '9px 16px',
                    borderRadius: '6px',
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-contrast)',
                    border: 'none',
                    fontSize: '12.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    marginTop: '4px'
                  }}
                >
                  <Users size={15} />
                  <span>{tt("auto.0cdce426")}</span>
                </button>
              </div>
            )}

            {/* TAB CONTENT: BAĞLANTILI KARAKTER ÜRET */}
            {connectTab === 'connected' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                  {tt("auto.0433acfc")}
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 600, marginBottom: '6px' }}>
                    {tt("auto.0969c6b5")}
                  </label>
                  <select
                    value={selectedConnectedType}
                    onChange={(e) => setSelectedConnectedType(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '6px',
                      backgroundColor: 'var(--bg-canvas)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-main)',
                      fontSize: '12.5px',
                      outline: 'none'
                    }}
                  >
                    <option value="random">{tt("auto.f1715ad8")}</option>
                    {CONNECTED_RELATION_TYPES.map((rel) => (
                      <option key={rel} value={rel}>
                        {rel}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleCreateConnected}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    padding: '9px 16px',
                    borderRadius: '6px',
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-contrast)',
                    border: 'none',
                    fontSize: '12.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    marginTop: '4px'
                  }}
                >
                  <Share2 size={15} />
                  <span>{tt("auto.1d6293de")}</span>
                </button>
              </div>
            )}

            {/* Feedback result */}
            {lastConnectedResult && (
              <div
                style={{
                  backgroundColor: 'rgba(16, 185, 129, 0.1)',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                  borderRadius: '6px',
                  padding: '9px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '12px',
                  color: '#10b981'
                }}
              >
                <CheckCircle2 size={15} />
                <span>
                  <strong>{lastConnectedResult.newChar.name}</strong> ({lastConnectedResult.relationType}) {tt("auto.7a7bec2e")}
                </span>
              </div>
            )}

            {/* Modal Close */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
              <button
                type="button"
                onClick={() => {
                  setShowConnectModal(false)
                  setLastConnectedResult(null)
                }}
                style={{
                  padding: '6px 16px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                {tt("auto.05a86eba")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
