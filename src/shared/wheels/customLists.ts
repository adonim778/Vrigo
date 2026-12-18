export type NameGender = 'female' | 'male' | 'unisex' | 'unspecified'
export type ListType = 'name' | 'surname'

export interface CustomNameList {
  id: string
  projectId: string
  title: string
  type: ListType
  gender?: NameGender
  items: string[]
  createdAt: string
  updatedAt: string
}

export interface ParsedItem {
  raw: string
  clean: string
  isDuplicate: boolean
  isInvalid: boolean
}

export interface ParseResult {
  totalFound: number
  uniqueCount: number
  duplicateCount: number
  emptyCount: number
  items: ParsedItem[]
  uniqueCleanItems: string[]
}

/**
 * Normalizes text for case-insensitive Turkish comparison
 */
export function normalizeTurkish(text: string): string {
  return text.trim().toLocaleLowerCase('tr-TR')
}

/**
 * Strips AI formatting, numbering, bullets, quotes, and punctuation artifacts from an individual name entry.
 */
export function cleanRawName(raw: string): string {
  let cleaned = raw.trim()

  // Remove markdown bold/italic/code: **name**, *name*, `name`
  cleaned = cleaned.replace(/^(\*{1,3}|_{1,3}|`+)/, '').replace(/(\*{1,3}|_{1,3}|`+)$/, '').trim()

  // Remove quotes: "name", 'name', “name”, ‘name’
  cleaned = cleaned.replace(/^["'“‘«„]/, '').replace(/["'”’»“]/, '').trim()

  // Remove numbered prefixes: "1.", "1)", "[1]", "1 -", "1:", "1 "
  cleaned = cleaned.replace(/^(\[\d+\]|\d+[\.\)\:\-–—]|\d+\s+)/, '').trim()

  // Remove bullet points: "-", "*", "•", "+", "—", "–", "→"
  cleaned = cleaned.replace(/^[\*\-\•\+\—\–\→\>\#]\s*/, '').trim()

  // Remove trailing commas, periods, semicolons
  cleaned = cleaned.replace(/[,;.:]+$/, '').trim()

  // Clean remaining outer quotes if any
  cleaned = cleaned.replace(/^["']+|["']+$/g, '').trim()

  return cleaned
}

/**
 * Parses raw text containing names from various formats (line-by-line, numbered, bulleted, CSV, semicolon).
 * Handles AI prompt output quirks and Turkish Unicode characters properly.
 */
export function parseNameListInput(rawText: string, existingItems: string[] = []): ParseResult {
  if (!rawText || !rawText.trim()) {
    return {
      totalFound: 0,
      uniqueCount: 0,
      duplicateCount: 0,
      emptyCount: 0,
      items: [],
      uniqueCleanItems: []
    }
  }

  // Pre-populate seen set with existing items (if appending to existing list)
  const seenNorms = new Set<string>()
  for (const existing of existingItems) {
    const norm = normalizeTurkish(existing)
    if (norm) seenNorms.add(norm)
  }

  // Split lines first
  const lines = rawText.split(/\r?\n/)
  const rawSegments: string[] = []
  let emptyCount = 0

  for (const line of lines) {
    const trimmedLine = line.trim()
    if (!trimmedLine) {
      emptyCount++
      continue
    }

    // Check if the line contains comma or semicolon separated items
    if (trimmedLine.includes(',') || trimmedLine.includes(';')) {
      const parts = trimmedLine.split(/[,;]+/)
      for (const part of parts) {
        if (part.trim()) {
          rawSegments.push(part)
        } else {
          emptyCount++
        }
      }
    } else {
      rawSegments.push(trimmedLine)
    }
  }

  const items: ParsedItem[] = []
  const uniqueCleanItems: string[] = []
  let duplicateCount = 0

  for (const seg of rawSegments) {
    const clean = cleanRawName(seg)

    if (!clean) {
      emptyCount++
      continue
    }

    // Validation: name length should be between 1 and 60 chars
    const isInvalid = clean.length > 60 || /[<>\{\}\[\]\\\/]/.test(clean)

    const norm = normalizeTurkish(clean)
    const isDuplicate = seenNorms.has(norm)

    if (!isDuplicate && !isInvalid) {
      seenNorms.add(norm)
      uniqueCleanItems.push(clean)
    } else if (isDuplicate) {
      duplicateCount++
    }

    items.push({
      raw: seg,
      clean,
      isDuplicate,
      isInvalid
    })
  }

  return {
    totalFound: rawSegments.length,
    uniqueCount: uniqueCleanItems.length,
    duplicateCount,
    emptyCount,
    items,
    uniqueCleanItems
  }
}

/**
 * Validates a custom list JSON schema to guard against malformed files
 */
export function validateCustomListJson(jsonContent: unknown): {
  valid: boolean
  data?: Partial<CustomNameList>
  error?: string
} {
  if (!jsonContent || typeof jsonContent !== 'object') {
    return { valid: false, error: 'Geçersiz JSON verisi.' }
  }

  const obj = jsonContent as Record<string, any>
  if (typeof obj.title !== 'string' || !obj.title.trim()) {
    return { valid: false, error: 'Liste adı (title) zorunludur.' }
  }

  if (obj.type !== 'name' && obj.type !== 'surname') {
    return { valid: false, error: 'Liste türü "name" veya "surname" olmalıdır.' }
  }

  if (obj.type === 'name' && obj.gender && !['female', 'male', 'unisex', 'unspecified'].includes(obj.gender)) {
    return { valid: false, error: 'Geçersiz cinsiyet kategorisi.' }
  }

  let items: string[] = []
  if (Array.isArray(obj.items)) {
    items = obj.items
      .map((item: unknown) => (typeof item === 'string' ? cleanRawName(item) : ''))
      .filter((item: string) => item.length > 0)
  }

  return {
    valid: true,
    data: {
      title: obj.title.trim(),
      type: obj.type,
      gender: obj.gender || 'unspecified',
      items
    }
  }
}

/**
 * Exports custom list to TXT string
 */
export function exportListToTxt(list: CustomNameList): string {
  return list.items.join('\r\n')
}

/**
 * Exports custom list to JSON string
 */
export function exportListToJson(list: CustomNameList): string {
  const exportPayload = {
    title: list.title,
    type: list.type,
    gender: list.gender,
    items: list.items,
    exportedAt: new Date().toISOString(),
    version: 1
  }
  return JSON.stringify(exportPayload, null, 2)
}
