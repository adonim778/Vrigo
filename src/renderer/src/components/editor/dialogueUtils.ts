import { Editor } from '@tiptap/react'
import { Node as ProseMirrorNode } from '@tiptap/pm/model'

import { formatDialogueString } from '../../../../shared/utils/dialogue'
export { formatDialogueString }

/**
 * Transforms the current editor selection into a formatted dialogue block.
 * If the selection is inside a paragraph, it splits the paragraph before and after,
 * placing the dialogue sentence in its own paragraph block.
 * Executes in a single ProseMirror transaction for instant 1-step Undo/Redo.
 */
export function transformSelectionToDialogue(editor: Editor | null): boolean {
  if (!editor) return false

  const { state, view } = editor
  const { selection } = state
  const { from, to, empty } = selection

  if (empty) return false

  const $from = state.doc.resolve(from)
  const $to = state.doc.resolve(to)
  const pType = state.schema.nodes.paragraph

  // Case 1: Selection is inside the same textblock (e.g. paragraph)
  if ($from.parent === $to.parent && $from.parent.isTextblock) {
    const parent = $from.parent
    const parentPos = $from.before() // Position right before the parent node
    const parentEndPos = $from.after() // Position right after the parent node
    const fullText = parent.textContent

    const startInParent = from - $from.start()
    const endInParent = to - $from.start()

    const textBefore = fullText.slice(0, startInParent)
    const selectedText = fullText.slice(startInParent, endInParent)
    const textAfter = fullText.slice(endInParent)

    const dialogueText = formatDialogueString(selectedText)
    const nodesToInsert: ProseMirrorNode[] = []

    const cleanBefore = textBefore.trimEnd()
    if (cleanBefore.length > 0) {
      nodesToInsert.push(pType.create(null, state.schema.text(cleanBefore)))
    }

    nodesToInsert.push(pType.create(null, state.schema.text(dialogueText)))

    const cleanAfter = textAfter.trimStart()
    if (cleanAfter.length > 0) {
      nodesToInsert.push(pType.create(null, state.schema.text(cleanAfter)))
    }

    // Replace the entire parent paragraph with the split blocks in one transaction
    const tr = state.tr.replaceWith(parentPos, parentEndPos, nodesToInsert)
    view.dispatch(tr.scrollIntoView())
    return true
  }

  // Case 2: Selection spans across multiple nodes / blocks
  const selectedText = state.doc.textBetween(from, to, ' ')
  const dialogueText = formatDialogueString(selectedText)
  const dialogueNode = pType.create(null, state.schema.text(dialogueText))

  const tr = state.tr.replaceWith(from, to, dialogueNode)
  view.dispatch(tr.scrollIntoView())
  return true
}
