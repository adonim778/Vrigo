import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { BookContextService } from '../src/main/services/ai/BookContextService'
import { AIService } from '../src/main/services/ai/AIService'
import { SettingsService } from '../src/main/services/SettingsService'
import { OllamaProvider } from '../src/main/services/ai/OllamaProvider'
import { ProjectData } from '../src/main/types'

describe('Vrigo AI Architecture: Book Context, Streaming & Writing Mode', () => {
  const mockProject: ProjectData = {
    metadata: {
      id: 'proj_mock_1',
      title: 'Karanlık ve Sis',
      author: 'Demo Yazar',
      description: 'Bir roman denemesi',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      schemaVersion: 3,
      appVersion: '1.0.0'
    },
    path: 'C:/fake/path',
    chapters: [
      { id: 'chap_1', projectId: 'proj_mock_1', title: 'Bölüm 01: Başlangıç', order: 0, createdAt: '', updatedAt: '' },
      { id: 'chap_2', projectId: 'proj_mock_1', title: 'Bölüm 02: İtiraf', order: 1, createdAt: '', updatedAt: '' }
    ],
    scenes: {
      chap_1: [
        {
          id: 'scene_1_1',
          chapterId: 'chap_1',
          title: 'Sisli Sokak',
          body: 'Yağmur damlaları eski kaldırımlara vururken Leyla paltosuna sarındı. Ahmet köşede bekliyordu.',
          synopsis: 'Leyla ile Ahmet sokakta karşılaşır.',
          status: 'draft',
          order: 0,
          povCharacterId: 'char_1',
          primaryLocationId: 'loc_1',
          characterIds: ['char_1', 'char_2'],
          createdAt: '',
          updatedAt: ''
        },
        {
          id: 'scene_1_2',
          chapterId: 'chap_1',
          title: 'Kütüphane Buluşması',
          body: 'Ahmet kütüphanenin tozlu rafları arasında eski bir mektup buldu.',
          synopsis: 'Ahmet gizemli mektubu bulur.',
          status: 'draft',
          order: 1,
          povCharacterId: 'char_2',
          createdAt: '',
          updatedAt: ''
        }
      ],
      chap_2: [
        {
          id: 'scene_2_1',
          chapterId: 'chap_2',
          title: 'Gece ve İtiraf',
          body: 'Odanın loş ışığında ikisi de sustu. Ahmet elini Leyla’nın omzuna koydu.',
          synopsis: 'Büyük itiraf anı.',
          status: 'draft',
          order: 0,
          povCharacterId: 'char_1',
          characterIds: ['char_1', 'char_2'],
          createdAt: '',
          updatedAt: ''
        }
      ]
    },
    characters: [
      {
        id: 'char_1',
        projectId: 'proj_mock_1',
        name: 'Leyla',
        role: 'Baş Karakter',
        aliases: ['Leyli'],
        description: 'Genç bir araştırmacı.',
        tags: [],
        createdAt: '',
        updatedAt: ''
      },
      {
        id: 'char_2',
        projectId: 'proj_mock_1',
        name: 'Ahmet',
        role: 'Mektup Sahibi',
        aliases: [],
        description: 'Eski kütüphaneci.',
        tags: [],
        createdAt: '',
        updatedAt: ''
      }
    ],
    characterRelationships: [],
    locations: [
      {
        id: 'loc_1',
        projectId: 'proj_mock_1',
        name: 'Tarihi Sokak',
        type: 'Dış Mekân',
        description: 'Eski taş binalarla çevrili ıslak sokak.',
        tags: [],
        createdAt: '',
        updatedAt: ''
      }
    ],
    ideas: [],
    notes: [],
    worldEntities: [],
    timelineEvents: []
  }

  it('1. BookContextService constructs full context without requiring text selection', () => {
    const context = BookContextService.buildContext({
      project: mockProject,
      activeChapterId: 'chap_1',
      activeSceneId: 'scene_1_1',
      selectedText: undefined,
      userPrompt: 'Ahmet bu sahnede ne yapmalı?'
    })

    expect(context.chapterTitle).toBe('Bölüm 01: Başlangıç')
    expect(context.sceneTitle).toBe('Sisli Sokak')
    expect(context.selectedText).toBeUndefined()
    expect(context.povCharacter).toBe('Leyla')
    expect(context.location).toBe('Tarihi Sokak')
    expect(context.nextSceneSummary).toContain('Ahmet gizemli mektubu bulur')

    // Sources citations
    expect(context.contextSources).toBeDefined()
    expect(context.contextSources?.some((s) => s.type === 'chapter')).toBe(true)
    expect(context.contextSources?.some((s) => s.type === 'scene')).toBe(true)
    expect(context.contextSources?.some((s) => s.type === 'character' && s.title === 'Ahmet')).toBe(true)
    expect(context.contextSources?.some((s) => s.type === 'location' && s.title === 'Tarihi Sokak')).toBe(true)
  })

  it('2. BookContextService detects Historical Chapter inquiry (e.g. Bölüm 1)', () => {
    const context = BookContextService.buildContext({
      project: mockProject,
      activeChapterId: 'chap_2',
      activeSceneId: 'scene_2_1',
      userPrompt: 'Bölüm 1 de Leyla ve Ahmet ne yapmıştı?'
    })

    expect(context.chapterTitle).toBe('Bölüm 02: İtiraf')
    // Should have retrieved chapter 1 scenes as part of the summary
    expect(context.previousSceneSummary).toContain('Bölüm 01: Başlangıç')
    expect(context.contextSources?.some((s) => s.type === 'chapter' && s.title.includes('Bölüm 01'))).toBe(true)
  })

  it('3. BookContextService formats prompt with sensory and manuscript boundaries', () => {
    const context = BookContextService.buildContext({
      project: mockProject,
      activeChapterId: 'chap_1',
      activeSceneId: 'scene_1_1'
    })

    const formatted = BookContextService.formatPromptContext(context, 'tr')
    expect(formatted).toContain('Geçerli Bölüm: "Bölüm 01: Başlangıç"')
    expect(formatted).toContain('Geçerli Sahne: "Sisli Sokak"')
    expect(formatted).toContain('Bakış Açısı (POV): Leyla')
    expect(formatted).toContain('Geçerli Sahne Metni:')
    expect(formatted).toContain('Yağmur damlaları')
  })

  it('4. Adult Fiction Writing Mode is persisted and injects adult romance instructions', async () => {
    const defaultSettings = SettingsService.getDefaultSettings()
    expect(defaultSettings.ai.writingMode).toBe('standard')

    // Simulate switching to adult_fiction
    const adultSettings = {
      ...defaultSettings,
      language: 'tr' as const,
      ai: {
        ...defaultSettings.ai,
        writingMode: 'adult_fiction' as const
      }
    }
    vi.spyOn(SettingsService, 'getSettings').mockResolvedValue(adultSettings)

    const chunks: any[] = []
    const fakeProvider = {
      id: 'ollama',
      name: 'Ollama',
      testConnection: async () => true,
      generateStream: vi.fn().mockImplementation(async (_msgs, sysPrompt, onChunk) => {
        expect(sysPrompt).toContain('[YAZARLIK MODU: YETİŞKİN KURGU & EDEBİYAT')
        expect(sysPrompt).toContain('tutku, romantizm')
        onChunk({ thinking: 'Sahnedeki yakınlığı edebi olarak kurguluyorum...', done: false })
        onChunk({ content: 'Ahmet fısıldadı: "Burada kalmanı istiyorum."', done: true })
        return { text: 'Ahmet fısıldadı: "Burada kalmanı istiyorum."', thinking: 'Sahnedeki yakınlığı edebi olarak kurguluyorum...' }
      })
    }

    const AIFactoryModule = await import('../src/main/services/ai/AIFactory')
    vi.spyOn(AIFactoryModule.AIFactory, 'createProvider').mockReturnValue(fakeProvider as any)

    const result = await AIService.streamChat(
      'test_sess_adult',
      [{ id: 'msg_test_1', role: 'user', content: 'Ahmet ve Leyla arasındaki gerilimi yaz', timestamp: new Date().toISOString() }],
      undefined,
      (chunk) => chunks.push(chunk)
    )

    expect(result.text).toBe('Ahmet fısıldadı: "Burada kalmanı istiyorum."')
    expect(chunks.length).toBeGreaterThan(0)
    expect(chunks.some((c) => c.thinking)).toBe(true)
    expect(chunks.some((c) => c.content)).toBe(true)
  })

  it('5. OllamaProvider handles <think> tag blocks and separates thinking from content', async () => {
    const provider = new OllamaProvider('http://localhost:11434', 'qwen3.5:9b')

    const originalFetch = global.fetch
    const streamPayloads = [
      JSON.stringify({ message: { content: '<think>Düşünüyorum: bu sahne yağmurlu' } }) + '\n',
      JSON.stringify({ message: { content: ' ve rüzgarlı olmalı.</think>Nihai edebi paragraf.' } }) + '\n',
      JSON.stringify({ done: true }) + '\n'
    ]

    let streamIndex = 0
    const mockStream = new ReadableStream({
      pull(controller) {
        if (streamIndex < streamPayloads.length) {
          controller.enqueue(new TextEncoder().encode(streamPayloads[streamIndex++]))
        } else {
          controller.close()
        }
      }
    })

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      body: mockStream
    }) as any

    try {
      const thinkingChunks: string[] = []
      const contentChunks: string[] = []

      const result = await provider.generateStream(
        [{ role: 'user', content: 'Yaz' }],
        undefined,
        (chunk) => {
          if (chunk.thinking) thinkingChunks.push(chunk.thinking)
          if (chunk.content) contentChunks.push(chunk.content)
        }
      )

      expect(result.thinking).toContain('bu sahne yağmurlu ve rüzgarlı olmalı.')
      expect(result.text).toBe('Nihai edebi paragraf.')
      expect(thinkingChunks.join('')).toContain('bu sahne yağmurlu')
      expect(contentChunks.join('')).toContain('Nihai edebi paragraf.')
    } finally {
      global.fetch = originalFetch
    }
  })
})
