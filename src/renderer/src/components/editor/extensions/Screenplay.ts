import { Extension } from '@tiptap/core'

export type ScreenplayElement =
  | 'scene_heading'
  | 'action'
  | 'character'
  | 'parenthetical'
  | 'dialogue'
  | 'transition'

/** Order used by Tab / Shift-Tab. */
export const SCREENPLAY_ORDER: ScreenplayElement[] = [
  'scene_heading',
  'action',
  'character',
  'parenthetical',
  'dialogue',
  'transition'
]

/** What Enter creates after each element, following standard screenplay flow. */
const NEXT_AFTER_ENTER: Record<ScreenplayElement, ScreenplayElement> = {
  scene_heading: 'action',
  action: 'action',
  character: 'dialogue',
  parenthetical: 'dialogue',
  dialogue: 'action',
  transition: 'scene_heading'
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    screenplay: {
      setScreenplayElement: (element: ScreenplayElement) => ReturnType
    }
  }
}

interface ScreenplayOptions {
  /** Read at key time so the extension follows the project type without rebuilding the editor. */
  isEnabled: () => boolean
}

const isElement = (v: unknown): v is ScreenplayElement => SCREENPLAY_ORDER.includes(v as ScreenplayElement)

/**
 * Adds a `sp` attribute to paragraphs and the keyboard flow screenwriters expect:
 * Enter picks the next element, Tab cycles it, Ctrl+1..6 jumps straight to one.
 * The attribute is stored in the document JSON, so novels are never affected.
 */
export const Screenplay = Extension.create<ScreenplayOptions>({
  name: 'screenplay',

  addOptions() {
    return { isEnabled: () => false }
  },

  addGlobalAttributes() {
    return [
      {
        types: ['paragraph'],
        attributes: {
          sp: {
            default: null,
            parseHTML: (el) => {
              const v = el.getAttribute('data-sp')
              return isElement(v) ? v : null
            },
            renderHTML: (attrs) => (attrs.sp ? { 'data-sp': attrs.sp } : {})
          }
        }
      }
    ]
  },

  addCommands() {
    return {
      setScreenplayElement:
        (element) =>
        ({ commands }) =>
          commands.updateAttributes('paragraph', { sp: element })
    }
  },

  addKeyboardShortcuts() {
    const current = (): ScreenplayElement => {
      const sp = this.editor.getAttributes('paragraph').sp
      return isElement(sp) ? sp : 'action'
    }
    const cycle = (dir: 1 | -1) => () => {
      if (!this.options.isEnabled()) return false
      const i = SCREENPLAY_ORDER.indexOf(current())
      const next = SCREENPLAY_ORDER[(i + dir + SCREENPLAY_ORDER.length) % SCREENPLAY_ORDER.length]
      return this.editor.commands.setScreenplayElement(next)
    }
    const direct = (el: ScreenplayElement) => () =>
      this.options.isEnabled() ? this.editor.commands.setScreenplayElement(el) : false

    return {
      Tab: cycle(1),
      'Shift-Tab': cycle(-1),
      'Mod-1': direct('scene_heading'),
      'Mod-2': direct('action'),
      'Mod-3': direct('character'),
      'Mod-4': direct('parenthetical'),
      'Mod-5': direct('dialogue'),
      'Mod-6': direct('transition'),
      Enter: () => {
        if (!this.options.isEnabled()) return false
        const { selection } = this.editor.state
        if (!selection.empty) return false
        const next = NEXT_AFTER_ENTER[current()]
        return this.editor.chain().splitBlock().updateAttributes('paragraph', { sp: next }).run()
      }
    }
  }
})
