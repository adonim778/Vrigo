import { aiFetch as fetch } from './net'
import { AIProvider, GenerateOptions } from './AIProvider'

export class AnthropicProvider implements AIProvider {
  readonly id = 'anthropic'
  readonly name = 'Anthropic Claude'

  constructor(
    private apiKey: string,
    private model: string = 'claude-3-5-haiku-20241022'
  ) {}

  async generateText(prompt: string, systemPrompt?: string, options?: GenerateOptions): Promise<string> {
    if (!this.apiKey) {
      throw new Error('Anthropic API key is missing. Please configure it in Settings.')
    }

    const url = 'https://api.anthropic.com/v1/messages'

    const body: any = {
      model: this.model || 'claude-3-5-haiku-20241022',
      max_tokens: options?.maxTokens ?? 2048,
      temperature: options?.temperature ?? 0.7,
      messages: [{ role: 'user', content: prompt }]
    }

    if (systemPrompt) {
      body.system = systemPrompt
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify(body)
    })

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`Anthropic API error (${response.status}): ${errorText}`)
    }

    const data = (await response.json()) as any
    const textPart = data.content?.find((c: any) => c.type === 'text')?.text
    if (!textPart) {
      throw new Error('Anthropic returned an empty response.')
    }
    return textPart.trim()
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
