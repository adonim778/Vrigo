import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import fs from 'fs'
import path from 'path'
import os from 'os'
import { SettingsService } from '../src/main/services/SettingsService'
import { AIFactory } from '../src/main/services/ai/AIFactory'
import { OllamaProvider } from '../src/main/services/ai/OllamaProvider'
import { AIService } from '../src/main/services/ai/AIService'
import { AIStreamChunk, VrigoSettings } from '../src/main/types'

describe('Vrigo AI Modernization Test Suite', () => {
  let testRoot: string

  beforeEach(async () => {
    testRoot = path.join(os.tmpdir(), `vrigo_ai_test_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`)
    fs.mkdirSync(testRoot, { recursive: true })
    vi.spyOn(SettingsService, 'getSettings').mockResolvedValue(SettingsService.getDefaultSettings())
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    try {
      if (fs.existsSync(testRoot)) {
        await fs.promises.rm(testRoot, { recursive: true, force: true })
      }
    } catch {
      // ignore
    }
  })

  it('1. Default AI settings configure Ollama with qwen3.5:9b, thinking and app control enabled', () => {
    const settings = SettingsService.getDefaultSettings()
    expect(settings.ai).toBeDefined()
    expect(settings.ai.provider).toBe('ollama')
    expect(settings.ai.model).toBe('qwen3.5:9b')
    expect(settings.ai.thinkingEnabled).toBe(true)
    expect(settings.ai.thinkingLevel).toBe('medium')
    expect(settings.ai.permissions).toBeDefined()
    expect(settings.ai.permissions?.allowDocumentEdit).toBe(true)
    expect(settings.ai.permissions?.allowAppControl).toBe(true)
  })

  it('2. AIFactory creates OllamaProvider and configures local endpoints', () => {
    const provider = AIFactory.createProvider({
      enabled: true,
      provider: 'ollama',
      model: 'qwen3.5:9b',
      endpoint: 'http://localhost:11434',
      thinkingEnabled: true,
      thinkingLevel: 'medium',
      permissions: { allowDocumentEdit: true, allowAppControl: false }
    })

    expect(provider).toBeInstanceOf(OllamaProvider)
    expect(provider.id).toBe('ollama')
    expect(provider.name).toContain('Ollama')
  })

  it('3. OllamaProvider listModels maps capabilities and prioritizes <=9B models', async () => {
    const provider = new OllamaProvider('http://localhost:11434', 'qwen3.5:9b')

    const originalFetch = global.fetch
    global.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/api/tags')) {
        return {
          ok: true,
          json: async () => ({
            models: [
              { name: 'llama3:70b', size: 40000000000, modified_at: '2026-09-01T00:00:00Z', details: { parameter_size: '70B' } },
              { name: 'gemma4:12b', size: 7500000000, modified_at: '2026-09-01T00:00:00Z', details: { parameter_size: '12B' } },
              { name: 'qwen3.5:9b', size: 5500000000, modified_at: '2026-09-01T00:00:00Z', details: { parameter_size: '9B' } },
              { name: 'qwen3.5:4b', size: 2500000000, modified_at: '2026-09-01T00:00:00Z', details: { parameter_size: '4B' } }
            ]
          })
        }
      }
      return { ok: false, status: 404 }
    }) as any

    try {
      const models = await provider.listModels()
      expect(models.length).toBe(4)

      // qwen3.5:9b should be prioritized first
      expect(models[0].name).toBe('qwen3.5:9b')
      expect(models[0].supportsThinking).toBe(true)

      const qwen4b = models.find((m) => m.name === 'qwen3.5:4b')
      expect(qwen4b).toBeDefined()
      expect(qwen4b?.supportsThinking).toBe(true)
    } finally {
      global.fetch = originalFetch
    }
  })

  it('4. OllamaProvider streams message chunks, captures native thinking, and separates output', async () => {
    const provider = new OllamaProvider('http://localhost:11434', 'qwen3.5:9b')

    const originalFetch = global.fetch
    const streamChunks = [
      JSON.stringify({ message: { role: 'assistant', content: '', thinking: 'Analiz ediliyor: Sahne tonu gergin...' }, done: false }),
      JSON.stringify({ message: { role: 'assistant', content: 'Karakterin ', thinking: '' }, done: false }),
      JSON.stringify({ message: { role: 'assistant', content: 'iç çatışması derinleşti.', thinking: '' }, done: false }),
      JSON.stringify({ message: { role: 'assistant', content: '' }, done: true })
    ]

    const readable = new ReadableStream({
      start(controller) {
        for (const chunk of streamChunks) {
          controller.enqueue(new TextEncoder().encode(chunk + '\n'))
        }
        controller.close()
      }
    })

    global.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/api/chat')) {
        return {
          ok: true,
          body: readable
        }
      }
      return { ok: false, status: 404 }
    }) as any

    const receivedChunks: AIStreamChunk[] = []

    try {
      const result = await provider.generateStream(
        [{ role: 'user', content: 'Bu sahneyi nasıl geliştirebilirim?' }],
        undefined,
        (chunk) => {
          receivedChunks.push({
            sessionId: 'test',
            content: chunk.content,
            thinking: chunk.thinking,
            done: chunk.done
          })
        },
        { thinking: true }
      )

      expect(result.text).toBe('Karakterin iç çatışması derinleşti.')
      expect(result.thinking).toContain('Analiz ediliyor: Sahne tonu gergin...')
      expect(receivedChunks.some((c) => Boolean(c.thinking))).toBe(true)
      expect(receivedChunks.some((c) => c.content === 'Karakterin ')).toBe(true)
    } finally {
      global.fetch = originalFetch
    }
  })

  it('5. AIService extracts structured action proposals without direct mutation', async () => {
    const responseWithAction = `İşte önerdiğim geliştirilmiş metin:

\`\`\`action
{
  "action": "replace_text",
  "title": "Diyaloğu güçlendir",
  "target": "selection",
  "originalText": "Kapıyı açtı ve odaya girdi.",
  "newText": "Kapının pirinç kolunu tereddütle çevirdi; loş odadan gelen koku tanıdıktı.",
  "reason": "Duyusal detaylar ve gerilim eklendi."
}
\`\`\`

Umarım bu ton sahneye daha iyi uyar.`

    const originalFetch = global.fetch
    global.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/api/tags')) {
        return { ok: true, json: async () => ({ models: [] }) }
      }
      if (url.includes('/api/chat')) {
        const readable = new ReadableStream({
          start(controller) {
            controller.enqueue(
              new TextEncoder().encode(
                JSON.stringify({ message: { role: 'assistant', content: responseWithAction }, done: true }) + '\n'
              )
            )
            controller.close()
          }
        })
        return { ok: true, body: readable }
      }
      return { ok: false, status: 404 }
    }) as any

    let proposalFound: any = null
    const sessionId = 'test-session-proposal'

    try {
      await AIService.streamChat(
        sessionId,
        [{ id: 'msg1', role: 'user', content: 'Metni düzelt', timestamp: new Date().toISOString() }],
        {
          chapterTitle: 'Bölüm 1',
          sceneTitle: 'Giriş',
          synopsis: 'Kahramanın dönüşü',
          povCharacter: 'Ahmet',
          location: 'Konağın Girişi',
          fullText: 'Kapıyı açtı ve odaya girdi.'
        },
        (chunk) => {
          if (chunk.proposal) {
            proposalFound = chunk.proposal
          }
        }
      )

      expect(proposalFound).not.toBeNull()
      expect(proposalFound.actionName).toBe('replace_text')
      expect(proposalFound.diff.original).toBe('Kapıyı açtı ve odaya girdi.')
      expect(proposalFound.diff.suggested).toContain('pirinç kolunu')
    } finally {
      global.fetch = originalFetch
    }
  })

  it('6. Aborting an active stream cleanly stops generation', async () => {
    const sessionId = 'test-session-abort'
    let fetchCalled = false

    const originalFetch = global.fetch
    global.fetch = vi.fn().mockImplementation(async (_url: string, init?: any) => {
      fetchCalled = true
      const signal: AbortSignal = init?.signal
      return {
        ok: true,
        body: new ReadableStream({
          start(controller) {
            if (signal?.aborted) {
              const err = new Error('The operation was aborted')
              err.name = 'AbortError'
              controller.error(err)
              return
            }
            signal?.addEventListener('abort', () => {
              const err = new Error('The operation was aborted')
              err.name = 'AbortError'
              controller.error(err)
            })
            controller.enqueue(
              new TextEncoder().encode(
                JSON.stringify({ message: { role: 'assistant', content: 'Başlangıç...' }, done: false }) + '\n'
              )
            )
          }
        })
      }
    }) as any

    try {
      const streamPromise = AIService.streamChat(
        sessionId,
        [{ id: 'msg2', role: 'user', content: 'Uzun bir hikaye anlat', timestamp: new Date().toISOString() }],
        undefined,
        () => {}
      )

      await new Promise((r) => setTimeout(r, 10))

      AIService.abortStream(sessionId)

      const result = await streamPromise
      expect(fetchCalled).toBe(true)
      expect(result).toBeDefined()
    } finally {
      global.fetch = originalFetch
    }
  })

  it('7. Permission checks: document edit and app control permissions are strictly respected', async () => {
    // Custom settings with allowDocumentEdit = false
    const restrictedSettings: VrigoSettings = {
      ...SettingsService.getDefaultSettings(),
      ai: {
        ...SettingsService.getDefaultSettings().ai,
        permissions: {
          allowDocumentEdit: false,
          allowAppControl: false
        }
      }
    }
    vi.spyOn(SettingsService, 'getSettings').mockResolvedValue(restrictedSettings)

    const responseWithAction = `\`\`\`action
{
  "action": "replace_text",
  "title": "Düzelt",
  "original": "eski",
  "suggested": "yeni"
}
\`\`\``

    const originalFetch = global.fetch
    global.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/api/tags')) {
        return { ok: true, json: async () => ({ models: [] }) }
      }
      if (url.includes('/api/chat')) {
        return {
          ok: true,
          body: new ReadableStream({
            start(c) {
              c.enqueue(new TextEncoder().encode(JSON.stringify({ message: { role: 'assistant', content: responseWithAction }, done: true }) + '\n'))
              c.close()
            }
          })
        }
      }
      return { ok: false, status: 404 }
    }) as any

    try {
      const result = await AIService.streamChat(
        'sess-perm-test',
        [{ id: 'msg-perm', role: 'user', content: 'Değiştir', timestamp: new Date().toISOString() }]
      )

      // When document edit is disabled, proposal MUST be undefined
      expect(result.proposal).toBeUndefined()
    } finally {
      global.fetch = originalFetch
    }
  })

  it('8. AI unconfigured / disabled state rejects calls gracefully without network requests', async () => {
    const disabledSettings: VrigoSettings = {
      ...SettingsService.getDefaultSettings(),
      ai: {
        ...SettingsService.getDefaultSettings().ai,
        enabled: false
      }
    }
    vi.spyOn(SettingsService, 'getSettings').mockResolvedValue(disabledSettings)

    const fetchSpy = vi.fn()
    const originalFetch = global.fetch
    global.fetch = fetchSpy as any

    try {
      await expect(
        AIService.streamChat('sess-disabled', [
          { id: 'msg-dis', role: 'user', content: 'test', timestamp: new Date().toISOString() }
        ])
      ).rejects.toThrow(/kapalı/i)

      expect(fetchSpy).not.toHaveBeenCalled()
    } finally {
      global.fetch = originalFetch
    }
  })

  it('9. Ollama connection failure yields clean error without crashing application', async () => {
    const originalFetch = global.fetch
    // Simulate connection refused / offline
    global.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/api/tags')) {
        return { ok: false, status: 503 }
      }
      return { ok: false, status: 503 }
    }) as any

    try {
      await expect(
        AIService.streamChat('sess-conn-fail', [
          { id: 'msg-fail', role: 'user', content: 'Merhaba', timestamp: new Date().toISOString() }
        ])
      ).rejects.toThrow(/Ollama'ya bağlanılamadı/i)
    } finally {
      global.fetch = originalFetch
    }
  })

  it('10. quickFixText executes grammar fix via AI provider without style distortion', async () => {
    const originalFetch = global.fetch
    global.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/api/tags')) {
        return { ok: true, json: async () => ({ models: [{ name: 'qwen3.5:9b' }] }) }
      }
      if (url.includes('/api/chat')) {
        const readable = new ReadableStream({
          start(controller) {
            controller.enqueue(
              new TextEncoder().encode(
                JSON.stringify({ message: { role: 'assistant', content: 'Ahmet kapıyı açtı ve içeri girdi.' }, done: true }) + '\n'
              )
            )
            controller.close()
          }
        })
        return { ok: true, body: readable }
      }
      return { ok: false }
    }) as any

    try {
      const fixed = await AIService.quickFixText('ahmet kapıyı açtı ve içeri girdii.')
      expect(fixed).toBe('Ahmet kapıyı açtı ve içeri girdi.')
    } finally {
      global.fetch = originalFetch
    }
  })

  it('11. extractCharacterEvidence extracts facts without hallucination', async () => {
    const originalFetch = global.fetch
    const charJson = JSON.stringify({
      name: 'Mert',
      role: 'Kaptan',
      appearance: 'Geniş omuzlu, gümüş sakallı',
      description: 'Gemiye yıllarını vermiş tecrübeli bir denizci.',
      aliases: ['İhtiyar Kurt'],
      tags: ['Denizci']
    })

    global.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/api/tags')) {
        return { ok: true, json: async () => ({ models: [{ name: 'qwen3.5:9b' }] }) }
      }
      if (url.includes('/api/chat')) {
        const readable = new ReadableStream({
          start(controller) {
            controller.enqueue(
              new TextEncoder().encode(
                JSON.stringify({ message: { role: 'assistant', content: charJson }, done: true }) + '\n'
              )
            )
            controller.close()
          }
        })
        return { ok: true, body: readable }
      }
      return { ok: false }
    }) as any

    try {
      const evidence = await AIService.extractCharacterEvidence(
        'Kaptan Mert dümenin başına geçti. İhtiyar Kurt lakaplı bu adamın gümüş sakalları rüzgarda uçuşuyordu.',
        'Mert'
      )

      expect(evidence.name).toBe('Mert')
      expect(evidence.role).toBe('Kaptan')
      expect(evidence.appearance).toContain('gümüş sakallı')
      expect(evidence.aliases).toContain('İhtiyar Kurt')
    } finally {
      global.fetch = originalFetch
    }
  })

  it('12. parseActionProposal recognizes replace vs append intent', () => {
    const replaceProposal = AIService.parseActionProposal(
      'İşte önerilen düzeltme:\n```action\n{\n  "action": "replace_text",\n  "newText": "Kapı yavaşça aralandı."\n}\n```'
    )
    expect(replaceProposal).toBeDefined()
    expect(replaceProposal?.actionName).toBe('replace_text')
    expect(replaceProposal?.targetMode).toBe('replace')
    expect(replaceProposal?.diff?.suggested).toBe('Kapı yavaşça aralandı.')

    const appendProposal = AIService.parseActionProposal(
      'Devamı şöyle olabilir:\n```action\n{\n  "action": "append_text",\n  "newText": "Gece karanlığı şehri bütünüyle sardı."\n}\n```'
    )
    expect(appendProposal).toBeDefined()
    expect(appendProposal?.actionName).toBe('append_text')
    expect(appendProposal?.targetMode).toBe('append')
    expect(appendProposal?.diff?.suggested).toBe('Gece karanlığı şehri bütünüyle sardı.')
  })
})
