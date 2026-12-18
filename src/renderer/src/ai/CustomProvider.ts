import { AIProvider, GenerateOptions, ChatMessageParam, StreamChunkHandler } from './AIProvider'
import { OpenAIProvider } from './OpenAIProvider'
import { AIModelInfo } from '../../../shared/types'

export class CustomProvider implements AIProvider {
  readonly id = 'custom'
  readonly name = 'Custom Endpoint'
  private inner: OpenAIProvider

  constructor(endpoint: string, apiKey: string = '', model: string = 'default') {
    this.inner = new OpenAIProvider(apiKey, model, endpoint)
  }

  async generateStream(
    messages: ChatMessageParam[],
    systemPrompt?: string,
    onChunk?: StreamChunkHandler,
    options?: GenerateOptions
  ): Promise<{ text: string; thinking?: string }> {
    return this.inner.generateStream(messages, systemPrompt, onChunk, options)
  }

  async generateText(prompt: string, systemPrompt?: string, options?: GenerateOptions): Promise<string> {
    return this.inner.generateText(prompt, systemPrompt, options)
  }

  async listModels(): Promise<AIModelInfo[]> {
    return this.inner.listModels()
  }

  async testConnection(): Promise<boolean> {
    return this.inner.testConnection()
  }
}
