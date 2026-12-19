import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'

/**
 * Theme-picker checks, and a guard that old product names stay confined to
 * src/shared/legacy.ts.
 */

const root = process.cwd()
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf-8')

describe('theme system integrity', () => {
  it('the theme registry defines Espresso plus twenty-nine palettes, each with a CSS block', () => {
    const reg = read('src/shared/themes.ts')
    const ids = Array.from(reg.matchAll(/{ id: '([a-z]+)', mode:/g)).map((m) => m[1])
    expect(ids).toEqual(['dark', 'typewriter', 'library', 'candy', 'concrete', 'amber', 'ocean', 'vaporwave', 'newsprint', 'desert', 'lavender', 'emerald', 'sapphire', 'burgundy', 'amethyst', 'copper', 'moss', 'ivory', 'porcelain', 'rose', 'sage', 'neon', 'terminal', 'noir', 'blueprint', 'dusk', 'kraft', 'bauhaus', 'glacier', 'aero'])
    const css = read('src/renderer/src/styles/global.css')
    for (const id of ids.filter((i) => i !== 'dark')) {
      expect(css).toContain(`[data-theme='${id}'] {`)
    }
  })

  it('themeStore resolves ids through the registry (legacy ids are migrated)', () => {
    const src = read('src/renderer/src/store/themeStore.ts')
    expect(src).toContain('normalizeTheme')
    expect(src).toContain('data-mode')
  })

  it('persists the theme under its storage key', () => {
    const src = read('src/renderer/src/store/themeStore.ts')
    expect(src).toContain("localStorage.setItem('vrigo_theme'")
    expect(src).toContain("localStorage.getItem('vrigo_theme')")
  })

  it('settingsStore.setTheme accepts every theme id', () => {
    const src = read('src/renderer/src/store/settingsStore.ts')
    expect(src).toContain('ThemeSetting')
  })
})

describe('settings theme picker', () => {
  const src = read('src/renderer/src/components/settings/SettingsModal.tsx')

  it('renders a radiogroup with aria-checked options', () => {
    expect(src).toMatch(/role=\{?"radiogroup"/)
    expect(src).toMatch(/aria-checked=\{isSelected\}/)
  })

  it('builds the picker from the registry plus system', () => {
    expect(src).toContain('THEMES.map')
    expect(src).toContain("id: 'system'")
  })

  it('gives non-system themes a palette swatch preview', () => {
    expect(src).toContain('th.swatch[0]')
  })
})

describe('brand', () => {
  it('keeps earlier product names confined to src/shared/legacy.ts', () => {
    const walk = (d: string): string[] =>
      fs.readdirSync(d, { withFileTypes: true }).flatMap((f) =>
        f.isDirectory() ? walk(path.join(d, f.name)) : [path.join(d, f.name)]
      )
    const offenders = walk(path.join(root, 'src'))
      .filter((file) => /\.(tsx?|css|html)$/.test(file) && !file.endsWith(path.join('shared', 'legacy.ts')))
      .filter((file) => /prigo|yazador|novelia/i.test(fs.readFileSync(file, 'utf-8')))
      .map((file) => path.relative(root, file))
    expect(offenders).toEqual([])
  })

  it('keeps the window title', () => {
    expect(read('src-tauri/src/window.rs')).toContain('.title("Vrigo")')
  })
})
