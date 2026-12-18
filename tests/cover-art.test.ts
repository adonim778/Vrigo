import { describe, it, expect, vi } from 'vitest'
import { svgToDataUrl, resolveCoverArgs, imageToDataUrl } from '../src/renderer/src/services/coverImage'

const decode = (url: string) => Buffer.from(url.split(',')[1], 'base64').toString()

describe('cover artwork from an AI client', () => {
  it('keeps drawings written with single quotes or style attributes', () => {
    const url = svgToDataUrl(`<svg viewBox='0 0 600 900'><rect width='600' height='900' style='fill:#123456;opacity:0.9'/></svg>`)
    const svg = Buffer.from(url.split(',')[1], 'base64').toString()
    expect(svg).toContain('fill="#123456"')
    expect(svg).toContain('width="600"')
    expect(svg).not.toContain('style=')
  })

  it('tells the client when a drawing would come out empty', () => {
    expect(() => svgToDataUrl('<svg><text>Kapak</text></svg>')).toThrow(/nothing to draw/)
  })

  it('turns an SVG drawing into a standalone XML data URL with case-correct gradients', () => {
    const svg = decode(
      svgToDataUrl(
        '<svg viewBox="0 0 600 900"><defs><linearGradient id="g"><stop offset="0" stop-color="#111"/></linearGradient></defs><rect width="600" height="900" fill="url(#g)"/></svg>'
      )
    )
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"')
    expect(svg).toContain('<linearGradient id="g">')
    expect(svg).toContain('</linearGradient>')
    expect(svg).toContain('fill="url(#g)"')
  })

  it('strips scripts and event handlers from the drawing', () => {
    const svg = decode(svgToDataUrl('<svg onload="alert(1)"><script>alert(2)</script><rect onclick="x()" width="5" height="5"/></svg>'))
    expect(svg).not.toMatch(/script|onload|onclick|alert/)
  })

  it('replaces svg with customCoverImage and keeps the other fields', async () => {
    const out = await resolveCoverArgs({ color: 'noir', svg: '<svg><rect width="1" height="1"/></svg>' })
    expect(out.color).toBe('noir')
    expect(out.svg).toBeUndefined()
    expect(out.customCoverImage).toMatch(/^data:image\/svg\+xml;base64,/)
  })

  it('asks the Rust side for files and links, and keeps its refusal', async () => {
    const readImage = vi.fn(async (source: string) =>
      source.endsWith('.png')
        ? { success: true, data: 'data:image/png;base64,iVBORw0KGgo=' }
        : { success: false, error: 'Network paths are not allowed for cover images.' }
    )
    ;(window as any).vrigoApi = { mcp: { readImage } }
    expect(await imageToDataUrl('C:\\kapak.png')).toContain('data:image/png;base64,')
    await expect(imageToDataUrl('\\\\sunucu\\kapak')).rejects.toThrow(/Network paths/)
    expect(readImage).toHaveBeenCalledTimes(2)
  })

  it('refuses a picture that stays too large', async () => {
    const huge = 'data:image/webp;base64,' + 'A'.repeat(4_200_000)
    await expect(imageToDataUrl(huge)).rejects.toThrow(/too large/)
  })
})
