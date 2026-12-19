import React, { useState, useEffect } from 'react'
import { Modal } from '../common/Modal'
import { Button } from '../common/Button'
import { useTranslation, tt } from '../../i18n/i18nStore'
import { useProjectStore } from '../../store/projectStore'
import { Character } from '../../types'
import { Sparkles, AlertCircle, Loader2, UserCheck } from 'lucide-react'

interface CharacterExtractionModalProps {
  isOpen: boolean
  onClose: () => void
  characterName: string
  sceneText: string
  onSaved?: () => void
}

export const CharacterExtractionModal: React.FC<CharacterExtractionModalProps> = ({
  isOpen,
  onClose,
  characterName,
  sceneText,
  onSaved
}) => {
  const { t } = useTranslation()
  const project = useProjectStore((s) => s.project)
  const saveCharacter = useProjectStore((s) => s.saveCharacter)

  const existingChar = project?.characters?.find(
    (c) =>
      c.name.toLowerCase() === characterName.toLowerCase() ||
      (c.aliases || []).some((a) => a.toLowerCase() === characterName.toLowerCase())
  )

  const [name, setName] = useState(characterName)
  const [role, setRole] = useState('')
  const [occupation, setOccupation] = useState('')
  const [age, setAge] = useState('')
  const [height, setHeight] = useState('')
  const [weight, setWeight] = useState('')
  const [hairColor, setHairColor] = useState('')
  const [eyeColor, setEyeColor] = useState('')
  const [skinColor, setSkinColor] = useState('')
  const [personalityTraitsText, setPersonalityTraitsText] = useState('')
  const [lore, setLore] = useState('')
  const [appearance, setAppearance] = useState('')
  const [description, setDescription] = useState('')
  const [aliases, setAliases] = useState('')
  const [evidenceQuote, setEvidenceQuote] = useState('')
  const [isLoadingEvidence, setIsLoadingEvidence] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (isOpen && characterName) {
      setName(existingChar?.name || characterName)
      setRole(existingChar?.role || '')
      setOccupation(existingChar?.occupation || '')
      setAge(existingChar?.age || '')
      setHeight(existingChar?.height || '')
      setWeight(existingChar?.weight || '')
      setHairColor(existingChar?.hairColor || '')
      setEyeColor(existingChar?.eyeColor || '')
      setSkinColor(existingChar?.skinColor || '')
      setPersonalityTraitsText((existingChar?.personalityTraits || []).join(', '))
      setLore(existingChar?.lore || '')
      setAppearance(existingChar?.appearance || '')
      setDescription(existingChar?.description || '')
      setAliases((existingChar?.aliases || []).join(', '))
      setError(null)
      fetchEvidence()
    }
  }, [isOpen, characterName])

  const fetchEvidence = async () => {
    setIsLoadingEvidence(true)
    try {
      const api = (window as any).vrigoApi
      if (api?.extractCharacterEvidence) {
        const res = await api.extractCharacterEvidence(sceneText, characterName)
        if (res.success && res.data) {
          const d = res.data as any
          if (d.name && !existingChar) setName(d.name)
          if (d.role && (!existingChar || !existingChar.role)) setRole(d.role)
          if (d.occupation && (!existingChar || !existingChar.occupation)) setOccupation(d.occupation)
          if (d.age && (!existingChar || !existingChar.age)) setAge(d.age)
          if (d.height && (!existingChar || !existingChar.height)) setHeight(d.height)
          if (d.weight && (!existingChar || !existingChar.weight)) setWeight(d.weight)
          if (d.hairColor && (!existingChar || !existingChar.hairColor)) setHairColor(d.hairColor)
          if (d.eyeColor && (!existingChar || !existingChar.eyeColor)) setEyeColor(d.eyeColor)
          if (d.skinColor && (!existingChar || !existingChar.skinColor)) setSkinColor(d.skinColor)
          if (d.lore && (!existingChar || !existingChar.lore)) setLore(d.lore)
          if (d.appearance && (!existingChar || !existingChar.appearance)) setAppearance(d.appearance)
          if (d.description && (!existingChar || !existingChar.description)) setDescription(d.description)
          if (d.evidenceQuote) setEvidenceQuote(d.evidenceQuote)

          if (Array.isArray(d.personalityTraits) && d.personalityTraits.length > 0) {
            const current = (existingChar?.personalityTraits || []).filter(Boolean)
            const combined = Array.from(new Set([...current, ...d.personalityTraits]))
            setPersonalityTraitsText(combined.join(', '))
          }

          if (Array.isArray(d.aliases) && d.aliases.length > 0) {
            const current = (existingChar?.aliases || []).filter(Boolean)
            const combined = Array.from(new Set([...current, ...d.aliases]))
            setAliases(combined.join(', '))
          }
        }
      }
    } catch {
      // Keep basic defaults
    } finally {
      setIsLoadingEvidence(false)
    }
  }

  const handleSave = async () => {
    if (!name.trim()) {
      setError(tt("auto.3b0744cd"))
      return
    }

    setIsSaving(true)
    try {
      const aliasArray = aliases
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean)

      const traitArray = personalityTraitsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)

      const now = new Date().toISOString()

      if (existingChar) {
        // Update existing character card with newly discovered/enriched fields
        const updatedChar: Character = {
          ...existingChar,
          name: name.trim(),
          role: role.trim() || existingChar.role,
          occupation: occupation.trim() || existingChar.occupation,
          age: age.trim() || existingChar.age,
          height: height.trim() || existingChar.height,
          weight: weight.trim() || existingChar.weight,
          hairColor: hairColor.trim() || existingChar.hairColor,
          eyeColor: eyeColor.trim() || existingChar.eyeColor,
          skinColor: skinColor.trim() || existingChar.skinColor,
          appearance: appearance.trim() || existingChar.appearance,
          description: description.trim() || existingChar.description,
          lore: lore.trim() || existingChar.lore,
          personalityTraits: traitArray,
          aliases: aliasArray,
          updatedAt: now
        }
        await saveCharacter(updatedChar)
      } else {
        // Create new character card
        const newChar: Character = {
          id: `char_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          projectId: project?.metadata?.id || '',
          name: name.trim(),
          role: role.trim() || undefined,
          occupation: occupation.trim() || undefined,
          age: age.trim() || undefined,
          height: height.trim() || undefined,
          weight: weight.trim() || undefined,
          hairColor: hairColor.trim() || undefined,
          eyeColor: eyeColor.trim() || undefined,
          skinColor: skinColor.trim() || undefined,
          appearance: appearance.trim() || undefined,
          description: description.trim() || '',
          lore: lore.trim() || undefined,
          personalityTraits: traitArray,
          aliases: aliasArray,
          tags: ['Otomatik Tespit'],
          customFields: [],
          createdAt: now,
          updatedAt: now
        }
        await saveCharacter(newChar)
      }

      if (onSaved) onSaved()
      onClose()
    } catch (err: any) {
      setError(err.message || 'Karakter kaydedilemedi.')
    } finally {
      setIsSaving(false)
    }
  }

  if (!isOpen) return null

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        existingChar
          ? (tt("auto.012192f2", undefined, { p0: existingChar.name }))
          : (tt("auto.9fafc3e7"))
      }
      maxWidth="620px"
      maxHeight="86vh"
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <Button variant="ghost" onClick={onClose} disabled={isSaving}>
            {t('common.cancel', 'İptal')}
          </Button>
          <Button variant="primary" onClick={handleSave} disabled={isSaving || isLoadingEvidence}>
            {isSaving
              ? (tt("auto.d57e0ef8"))
              : existingChar
                ? (tt("auto.ac5b4392"))
                : (tt("auto.62b311a9"))}
          </Button>
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxHeight: 'calc(86vh - 140px)', overflowY: 'auto', paddingRight: '4px' }}>
        {/* Banner */}
        <div
          style={{
            padding: '12px 14px',
            borderRadius: '8px',
            backgroundColor: existingChar ? 'rgba(59, 130, 246, 0.08)' : 'var(--bg-canvas)',
            border: existingChar ? '1px solid rgba(59, 130, 246, 0.25)' : '1px solid var(--border-subtle)',
            fontSize: '12px',
            color: 'var(--text-main)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}
        >
          {existingChar ? (
            <UserCheck size={18} color="#3b82f6" style={{ flexShrink: 0 }} />
          ) : (
            <Sparkles size={18} color="var(--accent)" style={{ flexShrink: 0 }} />
          )}
          <div>
            <div style={{ fontWeight: 600, color: existingChar ? '#3b82f6' : 'var(--accent)' }}>
              {existingChar
                ? (tt("auto.80890be9", undefined, { p0: existingChar.name }))
                : (tt("auto.c0e4f38e"))}
            </div>
            <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
              {existingChar
                ? (tt("auto.619f6103"))
                : (tt("auto.7e6dd676"))}
            </div>
          </div>
          {isLoadingEvidence && <Loader2 size={15} className="animate-spin" style={{ marginLeft: 'auto', flexShrink: 0 }} />}
        </div>

        {error && (
          <div
            style={{
              padding: '8px 12px',
              borderRadius: '6px',
              backgroundColor: 'var(--status-revision-bg)',
              color: 'var(--status-revision-text)',
              fontSize: '12px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <AlertCircle size={14} />
            <span>{error}</span>
          </div>
        )}

        {evidenceQuote && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: '6px',
              backgroundColor: 'var(--bg-canvas)',
              borderLeft: '3px solid var(--accent)',
              fontSize: '11.5px',
              color: 'var(--text-muted)',
              fontStyle: 'italic',
              lineHeight: '1.45'
            }}
          >
            <div style={{ fontWeight: 600, fontStyle: 'normal', color: 'var(--text-main)', marginBottom: '3px', fontSize: '11px' }}>
              {t('character.evidenceQuoteTitle', 'Metindeki Kaynak Kanıt:')}
            </div>
            &quot;{evidenceQuote}&quot;
          </div>
        )}

        {/* Name, Role, Occupation */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
          <div>
            <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-main)', display: 'block', marginBottom: '4px' }}>
              {t('character.name', 'Karakter Adı')}
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              style={{ width: '100%', padding: '6px 9px', fontSize: '12px', borderRadius: '4px', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)' }}
            />
          </div>

          <div>
            <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-main)', display: 'block', marginBottom: '4px' }}>
              {t('character.role', 'Rol / Konum')}
            </label>
            <input
              type="text"
              placeholder={tt('extractUi.exRole')}
              value={role}
              onChange={(e) => setRole(e.target.value)}
              style={{ width: '100%', padding: '6px 9px', fontSize: '12px', borderRadius: '4px', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)' }}
            />
          </div>

          <div>
            <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-main)', display: 'block', marginBottom: '4px' }}>
              {t('character.occupation', 'Meslek / Unvan')}
            </label>
            <input
              type="text"
              placeholder={tt('extractUi.exJob')}
              value={occupation}
              onChange={(e) => setOccupation(e.target.value)}
              style={{ width: '100%', padding: '6px 9px', fontSize: '12px', borderRadius: '4px', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)' }}
            />
          </div>
        </div>

        {/* Physical Traits Grid */}
        <div style={{ padding: '12px', borderRadius: '6px', backgroundColor: 'var(--bg-canvas)', border: '1px solid var(--border-subtle)' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'none', marginBottom: '8px' }}>
            {tt('extractUi.physical')}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
            <div>
              <label style={{ fontSize: '10.5px', color: 'var(--text-muted)', display: 'block', marginBottom: '3px' }}>{tt('extractUi.age')}</label>
              <input
                type="text"
                placeholder={tt('charUi.exAge')}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                style={{ width: '100%', padding: '5px 8px', fontSize: '11.5px', borderRadius: '4px', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '10.5px', color: 'var(--text-muted)', display: 'block', marginBottom: '3px' }}>{tt('extractUi.height')}</label>
              <input
                type="text"
                placeholder={tt('charUi.exHeight')}
                value={height}
                onChange={(e) => setHeight(e.target.value)}
                style={{ width: '100%', padding: '5px 8px', fontSize: '11.5px', borderRadius: '4px', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '10.5px', color: 'var(--text-muted)', display: 'block', marginBottom: '3px' }}>{tt('extractUi.weight')}</label>
              <input
                type="text"
                placeholder={tt('charUi.exWeight')}
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                style={{ width: '100%', padding: '5px 8px', fontSize: '11.5px', borderRadius: '4px', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '10.5px', color: 'var(--text-muted)', display: 'block', marginBottom: '3px' }}>{tt('extractUi.hair')}</label>
              <input
                type="text"
                placeholder={tt('extractUi.exHairShort')}
                value={hairColor}
                onChange={(e) => setHairColor(e.target.value)}
                style={{ width: '100%', padding: '5px 8px', fontSize: '11.5px', borderRadius: '4px', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '10.5px', color: 'var(--text-muted)', display: 'block', marginBottom: '3px' }}>{tt('extractUi.eyes')}</label>
              <input
                type="text"
                placeholder={tt('charUi.exEyes')}
                value={eyeColor}
                onChange={(e) => setEyeColor(e.target.value)}
                style={{ width: '100%', padding: '5px 8px', fontSize: '11.5px', borderRadius: '4px', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '10.5px', color: 'var(--text-muted)', display: 'block', marginBottom: '3px' }}>{tt('extractUi.skin')}</label>
              <input
                type="text"
                placeholder={tt('charUi.exSkin')}
                value={skinColor}
                onChange={(e) => setSkinColor(e.target.value)}
                style={{ width: '100%', padding: '5px 8px', fontSize: '11.5px', borderRadius: '4px', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)' }}
              />
            </div>
          </div>
        </div>

        {/* Personality Traits & Aliases */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
          <div>
            <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-main)', display: 'block', marginBottom: '4px' }}>
              {tt('extractUi.traitsLabel')}
            </label>
            <input
              type="text"
              placeholder={tt('extractUi.exTraits')}
              value={personalityTraitsText}
              onChange={(e) => setPersonalityTraitsText(e.target.value)}
              style={{ width: '100%', padding: '6px 9px', fontSize: '12px', borderRadius: '4px', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)' }}
            />
          </div>

          <div>
            <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-main)', display: 'block', marginBottom: '4px' }}>
              {t('character.aliases', 'Takma Adlar (Virgülle ayırın)')}
            </label>
            <input
              type="text"
              placeholder={tt('extractUi.exAliases')}
              value={aliases}
              onChange={(e) => setAliases(e.target.value)}
              style={{ width: '100%', padding: '6px 9px', fontSize: '12px', borderRadius: '4px', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)' }}
            />
          </div>
        </div>

        {/* Appearance & Description */}
        <div>
          <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-main)', display: 'block', marginBottom: '4px' }}>
            {t('character.appearance', 'Görünüş & Duyusal Detaylar')}
          </label>
          <input
            type="text"
            placeholder={tt('extractUi.appearanceHint')}
            value={appearance}
            onChange={(e) => setAppearance(e.target.value)}
            style={{ width: '100%', padding: '6px 9px', fontSize: '12px', borderRadius: '4px', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)' }}
          />
        </div>

        <div>
          <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-main)', display: 'block', marginBottom: '4px' }}>
            {t('character.loreLabel', 'Lore & Geçmiş Hikâye')}
          </label>
          <textarea
            rows={2}
            value={lore}
            onChange={(e) => setLore(e.target.value)}
            placeholder={tt('extractUi.loreHint')}
            style={{ width: '100%', padding: '6px 9px', fontSize: '12px', borderRadius: '4px', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)', resize: 'vertical' }}
          />
        </div>

        <div>
          <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-main)', display: 'block', marginBottom: '4px' }}>
            {t('character.description', 'Açıklama / Bilinenler')}
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={tt('extractUi.factsHint')}
            style={{ width: '100%', padding: '6px 9px', fontSize: '12px', borderRadius: '4px', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)', resize: 'vertical' }}
          />
        </div>
      </div>
    </Modal>
  )
}
export default CharacterExtractionModal
