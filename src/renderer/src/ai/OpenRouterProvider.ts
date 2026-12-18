import { aiFetch as fetch } from './net'
import { AIProvider, GenerateOptions } from './AIProvider'

export class OpenRouterProvider implements AIProvider {
  readonly id = 'openrouter'
  readonly name = 'OpenRouter'

  constructor(
    private apiKey: string,
    private model: string = 'anthropic/claude-3.5-haiku'
  ) {}

  async generateText(prompt: string, systemPrompt?: string, options?: GenerateOptions): Promise<string> {
    if (!this.apiKey) {
      throw new Error('OpenRouter API key is missing. Please configure it in Settings.')
    }

    const url = 'https://openrouter.ai/api/v1/chat/completions'

    const messages: Array<{ role: string; content: string }> = []
    if (systemPrompt) {
      messages.push({ role: 'system', content: systemPrompt })
    }
    messages.push({ role: 'user', content: prompt })

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
        'X-Title': 'Vrigo'
      },
      body: JSON.stringify({
        model: this.model || 'anthropic/claude-3.5-haiku',
        messages,
        temperature: options?.temperature ?? 0.7,
        max_tokens: options?.maxTokens ?? 2048
      })
    })

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`OpenRouter API error (${response.status}): ${errorText}`)
    }

    const data = (await response.json()) as any
    const content = data.choices?.[0]?.message?.content
    if (!content) {
      throw new Error('OpenRouter returned an empty response.')
    }
    return content.trim()
  }

  async testConnection(): Promise<boolean> {
    try {
      const res = await this.generateText('Ping', 'Respond with "Pong".', { maxTokens: 10 })
      return Boolean(res)
    } catch {
      return false
    }
  }
}
