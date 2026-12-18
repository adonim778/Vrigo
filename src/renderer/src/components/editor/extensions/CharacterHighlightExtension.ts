import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { Character } from '../../../types'

export interface CharacterHighlightOptions {
  getCharacters: () => Character[]
  isEnabled: () => boolean
  onCharacterClick?: (character: Character, event: MouseEvent) => void
  onCharacterHover?: (character: Character | null, event?: MouseEvent) => void
}

export const CharacterHighlightPluginKey = new PluginKey('characterHighlight')

interface CharacterHighlightState {
  decorations: DecorationSet
}

function computeCharacterDecorations(
  doc: ProseMirrorNode,
  characters: Character[],
  isEnabled: boolean
): DecorationSet {
  if (!isEnabled || !characters || characters.length === 0) {
    return DecorationSet.empty
  }

  // Build search list: Name and non-empty aliases (length >= 2)
  const targetItems: Array<{ character: Character; term: string }> = []
  for (const char of characters) {
    if (char.name && char.name.trim().length >= 2) {
      targetItems.push({ character: char, term: char.name.trim() })
    }
    if (Array.isArray(char.aliases)) {
      for (const alias of char.aliases) {
        if (alias && alias.trim().length >= 2) {
          targetItems.push({ character: char, term: alias.trim() })
        }
      }
    }
  }

  if (targetItems.length === 0) {
    return DecorationSet.empty
  }

  // Sort longer terms first
  targetItems.sort((a, b) => b.term.length - a.term.length)

  // Precompile regexes once per run rather than per text node!
  const compiledPatterns = targetItems.map((item) => {
    const escaped = item.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return {
      item,
      regex: new RegExp(
        `(^|[^a-zA-Z0-9çğıöşüÇĞİÖŞÜ])${escaped}(?=[^a-zA-Z0-9çğıöşüÇĞİÖŞÜ]|$)`,
        'gi'
      )
    }
  })

  const decorations: Decoration[] = []

  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return

    const text = node.text
    for (const { item, regex } of compiledPatterns) {
      regex.lastIndex = 0 // Reset stateful RegExp
      let match: RegExpExecArray | null
      while ((match = regex.exec(text)) !== null) {
        const prefixLen = match[1].length
        const startOffset = match.index + prefixLen
        const endOffset = startOffset + item.term.length

        const from = pos + startOffset
        const to = pos + endOffset

        decorations.push(
          Decoration.inline(from, to, {
            class: 'character-entity-highlight',
            'data-char-id': item.character.id,
            'data-char-name': item.character.name,
            title: `Karakter: ${item.character.name}${item.character.role ? ` (${item.character.role})` : ''}`
          })
        )
      }
    }
  })

  return DecorationSet.create(doc, decorations)
}

export const CharacterHighlightExtension = Extension.create<CharacterHighlightOptions>({
  name: 'characterHighlight',

  addOptions() {
    return {
      getCharacters: () => [],
      isEnabled: () => true,
      onCharacterClick: undefined,
      onCharacterHover: undefined
    }
  },

  addProseMirrorPlugins() {
    let highlightDebounce: NodeJS.Timeout | null = null

    return [
      new Plugin<CharacterHighlightState>({
        key: CharacterHighlightPluginKey,
        state: {
          init: (_, state) => {
            return {
              decorations: computeCharacterDecorations(
                state.doc,
                this.options.getCharacters(),
                this.options.isEnabled()
              )
            }
          },
          apply: (tr, oldPluginState) => {
            // Check if transaction contains updated decorations from background scan
            const meta = tr.getMeta(CharacterHighlightPluginKey)
            if (meta?.decorations) {
              return {
                decorations: meta.decorations
              }
            }

            if (!tr.docChanged) {
              return oldPluginState
            }
            // Map existing decorations on document change
            return {
              decorations: oldPluginState.decorations.map(tr.mapping, tr.doc)
            }
          }
        },
        props: {
          decorations: (state) => {
            if (!this.options.isEnabled()) {
              return DecorationSet.empty
            }
            const pluginState = CharacterHighlightPluginKey.getState(state)
            return pluginState ? pluginState.decorations : DecorationSet.empty
          },
          handleClick: (_view, _pos, event) => {
            const target = event.target as HTMLElement
            const decorEl = target.closest?.('.character-entity-highlight') as HTMLElement | null
            if (decorEl) {
              const charId = decorEl.getAttribute('data-char-id')
              if (charId && this.options.onCharacterClick) {
                const char = this.options.getCharacters().find((c) => c.id === charId)
                if (char) {
                  this.options.onCharacterClick(char, event)
                  return true
                }
              }
            }
            return false
          },
          handleDOMEvents: {
            mouseover: (_view, event) => {
              const target = event.target as HTMLElement
              const decorEl = target.closest?.('.character-entity-highlight') as HTMLElement | null
              if (decorEl && this.options.onCharacterHover) {
                const charId = decorEl.getAttribute('data-char-id')
                if (charId) {
                  const char = this.options.getCharacters().find((c) => c.id === charId)
                  if (char) {
                    this.options.onCharacterHover(char, event as MouseEvent)
                  }
                }
              }
              return false
            },
            mouseout: (_view, event) => {
              const target = event.target as HTMLElement
              const decorEl = target.closest?.('.character-entity-highlight')
              if (decorEl && this.options.onCharacterHover) {
                const related = (event as MouseEvent).relatedTarget as HTMLElement | null
                if (related && (related.closest('.character-hover-card') || related.closest('.character-entity-highlight'))) {
                  return false
                }
                this.options.onCharacterHover(null, event as MouseEvent)
              }
              return false
            }
          }
        },
        view: (editorView) => {
          return {
            update: (view, prevState) => {
              if (!this.options.isEnabled()) return

              if (prevState && prevState.doc.eq(view.state.doc)) {
                return
              }

              if (highlightDebounce) {
                clearTimeout(highlightDebounce)
              }

              highlightDebounce = setTimeout(() => {
                if (editorView.isDestroyed) return

                const newDecorations = computeCharacterDecorations(
                  editorView.state.doc,
                  this.options.getCharacters(),
                  this.options.isEnabled()
                )

                const tr = editorView.state.tr.setMeta(CharacterHighlightPluginKey, {
                  decorations: newDecorations
                })
                editorView.dispatch(tr)
              }, 600)
            },
            destroy: () => {
              if (highlightDebounce) {
                clearTimeout(highlightDebounce)
                highlightDebounce = null
              }
            }
          }
        }
      })
    ]
  }
})
