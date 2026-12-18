/**
 * Unicode-aware and Turkish-friendly search normalization.
 * Handles dotted/dotless I ('i'/'İ', 'ı'/'I') and removes diacritics where appropriate.
 */

export function normalizeSearchText(text: string): string {
  if (!text) return ''
  // 1. Lowercase using Turkish rules to properly handle I -> ı and İ -> i
  const turkishLower = text.toLocaleLowerCase('tr-TR')
  // 2. Normalize Unicode (NFD decomposes accents)
  return turkishLower.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
}

export interface ExcerptMatch {
  prefix: string
  match: string
  suffix: string
}

/**
 * Creates a contextual excerpt around the first match occurrence.
 * Strips HTML tags and returns a readable slice of ~120-140 characters.
 */
export function createContextExcerpt(
  rawContent: string,
  query: string,
  maxRadius: number = 60
): ExcerptMatch | null {
  if (!rawContent || !query) return null

  // Strip HTML tags for clean text reading
  const cleanText = rawContent
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (!cleanText) return null

  const normalizedContent = normalizeSearchText(cleanText)
  const normalizedQuery = normalizeSearchText(query)

  const matchIdx = normalizedContent.indexOf(normalizedQuery)
  if (matchIdx === -1) {
    // If not found in stripped text, return start snippet
    const slice = cleanText.slice(0, 120)
    return {
      prefix: '',
      match: '',
      suffix: slice + (cleanText.length > 120 ? '…' : '')
    }
  }

  // Exact character slice from original cleanText
  const matchLen = query.length
  const matchEnd = matchIdx + matchLen
  const matchedOriginal = cleanText.slice(matchIdx, matchEnd)

  const start = Math.max(0, matchIdx - maxRadius)
  const end = Math.min(cleanText.length, matchEnd + maxRadius)

  let prefix = cleanText.slice(start, matchIdx)
  if (start > 0) prefix = '…' + prefix

  let suffix = cleanText.slice(matchEnd, end)
  if (end < cleanText.length) suffix = suffix + '…'

  return {
    prefix,
    match: matchedOriginal,
    suffix
  }
}
