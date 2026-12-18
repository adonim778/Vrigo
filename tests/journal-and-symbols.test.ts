import { describe, it, expect, vi } from 'vitest'
import fs from 'fs'
import path from 'path'
import { AIService } from '../src/renderer/src/ai/AIService'
import { SettingsService, resetSettings } from './helpers/aiHost'
import { AIFactory } from '../src/renderer/src/ai/AIFactory'
import { BookCover } from '../src/shared/types'

describe('Agent 2 - Book Cover Journal Style, Symbols & AI Generation Tests', () => {
  it('1. BookCover type supports journal style, symbolColor, and customSvgSymbol', () => {
    const cover: BookCover = {
      color: 'espresso',
      style: 'journal',
      symbolColor: '#e5c158',
      customSvgSymbol: '<svg viewBox="0 0 24 24"><path d="M12 2L2 22h20L12 2z"/></svg>'
    }

    expect(cover.style).toBe('journal')
    expect(cover.symbolColor).toBe('#e5c158')
    expect(cover.customSvgSymbol).toContain('<svg')
  })

  it('2. AIService.generateCoverSymbol throws clear error when AI is not configured', async () => {
    // Mock settings with AI disabled
    vi.spyOn(SettingsService, 'getSettings').mockResolvedValueOnce({
      ai: {
        enabled: false,
        provider: 'ollama',
        model: 'llama3'
      }
    } as any)

    await expect(AIService.generateCoverSymbol('antik kılıç')).rejects.toThrow(
      'Yapay zekâ sağlayıcısı yapılandırılmamış. Lütfen Ayarlar > Yapay Zekâ menüsünden yapılandırın.'
    )
  })

  it('3. AIService.generateCoverSymbol generates sanitized 24x24 SVG when provider is active', async () => {
    vi.spyOn(SettingsService, 'getSettings').mockResolvedValueOnce({
      ai: {
        enabled: true,
        provider: 'custom',
        endpoint: 'http://localhost:11434',
        model: 'test-model'
      }
    } as any)

    const mockProvider = {
      id: 'custom',
      name: 'Custom Provider',
      generateText: vi.fn().mockResolvedValue(`\`\`\`xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor">
  <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
</svg>
\`\`\``),
      testConnection: vi.fn().mockResolvedValue(true)
    }

    vi.spyOn(AIFactory, 'createProvider').mockReturnValueOnce(mockProvider as any)

    const result = await AIService.generateCoverSymbol('kitap sembolü')
    expect(result).toContain('<svg')
    expect(result).toContain('viewBox="0 0 24 24"')
    expect(result).toContain('</svg>')
  })

  it('4. window.vrigoApi (api) defines generateCoverSymbol', () => {
    const bridge = fs.readFileSync(path.join(process.cwd(), 'src/renderer/src/bridge/vrigoApi.ts'), 'utf-8')
    expect(bridge).toContain('generateCoverSymbol:')
  })
})
