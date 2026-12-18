import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { Node as ProseMirrorNode } from '@tiptap/pm/model'

export interface SearchHighlightOptions {
  getSearchQuery: () => string
}

export const SearchHighlightPluginKey = new PluginKey('searchHighlight')

interface SearchHighlightState {
  decorations: DecorationSet
  query: string
}

function computeSearchDecorations(doc: ProseMirrorNode, query: string): DecorationSet {
  const trimmed = query ? query.trim() : ''
  if (!trimmed || trimmed.length < 1) {
    return DecorationSet.empty
  }

  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  let regex: RegExp
  try {
    regex = new RegExp(escaped, 'gi')
  } catch {
    return DecorationSet.empty
  }

  const decorations: Decoration[] = []

  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return

    const text = node.text
    regex.lastIndex = 0
    let match: RegExpExecArray | null

    while ((match = regex.exec(text)) !== null) {
      const from = pos + match.index
      const to = from + match[0].length

      if (to > from) {
        decorations.push(
          Decoration.inline(from, to, {
            class: 'search-match-highlight',
            style:
              'background-color: #fef08a !important; color: #1e293b !important; border-radius: 2px; padding: 1px 2px; font-weight: 600; box-shadow: 0 0 0 1px rgba(234, 179, 8, 0.4);'
          })
        )
      }

      if (regex.lastIndex === match.index) {
        regex.lastIndex++
      }
    }
  })

  return DecorationSet.create(doc, decorations)
}

export const SearchHighlightExtension = Extension.create<SearchHighlightOptions>({
  name: 'searchHighlight',

  addOptions() {
    return {
      getSearchQuery: () => ''
    }
  },

  addProseMirrorPlugins() {
    const extension = this

    return [
      new Plugin<SearchHighlightState>({
        key: SearchHighlightPluginKey,
        state: {
          init(_, { doc }) {
            const query = extension.options.getSearchQuery()
            return {
              decorations: computeSearchDecorations(doc, query),
              query
            }
          },
          apply(tr, oldState, _, newState) {
            const currentQuery = extension.options.getSearchQuery()
            const queryChanged = oldState.query !== currentQuery
            const meta = tr.getMeta(SearchHighlightPluginKey)

            // Fast path: no search query active, avoid recomputing on every keystroke
            if (!currentQuery && !oldState.query && !meta) {
              return oldState
            }

            if (queryChanged || meta) {
              return {
                decorations: computeSearchDecorations(newState.doc, currentQuery),
                query: currentQuery
              }
            }

            if (tr.docChanged) {
              if (!currentQuery) {
                return { decorations: DecorationSet.empty, query: '' }
              }
              // Map existing decoration positions across typing steps rather than re-scanning entire document
              return {
                decorations: oldState.decorations.map(tr.mapping, newState.doc),
                query: currentQuery
              }
            }

            return oldState
          }
        },
        props: {
          decorations(state) {
            return this.getState(state)?.decorations ?? DecorationSet.empty
          }
        }
      })
    ]
  }
})
