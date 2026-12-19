import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { include: ['tests/**/*.test.ts', 'src/**/*.test.ts'],
    // Stands in for the Rust side so the AI logic can run on its own.
    setupFiles: ['tests/helpers/aiHost.ts'] }
})
