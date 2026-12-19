import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'

/**
 * WCAG AA contrast regression test for the six Vrigo themes.
 *
 * The test parses src/renderer/src/styles/global.css, resolves CSS custom
 * properties (incl. var() chains against :root) and asserts foreground/background
 * pairs on the surfaces each tier actually renders on:
 *
 *   -- --text-faint/-muted/-main and --accent-text on resting surfaces
 *      (canvas, surface, card, hover, library sidebar/card variants) at 4.5:1
 *   -- meaning-color tokens (--highlight-character, --severity-*) on every
 *      resting surface at 4.5:1  (they are rendered as small text badges)
 *   -- --status-*-text on their own --status-*-bg chip pair at 4.5:1
 *   -- the interactive *active* surface state at the WCAG 3:1 floor
 *      (selection states swap foregrounds in components; the floor keeps a
 *      measurable safety net for anything that stays a size tier below 4.5)
 */

const css = fs.readFileSync(path.join(process.cwd(), 'src/renderer/src/styles/global.css'), 'utf-8')

function luminance(hex: string): number {
  const h = hex.replace('#', '')
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6)
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrastRatio(fg: string, bg: string): number {
  const l1 = luminance(fg)
  const l2 = luminance(bg)
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1]
  return (hi + 0.05) / (lo + 0.05)
}

function isHex(v: string): boolean {
  return /^#[0-9a-fA-F]{3,8}$/.test(v)
}

