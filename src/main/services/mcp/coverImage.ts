/**
 * Turns the cover artwork an AI client supplied (SVG markup, local file, https URL or data URL)
 * into the data URL Vrigo stores in `cover.customCoverImage`.
 */

import fs from 'fs'
import path from 'path'
import { sanitizeSvgSymbol } from '../../../shared/svg/sanitizeSvg'

const MAX_SVG_BYTES = 400 * 1024
const MAX_SOURCE_BYTES = 15 * 1024 * 1024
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
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf-8').toString('base64')}`
}

export function sniffImageMime(buf: Buffer): 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif' | null {
  if (buf.length < 12) return null
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png'
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg'
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp'
  if (buf.toString('ascii', 0, 4) === 'GIF8') return 'image/gif'
  return null
}

async function readSource(source: string): Promise<Buffer> {
  const dataMatch = /^data:image\/[\w.+-]+;base64,(.+)$/s.exec(source)
  if (dataMatch) return Buffer.from(dataMatch[1], 'base64')

  if (/^https:\/\//i.test(source)) {
    const res = await fetch(source, { signal: AbortSignal.timeout(20_000) })
    if (!res.ok) throw new Error(`The cover image could not be downloaded (HTTP ${res.status}).`)
    if (Number(res.headers.get('content-length') || 0) > MAX_SOURCE_BYTES) throw new Error('The cover image is too large (max 15 MB).')
    return Buffer.from(await res.arrayBuffer())
  }

  if (path.isAbsolute(source) && /\.(png|jpe?g|webp|gif)$/i.test(source)) {
    // UNC paths would make Windows open a network connection to an arbitrary host.
    if (/^[\\/]{2}/.test(source)) throw new Error('Network paths are not allowed for cover images.')
    const stat = await fs.promises.stat(source).catch(() => null)
    if (!stat?.isFile()) throw new Error(`Cover image file not found: ${source}`)
    if (stat.size > MAX_SOURCE_BYTES) throw new Error('The cover image is too large (max 15 MB).')
    return fs.promises.readFile(source)
  }

  throw new Error('image must be an absolute path to a png/jpg/webp/gif file, an https:// URL, or a data:image/...;base64 URL.')
}

/** Shrinks large pictures so they do not bloat the library index. Falls back to the original bytes. */
async function compact(buf: Buffer, mime: string): Promise<{ buf: Buffer; mime: string }> {
  if (mime !== 'image/png' && mime !== 'image/jpeg') return { buf, mime }
  try {
    const { nativeImage } = await import('electron')
    let img = nativeImage.createFromBuffer(buf)
    if (img.isEmpty()) return { buf, mime }
    if (img.getSize().height > MAX_HEIGHT) img = img.resize({ height: MAX_HEIGHT, quality: 'best' })
    const jpeg = img.toJPEG(86)
    return jpeg.length > 0 && jpeg.length < buf.length ? { buf: jpeg, mime: 'image/jpeg' } : { buf, mime }
  } catch {
    return { buf, mime }
  }
}

export async function imageToDataUrl(source: string): Promise<string> {
  const raw = await readSource(source)
  if (raw.length > MAX_SOURCE_BYTES) throw new Error('The cover image is too large (max 15 MB).')
  const mime = sniffImageMime(raw)
  if (!mime) throw new Error('The cover image is not a valid png, jpg, webp or gif file.')
  const out = await compact(raw, mime)
  if (out.buf.length > MAX_STORED_BYTES) throw new Error('The cover image is too large even after compression (max 3 MB). Use a smaller picture.')
  return `data:${out.mime};base64,${out.buf.toString('base64')}`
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
