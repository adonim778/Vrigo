import { AIModelInfo } from '../../../shared/types'

export interface GenerateOptions {
  temperature?: number
  maxTokens?: number
  thinking?: boolean
  thinkingBudget?: number
  signal?: AbortSignal
}

export interface ChatMessageParam {
  role: 'user' | 'assistant' | 'system'
  content: string
}

export type StreamChunkHandler = (chunk: { content?: string; thinking?: string; done: boolean }) => void

export interface AIProvider {
  readonly id: string
  readonly name: string
  generateText(prompt: string, systemPrompt?: string, options?: GenerateOptions): Promise<string>
  generateStream?(
    messages: ChatMessageParam[],
    systemPrompt?: string,
    onChunk?: StreamChunkHandler,
    options?: GenerateOptions
  ): Promise<{ text: string; thinking?: string }>
  listModels?(): Promise<AIModelInfo[]>
  testConnection(): Promise<boolean>
}
