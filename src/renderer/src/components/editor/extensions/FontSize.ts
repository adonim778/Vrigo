import { Mark, mergeAttributes } from '@tiptap/core'

export interface FontSizeOptions {
  types: string[]
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    fontSize: {
      setFontSize: (size: string | number) => ReturnType
      unsetFontSize: () => ReturnType
    }
  }
}

export const FontSize = Mark.create<FontSizeOptions>({
  name: 'fontSize',

  addOptions() {
    return {
      types: ['textStyle']
    }
  },

  addAttributes() {
    return {
      size: {
        default: null,
        parseHTML: (element) => {
          const fontSize = element.style.fontSize || element.getAttribute('data-size')
          return fontSize ? fontSize.replace('px', '').trim() : null
        },
        renderHTML: (attributes) => {
          if (!attributes.size) {
            return {}
          }
          return {
            style: `font-size: ${attributes.size}px`,
            'data-size': attributes.size
          }
        }
      }
    }
  },

  parseHTML() {
    return [
      {
        tag: 'span[style*="font-size"]',
        getAttrs: (element) => {
          const htmlEl = element as HTMLElement
          const fontSize = htmlEl.style.fontSize
          return fontSize ? { size: fontSize.replace('px', '').trim() } : false
        }
      },
      {
        tag: 'span[data-size]',
        getAttrs: (element) => {
          const htmlEl = element as HTMLElement
          const size = htmlEl.getAttribute('data-size')
          return size ? { size: size.replace('px', '').trim() } : false
        }
      }
    ]
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes), 0]
  },

  addCommands() {
    return {
      setFontSize:
        (size: string | number) =>
        ({ chain }) => {
          const cleanSize = String(size).replace('px', '').trim()
          return chain().setMark(this.name, { size: cleanSize }).run()
        },
      unsetFontSize:
        () =>
        ({ chain }) => {
          return chain().unsetMark(this.name).run()
        }
    }
  }
})
