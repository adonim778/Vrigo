/**
 * Allowlist-based SVG symbol sanitizer.
 *
 * Context: AI-generated cover symbols (LLM output, untrusted) are rendered with
 * dangerouslySetInnerHTML in BookCover.tsx. Removing a couple of text patterns
 * with regex is NOT a security boundary: model output can contain <script>
 * bodies, inline event handlers, <foreignObject>, javascript:/data: URLs and
 * external <image>/<use> references. This module instead parses the markup and
 * REBUILDS it from a strict allowlist:
 *
 *   - only known, presentational-only SVG elements survive
 *   - only known presentation attributes survive
 *   - all event handler attributes (`on*`) are dropped
 *   - href / xlink:href survive only as same-document anchors (#name)
 *   - clip-path / filter survive only as local references (url(#name))
 *   - fill/stroke may not carry url(...) or any embedded expression syntax
 *   - <script>, <style>, <foreignObject>, <image>, <iframe>, <object>,
 *     <embed>, <text>, <tspan>, <title>, <desc> and their content are dropped
 *   - every emitted tag is balanced; no raw text nodes, comments, CDATA or
 *     doctypes are emitted
 *
 * Valid, purely presentational vector symbols pass through; anything carrying
 * script, handler, network or document-embedding capability is removed.
 */

const ALLOWED_ELEMENTS = new Set([
  'svg',
  'g',
  'path',
  'circle',
  'rect',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'defs',
  'use',
  'clippath',
  'lineargradient',
  'radialgradient',
  'stop'
])

const PRESENTATION_ATTRS = new Set([
  // stored lowercase; attribute names are lowercased before lookup
  'd',
  'fill',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-opacity',
  'fill-opacity',
  'fill-rule',
  'clip-rule',
  'opacity',
  'transform',
  'viewbox',
  'preserveaspectratio',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'x',
  'y',
  'x1',
  'x2',
  'y1',
  'y2',
  'width',
  'height',
  'gradientunits',
  'gradienttransform',
  'spreadmethod',
  'offset',
  'stop-color',
  'stop-opacity',
  'points',
  'clip-path',
  'filter',
  'id',
  'href',
  'xlink:href'
])

/** XML is case-sensitive for a small family of SVG attribute names. */
const CANONICAL_ATTR_NAMES: Record<string, string> = {
  viewbox: 'viewBox',
  preserveaspectratio: 'preserveAspectRatio',
  gradientunits: 'gradientUnits',
  gradienttransform: 'gradientTransform',
  spreadmethod: 'spreadMethod'
}

/** Only these may reference something — and only within the same document. */
const ANCHOR_ATTRS = new Set(['href', 'xlink:href'])
const LOCAL_ANCHOR_RE = /^#[A-Za-z_][\w.:-]*$/
const LOCAL_URL_RE = /^url\(\s*#[\w.:-]+\s*\)$/

// Attribute name picked restrictively; values must be quoted.
const ATTR_RE = /([A-Za-z_:][-\w.:]*)(\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g
// group 1: closing slash, group 2: tag name, group 3: attributes, group 4: self-close slash
const TAG_RE = /<(\/?)([A-Za-z][^\s/>]*)([^>]*?)(\/?)>/g

function isValueAllowed(name: string, value: string): boolean {
  if (ANCHOR_ATTRS.has(name)) return LOCAL_ANCHOR_RE.test(value)
  if (name === 'clip-path' || name === 'filter') return LOCAL_URL_RE.test(value)
  if (name === 'fill' || name === 'stroke') {
    if (LOCAL_URL_RE.test(value)) return true
    if (/^(none|inherit|currentColor)$/i.test(value)) return true
    if (/^rgba?\(\s*[\d.\s,/%]+\)$/i.test(value)) return true
    // named colors (#fff, 'gold', 'light-gold') — no function syntax at all
    return /^[#\s.,%-\w]+$/.test(value)
  }
  return true
}

export function sanitizeSvgSymbol(raw: unknown): string | null {
  if (typeof raw !== 'string') return null

  // Preferred: a closed <svg> block. Fallback: an <svg> open tag to EOF (the
  // LLM may omit the closing tag) — tags are balanced before return anyway.
  const extracted = raw.match(/<svg[\s\S]*?<\/svg>/i) ?? raw.match(/<svg[^>]*>[\s\S]*$/i)
  if (!extracted) return null

  const src = extracted[0]

  let out = ''
  const openStack: string[] = []
  let match: RegExpExecArray | null

  TAG_RE.lastIndex = 0
  while ((match = TAG_RE.exec(src)) !== null) {
    // Deliberately drop all inter-tag text (script bodies, entity payloads,
    // title/desc noise). The cover symbol use case is purely iconographic.
    const isClosing = match[1] === '/'
    const name = match[2].toLowerCase()

    if (isClosing) {
      if (openStack.length > 0 && openStack[openStack.length - 1] === name) {
        openStack.pop()
        out += `</${name}>`
      }
      continue
    }

    if (!ALLOWED_ELEMENTS.has(name)) continue

    const attrsSrc = match[3]
    let attrs = ''
    let attrMatch: RegExpExecArray | null
    ATTR_RE.lastIndex = 0
    while ((attrMatch = ATTR_RE.exec(attrsSrc)) !== null) {
      const attrName = attrMatch[1].toLowerCase()
      // Unquoted values are ambiguous and injection-prone → drop.
      if (attrMatch[2] === undefined || attrMatch[3] === undefined) continue
      const value = attrMatch[3]

      if (name === 'svg' && attrName === 'xmlns') {
        // Namespace declaration is rewritten to the literal standard XMLNS.
        if (/^https?:\/\/www\.w3\.org\/2000\/svg$/i.test(value.trim())) {
          attrs += ` xmlns="http://www.w3.org/2000/svg"`
        }
        continue
      }
      if (!PRESENTATION_ATTRS.has(attrName)) continue
      if (attrName.startsWith('on')) continue
      if (attrName === 'style') continue
      if (!isValueAllowed(attrName, value)) continue

      const emitName = CANONICAL_ATTR_NAMES[attrName] ?? attrName
      attrs += ` ${emitName}="${value}"`
    }

    if (match[4]) {
      out += `<${name}${attrs}/>`
    } else {
      openStack.push(name)
      out += `<${name}${attrs}>`
    }
  }

  // Balance the output even for malformed input.
  while (openStack.length > 0) out += `</${openStack.pop()}>`

  if (!out.startsWith('<svg')) return null
  return out
}
