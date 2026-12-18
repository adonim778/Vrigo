import { aiFetch as fetch } from './net'
import { AIProvider, GenerateOptions } from './AIProvider'

export class GeminiProvider implements AIProvider {
  readonly id = 'gemini'
  readonly name = 'Google Gemini'

  constructor(
    private apiKey: string,
    private model: string = 'gemini-1.5-flash'
  ) {}

  async generateText(prompt: string, systemPrompt?: string, options?: GenerateOptions): Promise<string> {
    if (!this.apiKey) {
      throw new Error('Google Gemini API key is missing. Please configure it in Settings.')
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      this.model || 'gemini-1.5-flash'
    )}:generateContent?key=${encodeURIComponent(this.apiKey)}`

    const body: any = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: options?.temperature ?? 0.7,
        maxOutputTokens: options?.maxTokens ?? 2048
      }
    }

    if (systemPrompt) {
      body.systemInstruction = {
        parts: [{ text: systemPrompt }]
      }
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`Gemini API error (${response.status}): ${errorText}`)
    }

    const data = (await response.json()) as any
    const candidate = data.candidates?.[0]?.content?.parts?.[0]?.text
    if (!candidate) {
      throw new Error('Gemini returned an empty response.')
    }
    return candidate.trim()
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
