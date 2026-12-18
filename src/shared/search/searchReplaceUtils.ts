/**
 * searchReplaceUtils.ts
 *
 * Comprehensive utilities for:
 * 1. Turkish-aware word boundary matching (with apostrophe suffix support, e.g. Ahmet'in, Ahmet'e, but strictly excluding compounds like Ahmetcan).
 * 2. Search match counting and location extraction across TipTap AST and plain text.
 * 3. Safe find & replace within TipTap JSONContent AST (preserving bold, italic, marks, node hierarchy) and plain text.
 * 4. Text cleaning operations:
 *    - cleanExtraBlankLines: Collapses contiguous empty paragraphs (<p></p>) while strictly preserving sceneBreak (✦ ✦ ✦), headings, blockquotes, lists.
 *    - cleanExcessiveSpaces: Merges multiple spaces into single spaces and trims paragraph edges.
 */

export interface TurkishSearchOptions {
  caseSensitive?: boolean
  matchSuffixes?: boolean // if true, allows Turkish apostrophe + suffix (e.g. Ahmet'in, Ahmet'e, Ahmet’te)
  wholeWord?: boolean
}

/**
 * Turkish characters: ç, ğ, ı, ö, ş, ü, Ç, Ğ, İ, Ö, Ş, Ü
 */
const TR_CHARS = 'a-zA-Z0-9çğıöşüÇĞİÖŞÜ'
const APOSTROPHES = "'’‘"

/**
 * Escapes string for RegExp usage
 */
