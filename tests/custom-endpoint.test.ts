import { describe, it, expect, beforeAll } from 'vitest'
import { AIFactory } from '../src/main/services/ai/AIFactory'
import { CustomProvider } from '../src/main/services/ai/CustomProvider'
import { OpenAIProvider } from '../src/main/services/ai/OpenAIProvider'
import { setupAiNetwork } from '../src/main/services/ai/aiNetwork'

describe('Custom Endpoint Integration', () => {
  beforeAll(() => {
    setupAiNetwork()
  })

  it('normalizes base URLs correctly', () => {
    const provider1 = new OpenAIProvider('key', 'glm-5.3', 'https://llm.example.com/v1')
    const provider2 = new OpenAIProvider('key', 'glm-5.3', 'https://llm.example.com/v1/')
    const provider3 = new OpenAIProvider('key', 'glm-5.3', 'https://llm.example.com/v1/chat/completions')
    const provider4 = new OpenAIProvider('key', 'glm-5.3', 'https://llm.example.com/v1/chat/completions/')

    // Access protected getCleanBaseUrl via any cast for testing
    expect((provider1 as any).getCleanBaseUrl()).toBe('https://llm.example.com/v1')
    expect((provider2 as any).getCleanBaseUrl()).toBe('https://llm.example.com/v1')
    expect((provider3 as any).getCleanBaseUrl()).toBe('https://llm.example.com/v1')
    expect((provider4 as any).getCleanBaseUrl()).toBe('https://llm.example.com/v1')
  })

  it('AIFactory creates CustomProvider with OpenAIProvider methods delegated', () => {
    const provider = AIFactory.createProvider({
      enabled: true,
      provider: 'custom',
      endpoint: 'https://llm.example.com/v1',
      apiKey: 'test-key',
      model: 'glm-5.3'
    })

    expect(provider).toBeInstanceOf(CustomProvider)
    expect(typeof provider.generateStream).toBe('function')
    expect(typeof provider.listModels).toBe('function')
    expect(typeof provider.testConnection).toBe('function')
  })
})
