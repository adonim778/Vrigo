import { AIProvider } from './AIProvider'
import { GeminiProvider } from './GeminiProvider'
import { OpenAIProvider } from './OpenAIProvider'
import { AnthropicProvider } from './AnthropicProvider'
import { OpenRouterProvider } from './OpenRouterProvider'
import { OllamaProvider } from './OllamaProvider'
import { CustomProvider } from './CustomProvider'
import { AISettings } from '../../../shared/types'

export class AIFactory {
  static createProvider(settings: AISettings): AIProvider {
    switch (settings.provider) {
      case 'gemini':
        return new GeminiProvider(settings.apiKey || '', settings.model || 'gemini-1.5-flash')
      case 'openai':
        return new OpenAIProvider(settings.apiKey || '', settings.model || 'gpt-4o-mini', settings.endpoint || 'https://api.openai.com/v1')
      case 'anthropic':
        return new AnthropicProvider(settings.apiKey || '', settings.model || 'claude-3-5-haiku-20241022')
      case 'openrouter':
        return new OpenRouterProvider(settings.apiKey || '', settings.model || 'anthropic/claude-3.5-haiku')
      case 'ollama':
        return new OllamaProvider(settings.endpoint || 'http://localhost:11434', settings.model || 'qwen3.5:9b')
      case 'custom':
        return new CustomProvider(settings.endpoint || 'http://localhost:8000/v1', settings.apiKey || '', settings.model || 'default')
      default:
        return new GeminiProvider(settings.apiKey || '', settings.model || 'gemini-1.5-flash')
    }
  }
}
