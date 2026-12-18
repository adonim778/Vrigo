import { Editor } from '@tiptap/react'
import { WritingMacro } from '../types'

/**
 * Executes a writing macro on the provided Tiptap editor instance.
 * Supports the '|' cursor placeholder:
 * - If text is selected, wraps the selection: prefix + selection + suffix.
 * - If no selection, inserts prefix + suffix and positions the cursor exactly at '|'.
 * Guaranteed to execute within a single transaction for single-step Undo (Ctrl+Z).
 */
export function executeWritingMacro(editor: Editor, macro: WritingMacro): boolean {
  if (!editor || editor.isDestroyed) return false

  const template = macro.template || '“|”'
  const parts = template.split('|')
  const prefix = parts[0] ?? ''
  const suffix = parts.length > 1 ? parts.slice(1).join('') : ''

  const { state } = editor
  const { selection } = state
  const { from, to, empty } = selection

  if (!empty) {
    // Wrap existing selection
    const selectedText = state.doc.textBetween(from, to)
    const replacement = `${prefix}${selectedText}${suffix}`

    editor
      .chain()
      .focus()
      .insertContentAt({ from, to }, replacement)
      .setTextSelection({
        from: from + prefix.length,
        to: from + prefix.length + selectedText.length
      })
      .run()
    return true
  } else {
    // Insert template and position cursor inside
    const insertion = `${prefix}${suffix}`
    const targetCursorPos = from + prefix.length

    editor
      .chain()
      .focus()
      .insertContentAt(from, insertion)
      .setTextSelection(targetCursorPos)
      .run()
    return true
  }
}

/**
 * Checks if a keyboard event matches a macro shortcut string (e.g. 'Ctrl+"', 'Alt+Q', 'Ctrl+Shift+D').
 */
export function matchShortcut(e: KeyboardEvent, shortcutStr: string): boolean {
  if (!shortcutStr) return false

  const parts = shortcutStr.split('+').map((p) => p.trim().toLowerCase())
  const hasCtrl = parts.includes('ctrl')
  const hasMeta = parts.includes('cmd') || parts.includes('meta')
  const hasAlt = parts.includes('alt')
  const hasShift = parts.includes('shift')

  const keyPart = parts.filter((p) => !['ctrl', 'cmd', 'meta', 'alt', 'shift'].includes(p))[0]
  if (!keyPart) return false

  const ctrlOrMetaRequired = hasCtrl || hasMeta
  const ctrlOrMetaPressed = e.ctrlKey || e.metaKey

  if (ctrlOrMetaRequired && !ctrlOrMetaPressed) return false
  if (!ctrlOrMetaRequired && ctrlOrMetaPressed) return false

  if (hasAlt !== e.altKey) return false
  if (hasShift !== e.shiftKey) return false

  // Normalize key match
  const pressedKey = e.key.toLowerCase()
  if (keyPart === '"' || keyPart === 'quote') {
    return pressedKey === '"' || pressedKey === '“' || pressedKey === '”' || pressedKey === "'"
  }
  if (keyPart === '-' || keyPart === 'dash') {
    return pressedKey === '-' || pressedKey === '–' || pressedKey === '—'
  }

  return pressedKey === keyPart
}
