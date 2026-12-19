import React, { useState } from 'react'
import { useSettingsStore } from '../../../store/settingsStore'
import { useTranslation, tt } from '../../../i18n/i18nStore'
import { WritingMacro } from '../../../types'
import { Keyboard, Plus, Trash2, HelpCircle, RotateCcw } from 'lucide-react'
import { Button } from '../../common/Button'

const DEFAULT_MACROS: WritingMacro[] = [
  {
    id: 'macro_dialogue_quote',
    name: 'Konuşma (Tırnak)',
    shortcut: 'Ctrl+"',
    template: '“|”',
    description: 'Tırnak içi diyalog ekler ve imleci ortaya yerleştirir'
  },
  {
    id: 'macro_dialogue_dash',
    name: 'Konuşma (Uzun Çizgi)',
    shortcut: 'Ctrl+-',
    template: '— “|”',
    description: 'Uzun çizgi ve tırnaklı diyalog şablonu'
  },
  {
    id: 'macro_brackets',
    name: 'Köşeli Parantez',
    shortcut: 'Alt+[',
    template: '[|]',
    description: 'Yazar notu köşeli parantezi'
  }
]

const BUILT_IN: Record<string, string> = { macro_dialogue_quote: 'quote', macro_dialogue_dash: 'dash', macro_brackets: 'bracket' }
const macroText = (m: WritingMacro, part: 'Name' | 'Desc'): string | undefined =>
  BUILT_IN[m.id] ? tt(`macroUi.${BUILT_IN[m.id]}${part}`) : part === 'Name' ? m.name : m.description

const RESERVED_SHORTCUTS = new Set([
  'ctrl+z', 'ctrl+shift+z', 'ctrl+y', 'ctrl+s', 'ctrl+c', 'ctrl+v', 'ctrl+x',
  'ctrl+a', 'ctrl+f', 'ctrl+shift+f', 'f11', 'ctrl+j', 'ctrl+\\', 'ctrl+shift+d'
])

