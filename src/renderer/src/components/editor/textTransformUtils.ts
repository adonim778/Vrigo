import type { Editor } from '@tiptap/react'
import { tt } from '../../i18n/i18nStore'

export type CaseMode = 'upper' | 'lower' | 'title' | 'sentence'

const trUpper = (s: string) => s.toLocaleUpperCase('tr-TR')
const trLower = (s: string) => s.toLocaleLowerCase('tr-TR')

function convert(text: string, mode: CaseMode): string {
  if (mode === 'upper') return trUpper(text)
  if (mode === 'lower') return trLower(text)
  if (mode === 'title') {
    return trLower(text).replace(/(^|[\s\-"'“‘(«—–])(\p{L})/gu, (_m, pre, ch) => pre + trUpper(ch))
  }
  // sentence case
  return trLower(text).replace(/(^|[.!?…]\s+|\n)(\p{L})/gu, (_m, pre, ch) => pre + trUpper(ch))
}

/** Changes the letter case of the current selection, keeping bold/italic etc. intact. */
export function transformSelectionCase(editor: Editor, mode: CaseMode): boolean {
  const { from, to, empty } = editor.state.selection
  if (empty) return false
  const tr = editor.state.tr
  editor.state.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isText || !node.text) return
    const start = Math.max(from, pos)
    const end = Math.min(to, pos + node.text.length)
    const slice = node.text.slice(start - pos, end - pos)
    const next = convert(slice, mode)
    if (next !== slice) tr.replaceWith(start, end, editor.schema.text(next, node.marks))
  })
  if (!tr.docChanged) return false
  editor.view.dispatch(tr)
  editor.commands.focus()
  return true
}

/** Inserts text at the caret (or replaces the selection). */
export function insertSymbol(editor: Editor, text: string) {
  editor.chain().focus().insertContent(text).run()
}

export function formatNow(_language?: string): string {
  return new Date().toLocaleString(tt("auto.27b977bb"), {
    day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit'
  })
}
