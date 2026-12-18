/**
 * Vrigo Font Utilities
 * Safe sanitization and fallback resolution for user-selected typography.
 */

// Characters that could attempt CSS injection or breakout
const UNSAFE_CSS_CHARS = /["'\\;{}\(\)<>\[\]]/g

/**
 * Sanitizes a font family name by stripping any characters that could break CSS.
 */
export function sanitizeFontFamily(fontName: string): string {
  if (!fontName || typeof fontName !== 'string') return 'Georgia'
  const cleaned = fontName.replace(UNSAFE_CSS_CHARS, '').trim()
  return cleaned || 'Georgia'
}

/**
 * Formats a font name into a safe CSS font-family string with aristocratic literary fallbacks.
 */
export function formatSafeFontFamily(fontName?: string): string {
  if (!fontName) return 'var(--font-serif)'
  
  const trimmed = fontName.trim()
  if (trimmed === 'serif') return 'var(--font-serif)'
  if (trimmed === 'sans') return 'var(--font-sans)'
  if (trimmed === 'mono') return 'monospace'

  const safe0 = sanitizeFontFamily(trimmed)
  const safe = safe0 === 'Newsreader' ? 'Newsreader Variable' : safe0
  
  // Decide whether fallback should be serif or sans-serif
  const isSans = /sans|arial|calibri|segoe|helvetica|tahoma|verdana|trebuchet|gothic|ubuntu|inter|roboto/i.test(safe)
  const isMono = /mono|consolas|courier|source code|fira code|cascadia/i.test(safe)

  if (isMono) {
    return `"${safe}", 'Consolas', 'Courier New', monospace`
  }
  if (isSans) {
    return `"${safe}", -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif`
  }

  return `"${safe}", 'Georgia', 'Cambria', 'Sitka Text', 'Charter', 'Times New Roman', serif`
}
