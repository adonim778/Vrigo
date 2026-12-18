import type { EditorView } from '@tiptap/pm/view'

/**
 * Typographic replacements applied while typing: curly double quotes, an em dash for two hyphens
 * and an ellipsis for three dots. Returns true when it handled the keystroke.
 */
export function applySmartPunctuation(view: EditorView, from: number, to: number, text: string): boolean {
  const { state } = view
  const $from = state.doc.resolve(from)
  if ($from.parent.type.spec.code) return false
  const before = $from.parent.textBetween(Math.max(0, $from.parentOffset - 2), $from.parentOffset, undefined, '\ufffc')
  const prev = before.slice(-1)

  if (text === '"') {
    const opening = !prev || /[\s([{—–\-/]/.test(prev)
    view.dispatch(state.tr.insertText(opening ? '“' : '”', from, to))
    return true
  }
  // A lone "--" at the start of a paragraph is left alone: typing a third hyphen makes a scene break.
  if (text === '-' && prev === '-' && from === to && $from.parentOffset > 1) {
    view.dispatch(state.tr.insertText('—', from - 1, to))
    return true
  }
  if (text === '.' && before === '..' && from === to) {
    view.dispatch(state.tr.insertText('…', from - 2, to))
    return true
  }
  return false
}
