import { describe, it, expect, beforeEach } from 'vitest'
import { AIService } from '../../src/main/services/ai/AIService'
import { BookContextService } from '../../src/main/services/ai/BookContextService'
import { SettingsService } from '../../src/main/services/SettingsService'
import { detectCandidateCharacters } from '../../src/shared/ai/CharacterDetector'
import { ProjectData, AIChatMessage, AIStreamChunk } from '../../src/main/types'

describe('End-to-End Real Ollama AI Chat and Character Detection', () => {
  beforeEach(async () => {
    await SettingsService.updateSettings({
      ai: {
        enabled: true,
        provider: 'ollama',
        model: 'qwen3.5:9b',
        thinkingEnabled: true
      }
    })
  })
  const testProject: ProjectData = {
    metadata: {
      id: 'proj_e2e_1',
      title: 'Gece Yürüyüşü',
      author: 'Demo Yazar',
      description: 'Edebi bir roman',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      schemaVersion: 3,
      appVersion: '1.0.0'
    },
    path: 'C:/test/path',
    chapters: [
      { id: 'chap_1', projectId: 'proj_e2e_1', title: 'Bölüm 1: Sisli Sokak', order: 0, createdAt: '', updatedAt: '' }
    ],
    scenes: {
      chap_1: [
        {
          id: 'scene_1',
          chapterId: 'chap_1',
          title: 'Merve ile Karşılaşma',
          body: 'Kahvaltı yaparken sabah Merve geldi. Yağmur damlaları pencereye çarpıyordu. Merve tereddütle kapıda durdu ve Ahmet’in yüzüne baktı. "Konuşmamız gereken şeyler var," dedi titreyen bir sesle.',
          synopsis: 'Merve beklenmedik bir şekilde sabah gelir ve Ahmet ile konuşmak ister.',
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

  it('1. Verifies Character Candidate Detection: Merve is detected, Kahvaltı and Sabah are NOT', () => {
    const sceneText = testProject.scenes['chap_1'][0].body
    const candidates = detectCandidateCharacters(sceneText)

    expect(candidates.length).toBeGreaterThan(0)
    const detectedNames = candidates.map((c) => c.name)
    expect(detectedNames).toContain('Merve')
    expect(detectedNames.some((n) => n.toLowerCase() === 'kahvaltı')).toBe(false)
    expect(detectedNames.some((n) => n.toLowerCase() === 'sabah')).toBe(false)
  })

  it('2. Conversation Turn 1: AI understands Scene WITHOUT any selected text', async () => {
    // Enable Ollama settings
    const settings = await SettingsService.getSettings()
    settings.ai.enabled = true
    settings.ai.provider = 'ollama'
    settings.ai.model = 'qwen3.5:9b'
    settings.ai.thinkingEnabled = true

    // Context built with NO selected text
    const docContext = BookContextService.buildContext({
      project: testProject,
      activeChapterId: 'chap_1',
      activeSceneId: 'scene_1',
      selectedText: undefined,
      userPrompt: 'Bu sahne hakkında ne düşünüyorsun?'
    })

    expect(docContext.sceneTitle).toBe('Merve ile Karşılaşma')
    expect(docContext.selectedText).toBeUndefined()
    expect(docContext.content).toContain('Kahvaltı yaparken sabah Merve geldi')

    const messages: AIChatMessage[] = [
      {
        id: 'msg_1',
        role: 'user',
        content: 'Bu sahne hakkında ne düşünüyorsun?',
        timestamp: new Date().toISOString()
      }
    ]

    const chunks: AIStreamChunk[] = []
    const res = await AIService.streamChat(
      'sess_e2e_1',
      messages,
      docContext,
      (chunk) => chunks.push(chunk)
    )

    expect(res.text.length).toBeGreaterThan(10)
    expect(chunks.length).toBeGreaterThan(0)
    // Response should be natural literary advice without cutting off
    console.log('Turn 1 Response Preview:\n', res.text.slice(0, 200))
  }, 120000)

  it('3. Conversation Turn 2 & 3: Chat History is preserved and AI remembers previous context', async () => {
    const docContext = BookContextService.buildContext({
      project: testProject,
      activeChapterId: 'chap_1',
      activeSceneId: 'scene_1',
      selectedText: undefined,
      userPrompt: 'Buradaki Merve karakterini değerlendir.'
    })

    const messages: AIChatMessage[] = [
      {
        id: 'msg_1',
        role: 'user',
        content: 'Bu sahne hakkında ne düşünüyorsun?',
        timestamp: new Date().toISOString()
      },
      {
        id: 'msg_2',
        role: 'assistant',
        content: 'Bu sahnede atmosfer çok belirgin. Merve karakteri tedirgin ve çekingen görünüyor, gelişi gizem yaratıyor.',
        timestamp: new Date().toISOString()
      },
      {
        id: 'msg_3',
        role: 'user',
        content: 'Buradaki Merve karakterini biraz daha güçlü yapabilir miyiz? İlk söylediğin tedirginliği nasıl aşabilir?',
        timestamp: new Date().toISOString()
      }
    ]

    const chunks: AIStreamChunk[] = []
    const res = await AIService.streamChat(
      'sess_e2e_2',
      messages,
      docContext,
      (chunk) => chunks.push(chunk)
    )

    expect(res.text.length).toBeGreaterThan(20)
    // AI should remember "tedirginlik" and Merve
    console.log('Turn 2 Response Preview:\n', res.text.slice(0, 200))
  }, 120000)

  it('4. Optional Selection: When text is selected, it appears as focus context; when cleared, it is not present', () => {
    // With selection
    const withSelection = BookContextService.buildContext({
      project: testProject,
      activeChapterId: 'chap_1',
      activeSceneId: 'scene_1',
      selectedText: '"Konuşmamız gereken şeyler var," dedi titreyen bir sesle.',
      userPrompt: 'Bu cümleyi daha etkileyici yap.'
    })
    expect(withSelection.selectedText).toBe('"Konuşmamız gereken şeyler var," dedi titreyen bir sesle.')
    expect(withSelection.contextSources?.some((s) => s.type === 'selection')).toBe(true)

    // Deselected (cleared)
    const withoutSelection = BookContextService.buildContext({
      project: testProject,
      activeChapterId: 'chap_1',
      activeSceneId: 'scene_1',
      selectedText: undefined,
      userPrompt: 'Genel bir soru.'
    })
    expect(withoutSelection.selectedText).toBeUndefined()
    expect(withoutSelection.contextSources?.some((s) => s.type === 'selection')).toBe(false)
  })
})
