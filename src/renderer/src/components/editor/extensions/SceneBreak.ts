import { Node, mergeAttributes } from '@tiptap/core'

export interface SceneBreakOptions {
  HTMLAttributes: Record<string, any>
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    sceneBreak: {
      insertSceneBreak: () => ReturnType
    }
  }
}

export const SceneBreak = Node.create<SceneBreakOptions>({
  name: 'sceneBreak',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: false,

  addOptions() {
    return {
      HTMLAttributes: {
        class: 'vrigo-scene-break',
        'data-type': 'scene-break'
      }
    }
  },

  parseHTML() {
    return [
      { tag: 'div[data-type="scene-break"]' },
      { tag: 'hr.scene-break' },
      { tag: 'div.vrigo-scene-break' }
    ]
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(this.options.HTMLAttributes, HTMLAttributes),
      ['span', { class: 'scene-break-ornament' }, '✦ ✦ ✦']
    ]
  },

  addCommands() {
    return {
      insertSceneBreak:
        () =>
        ({ chain }) => {
          return chain()
            .insertContent([
              { type: this.name },
              { type: 'paragraph' }
            ])
            .focus()
            .run()
        }
    }
  },

  addKeyboardShortcuts() {
    return {
      'Mod-Shift-Enter': () => this.editor.commands.insertSceneBreak()
    }
  }
})