export function escapeRegExp(string: string): string {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Builds a RegExp for Turkish search.
 * - When wholeWord is true and matchSuffixes is true:
 *   matches (boundary)(TERM(?:['’‘][TR_CHARS]+)?)(?![TR_CHARS])
 *   Matches: "Ahmet", "Ahmet'in", "Ahmet’e", "Ahmet'ten"
 *   Does NOT match: "Ahmetcan", "Ahmetler"
 * - When matchSuffixes is false:
 *   matches EXACT standalone word:
 *   does NOT match "Ahmet'in" (apostrophe is treated as an attached suffix)
 */
export function buildTurkishSearchRegex(query: string, options: TurkishSearchOptions = {}): RegExp | null {
  const trimmed = query.trim()
  if (!trimmed) return null

  const { caseSensitive = false, matchSuffixes = true, wholeWord = true } = options
  const escaped = escapeRegExp(trimmed)

  let pattern: string

  if (wholeWord) {
    if (matchSuffixes) {
      // If query itself ends with apostrophe or suffix, just match boundary
      if (/['’‘]/.test(trimmed)) {
        pattern = `(^|[^${TR_CHARS}])(${escaped})(?![${TR_CHARS}])`
      } else {
        // Matches base word OR base word followed by apostrophe + suffix letters
        pattern = `(^|[^${TR_CHARS}])(${escaped}(?:[${APOSTROPHES}][${TR_CHARS}]+)?)(?![${TR_CHARS}])`
      }
    } else {
      // EXACT standalone word - must NOT be followed by TR_CHARS,
      // and if trimmed does NOT contain apostrophe, must NOT be followed by apostrophe + TR_CHARS!
      const afterBoundary = /['’‘]/.test(trimmed)
        ? `(?![${TR_CHARS}])`
        : `(?![${TR_CHARS}]|[${APOSTROPHES}][${TR_CHARS}])`
      pattern = `(^|[^${TR_CHARS}])(${escaped})${afterBoundary}`
    }
  } else {
    pattern = `(${escaped})`
  }

  const flags = caseSensitive ? 'g' : 'gi'
  return new RegExp(pattern, flags)
}

/**
 * Builds a RegExp strictly matching the exact standalone term without any suffix attachments.
 */
export function buildExactStandaloneRegex(query: string, options: { caseSensitive?: boolean } = {}): RegExp | null {
  return buildTurkishSearchRegex(query, {
    wholeWord: true,
    matchSuffixes: false,
    caseSensitive: options.caseSensitive ?? false
  })
}

/**
 * Count matches in a plain string
 */
export function countMatchesInString(text: string, regex: RegExp | null): number {
  if (!text || !regex) return 0
  const clone = new RegExp(regex.source, regex.flags)
  let count = 0
  let match: RegExpExecArray | null
  while ((match = clone.exec(text)) !== null) {
    count++
    if (!clone.global) break
    if (match.index === clone.lastIndex) clone.lastIndex++
  }
  return count
}

/**
 * Replaces matches in a string using the regex.
 * Handles the prefix capture group from word boundary regex.
 * Safely replaces the exact matched expression without corrupting suffixes.
 */
export function replaceInString(
  text: string,
  regex: RegExp | null,
  replacement: string
): { newText: string; count: number } {
  if (!text || !regex) return { newText: text, count: 0 }

  const clone = new RegExp(regex.source, regex.flags)
  let count = 0

  const newText = text.replace(clone, (_fullMatch, prefix) => {
    count++
    if (prefix !== undefined) {
      return prefix + replacement
    }
    return replacement
  })

  return { newText, count }
}

/**
 * Extracts distinct matched variations and their occurrence counts from a plain string.
 */
export function extractVariationsFromString(
  text: string,
  searchRegex: RegExp | null
): Record<string, number> {
  const result: Record<string, number> = {}
  if (!text || !searchRegex) return result

  const clone = new RegExp(searchRegex.source, searchRegex.flags)
  let match: RegExpExecArray | null
  while ((match = clone.exec(text)) !== null) {
    const term = match[2] || match[1] || match[0]
    result[term] = (result[term] || 0) + 1
    if (!clone.global) break
    if (match.index === clone.lastIndex) clone.lastIndex++
  }
  return result
}

/**
 * Extracts distinct matched variations and their occurrence counts across TipTap AST.
 */
export function extractVariationsFromAST(
  doc: any,
  searchRegex: RegExp | null
): Record<string, number> {
  const result: Record<string, number> = {}
  if (!doc || !searchRegex) return result

  function traverse(node: any) {
    if (!node) return
    if (node.type === 'text' && typeof node.text === 'string') {
      const nodeVars = extractVariationsFromString(node.text, searchRegex)
      for (const [term, cnt] of Object.entries(nodeVars)) {
        result[term] = (result[term] || 0) + cnt
      }
      return
    }
    if (Array.isArray(node.content)) {
      for (const child of node.content) {
        traverse(child)
      }
    }
  }

  traverse(doc)
  return result
}

/**
 * Counts occurrences across TipTap JSONContent AST
 */
export function countMatchesInAST(doc: any, regex: RegExp | null): number {
  if (!doc || !regex) return 0
  let count = 0

  function traverse(node: any) {
    if (!node) return
    if (node.type === 'text' && typeof node.text === 'string') {
      count += countMatchesInString(node.text, regex)
      return
    }
    if (Array.isArray(node.content)) {
      for (const child of node.content) {
        traverse(child)
      }
    }
  }

  traverse(doc)
  return count
}

/**
 * Recursively replaces matching text in TipTap JSONContent AST text nodes.
 * Preserves all node formatting, marks, and structure.
 */
export function replaceInAST(
  doc: any,
  regex: RegExp | null,
  replacement: string
): { newDoc: any; count: number } {
  if (!doc || !regex) return { newDoc: doc, count: 0 }

  let count = 0

  function traverse(node: any): any {
    if (!node) return node

    if (node.type === 'text' && typeof node.text === 'string') {
      const { newText, count: nodeCount } = replaceInString(
        node.text,
        regex,
        replacement
      )
      count += nodeCount
      return {
        ...node,
        text: newText
      }
    }

    if (Array.isArray(node.content)) {
      return {
        ...node,
        content: node.content.map(traverse)
      }
    }

    return node
  }

  const newDoc = traverse(doc)
  return { newDoc, count }
}

/**
 * Checks if a TipTap node is an empty paragraph (contains no text or whitespace only)
 */
export function isEmptyParagraphNode(node: any): boolean {
  if (!node || node.type !== 'paragraph') return false
  if (!node.content || !Array.isArray(node.content) || node.content.length === 0) {
    return true
  }
  const text = node.content
    .filter((c: any) => c && c.type === 'text')
    .map((c: any) => c.text || '')
    .join('')
  return text.trim().length === 0
}

/**
 * Counts extra blank lines (consecutive empty paragraphs) in a TipTap AST doc
 */
export function countExtraBlankLinesInAST(doc: any): number {
  if (!doc || !Array.isArray(doc.content)) return 0
  let extraCount = 0
  let consecutiveEmpty = 0

  for (const node of doc.content) {
    if (isEmptyParagraphNode(node)) {
      consecutiveEmpty++
      if (consecutiveEmpty > 1) {
        extraCount++
      }
    } else {
      consecutiveEmpty = 0
    }
  }

  return extraCount
}

/**
 * Cleans extra blank lines in a TipTap AST doc.
 * Collapses consecutive empty paragraphs down to at most 1 empty paragraph.
 * Never removes sceneBreak, headings, blockquotes, lists.
 */
export function cleanExtraBlankLinesInAST(doc: any): { newDoc: any; removedCount: number } {
  if (!doc || !Array.isArray(doc.content)) return { newDoc: doc, removedCount: 0 }

  const newContent: any[] = []
  let removedCount = 0
  let consecutiveEmpty = 0

  for (const node of doc.content) {
    if (isEmptyParagraphNode(node)) {
      consecutiveEmpty++
      if (consecutiveEmpty > 1) {
        removedCount++
        continue
      }
    } else {
      consecutiveEmpty = 0
    }
    newContent.push(node)
  }

  return {
    newDoc: {
      ...doc,
      content: newContent.length > 0 ? newContent : [{ type: 'paragraph' }]
    },
    removedCount
  }
}

/**
 * Counts excessive spaces (2 or more consecutive spaces)
 */
export function countExcessiveSpacesInAST(doc: any): number {
  if (!doc || !Array.isArray(doc.content)) return 0
  let count = 0

  function traverse(node: any) {
    if (!node) return
    if (node.type === 'text' && typeof node.text === 'string') {
      const multiSpaceMatches = node.text.match(/[^\S\r\n]{2,}/g)
      if (multiSpaceMatches) {
        count += multiSpaceMatches.length
      }
    }
    if (Array.isArray(node.content)) {
      for (const child of node.content) {
        traverse(child)
      }
    }
  }

  traverse(doc)
  return count
}

/**
 * Cleans excessive spaces in a TipTap AST doc:
 * Replaces 2 or more consecutive spaces with a single space.
 */
export function cleanExcessiveSpacesInAST(doc: any): { newDoc: any; cleanedCount: number } {
  if (!doc) return { newDoc: doc, cleanedCount: 0 }

  let cleanedCount = 0

  function traverse(node: any): any {
    if (!node) return node

    if (node.type === 'text' && typeof node.text === 'string') {
      const original = node.text
      const multiSpaceMatches = original.match(/[^\S\r\n]{2,}/g)
      if (multiSpaceMatches) {
        cleanedCount += multiSpaceMatches.length
      }
      const replaced = original.replace(/[^\S\r\n]{2,}/g, ' ')
      return {
        ...node,
        text: replaced
      }
    }

    if (Array.isArray(node.content)) {
      return {
        ...node,
        content: node.content.map(traverse)
      }
    }

    return node
  }

  const newDoc = traverse(doc)
  return { newDoc, cleanedCount }
}

/**
 * Cleans extra blank lines in plain text strings
 */
export function cleanExtraBlankLinesInText(text: string): { newText: string; count: number } {
  if (!text) return { newText: '', count: 0 }
  let count = 0
  const newText = text.replace(/(\r?\n\s*){3,}/g, () => {
    count++
    return '\n\n'
  })
  return { newText, count }
}

/**
 * Cleans excessive spaces in plain text strings
 */
export function cleanExcessiveSpacesInText(text: string): { newText: string; count: number } {
  if (!text) return { newText: '', count: 0 }
  let count = 0
  const lines = text.split(/\r?\n/)
  const newLines = lines.map((line) => {
    const multi = line.match(/[^\S\r\n]{2,}/g)
    if (multi) count += multi.length
    return line.replace(/[^\S\r\n]{2,}/g, ' ').trim()
  })
  return { newText: newLines.join('\n'), count }
}
