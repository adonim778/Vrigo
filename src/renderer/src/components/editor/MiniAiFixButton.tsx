import React, { useState } from 'react'
import { Editor } from '@tiptap/react'
import { Loader2 } from 'lucide-react'
import { useTranslation } from '../../i18n/i18nStore'

interface MiniAiFixButtonProps {
  editor: Editor | null
}

export const MiniAiFixButton: React.FC<MiniAiFixButtonProps> = ({ editor }) => {
  const { t } = useTranslation()
  const [isFixing, setIsFixing] = useState(false)

  if (!editor) return null

  const handleQuickFix = async () => {
    if (isFixing || editor.isDestroyed) return

    const { state } = editor
    const { selection } = state
    const { from, to, empty } = selection

    let targetText = ''
    let targetRange = { from, to }

    if (!empty) {
      targetText = state.doc.textBetween(from, to)
    } else {
      // If no text selected, select the current paragraph / block
      const $head = selection.$head
      const parent = $head.parent
      if (parent && parent.isTextblock && parent.textContent.trim().length > 0) {
        const startPos = $head.start()
        const endPos = $head.end()
        targetText = parent.textContent
        targetRange = { from: startPos, to: endPos }
      }
    }

    if (!targetText || targetText.trim().length === 0) {
      return
    }

    setIsFixing(true)
    try {
      const api = window.vrigoApi
      if (!api?.quickFix) {
        throw new Error('AI Quick Fix service unavailable.')
      }

      const res = await api.quickFix(targetText)
      if (res.success && res.data) {
        const corrected = res.data

        // Apply replacement in a single transaction for single-step Undo (Ctrl+Z)
        editor
          .chain()
          .focus()
          .insertContentAt(targetRange, corrected)
          .setTextSelection({
            from: targetRange.from,
            to: targetRange.from + corrected.length
          })
          .run()
      }
    } catch (err) {
      console.debug('Quick fix error:', err)
    } finally {
      setIsFixing(false)
    }
  }

  // Keyboard shortcut listener: Ctrl+Shift+D / Cmd+Shift+D
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'D' || e.key === 'd')) {
        e.preventDefault()
        handleQuickFix()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [editor, isFixing])

  return (
    <button
      type="button"
      title={t('editor.quickFixTooltip')}
      onClick={handleQuickFix}
      disabled={isFixing}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
        padding: '2px 8px',
        height: '28px',
        borderRadius: '4px',
        color: isFixing ? 'var(--accent)' : 'var(--text-muted)',
        backgroundColor: isFixing ? 'var(--bg-surface-active)' : 'transparent',
        border: '1px solid var(--border-subtle)',
        cursor: isFixing ? 'wait' : 'pointer',
        fontSize: '11.5px',
        fontWeight: 500,
        transition: 'all 0.15s ease'
      }}
      onMouseEnter={(e) => {
        if (!isFixing) {
          e.currentTarget.style.color = 'var(--accent)'
          e.currentTarget.style.borderColor = 'var(--accent)'
        }
      }}
      onMouseLeave={(e) => {
        if (!isFixing) {
          e.currentTarget.style.color = 'var(--text-muted)'
          e.currentTarget.style.borderColor = 'var(--border-subtle)'
        }
      }}
    >
      {isFixing ? (
        <Loader2 size={12} className="animate-spin" color="var(--accent)" />
      ) : (
        <span style={{ color: 'var(--accent)', fontSize: '11px' }}>✦</span>
      )}
      <span className="mini-ai-label">{isFixing ? t('editor.quickFixRunning') : t('editor.quickFixCompact')}</span>
    </button>
  )
}
