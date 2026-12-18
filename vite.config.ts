import { resolve } from 'path'
import { readFileSync } from 'fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const pkg = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf-8'))

export default defineConfig({
  root: resolve(__dirname, 'src/renderer'),
  base: './',
  clearScreen: false,
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  resolve: { alias: { '@renderer': resolve(__dirname, 'src/renderer/src') } },
  plugins: [react()],
  server: { port: 5173, strictPort: true },
  build: {
    outDir: resolve(__dirname, 'dist-web'),
    emptyOutDir: true,
    target: 'es2022',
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
})
