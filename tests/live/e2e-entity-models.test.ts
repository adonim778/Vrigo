import { describe, it, expect } from 'vitest'
import { AIService } from '../../src/main/services/ai/AIService'
import { SettingsService } from '../../src/main/services/SettingsService'
import { BookContextService } from '../../src/main/services/ai/BookContextService'
import { ProjectData, AIChatMessage, AIStreamChunk } from '../../src/main/types'

describe('End-to-End Live Ollama Models: Entity Proposal Verification (Qwen & Gemma)', () => {
  const testProject: ProjectData = {
    metadata: {
      id: 'proj_e2e_ent',
      title: 'Sisler İçinde',
      author: 'Test Yazar',
      description: 'Sisler İçinde Romanı',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      schemaVersion: 3,
      appVersion: '1.0.0'
    },
    path: 'C:/test/path',
    chapters: [
      { id: 'chap_1', projectId: 'proj_e2e_ent', title: 'Bölüm 1', order: 0, createdAt: '', updatedAt: '' }
    ],
    scenes: {
      chap_1: [
        {
          id: 'scene_1',
          chapterId: 'chap_1',
          title: 'Giriş',
          body: 'Mert yağmurun altında durmuş, eski fotoğraf makinesine bakıyordu. Yirmi dokuz yaşındaydı ve yerel gazetede çalışıyordu.',
          synopsis: 'Mert yağmurda fotoğraf makinesine bakar.',
          status: 'draft',
          order: 0,
          createdAt: '',
          updatedAt: ''
        }
      ]
    },
    characters: [],
    characterRelationships: [],
    locations: [],
    ideas: [],
    notes: [],
    worldEntities: [],
    timelineEvents: []
  }

  it('1. Qwen 3.5 9B: Generates Character Entity Proposal Card for explicit character request', async () => {
    await SettingsService.updateSettings({
      ai: {
        enabled: true,
        provider: 'ollama',
        model: 'qwen3.5:9b',
        thinkingEnabled: false
      }
    })

    const userPrompt = 'Mert\'in karakter kartını metinden doldur'
    const messages: AIChatMessage[] = [
      {
        id: 'msg_u1',
        role: 'user',
        content: userPrompt,
        timestamp: new Date().toISOString()
      }
    ]

    const docContext = BookContextService.buildContext({
      project: testProject,
      activeChapterId: 'chap_1',
      activeSceneId: 'scene_1',
      userPrompt
    })

    let lastChunk: AIStreamChunk | null = null
    const result = await AIService.streamChat(
      'sess_qwen_ent',
      messages,
      docContext,
      (chunk) => {
        lastChunk = chunk
      }
    )

    console.log('[E2E Qwen Response Text]:\n', result.text.slice(0, 300))
    console.log('[E2E Qwen Entity Proposals]:', result.entityProposals)

    expect(result.entityProposals).toBeDefined()
    expect(result.entityProposals!.length).toBeGreaterThanOrEqual(1)
    const prop = result.entityProposals![0]
    expect(prop.entityType).toBe('character')
    expect(prop.name.toLowerCase()).toContain('mert')
    expect(prop.status).toBe('pending')
  }, 120000)

  it('2. Gemma 4 12B: Generates Location Entity Proposal Card for explicit location request', async () => {
    // Brief pause to allow GPU memory transition from prior model
    await new Promise((r) => setTimeout(r, 4000))

    await SettingsService.updateSettings({
      ai: {
        enabled: true,
        provider: 'ollama',
        model: 'gemma4:12b',
        thinkingEnabled: false
      }
    })

    const userPrompt = 'Yeni mekan: Sisli Orman adında tekinsiz bir mekan kartı oluştur'
    const messages: AIChatMessage[] = [
      {
        id: 'msg_u2',
        role: 'user',
        content: userPrompt,
        timestamp: new Date().toISOString()
      }
    ]

    const docContext = BookContextService.buildContext({
      project: testProject,
      activeChapterId: 'chap_1',
      activeSceneId: 'scene_1',
      userPrompt
    })

    let lastChunk: AIStreamChunk | null = null
    const result = await AIService.streamChat(
      'sess_gemma_ent',
      messages,
      docContext,
      (chunk) => {
        lastChunk = chunk
      }
    )

    console.log('[E2E Gemma Response Text]:\n', result.text.slice(0, 300))
    console.log('[E2E Gemma Entity Proposals]:', result.entityProposals)

    expect(result.entityProposals).toBeDefined()
    expect(result.entityProposals!.length).toBeGreaterThanOrEqual(1)
    const prop = result.entityProposals![0]
    expect(prop.entityType).toBe('location')
    expect(prop.name.toLowerCase()).toContain('sisli orman')
    expect(prop.status).toBe('pending')
  }, 180000)

  it('3. Pure Analysis Inquiry: Does NOT generate entity proposal card', async () => {
    await SettingsService.updateSettings({
      ai: {
        enabled: true,
        provider: 'ollama',
        model: 'qwen3.5:9b',
        thinkingEnabled: false
      }
    })

    const userPrompt = 'Bu sahne hakkında ne düşünüyorsun?'
    const messages: AIChatMessage[] = [
      {
        id: 'msg_u3',
        role: 'user',
        content: userPrompt,
        timestamp: new Date().toISOString()
      }
    ]

    const docContext = BookContextService.buildContext({
      project: testProject,
      activeChapterId: 'chap_1',
      activeSceneId: 'scene_1',
      userPrompt
    })

    const result = await AIService.streamChat(
      'sess_pure_analysis',
      messages,
      docContext
    )

    console.log('[E2E Pure Analysis Response]:\n', result.text.slice(0, 200))
    expect(result.entityProposals).toBeUndefined()
  }, 60000)
})
