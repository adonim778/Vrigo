import { aiFetch } from './net'

export interface AiRequestOptions {
  method?: string
  headers?: Record<string, string>
  body?: string
  signal?: AbortSignal
  timeout?: number
}

export interface AiHttpResponse {
  ok: boolean
  status: number
  statusText: string
  text(): Promise<string>
  json<T = any>(): Promise<T>
  streamText(onChunk: (chunk: string) => void): Promise<string>
}

export async function aiHttpRequest(url: string, options: AiRequestOptions = {}): Promise<AiHttpResponse> {
  const res = await aiFetch(url, options)
  return {
    ok: res.ok,
    status: res.status,
    statusText: res.statusText,
    text: () => res.text(),
    json: <T,>() => res.json() as Promise<T>,
    async streamText(onChunk) {
      const reader = res.body!.getReader()
      const decoder = new TextDecoder('utf-8')
      let full = ''
      for (;;) {
        const { done, value } = await reader.read()
        if (done) return full
        const text = decoder.decode(value, { stream: true })
        full += text
        onChunk(text)
      }
    }
  }
}
