import { AIProvider, GenerateOptions, ChatMessageParam, StreamChunkHandler } from './AIProvider'
import { AIModelInfo } from '../../../shared/types'
import { aiHttpRequest } from './aiHttpClient'

export class OpenAIProvider implements AIProvider {
  readonly id = 'openai'
  readonly name = 'OpenAI'

  constructor(
    protected apiKey: string,
    protected model: string = 'gpt-4o-mini',
    protected baseUrl: string = 'https://api.openai.com/v1'
  ) {}

  protected getCleanBaseUrl(): string {
    return (this.baseUrl || 'https://api.openai.com/v1')
      .trim()
      .replace(/\/+$/, '')
      .replace(/\/chat\/completions\/?$/, '')
  }

  protected getHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    }
    if (this.apiKey && this.apiKey.trim().length > 0) {
      headers['Authorization'] = `Bearer ${this.apiKey.trim()}`
    }
    return headers
  }

  async generateStream(
    messages: ChatMessageParam[],
    systemPrompt?: string,
    onChunk?: StreamChunkHandler,
    options?: GenerateOptions
  ): Promise<{ text: string; thinking?: string }> {
    const cleanBase = this.getCleanBaseUrl()
    const url = `${cleanBase}/chat/completions`

    const formattedMessages: Array<{ role: string; content: string }> = []
    if (systemPrompt) {
      formattedMessages.push({ role: 'system', content: systemPrompt })
    }
    for (const msg of messages) {
      formattedMessages.push({ role: msg.role, content: msg.content })
    }

    const payload: any = {
      model: this.model || 'gpt-4o-mini',
      messages: formattedMessages,
      temperature: options?.temperature ?? 0.7,
      max_tokens: options?.maxTokens ?? 4096,
      stream: true
    }

    // Thinking / reasoning control for OpenAI-compatible models (e.g. glm-5.3, deepseek, o1/o3)
    if (options?.thinking === false) {
      payload.reasoning_effort = 'none'
      payload.chat_template_kwargs = { thinking: false }
    } else if (options?.thinking === true && options.thinkingBudget) {
      payload.chat_template_kwargs = { thinking: true }
    }

    let response = await aiHttpRequest(url, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(payload),
      signal: options?.signal
    })

    if (!response.ok) {
      // If error was caused by chat_template_kwargs / reasoning_effort rejection on an older server, retry without them
      if (response.status === 400 && (payload.chat_template_kwargs || payload.reasoning_effort)) {
        delete payload.chat_template_kwargs
        delete payload.reasoning_effort
        response = await aiHttpRequest(url, {
          method: 'POST',
          headers: this.getHeaders(),
          body: JSON.stringify(payload),
          signal: options?.signal
        })
      }

      if (!response.ok) {
        const errorText = await response.text()
        throw new Error(`OpenAI API error (${response.status}): ${errorText}`)
      }
    }

    let fullText = ''
    let fullThinking = ''
    let buffer = ''

    await response.streamText((rawChunk) => {
      buffer += rawChunk
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''

      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed || !trimmed.startsWith('data:')) continue
        const dataStr = trimmed.slice(5).trim()
        if (dataStr === '[DONE]') continue

        try {
          const parsed = JSON.parse(dataStr)
          const choice = parsed.choices?.[0]
          if (!choice) continue

          const delta = choice.delta || {}
          // Support reasoning delta from EVREN / vLLM (delta.reasoning) and DeepSeek (delta.reasoning_content)
          const thinkingDelta = delta.reasoning || delta.reasoning_content || ''
          const contentDelta = delta.content || ''

          if (thinkingDelta) {
            fullThinking += thinkingDelta
            onChunk?.({ thinking: thinkingDelta, done: false })
          }
          if (contentDelta) {
            fullText += contentDelta
            onChunk?.({ content: contentDelta, done: false })
          }
        } catch {
          // ignore partial JSON chunk parse error
        }
      }
    })

    // Fallback: If model emitted its output solely inside reasoning (or tokens exhausted early), avoid returning blank
    if (!fullText.trim() && fullThinking.trim()) {
      fullText = fullThinking.trim()
      onChunk?.({ content: fullText, done: false })
    }

    onChunk?.({ done: true })
    return {
      text: fullText.trim(),
      thinking: fullThinking.trim() || undefined
    }
  }

  async generateText(prompt: string, systemPrompt?: string, options?: GenerateOptions): Promise<string> {
    const messages: ChatMessageParam[] = [{ role: 'user', content: prompt }]
    const result = await this.generateStream(messages, systemPrompt, undefined, options)
    if (!result.text && !result.thinking) {
      throw new Error('OpenAI returned an empty response.')
    }
    return result.text || result.thinking || ''
  }

  async listModels(): Promise<AIModelInfo[]> {
    const cleanBase = this.getCleanBaseUrl()
    const url = `${cleanBase}/models`

    try {
      const response = await aiHttpRequest(url, {
        method: 'GET',
        headers: this.getHeaders()
      })

      if (!response.ok) return []

      const data = await response.json<any>()
      const rawList: any[] = Array.isArray(data)
        ? data
        : Array.isArray(data?.data)
        ? data.data
        : []

      return rawList
        .filter((m) => m && (m.id || m.name))
        .map((m) => {
          const id = String(m.id || m.name)
          const isThinking = Boolean(
            m.capabilities?.thinking ||
            m.capabilities?.reasoning_effort ||
            /glm-5|deepseek|r1|qwq|o1|o3/i.test(id)
          )
          return {
            name: id,
            model: id,
            contextLength: m.context_length || undefined,
            supportsThinking: isThinking,
            supportsTools: Boolean(m.capabilities?.tools)
          }
        })
    } catch {
      return []
    }
  }

  async testConnection(): Promise<boolean> {
    // 1. Fast, non-destructive probe via /models endpoint (zero token cost)
    try {
      const models = await this.listModels()
      if (models.length > 0) return true
    } catch {
      // fallback to generation probe
    }

    // 2. Generation probe with thinking disabled and safe token budget
    try {
      const res = await this.generateText('Ping', 'Respond with "Pong".', {
        maxTokens: 50,
        thinking: false
      })
      return Boolean(res && res.trim().length > 0)
    } catch {
      return false
    }
  }
}
