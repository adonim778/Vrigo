import { aiFetch as fetch } from './net'
import { AIProvider, GenerateOptions, ChatMessageParam, StreamChunkHandler } from './AIProvider'
import { AIModelInfo } from '../../../shared/types'

export class OllamaProvider implements AIProvider {
  readonly id = 'ollama'
  readonly name = 'Ollama (Local)'

  constructor(
    private endpoint: string = 'http://localhost:11434',
    private model: string = 'qwen3.5:9b'
  ) {}

  async generateText(prompt: string, systemPrompt?: string, options?: GenerateOptions): Promise<string> {
    const messages: ChatMessageParam[] = []
    if (systemPrompt) {
      messages.push({ role: 'system', content: systemPrompt })
    }
    messages.push({ role: 'user', content: prompt })

    const result = await this.generateStream(messages, undefined, undefined, options)
    return result.text
  }

  async generateStream(
    messages: ChatMessageParam[],
    systemPrompt?: string,
    onChunk?: StreamChunkHandler,
    options?: GenerateOptions
  ): Promise<{ text: string; thinking?: string }> {
    const baseUrl = (this.endpoint || 'http://localhost:11434').replace(/\/+$/, '')
    const url = `${baseUrl}/api/chat`

    const formattedMessages: Array<{ role: string; content: string }> = []
    if (systemPrompt) {
      formattedMessages.push({ role: 'system', content: systemPrompt })
    }
    for (const msg of messages) {
      formattedMessages.push({ role: msg.role, content: msg.content })
    }

    const numPredict = options?.maxTokens ?? 4096
    const payload: any = {
      model: this.model || 'qwen3.5:9b',
      messages: formattedMessages,
      stream: true,
      options: {
        temperature: options?.temperature ?? 0.7,
        num_predict: numPredict,
        num_ctx: 8192
      }
    }

    // Thinking control for Ollama (supported via top-level think param)
    if (options?.thinking !== undefined) {
      payload.think = options.thinking
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: options?.signal
    })

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`Ollama error (${response.status}): ${errorText}`)
    }

    if (!response.body) {
      throw new Error('Ollama response body is empty.')
    }

    let fullText = ''
    let fullThinking = ''
    const reader = response.body.getReader()
    const decoder = new TextDecoder('utf-8')
    let buffer = ''
    let pendingContent = ''
    let insideThink = false

    const processContentDelta = (delta: string, isStreamDone: boolean): { content: string; thinking: string } => {
      let combined = pendingContent + delta
      pendingContent = ''
      let outContent = ''
      let outThinking = ''

      while (combined.length > 0) {
        if (!insideThink) {
          const thinkStart = combined.indexOf('<think>')
          if (thinkStart !== -1) {
            outContent += combined.slice(0, thinkStart)
            combined = combined.slice(thinkStart + 7)
            insideThink = true
          } else {
            if (!isStreamDone) {
              const partialMatch = combined.match(/<t?h?i?n?k?$/i)
              if (partialMatch) {
                outContent += combined.slice(0, partialMatch.index)
                pendingContent = partialMatch[0]
                combined = ''
                break
              }
            }
            outContent += combined
            combined = ''
          }
        } else {
          const thinkEnd = combined.indexOf('</think>')
          if (thinkEnd !== -1) {
            outThinking += combined.slice(0, thinkEnd)
            combined = combined.slice(thinkEnd + 8)
            insideThink = false
          } else {
            if (!isStreamDone) {
              const partialMatch = combined.match(/<\/?t?h?i?n?k?$/i)
              if (partialMatch) {
                outThinking += combined.slice(0, partialMatch.index)
                pendingContent = partialMatch[0]
                combined = ''
                break
              }
            }
            outThinking += combined
            combined = ''
          }
        }
      }

      if (isStreamDone && pendingContent) {
        if (insideThink) {
          outThinking += pendingContent
        } else {
          outContent += pendingContent
        }
        pendingContent = ''
      }

      return { content: outContent, thinking: outThinking }
    }

    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          const trimmed = line.trim()
          if (!trimmed) continue
          try {
            const parsed = JSON.parse(trimmed)
            const isDone = Boolean(parsed.done)

            let thinkingDelta = parsed.message?.thinking || ''
            const rawContent = parsed.message?.content || ''

            const processed = processContentDelta(rawContent, isDone)
            if (processed.thinking) {
              thinkingDelta += (thinkingDelta ? '\n' : '') + processed.thinking
            }
            const contentDelta = processed.content

            if (thinkingDelta) fullThinking += thinkingDelta
            if (contentDelta) fullText += contentDelta

            if (onChunk && (thinkingDelta || contentDelta || isDone)) {
              onChunk({
                content: contentDelta,
                thinking: thinkingDelta,
                done: isDone
              })
            }
          } catch {
            // Ignore incomplete JSON chunks in stream buffer
          }
        }
      }

      if (buffer.trim()) {
        try {
          const parsed = JSON.parse(buffer.trim())
          let thinkingDelta = parsed.message?.thinking || ''
          const rawContent = parsed.message?.content || ''
          const processed = processContentDelta(rawContent, true)
          if (processed.thinking) {
            thinkingDelta += (thinkingDelta ? '\n' : '') + processed.thinking
          }
          const contentDelta = processed.content

          if (thinkingDelta) fullThinking += thinkingDelta
          if (contentDelta) fullText += contentDelta
          if (onChunk) {
            onChunk({ content: contentDelta, thinking: thinkingDelta, done: true })
          }
        } catch {
          // ignore
        }
      } else {
        const finalFlushed = processContentDelta('', true)
        if (finalFlushed.thinking) fullThinking += finalFlushed.thinking
        if (finalFlushed.content) fullText += finalFlushed.content
        if (onChunk && (finalFlushed.thinking || finalFlushed.content)) {
          onChunk({ content: finalFlushed.content, thinking: finalFlushed.thinking, done: true })
        }
      }
    } catch (err: any) {
      if (err.name === 'AbortError') {
        return { text: fullText.trim(), thinking: fullThinking.trim() || undefined }
      }
      throw err
    }

    return {
      text: fullText.trim(),
      thinking: fullThinking.trim() || undefined
    }
  }

  async listModels(): Promise<AIModelInfo[]> {
    try {
      const baseUrl = (this.endpoint || 'http://localhost:11434').replace(/\/+$/, '')
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 8000)

      let response: Response
      try {
        response = await fetch(`${baseUrl}/api/tags`, { signal: controller.signal })
      } finally {
        clearTimeout(timeoutId)
      }

      if (!response.ok) return []

      const data = (await response.json()) as any
      if (!Array.isArray(data.models)) return []

      const modelList: AIModelInfo[] = data.models.map((m: any) => {
        const caps: string[] = Array.isArray(m.capabilities) ? m.capabilities : []
        const supportsThinking =
          caps.includes('thinking') ||
          m.name?.includes('qwen') ||
          m.name?.includes('r1') ||
          m.name?.includes('gemma4')
        const supportsTools = caps.includes('tools')

        return {
          name: m.name,
          model: m.model || m.name,
          size: m.size,
          parameterSize: m.details?.parameter_size,
          quantizationLevel: m.details?.quantization_level,
          family: m.details?.family,
          contextLength: m.model_info?.['general.context_length'] || m.details?.context_length,
          supportsThinking,
          supportsTools
        }
      })

      // Prioritize 9B and smaller models, especially Qwen 3.5 9B
      return modelList.sort((a, b) => {
        const aIsQwen9 = a.name.toLowerCase().includes('qwen3.5:9b')
        const bIsQwen9 = b.name.toLowerCase().includes('qwen3.5:9b')
        if (aIsQwen9 && !bIsQwen9) return -1
        if (!aIsQwen9 && bIsQwen9) return 1

        const aUnder9 =
          a.name.includes(':9b') ||
          a.name.includes(':8b') ||
          a.name.includes(':7b') ||
          a.name.includes(':4b') ||
          a.name.includes(':3b') ||
          a.name.includes(':1b')
        const bUnder9 =
          b.name.includes(':9b') ||
          b.name.includes(':8b') ||
          b.name.includes(':7b') ||
          b.name.includes(':4b') ||
          b.name.includes(':3b') ||
          b.name.includes(':1b')
        if (aUnder9 && !bUnder9) return -1
        if (!aUnder9 && bUnder9) return 1

        return a.name.localeCompare(b.name)
      })
    } catch {
      return []
    }
  }

  async testConnection(): Promise<boolean> {
    try {
      const baseUrl = (this.endpoint || 'http://localhost:11434').replace(/\/+$/, '')
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 8000)

      try {
        const response = await fetch(`${baseUrl}/api/tags`, { signal: controller.signal })
        return response.ok
      } finally {
        clearTimeout(timeoutId)
      }
    } catch {
      return false
    }
  }
}
