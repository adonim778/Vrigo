/**
 * HTTP layer of the local MCP server. Kept free of Electron imports so it can be tested directly.
 */

import type { IncomingMessage, ServerResponse } from 'http'
import crypto from 'crypto'
import { handleMessage, type ToolRunner } from './protocol'

const MAX_BODY_BYTES = 25 * 1024 * 1024
const LOCAL_HOST_RE = /^(127\.0\.0\.1|localhost)(:\d+)?$/i
const LOCAL_ORIGIN_RE = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i

function tokenMatches(header: string | undefined, token: string): boolean {
  if (!token || !header) return false
  const match = /^Bearer\s+(.+)$/i.exec(header)
  if (!match) return false
  const given = crypto.createHash('sha256').update(match[1].trim()).digest()
  const wanted = crypto.createHash('sha256').update(token).digest()
  return crypto.timingSafeEqual(given, wanted)
}

function send(res: ServerResponse, status: number, body?: unknown): void {
  if (body === undefined) {
    res.writeHead(status).end()
    return
  }
  const text = JSON.stringify(body)
  res.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) }).end(text)
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Request body too large'))
        req.destroy()
      } else {
        chunks.push(chunk)
      }
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')))
    req.on('error', reject)
  })
}

export function createMcpHttpHandler(getToken: () => string, run: ToolRunner, appVersion: string) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    // Host/Origin checks stop web pages from reaching the server through DNS rebinding.
    if (!LOCAL_HOST_RE.test(req.headers.host || '')) return send(res, 403, { error: 'Invalid Host' })
    if (req.headers.origin && !LOCAL_ORIGIN_RE.test(req.headers.origin)) return send(res, 403, { error: 'Invalid Origin' })
    if ((req.url || '').split('?')[0] !== '/mcp') return send(res, 404, { error: 'Not found' })
    if (!tokenMatches(req.headers.authorization, getToken())) return send(res, 401, { error: 'Unauthorized' })
    if (req.method !== 'POST') {
      res.setHeader('allow', 'POST')
      return send(res, 405, { error: 'Method not allowed' })
    }

    let payload: unknown
    try {
      payload = JSON.parse(await readBody(req))
    } catch {
      return send(res, 400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })
    }

    if (Array.isArray(payload)) {
      const replies: object[] = []
      for (const msg of payload) {
        const reply = await handleMessage(msg, run, appVersion)
        if (reply) replies.push(reply)
      }
      return replies.length ? send(res, 200, replies) : send(res, 202)
    }

    const reply = await handleMessage(payload, run, appVersion)
    return reply ? send(res, 200, reply) : send(res, 202)
  }
}