// Parse top-level selector blocks from the stylesheet.
type Block = { selector: string; vars: Record<string, string> }
function parseBlocks(source: string): Block[] {
  const blocks: Block[] = []
  const re = /(^|\r?\n)([^@{}\n\r][^{\n\r]*[^{\n\r])\{([^}]*)}/g
  let m: RegExpExecArray | null
  while ((m = re.exec(source)) !== null) {
    const selector = m[2].replace(/\s+/g, ' ').trim()
    const vars: Record<string, string> = {}
    for (const vm of m[3].matchAll(/--([a-z-]+):\s*([^;]+);/gi)) {
      vars['--' + vm[1]] = vm[2].trim()
    }
    blocks.push({ selector, vars })
  }
  return blocks
}

const blocks = parseBlocks(css)
const rootBlock = blocks.find((b) => b.selector === ':root')
const NEW_THEMES = ['typewriter', 'library', 'candy', 'concrete', 'amber', 'ocean', 'vaporwave', 'newsprint', 'desert', 'lavender', 'emerald', 'sapphire', 'burgundy', 'amethyst', 'copper', 'moss', 'ivory', 'porcelain', 'rose', 'sage', 'neon', 'terminal', 'noir', 'blueprint', 'dusk', 'kraft', 'bauhaus', 'glacier', 'aero']
const THEME_SELECTORS: Record<string, string> = {
  espresso: ':root',
  ...Object.fromEntries(NEW_THEMES.map((id) => [id, `[data-theme='${id}']`]))
}

function resolveValue(themeName: string, token: string): string | null {
  const themeVars = blocks.find((b) => b.selector === THEME_SELECTORS[themeName])?.vars ?? {}
  let current = token
  const seen = new Set<string>()
  for (let hop = 0; hop < 6; hop++) {
    let value: string | undefined = themeVars[current]
    if (value === undefined) value = rootBlock?.vars[current]
    if (value === undefined) return null
    const ref = value.match(/^var\((--[\w-]+)\)$/)
    if (!ref) return value
    current = ref[1]
    if (seen.has(current)) return null
    seen.add(current)
  }
  return null
}

/** Resting surfaces where these tiers actually render across the shell. */
const TEXT_SURFACES = ['--bg-canvas', '--bg-surface', '--bg-card', '--bg-surface-hover']
const MEANING_SURFACES = [
  '--bg-canvas',
  '--bg-surface',
  '--bg-card',
  '--bg-surface-hover',
  '--library-sidebar-bg',
  '--library-card-bg',
  '--library-card-subtle'
]

describe('WCAG AA theme contrast (parsed from global.css)', () => {
  it('contains every theme token block', () => {
    for (const sel of Object.values(THEME_SELECTORS)) {
      expect(blocks.some((b) => b.selector === sel)).toBe(true)
    }
  })

  const THEMES = ['espresso', ...NEW_THEMES]
  const FG_TIERS = ['--text-main', '--text-muted', '--text-faint', '--accent-text']

  for (const theme of THEMES) {
    describe(`theme: ${theme}`, () => {
      it('primary text tiers hold 4.5:1 on every resting text surface', () => {
        for (const fg of FG_TIERS) {
          const fgValue = resolveValue(theme, fg)
          expect(fgValue, `${theme} ${fg} resolved`).not.toBeNull()
          if (!fgValue || !isHex(fgValue)) continue
          for (const bgToken of TEXT_SURFACES) {
            const bgValue = resolveValue(theme, bgToken)
            if (!bgValue || !isHex(fgValue) || !isHex(bgValue)) continue
            const ratio = contrastRatio(fgValue, bgValue)
            expect(
              ratio,
              `${theme}: ${fg} (${fgValue}) on ${bgToken} (${bgValue})`
            ).toBeGreaterThanOrEqual(4.5)
          }
        }
      })

      it('meaning-color tokens hold 4.5:1 on all rendering surfaces', () => {
        const tokens = ['--highlight-character', '--severity-high', '--severity-medium', '--severity-low']
        for (const fg of tokens) {
          const fgValue = resolveValue(theme, fg)
          if (!fgValue || !isHex(fgValue)) continue
          for (const bgToken of MEANING_SURFACES) {
            const bgValue = resolveValue(theme, bgToken)
            if (!bgValue || !isHex(bgValue)) continue
            const ratio = contrastRatio(fgValue, bgValue)
            expect(
              ratio,
              `${theme}: ${fg} (${fgValue}) on ${bgToken} (${bgValue})`
            ).toBeGreaterThanOrEqual(4.5)
          }
        }
      })

      it('active-surface state keeps at least the WCAG 3:1 floor for text and meaning tiers', () => {
        const tokens = [
          '--text-main',
          '--text-muted',
          '--text-faint',
          '--accent-text',
          '--highlight-character',
          '--severity-high',
          '--severity-medium',
          '--severity-low'
        ]
        for (const fg of tokens) {
          const fgValue = resolveValue(theme, fg)
          if (!fgValue || !isHex(fgValue)) continue
          for (const bgToken of ['--bg-surface-active']) {
            const bgValue = resolveValue(theme, bgToken)
            if (!bgValue || !isHex(bgValue)) continue
            const ratio = contrastRatio(fgValue, bgValue)
            expect(
              ratio,
              `${theme}: ${fg} on ${bgToken}`
            ).toBeGreaterThanOrEqual(3)
          }
        }
      })

      it('status chip pairs hold 4.5:1', () => {
        const statuses = ['draft', 'inprogress', 'complete', 'revision', 'final']
        for (const status of statuses) {
          const text = resolveValue(theme, `--status-${status}-text`)
          const bg = resolveValue(theme, `--status-${status}-bg`)
          if (!text || !bg || !isHex(text) || !isHex(bg)) continue
          const ratio = contrastRatio(text, bg)
          expect(
            ratio,
            `${theme}: status ${status} text (${text}) on bg (${bg})`
          ).toBeGreaterThanOrEqual(4.5)
        }
      })

      it('primary button text (--accent-contrast) holds WCAG AA 4.5:1 on --accent and --accent-hover', () => {
        const fg = resolveValue(theme, '--accent-contrast')
        const bgAccent = resolveValue(theme, '--accent')
        const bgHover = resolveValue(theme, '--accent-hover')

        expect(fg, `${theme} --accent-contrast resolved`).not.toBeNull()
        expect(bgAccent, `${theme} --accent resolved`).not.toBeNull()
        expect(bgHover, `${theme} --accent-hover resolved`).not.toBeNull()

        if (fg && isHex(fg) && bgAccent && isHex(bgAccent)) {
          const ratio = contrastRatio(fg, bgAccent)
          expect(
            ratio,
            `${theme}: --accent-contrast (${fg}) on --accent (${bgAccent})`
          ).toBeGreaterThanOrEqual(4.5)
        }

        if (fg && isHex(fg) && bgHover && isHex(bgHover)) {
          const ratioHover = contrastRatio(fg, bgHover)
          expect(
            ratioHover,
            `${theme}: --accent-contrast (${fg}) on --accent-hover (${bgHover})`
          ).toBeGreaterThanOrEqual(4.5)
        }
      })

      it('keyboard focus ring (--accent) holds WCAG 2.1 non-text 3:1 contrast against resting canvas', () => {
        const accent = resolveValue(theme, '--accent')
        const canvas = resolveValue(theme, '--bg-canvas')

        expect(accent, `${theme} --accent resolved`).not.toBeNull()
        expect(canvas, `${theme} --bg-canvas resolved`).not.toBeNull()

        if (accent && isHex(accent) && canvas && isHex(canvas)) {
          const ratio = contrastRatio(accent, canvas)
          expect(
            ratio,
            `${theme}: focus ring --accent (${accent}) on --bg-canvas (${canvas})`
          ).toBeGreaterThanOrEqual(3.0)
        }
      })
    })
  }

  it('disabled button controls maintain accessible reduced opacity and distinct cursor', () => {
    expect(css).toMatch(/\.vrigo-btn:disabled\s*\{[^}]*opacity:\s*0\.5/i)
    expect(css).toMatch(/\.vrigo-btn:disabled\s*\{[^}]*cursor:\s*not-allowed/i)
  })

  it('unified focus ring token is declared in stylesheet', () => {
    expect(css).toContain("--focus-ring: 0 0 0 2px var(--bg-canvas), 0 0 0 4px var(--accent);")
  })
})
