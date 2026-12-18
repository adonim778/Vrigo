import { describe, it, expect, beforeEach } from 'vitest'
import { AIService } from '../../src/main/services/ai/AIService'
import { BookContextService } from '../../src/main/services/ai/BookContextService'
import { SettingsService } from '../../src/main/services/SettingsService'
import { ProjectData, AIChatMessage, AIStreamChunk } from '../../src/main/types'

describe('End-to-End Real Model Verification: Qwen 3.5 9B & Gemma 4 12B', () => {
  const testProject: ProjectData = {
    metadata: {
      id: 'proj_matrix_1',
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
      { id: 'chap_1', projectId: 'proj_matrix_1', title: 'Bölüm 1: Sisli Sokak', order: 0, createdAt: '', updatedAt: '' }
    ],
    scenes: {
      chap_1: [
        {
          id: 'scene_1',
          chapterId: 'chap_1',
          title: 'Merve ile Karşılaşma',
          body: 'Kahvaltı yaparken sabah Merve geldi. Yağmur damlaları pencereye çarpıyordu. Merve tereddütle kapıda durdu ve Ahmet’in yüzüne baktı. "Konuşmamız gereken şeyler var," dedi titreyen bir sesle.',
          synopsis: 'Merve sabah beklenmedik bir şekilde gelir.',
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

  describe('Model: qwen3.5:9b', () => {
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

    it('Qwen - Edit Request: Produces an Action Proposal Card with diff', async () => {
      const selectedText = 'Merve tereddütle kapıda durdu ve Ahmet’in yüzüne baktı. "Konuşmamız gereken şeyler var," dedi titreyen bir sesle.'
      const userPrompt = 'Merve\'nin buradaki tepkisini biraz daha kırgın ve mesafeli yap'

      const docContext = BookContextService.buildContext({
        project: testProject,
        activeChapterId: 'chap_1',
        activeSceneId: 'scene_1',
        selectedText,
        userPrompt
      })

      const messages: AIChatMessage[] = [
        {
          id: 'msg_qwen_edit',
          role: 'user',
          content: userPrompt,
          timestamp: new Date().toISOString()
        }
      ]

      const chunks: AIStreamChunk[] = []
      const res = await AIService.streamChat(
        'sess_qwen_edit',
        messages,
        docContext,
        (chunk) => chunks.push(chunk)
      )

      console.log('Qwen Edit Raw Text Preview:\n', res.text.slice(0, 300))
      console.log('Qwen Proposal Output:\n', JSON.stringify(res.proposal, null, 2))

      expect(res.proposal).toBeDefined()
      expect(res.proposal?.type).toBe('document_edit')
      expect(res.proposal?.diff?.suggested).toBeDefined()
      expect(res.proposal?.diff?.suggested.length).toBeGreaterThan(10)
      expect(res.proposal?.status).toBe('pending')
    }, 180000)

    it('Qwen - Pure Analysis Request: Does NOT produce an Action Proposal Card', async () => {
      const userPrompt = 'Bu sahne hakkında ne düşünüyorsun?'

      const docContext = BookContextService.buildContext({
        project: testProject,
        activeChapterId: 'chap_1',
        activeSceneId: 'scene_1',
        selectedText: undefined,
        userPrompt
      })

      const messages: AIChatMessage[] = [
        {
          id: 'msg_qwen_analysis',
          role: 'user',
          content: userPrompt,
          timestamp: new Date().toISOString()
        }
      ]

      const chunks: AIStreamChunk[] = []
      const res = await AIService.streamChat(
        'sess_qwen_analysis',
        messages,
        docContext,
        (chunk) => chunks.push(chunk)
      )

      console.log('Qwen Analysis Text Preview:\n', res.text.slice(0, 200))
      expect(res.proposal).toBeUndefined()
    }, 180000)
  })

  describe('Model: gemma4:12b', () => {
    beforeEach(async () => {
      await SettingsService.updateSettings({
        ai: {
          enabled: true,
          provider: 'ollama',
          model: 'gemma4:12b',
          thinkingEnabled: true
        }
      })
    })

    it('Gemma - Edit Request: Reliably produces an Action Proposal Card with diff', async () => {
      const selectedText = 'Merve tereddütle kapıda durdu ve Ahmet’in yüzüne baktı. "Konuşmamız gereken şeyler var," dedi titreyen bir sesle.'
      const userPrompt = 'Merve\'nin buradaki tepkisini biraz daha kırgın ve mesafeli yap'

      const docContext = BookContextService.buildContext({
        project: testProject,
        activeChapterId: 'chap_1',
        activeSceneId: 'scene_1',
        selectedText,
        userPrompt
      })

      const messages: AIChatMessage[] = [
        {
          id: 'msg_gemma_edit',
          role: 'user',
          content: userPrompt,
          timestamp: new Date().toISOString()
        }
      ]

      const chunks: AIStreamChunk[] = []
      const res = await AIService.streamChat(
        'sess_gemma_edit',
        messages,
        docContext,
        (chunk) => chunks.push(chunk)
      )

      console.log('Gemma Edit Raw Text Preview:\n', res.text.slice(0, 300))
      console.log('Gemma Proposal Output:\n', JSON.stringify(res.proposal, null, 2))

      expect(res.proposal).toBeDefined()
      expect(res.proposal?.type).toBe('document_edit')
      expect(res.proposal?.diff?.suggested).toBeDefined()
      expect(res.proposal?.diff?.suggested.length).toBeGreaterThan(10)
      expect(res.proposal?.status).toBe('pending')
    }, 300000)

    it('Gemma - Pure Analysis Request: Does NOT produce an Action Proposal Card', async () => {
      const userPrompt = 'Bu sahne hakkında ne düşünüyorsun?'

      const docContext = BookContextService.buildContext({
        project: testProject,
        activeChapterId: 'chap_1',
        activeSceneId: 'scene_1',
        selectedText: undefined,
        userPrompt
      })

      const messages: AIChatMessage[] = [
        {
          id: 'msg_gemma_analysis',
          role: 'user',
          content: userPrompt,
          timestamp: new Date().toISOString()
        }
      ]

      const chunks: AIStreamChunk[] = []
      const res = await AIService.streamChat(
        'sess_gemma_analysis',
        messages,
        docContext,
        (chunk) => chunks.push(chunk)
      )

      console.log('Gemma Analysis Text Preview:\n', res.text.slice(0, 200))
      expect(res.proposal).toBeUndefined()
    }, 300000)
  })
})
