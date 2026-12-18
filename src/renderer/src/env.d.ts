/// <reference types="vite/client" />
import type { api } from './bridge/vrigoApi'

declare global {
  /** App version from package.json, injected at build time. */
  const __APP_VERSION__: string

  interface Window {
    vrigoApi: typeof api
  }
}

declare module '*.jpg' {
  const content: string
  export default content
}

declare module '*.png' {
  const content: string
  export default content
}

declare module '*.svg' {
  const content: string
  export default content
}

export {}
