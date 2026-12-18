import React, { useState, useEffect, useRef } from 'react'
import { Editor } from '@tiptap/react'
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  MessageSquareQuote,
  ChevronDown,
  Check
} from 'lucide-react'
import { transformSelectionToDialogue } from './dialogueUtils'
import { useTranslation } from '../../i18n/i18nStore'

export interface EditorContextMenuProps {
  editor: Editor | null
  position: { x: number; y: number } | null
  onClose: () => void
}

const FONT_SIZES = ['10', '11', '12', '14', '16', '18', '20', '24', '28', '32']

export const EditorContextMenu: React.FC<EditorContextMenuProps> = ({
  editor,
  position,
  onClose
}) => {
  const { t } = useTranslation()

  const menuRef = useRef<HTMLDivElement>(null)
  const [isPuntoOpen, setIsPuntoOpen] = useState(false)
  const puntoRef = useRef<HTMLDivElement>(null)

  // Current font size from editor mark attributes
  const currentFontSize = editor?.getAttributes('fontSize')?.size || '16'

  // Close on outside click or Escape and restore editor focus
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
        if (editor && !editor.isDestroyed) {
          setTimeout(() => {
            try {
              editor.commands.focus()
            } catch {
              // ignore
            }
          }, 30)
        }
      }
    }

    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose()
        if (editor && !editor.isDestroyed) {
          setTimeout(() => {
            try {
              editor.commands.focus()
            } catch {
              // ignore
            }
          }, 30)
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('pointerdown', handlePointerDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('pointerdown', handlePointerDown)
    }
  }, [onClose])

  if (!position || !editor) return null

  const isSelectionEmpty = editor.state.selection.empty

  // Calculate clamped coordinates so menu never overflows screen
  const menuWidth = 280
  const menuHeight = isPuntoOpen ? 320 : 80

  const clampedX = Math.max(10, Math.min(position.x, window.innerWidth - menuWidth - 10))
  const clampedY = Math.max(10, Math.min(position.y, window.innerHeight - menuHeight - 10))

  const handleAction = (action: () => void) => {
    action()
    onClose()
  }

  const btnStyle = (isActive: boolean, disabled: boolean = false): React.CSSProperties => ({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '28px',
    height: '28px',
    borderRadius: '4px',
    border: 'none',
    backgroundColor: isActive ? 'var(--bg-surface-active)' : 'transparent',
    color: isActive ? 'var(--accent)' : disabled ? 'var(--text-faint)' : 'var(--text-main)',
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? 0.4 : 1,
    transition: 'all 0.12s ease'
  })

  return (
    <div
      ref={menuRef}
      onMouseDown={(e) => {
        // Critical: prevents editor from losing selection when clicking buttons
        e.preventDefault()
      }}
      style={{
        position: 'fixed',
        left: `${clampedX}px`,
        top: `${clampedY}px`,
        zIndex: 9999,
        backgroundColor: 'var(--bg-surface)',
        border: '1px solid var(--border-subtle)',
        borderRadius: '8px',
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.22), 0 2px 6px rgba(0, 0, 0, 0.1)',
        padding: '6px 8px',
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
        minWidth: '220px',
        userSelect: 'none',
        animation: 'fadeIn 0.12s ease'
      }}
    >
      {/* Formatlama Araçları Çubuğu (Metin seçiliyse görünür) */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
          {/* Bold */}
          <button
            type="button"
            disabled={isSelectionEmpty}
            title={t('editor.bold', 'Kalın (Ctrl+B)')}
            onClick={() => handleAction(() => editor.chain().focus().toggleBold().run())}
            style={btnStyle(editor.isActive('bold'), isSelectionEmpty)}
          >
            <Bold size={14} />
          </button>

          {/* Italic */}
          <button
            type="button"
            disabled={isSelectionEmpty}
            title={t('editor.italic', 'İtalik (Ctrl+I)')}
            onClick={() => handleAction(() => editor.chain().focus().toggleItalic().run())}
            style={btnStyle(editor.isActive('italic'), isSelectionEmpty)}
          >
            <Italic size={14} />
          </button>

          {/* Underline */}
          <button
            type="button"
            disabled={isSelectionEmpty}
            title={t('editor.underline', 'Altı Çizili (Ctrl+U)')}
            onClick={() => handleAction(() => editor.chain().focus().toggleUnderline().run())}
            style={btnStyle(editor.isActive('underline'), isSelectionEmpty)}
          >
            <UnderlineIcon size={14} />
          </button>

          {/* Strikethrough */}
          <button
            type="button"
            disabled={isSelectionEmpty}
            title={t('editor.strike', 'Üstü Çizili (Ctrl+Shift+X)')}
            onClick={() => handleAction(() => editor.chain().focus().toggleStrike().run())}
            style={btnStyle(editor.isActive('strike'), isSelectionEmpty)}
          >
            <Strikethrough size={14} />
          </button>

          <div style={{ width: '1px', height: '18px', backgroundColor: 'var(--border-subtle)', margin: '0 3px' }} />

          {/* Punto Dropdown Trigger */}
          <div ref={puntoRef} style={{ position: 'relative' }}>
            <button
              type="button"
              disabled={isSelectionEmpty}
              title={t('editor.fontSize', 'Yazı Boyutu (Punto)')}
              onClick={() => setIsPuntoOpen((prev) => !prev)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '2px',
                padding: '2px 6px',
                height: '28px',
                borderRadius: '4px',
                border: '1px solid var(--border-subtle)',
                backgroundColor: isPuntoOpen ? 'var(--bg-surface-active)' : 'transparent',
                color: isSelectionEmpty ? 'var(--text-faint)' : 'var(--text-main)',
                fontSize: '11.5px',
                fontWeight: 600,
                cursor: isSelectionEmpty ? 'not-allowed' : 'pointer'
              }}
            >
              <span style={{ fontSize: '12px' }}>Aa</span>
              <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>{currentFontSize}</span>
              <ChevronDown size={11} color="var(--text-muted)" />
            </button>

            {/* Punto Popover Menu */}
            {isPuntoOpen && (
              <div
                style={{
                  position: 'absolute',
                  top: '32px',
                  left: '0',
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '6px',
                  boxShadow: '0 6px 18px rgba(0, 0, 0, 0.18)',
                  padding: '4px',
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '2px',
                  zIndex: 10000,
                  minWidth: '100px'
                }}
              >
                {FONT_SIZES.map((size) => {
                  const isSelected = currentFontSize === size
                  return (
                    <button
                      key={size}
                      type="button"
                      onClick={() => {
                        editor.chain().focus().setFontSize(size).run()
                        setIsPuntoOpen(false)
                        onClose()
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '4px 8px',
                        borderRadius: '4px',
                        border: 'none',
                        backgroundColor: isSelected ? 'var(--bg-surface-active)' : 'transparent',
                        color: isSelected ? 'var(--accent)' : 'var(--text-main)',
                        fontSize: '11.5px',
                        cursor: 'pointer'
                      }}
                    >
                      <span>{size}</span>
                      {isSelected && <Check size={11} color="var(--accent)" />}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <div style={{ width: '1px', height: '18px', backgroundColor: 'var(--border-subtle)', margin: '0 3px' }} />

          {/* Diyalog */}
          <button
            type="button"
            disabled={isSelectionEmpty}
            title={t('editor.dialogueTooltip', 'Seçimi Diyaloğa Dönüştür')}
            onClick={() => handleAction(() => transformSelectionToDialogue(editor))}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              padding: '2px 8px',
              height: '28px',
              borderRadius: '4px',
              border: '1px solid rgba(194, 155, 56, 0.35)',
              backgroundColor: 'rgba(194, 155, 56, 0.08)',
              color: 'var(--accent)',
              fontSize: '11.5px',
              fontWeight: 600,
              cursor: isSelectionEmpty ? 'not-allowed' : 'pointer',
              opacity: isSelectionEmpty ? 0.4 : 1
            }}
          >
            <MessageSquareQuote size={13} />
            <span>{t('editor.dialogue', 'Diyalog')}</span>
          </button>
        </div>
      </div>
    )
  }
