/**
 * Turns the cover artwork an AI client supplied (SVG markup, local file, https URL or data URL)
 * into the data URL Vrigo stores in `cover.customCoverImage`.
 */
import { sanitizeSvgSymbol } from '../../../shared/svg/sanitizeSvg'

const toBase64 = (text: string): string => {
  let binary = ''
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte)
  return btoa(binary)
}

const MAX_SVG_BYTES = 400 * 1024
const MAX_STORED_BYTES = 3 * 1024 * 1024
const MAX_HEIGHT = 1200

/** The sanitizer lowercases element names, but an SVG loaded as an image is XML and case sensitive. */
const CAMEL_ELEMENTS: Record<string, string> = {
  lineargradient: 'linearGradient',
  radialgradient: 'radialGradient',
  clippath: 'clipPath'
}

const STYLE_PROPS = new Set([
  'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'stroke-opacity',
  'fill-opacity', 'fill-rule', 'opacity', 'stop-color', 'stop-opacity', 'clip-path'
])

/** The sanitizer only keeps double-quoted presentation attributes; models often write single quotes or style="". */
function normalizeSvgAttributes(raw: string): string {
  return raw.replace(/<[A-Za-z][^<>]*>/g, (tag) =>
    tag
      .replace(/([\w:-]+)\s*=\s*'([^'"]*)'/g, '$1="$2"')
      .replace(/url\(\s*['"]?(#[\w.:-]+)['"]?\s*\)/g, 'url($1)')
      .replace(/\sstyle\s*=\s*"([^"]*)"/g, (_m, css: string) =>
        css
          .split(';')
          .map((decl) => {
            const i = decl.indexOf(':')
            if (i < 0) return ''
            const prop = decl.slice(0, i).trim().toLowerCase()
            return STYLE_PROPS.has(prop) ? ` ${prop}="${decl.slice(i + 1).trim()}"` : ''
          })
          .join('')
      )
  )
}

export function svgToDataUrl(raw: string): string {
  if (raw.length > MAX_SVG_BYTES) throw new Error('The SVG is too large (max 400 KB).')
  const clean = sanitizeSvgSymbol(normalizeSvgAttributes(raw))
  if (!clean) throw new Error('The svg argument does not contain a usable <svg> element.')
  if (!/<(path|rect|circle|ellipse|polygon|polyline|line)\b/.test(clean)) {
    throw new Error('The SVG has nothing to draw after cleaning. Use shapes (rect, circle, path, polygon…) with fill attributes; text, filters and images are removed.')
  }
  let svg = clean.replace(/<(\/?)(lineargradient|radialgradient|clippath)\b/g, (_m, slash, name) => `<${slash}${CAMEL_ELEMENTS[name]}`)
  svg = svg.replace(/^<svg([^>]*?)(\/?)>/, (_m, attrs: string, selfClose: string) => {
    let a = attrs.replace(/\s+xmlns="[^"]*"/g, '')
    if (!/\sviewBox=/.test(a)) a += ' viewBox="0 0 600 900"'
    if (!/\spreserveAspectRatio=/.test(a)) a += ' preserveAspectRatio="xMidYMid slice"'
    return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"${a}${selfClose}>`
  })
  return `data:image/svg+xml;base64,${toBase64(svg)}`
}

/** Shrinks large pictures so they do not bloat the library index. Falls back to the original. */
async function compact(dataUrl: string): Promise<string> {
  if (!/^data:image\/(png|jpeg);/.test(dataUrl)) return dataUrl
  try {
    const image = new Image()
    image.src = dataUrl
    await image.decode()
    const scale = Math.min(1, MAX_HEIGHT / image.naturalHeight)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
    const jpeg = canvas.toDataURL('image/jpeg', 0.86)
    return jpeg.length < dataUrl.length ? jpeg : dataUrl
  } catch {
    return dataUrl
  }
}

export async function imageToDataUrl(source: string): Promise<string> {
  let dataUrl = source
  if (!/^data:image\/(png|jpe?g|webp|gif);base64,/.test(source)) {
    const res = await window.vrigoApi.mcp.readImage(source)
    if (!res.success || !res.data) throw new Error(res.error || 'The cover image could not be read.')
    dataUrl = res.data
  }
  const out = await compact(dataUrl)
  // Base64 is about 4/3 of the picture's size.
  if (out.length * 0.75 > MAX_STORED_BYTES) throw new Error('The cover image is too large even after compression (max 3 MB). Use a smaller picture.')
  return out
}

/** Replaces `svg` / `image` in a cover argument object with a ready-to-store `customCoverImage`. */
export async function resolveCoverArgs(cover: Record<string, any>): Promise<Record<string, any>> {
  const { svg, image, ...rest } = cover
  delete rest.customCoverImage
  if (svg && image) throw new Error('Pass either svg or image for the cover, not both.')
  if (typeof svg === 'string' && svg) return { ...rest, customCoverImage: svgToDataUrl(svg) }
  if (typeof image === 'string' && image) return { ...rest, customCoverImage: await imageToDataUrl(image) }
  return rest
}
