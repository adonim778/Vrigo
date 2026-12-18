import { resolve } from 'path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'fs'

const pkg = JSON.parse(readFileSync(resolve('package.json'), 'utf-8'))

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()]
  },
  preload: {
    plugins: [externalizeDepsPlugin()]
  },
  renderer: {
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version)
    },
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src')
      }
    },
    plugins: [react()],
    build: {
      rollupOptions: {
        output: {
          // Keep heavy third-party code in its own long-lived chunks so app edits do not invalidate it.
          manualChunks(id: string) {
            if (!id.includes('node_modules')) return undefined
            if (/node_modules[\/](@tiptap|prosemirror-|orderedmap|rope-sequence|w3c-keyname|linkifyjs|markdown-it|entities|uc\.micro|mdurl|linkify-it)/.test(id)) return 'vendor-editor'
            if (/node_modules[\/](react|react-dom|scheduler|zustand)[\/]/.test(id)) return 'vendor-react'
            if (/node_modules[\/]lucide-react/.test(id)) return 'vendor-icons'
            return undefined
          }
        }
      }
    }
  }
})
