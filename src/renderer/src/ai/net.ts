import { Channel, invoke } from '@tauri-apps/api/core'

type Event =
  | { type: 'head'; status: number; statusText: string }
  | { type: 'chunk'; text: string }
  | { type: 'end' }
  | { type: 'error'; message: string }

export interface NetInit {
  method?: string
  headers?: Record<string, string>
  body?: string
  signal?: AbortSignal | null
}

/**
 * `fetch` for AI providers. The request is made by the Rust side (no CORS, keys never touch a web
 * origin) and the body streams back into a normal `Response`.
 */
export function aiFetch(url: string, init: NetInit = {}): Promise<Response> {
  const id = crypto.randomUUID()
  const encoder = new TextEncoder()
  const signal = init.signal ?? undefined
  if (signal?.aborted) return Promise.reject(new DOMException('The request was aborted', 'AbortError'))

  return new Promise((resolve, reject) => {
    let body: ReadableStreamDefaultController<Uint8Array> | null = null
    let settled = false
    let finished = false
    const abort = (): void => void invoke('ai_abort', { id })
    signal?.addEventListener('abort', abort, { once: true })

    const fail = (message: string): void => {
      finished = true
      signal?.removeEventListener('abort', abort)
      const error = signal?.aborted ? new DOMException(message, 'AbortError') : new Error(message)
      if (!settled) {
        settled = true
        reject(error)
      } else {
        try { body?.error(error) } catch { /* already closed */ }
      }
    }

    const events = new Channel<Event>()
    events.onmessage = (event) => {
      if (finished) return
      if (event.type === 'head') {
        settled = true
        const stream = new ReadableStream<Uint8Array>({
          start: (controller) => { body = controller },
          cancel: () => { finished = true; abort() }
        })
        const empty = event.status === 204 || event.status === 304
        // Response only accepts 200-599.
        const status = event.status >= 200 && event.status <= 599 ? event.status : 502
        resolve(new Response(empty ? null : stream, { status, statusText: event.statusText }))
      } else if (event.type === 'chunk') {
        body?.enqueue(encoder.encode(event.text))
      } else if (event.type === 'end') {
        finished = true
        signal?.removeEventListener('abort', abort)
        try { body?.close() } catch { /* already closed */ }
      } else {
        fail(event.message)
      }
    }

    invoke('ai_fetch', {
      id,
      url,
      method: init.method ?? 'GET',
      headers: init.headers ?? {},
      body: init.body ?? null,
      events
    }).catch((error) => fail(String(error)))
  })
}
