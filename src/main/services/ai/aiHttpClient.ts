import https from 'https'
import http from 'http'
import { URL } from 'url'

// High-performance agent forcing IPv4 (family: 4) to eliminate Windows DNS AAAA timeouts
const httpsAgent = new https.Agent({ family: 4, keepAlive: true })
const httpAgent = new http.Agent({ family: 4, keepAlive: true })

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
  headers: http.IncomingHttpHeaders
  text(): Promise<string>
  json<T = any>(): Promise<T>
  streamText(onChunk: (chunk: string) => void): Promise<string>
}

/**
 * Standard native HTTP/HTTPS client for AI providers in Electron.
 * Completely avoids Undici / WebIDL conflicts and forces fast IPv4 resolution.
 */
export function aiHttpRequest(urlStr: string, options: AiRequestOptions = {}): Promise<AiHttpResponse> {
  return new Promise((resolve, reject) => {
    try {
      const url = new URL(urlStr)
      const isHttps = url.protocol === 'https:'
      const lib = isHttps ? https : http

      const reqOptions: https.RequestOptions = {
        method: options.method || 'GET',
        headers: options.headers || {},
        agent: isHttps ? httpsAgent : httpAgent,
        signal: options.signal,
        timeout: options.timeout || 60000
      }

      const req = lib.request(url, reqOptions, (res) => {
        const status = res.statusCode ?? 500
        const ok = status >= 200 && status < 300

        resolve({
          ok,
          status,
          statusText: res.statusMessage ?? '',
          headers: res.headers,
          async text(): Promise<string> {
            let str = ''
            for await (const chunk of res) {
              str += (chunk as Buffer).toString('utf-8')
            }
            return str
          },
          async json<T = any>(): Promise<T> {
            const str = await (this as AiHttpResponse).text()
            return JSON.parse(str)
          },
          async streamText(onChunk: (chunk: string) => void): Promise<string> {
            let full = ''
            const decoder = new TextDecoder('utf-8')
            for await (const chunk of res) {
              const decoded = decoder.decode(chunk as Buffer, { stream: true })
              full += decoded
              onChunk(decoded)
            }
            return full
          }
        })
      })

      req.on('error', (err) => {
        reject(err)
      })

      req.on('timeout', () => {
        req.destroy(new Error(`AI Request timed out after ${options.timeout || 60000}ms`))
      })

      if (options.body) {
        req.write(options.body)
      }
      req.end()
    } catch (err) {
      reject(err)
    }
  })
}
