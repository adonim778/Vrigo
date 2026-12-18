import { describe, it, expect } from 'vitest'
import { sanitizeSvgSymbol } from '../src/shared/svg/sanitizeSvg'

const validSymbol =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M12 2 L 20 22 H4 Z"/></svg>'

describe('SVG symbol sanitizer (LLM output rendered via dangerouslySetInnerHTML)', () => {
  it('keeps a valid presentational symbol intact', () => {
    const out = sanitizeSvgSymbol(validSymbol)
    expect(out).not.toBeNull()
    expect(out).toContain('<path d="M12 2 L 20 22 H4 Z"/>')
    expect(out).toContain('viewBox="0 0 24 24"')
    expect(out).toContain('xmlns="http://www.w3.org/2000/svg"')
  })

  it('rejects non-string and markup-less input', () => {
    expect(sanitizeSvgSymbol(null)).toBeNull()
    expect(sanitizeSvgSymbol(undefined)).toBeNull()
    expect(sanitizeSvgSymbol(42)).toBeNull()
    expect(sanitizeSvgSymbol('lorem ipsum dolor')).toBeNull()
  })

  it('strips embedded script tags and their content', () => {
    const evil = '<svg viewBox="0 0 24 24"><script>alert("xss")</script><path d="M0 0"/></svg>'
    const out = sanitizeSvgSymbol(evil)!
    expect(out).not.toContain('script')
    expect(out).not.toContain('alert')
    expect(out).toContain('<path d="M0 0"/>')
  })

  it('strips all inline event handlers, including invented ones', () => {
    const evil =
      '<svg viewBox="0 0 24 24" onload="alert(1)"><circle onclick="alert(2)" on-animationstart="x" cx="5" r="3"/></svg>'
    const out = sanitizeSvgSymbol(evil)!
    expect(out).not.toContain('onload')
    expect(out).not.toContain('onclick')
    expect(out).not.toContain('on-animationstart')
    expect(out).toContain('<circle cx="5" r="3"/>')
  })

  it('removes foreignObject entirely, including its HTML payload', () => {
    const evil = '<svg viewBox="0 0 24 24"><foreignObject><body><img src=x onerror=alert(1)></body></foreignObject><rect width="8" height="8"/></svg>'
    const out = sanitizeSvgSymbol(evil)!
    expect(out).not.toContain('foreignObject')
    expect(out).not.toContain('body')
    expect(out).not.toContain('<img')
    expect(out).toContain('<rect width="8" height="8"/>')
  })

  it('blocks javascript: and data: hrefs on use/link stops', () => {
    const evil =
      '<svg viewBox="0 0 24 24"><use href="javascript:alert(1)"/><use xlink:href="javascript:alert(2)"/><stop stop-color="red"/></svg>'
    const out = sanitizeSvgSymbol(evil)!
    expect(out).not.toContain('javascript:')
    expect(out).not.toContain('href')
  })

  it('allows same-document href anchors but blocks network references', () => {
    const mixed =
      '<svg viewBox="0 0 24 24"><use href="#clipA"/><use href="https://evil.example/steal"/><use xlink:href="data:text/html,x"/></svg>'
    const out = sanitizeSvgSymbol(mixed)!
    expect(out).toContain('href="#clipA"')
    expect(out).not.toContain('https://')
    expect(out).not.toContain('data:')
  })

  it('drops external <image>/<iframe>/<object>/<embed> resources', () => {
    const evil =
      '<svg viewBox="0 0 24 24"><image href="https://tracking.example/pixel.png"/><iframe src="https://evil.example"></iframe><object data="x"></object><embed src="x"/><path d="M0 0"/></svg>'
    const out = sanitizeSvgSymbol(evil)!
    expect(out).not.toContain('image')
    expect(out).not.toContain('iframe')
    expect(out).not.toContain('object')
    expect(out).not.toContain('embed')
    expect(out).not.toContain('https://')
    expect(out).toContain('<path d="M0 0"/>')
  })

  it('strips inline style attributes and style elements', () => {
    const evil =
      '<svg viewBox="0 0 24 24"><style>.x{background:url(javascript:alert(1))}</style><path d="M0 0" style="animation: none; background-image:url(https://evil.example)"/></svg>'
    const out = sanitizeSvgSymbol(evil)!
    expect(out).not.toContain('style')
    expect(out).not.toContain('javascript:')
    expect(out).not.toContain('evil.example')
    expect(out).toContain('<path d="M0 0"/>')
  })

  it('removes comments and raw text nodes', () => {
    const evil = '<svg viewBox="0 0 24 24"><!--<img src=x onerror=alert(1)>--><path d="M0 0"/>payload<script>x</script></svg>'
    const out = sanitizeSvgSymbol(evil)!
    expect(out).not.toContain('<!')
    expect(out).not.toContain('<img')
    expect(out).not.toContain('payload')
    expect(out).not.toContain('x</script>')
  })

  it('keeps local gradient references but rejects external url() paints', () => {
    const mixed =
      '<svg viewBox="0 0 24 24"><defs><linearGradient id="g"><stop stop-color="#d4af37"/></linearGradient></defs>' +
      '<path fill="url(#g)" d="M0 0"/><path stroke="url(https://evil.example/f)" d="M1 1"/></svg>'
    const out = sanitizeSvgSymbol(mixed)!
    expect(out).toContain('fill="url(#g)"')
    expect(out).not.toContain('https://')
    expect(out).toContain('stop-color="#d4af37"')
  })

  it('preserves plain color values used by real AI symbols', () => {
    const colored =
      '<svg viewBox="0 0 24 24" fill="none"><path d="M0 0" fill="#d4af37"/><path d="M1 1" fill="rgb(212, 175, 55)" stroke="currentColor"/></svg>'
    const out = sanitizeSvgSymbol(colored)!
    expect(out).toContain('fill="#d4af37"')
    expect(out).toContain('fill="rgb(212, 175, 55)"')
    expect(out).toContain('stroke="currentColor"')
  })

  it('balances unclosed tags so output stays well-formed', () => {
    const broken = '<svg viewBox="0 0 24 24"><path d="M0 0"/><g transform="scale(2)">'
    const out = sanitizeSvgSymbol(broken)!
    expect(out.startsWith('<svg')).toBe(true)
    expect(out.endsWith('</g></svg>')).toBe(true)
  })

  it('emits self-closed elements unchanged in shape', () => {
    const svg = '<svg viewBox="0 0 24 24"><circle cx="5" cy="5" r="4"/><rect x="1" y="1" width="6" height="6"/></svg>'
    const out = sanitizeSvgSymbol(svg)!
    expect(out).toContain('<circle cx="5" cy="5" r="4"/>')
    expect(out).toContain('<rect x="1" y="1" width="6" height="6"/>')
    expect(out.endsWith('</svg>')).toBe(true)
  })

  it('extracts the first svg block even when prefixed by LLM chatter', () => {
    const chatty = 'Sure! Here is your symbol:\n' + validSymbol + '\nRegards, the model.'
    const out = sanitizeSvgSymbol(chatty)!
    expect(out.startsWith('<svg')).toBe(true)
    expect(out.endsWith('</svg>')).toBe(true)
    expect(out).toContain('<path')
  })
})
