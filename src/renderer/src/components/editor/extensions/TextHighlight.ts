import { Mark, mergeAttributes } from '@tiptap/core'

export interface TextHighlightOptions {
  HTMLAttributes: Record<string, any>
  color?: string
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    textHighlight: {
      setHighlight: (attributes?: { color?: string }) => ReturnType
      toggleHighlight: (attributes?: { color?: string }) => ReturnType
      unsetHighlight: () => ReturnType
    }
  }
}

export const TextHighlight = Mark.create<TextHighlightOptions>({
  name: 'textHighlight',

  addOptions() {
    return {
      HTMLAttributes: {},
      color: '#fef08a'
    }
  },

  addAttributes() {
    return {
      color: {
        default: this.options.color,
        parseHTML: (element) => element.getAttribute('data-color') || element.style.backgroundColor,
        renderHTML: (attributes) => {
          if (!attributes.color) {
            return {}
          }
          return {
            'data-color': attributes.color,
            style: `background-color: ${attributes.color}; color: #1e293b; padding: 1px 3px; border-radius: 2px;`
          }
        }
      }
    }
  },

  parseHTML() {
    return [
      {
        tag: 'mark'
      },
      {
        tag: 'span[data-type="highlight"]'
      }
    ]
  },

  renderHTML({ HTMLAttributes }) {
    return ['mark', mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0]
  },

  addCommands() {
    return {
      setHighlight:
        (attributes) =>
        ({ commands }) => {
          return commands.setMark(this.name, attributes)
        },
      toggleHighlight:
        (attributes) =>
        ({ commands }) => {
          return commands.toggleMark(this.name, attributes)
        },
      unsetHighlight:
        () =>
        ({ commands }) => {
          return commands.unsetMark(this.name)
        }
    }
  }
})