export const ShortcutsSettingsTab: React.FC = () => {
  const { t } = useTranslation()
  const settings = useSettingsStore((s) => s.settings)
  const updateWritingMacros = useSettingsStore((s) => s.updateWritingMacros)

  const macros: WritingMacro[] = settings?.writingMacros || []

  const [newMacroName, setNewMacroName] = useState('')
  const [newMacroShortcut, setNewMacroShortcut] = useState('')
  const [newMacroTemplate, setNewMacroTemplate] = useState('“|”')
  const [isAdding, setIsAdding] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const handleAddMacro = async () => {
    if (!newMacroName.trim() || !newMacroShortcut.trim() || !newMacroTemplate.trim()) {
      setErrorMsg(t('settings.macroFieldsRequired', 'Lütfen tüm alanları doldurun.'))
      return
    }

    if (!newMacroTemplate.includes('|')) {
      setErrorMsg(t('settings.macroPipeRequired', "Şablonda imleç konumu için en az bir '|' karakteri bulunmalıdır (örn: “|”)."))
      return
    }

    const normalizedShortcut = newMacroShortcut.trim().toLowerCase()

    // Reserved system shortcuts check
    if (RESERVED_SHORTCUTS.has(normalizedShortcut)) {
      setErrorMsg(t('settings.macroReservedConflict', { shortcut: newMacroShortcut }))
      return
    }

    // Existing macro conflict check
    const conflict = macros.find(
      (m) => m.shortcut.trim().toLowerCase() === normalizedShortcut
    )
    if (conflict) {
      setErrorMsg(t('settings.macroShortcutConflict', `"${conflict.name}" zaten bu kısayolu (${newMacroShortcut}) kullanıyor.`))
      return
    }

    const newMacro: WritingMacro = {
      id: `macro_${Date.now()}`,
      name: newMacroName.trim(),
      shortcut: newMacroShortcut.trim(),
      template: newMacroTemplate.trim(),
      description: tt('macroUi.custom')
    }

    const updated = [...macros, newMacro]
    await updateWritingMacros(updated)

    setNewMacroName('')
    setNewMacroShortcut('')
    setNewMacroTemplate('“|”')
    setIsAdding(false)
    setErrorMsg(null)
  }

  const handleResetDefaults = async () => {
    await updateWritingMacros(DEFAULT_MACROS)
    setErrorMsg(null)
  }

  const handleShortcutKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return

    e.preventDefault()
    const parts: string[] = []
    if (e.ctrlKey) parts.push('Ctrl')
    if (e.altKey) parts.push('Alt')
    if (e.shiftKey) parts.push('Shift')

    let keyName = e.key
    if (keyName === '"' || keyName === "'") keyName = '"'
    else if (keyName.length === 1) keyName = keyName.toUpperCase()
    parts.push(keyName)

    setNewMacroShortcut(parts.join('+'))
  }

  const handleDeleteMacro = async (id: string) => {
    const updated = macros.filter((m) => m.id !== id)
    await updateWritingMacros(updated)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* 1. General Info Box */}
      <div
        style={{
          padding: '12px 14px',
          borderRadius: '8px',
          backgroundColor: 'var(--bg-canvas)',
          border: '1px solid var(--border-subtle)',
          fontSize: '12.5px',
          color: 'var(--text-muted)',
          lineHeight: '1.5',
          display: 'flex',
          alignItems: 'flex-start',
          gap: '8px'
        }}
      >
        <HelpCircle size={16} color="var(--accent)" style={{ flexShrink: 0, marginTop: '2px' }} />
        <div>
          <strong>{t('settings.macrosInfoTitle', 'Yazma Şablonları & İmleç Konumu')}</strong>
          <p style={{ margin: '4px 0 0 0' }}>
            {t(
              'settings.macrosInfoDesc',
              "Şablondaki '|' karakteri metin eklendiğinde imlecin nereye yerleşeceğini belirler. Seçili metin varsa şablon bu metni araya alır (örneğin “|” seçili metni tırnak içine alır)."
            )}
          </p>
        </div>
      </div>

      {/* 2. Standard Global Shortcuts Overview */}
      <div>
        <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)', marginBottom: '8px' }}>
          {t('settings.standardShortcuts', 'Temel Sistem Kısayolları')}
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '8px',
            padding: '10px 12px',
            backgroundColor: 'var(--bg-canvas)',
            borderRadius: '6px',
            border: '1px solid var(--border-subtle)',
            fontSize: '12px'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'var(--text-muted)' }}>{t('ai.panelTitle', 'AI Paneli')}</span>
            <kbd style={{ padding: '2px 6px', background: 'var(--bg-surface)', borderRadius: '4px', border: '1px solid var(--border-subtle)', fontWeight: 600 }}>Ctrl+J</kbd>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'var(--text-muted)' }}>{t('editor.enterFocusMode', 'Odak Modu')}</span>
            <kbd style={{ padding: '2px 6px', background: 'var(--bg-surface)', borderRadius: '4px', border: '1px solid var(--border-subtle)', fontWeight: 600 }}>F11</kbd>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'var(--text-muted)' }}>{t('nav.manuscript', 'Taslak Ağacı')}</span>
            <kbd style={{ padding: '2px 6px', background: 'var(--bg-surface)', borderRadius: '4px', border: '1px solid var(--border-subtle)', fontWeight: 600 }}>Ctrl+\</kbd>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'var(--text-muted)' }}>{t('common.search', 'Evrensel Arama')}</span>
            <kbd style={{ padding: '2px 6px', background: 'var(--bg-surface)', borderRadius: '4px', border: '1px solid var(--border-subtle)', fontWeight: 600 }}>Ctrl+Shift+F</kbd>
          </div>
        </div>
      </div>

      {/* 3. Writing Macros List */}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Keyboard size={15} color="var(--accent)" />
            <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>
              {t('settings.writingMacros', 'Yazma Şablonları & Diyalog Kısayolları')}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Button variant="ghost" onClick={handleResetDefaults} style={{ fontSize: '11.5px', padding: '4px 8px' }}>
              <RotateCcw size={13} style={{ marginRight: '4px' }} />
              <span>{t('settings.resetMacros', 'Varsayılanlara Sıfırla')}</span>
            </Button>

            {!isAdding && (
              <Button variant="ghost" onClick={() => setIsAdding(true)} style={{ fontSize: '11.5px', padding: '4px 8px' }}>
                <Plus size={13} style={{ marginRight: '4px' }} />
                <span>{t('settings.addMacro', 'Yeni Şablon Ekle')}</span>
              </Button>
            )}
          </div>
        </div>

        {/* Add Form */}
        {isAdding && (
          <div
            style={{
              padding: '12px 14px',
              borderRadius: '8px',
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--accent)',
              marginBottom: '12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px'
            }}
          >
            <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-main)' }}>
              {t('settings.createNewMacro', 'Yeni Yazma Şablonu Tanımla')}
            </div>

            {errorMsg && (
              <div style={{ fontSize: '11.5px', color: 'var(--status-revision-text)', padding: '4px 8px', borderRadius: '4px', backgroundColor: 'var(--status-revision-bg)' }}>
                {errorMsg}
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1fr', gap: '8px' }}>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '3px' }}>
                  {t('settings.macroName', 'Şablon Adı')}
                </label>
                <input
                  type="text"
                  placeholder={tt('macroUi.exName')}
                  value={newMacroName}
                  onChange={(e) => setNewMacroName(e.target.value)}
                  style={{ width: '100%', padding: '5px 8px', fontSize: '12px', borderRadius: '4px', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-canvas)', color: 'var(--text-main)' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '3px' }}>
                  {t('settings.macroShortcut', 'Kısayol')}
                </label>
                <input
                  type="text"
                  placeholder={tt('macroUi.exShortcut')}
                  value={newMacroShortcut}
                  onChange={(e) => setNewMacroShortcut(e.target.value)}
                  onKeyDown={handleShortcutKeyDown}
                  style={{ width: '100%', padding: '5px 8px', fontSize: '12px', borderRadius: '4px', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-canvas)', color: 'var(--text-main)' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '3px' }}>
                  {t('settings.macroTemplate', "Şablon (| = imleç)")}
                </label>
                <input
                  type="text"
                  placeholder={tt('macroUi.exTemplate')}
                  value={newMacroTemplate}
                  onChange={(e) => setNewMacroTemplate(e.target.value)}
                  style={{ width: '100%', padding: '5px 8px', fontSize: '12px', borderRadius: '4px', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-canvas)', color: 'var(--text-main)' }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
              <Button variant="ghost" onClick={() => { setIsAdding(false); setErrorMsg(null) }} style={{ fontSize: '11.5px', padding: '4px 10px' }}>
                {t('common.cancel', 'İptal')}
              </Button>
              <Button variant="primary" onClick={handleAddMacro} style={{ fontSize: '11.5px', padding: '4px 12px' }}>
                {t('common.save', 'Kaydet')}
              </Button>
            </div>
          </div>
        )}

        {/* Existing Macros Table */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {macros.map((macro) => (
            <div
              key={macro.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 12px',
                borderRadius: '6px',
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <kbd style={{ padding: '3px 8px', borderRadius: '4px', backgroundColor: 'var(--bg-canvas)', border: '1px solid var(--border-strong)', fontSize: '11.5px', fontWeight: 600, color: 'var(--text-main)' }}>
                  {macro.shortcut}
                </kbd>
                <div>
                  <div style={{ fontSize: '12.5px', fontWeight: 500, color: 'var(--text-main)' }}>
                    {macroText(macro, 'Name')}
                  </div>
                  {macro.description && (
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      {macroText(macro, 'Desc')}
                    </div>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <code style={{ fontSize: '12px', padding: '2px 6px', borderRadius: '3px', backgroundColor: 'var(--bg-canvas)', color: 'var(--accent)' }}>
                  {macro.template}
                </code>
                <button
                  type="button"
                  title={t('common.delete', 'Sil')}
                  onClick={() => handleDeleteMacro(macro.id)}
                  style={{ background: 'none', border: 'none', color: 'var(--text-faint)', cursor: 'pointer', padding: '4px' }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = '#ef4444')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-faint)')}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
