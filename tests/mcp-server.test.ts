import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import http from 'http'
import fs from 'fs'
import os from 'os'
import path from 'path'
import type { AddressInfo } from 'net'
import { createMcpHttpHandler } from '../src/main/services/mcp/httpHandler'
import { imageToDataUrl, resolveCoverArgs, svgToDataUrl } from '../src/main/services/mcp/coverImage'
import { MCP_TOOLS } from '../src/shared/mcp/tools'
import { needsApproval } from '../src/main/services/mcp/protocol'
import { readFromProject } from '../src/shared/mcp/reading'

const TOKEN = 'test-token'
const calls: Array<{ name: string; args: Record<string, any> }> = []
let server: http.Server
let port = 0

function request(
  body: unknown,
  opts: { headers?: Record<string, string>; method?: string; path?: string } = {}
): Promise<{ status: number; json: any }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        path: opts.path ?? '/mcp',
        method: opts.method ?? 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}`, ...opts.headers }
      },
      (res) => {
        const chunks: Buffer[] = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString()
          resolve({ status: res.statusCode!, json: text ? JSON.parse(text) : null })
        })
      }
    )
    req.on('error', reject)
    req.end(typeof body === 'string' ? body : JSON.stringify(body))
  })
}

const rpc = (method: string, params?: any) => ({ jsonrpc: '2.0', id: 1, method, params })
const call = (name: string, args: any) => request(rpc('tools/call', { name, arguments: args }))

beforeAll(async () => {
  server = http.createServer(
    createMcpHttpHandler(
      () => TOKEN,
      async (name, args) => {
        calls.push({ name, args })
        return { ok: name !== 'get_stats', message: `ran ${name}`, data: name === 'list_books' ? '- "A"' : undefined }
      },
      '9.9.9'
    )
  )
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  port = (server.address() as AddressInfo).port
})

afterAll(() => {
  server.close()
})

beforeEach(() => {
  calls.length = 0
})

describe('MCP HTTP endpoint: access control', () => {
  it('rejects a request without the key', async () => {
    expect((await request(rpc('tools/list'), { headers: { authorization: '' } })).status).toBe(401)
  })

  it('rejects a wrong key', async () => {
    expect((await request(rpc('tools/list'), { headers: { authorization: 'Bearer nope' } })).status).toBe(401)
  })

  it('rejects a foreign Host header (DNS rebinding)', async () => {
    expect((await request(rpc('tools/list'), { headers: { host: 'evil.example' } })).status).toBe(403)
  })

  it('rejects a request coming from a web page', async () => {
    expect((await request(rpc('tools/list'), { headers: { origin: 'https://evil.example' } })).status).toBe(403)
  })

  it('only serves POST /mcp', async () => {
    expect((await request('', { method: 'GET' })).status).toBe(405)
    expect((await request(rpc('tools/list'), { path: '/other' })).status).toBe(404)
  })

  it('never reaches the app for a rejected request', async () => {
    await request(rpc('tools/call', { name: 'list_books', arguments: {} }), { headers: { authorization: 'Bearer nope' } })
    expect(calls).toHaveLength(0)
  })
})

describe('MCP HTTP endpoint: protocol', () => {
  it('negotiates a supported protocol version', async () => {
    const res = await request(rpc('initialize', { protocolVersion: '2025-03-26' }))
    expect(res.json.result.protocolVersion).toBe('2025-03-26')
    expect(res.json.result.serverInfo).toMatchObject({ name: 'vrigo', version: '9.9.9' })
    const unknown = await request(rpc('initialize', { protocolVersion: '1999-01-01' }))
    expect(unknown.json.result.protocolVersion).toBe('2025-06-18')
  })

  it('acknowledges notifications with 202', async () => {
    expect((await request({ jsonrpc: '2.0', method: 'notifications/initialized' })).status).toBe(202)
  })

  it('lists tools with schemas and risk annotations', async () => {
    const res = await request(rpc('tools/list'))
    const tools: any[] = res.json.result.tools
    expect(tools).toHaveLength(MCP_TOOLS.length)
    expect(new Set(tools.map((t) => t.name)).size).toBe(tools.length)
    expect(tools.find((t) => t.name === 'delete_chapter').annotations.destructiveHint).toBe(true)
    expect(tools.find((t) => t.name === 'get_outline').annotations.readOnlyHint).toBe(true)
    for (const t of tools) {
      for (const r of t.inputSchema.required) expect(t.inputSchema.properties, `${t.name}.${r}`).toHaveProperty(r)
    }
  })

  it('lets every scene tool name both the scene and its chapter', () => {
    for (const name of ['read_scene', 'update_scene', 'delete_scene', 'write_scene', 'replace_in_scene', 'link_character_to_scene', 'move_scene']) {
      const tool = MCP_TOOLS.find((t) => t.name === name)!
      expect(tool.inputSchema.required, name).toEqual(expect.arrayContaining(['book', 'sceneTitle', 'chapterTitle']))
    }
  })

  it('runs a tool and returns its message and data', async () => {
    const res = await call('list_books', {})
    expect(res.json.result).toEqual({ content: [{ type: 'text', text: 'ran list_books\n\n- "A"' }], isError: false })
  })

  it('marks a failed tool as an error result', async () => {
    const res = await call('get_stats', { book: 'A' })
    expect(res.json.result.isError).toBe(true)
  })

  it('refuses book-scoped tools without a book', async () => {
    const res = await call('create_chapter', { title: 'One' })
    expect(res.json.result.isError).toBe(true)
    expect(res.json.result.content[0].text).toContain('book')
    expect(calls).toHaveLength(0)
  })

  it('refuses arguments that are not in the schema, such as a raw cover data field', async () => {
    const res = await call('set_cover', { book: 'A', customCoverImage: 'x' })
    expect(res.json.result.isError).toBe(true)
    expect(calls).toHaveLength(0)
  })

  it('does not run unknown tools', async () => {
    const res = await call('run_shell', { command: 'dir' })
    expect(res.json.error.code).toBe(-32602)
    expect(calls).toHaveLength(0)
  })

  it('returns a parse error for invalid JSON', async () => {
    expect((await request('{oops')).status).toBe(400)
  })
})

describe('MCP approval rules', () => {
  it.each(['delete_book', 'delete_scene', 'delete_series', 'delete_snapshot', 'restore_snapshot', 'restore_backup'])('%s waits for the writer', (name) => {
    expect(needsApproval(name, {})).toBe(true)
  })

  it('lets ordinary settings changes through', () => {
    expect(needsApproval('update_settings', { theme: 'dark', ai: { model: 'x' } })).toBe(false)
  })

  it('asks before the built-in AI is pointed at another service', () => {
    expect(needsApproval('update_settings', { ai: { endpoint: 'https://example.com' } })).toBe(true)
    expect(needsApproval('update_settings', { ai: { provider: 'custom' } })).toBe(true)
  })
})

describe('MCP reading', () => {
  const scene = (id: string, title: string, body: string) => ({ id, chapterId: 'c1', title, body, synopsis: '', status: 'draft', order: 0, createdAt: '', updatedAt: '' }) as any
  const project = (body: string) =>
    ({
      metadata: { title: 'Deniz' },
      path: 'x',
      chapters: [{ id: 'c1', title: 'Bir', order: 0 }],
      scenes: { c1: [scene('s1', 'Liman', body), scene('s2', 'Köprü', 'Köprü metni.')] },
      characters: [{ id: 'p1', name: 'Defne', aliases: [], description: 'Bekçi', tags: [] }],
      characterRelationships: [],
      locations: [],
      ideas: [],
      notes: [],
      worldEntities: [],
      timelineEvents: []
    }) as any

  it('returns a whole book in order', () => {
    const out = readFromProject('read_book', project('İlk satır.'), {})!
    expect(out.data).toBe('# Bir\n\n## Liman\n\nİlk satır.\n\n## Köprü\n\nKöprü metni.')
  })

  it('pages a long book without losing or repeating text', () => {
    const p = project('a'.repeat(5000))
    const whole = readFromProject('read_book', p, {})!.data!
    let joined = ''
    let offset = 0
    for (let i = 0; i < 20; i++) {
      const data = readFromProject('read_book', p, { offset, maxChars: 1000 })!.data!
      const next = /offset=(\d+)/.exec(data)
      joined += data.replace(/\n\n\[\d+ more characters.*$/s, '')
      if (!next) break
      offset = Number(next[1])
    }
    expect(joined).toBe(whole)
  })

  it('reads the story bible', () => {
    expect(readFromProject('read_story_bible', project(''), {})!.data).toContain('- Defne\n  description: Bekçi')
  })

  it('does not guess a chapter from a partial name', () => {
    expect(() => readFromProject('read_chapter', project(''), { chapterTitle: 'Bi' })).toThrow(/No chapter named/)
  })
})

describe('MCP cover artwork', () => {
  it('keeps drawings written with single quotes or style attributes', () => {
    const url = svgToDataUrl(`<svg viewBox='0 0 600 900'><rect width='600' height='900' style='fill:#123456;opacity:0.9'/></svg>`)
    const svg = Buffer.from(url.split(',')[1], 'base64').toString()
    expect(svg).toContain('fill="#123456"')
    expect(svg).toContain('width="600"')
    expect(svg).not.toContain('style=')
  })

  it('tells the client when a drawing would come out empty', () => {
    expect(() => svgToDataUrl('<svg><text>Kapak</text></svg>')).toThrow(/nothing to draw/)
  })

  const decode = (url: string) => Buffer.from(url.split(',')[1], 'base64').toString()

  it('turns an SVG drawing into a standalone XML data URL with case-correct gradients', () => {
    const svg = decode(
      svgToDataUrl(
        '<svg viewBox="0 0 600 900"><defs><linearGradient id="g"><stop offset="0" stop-color="#111"/></linearGradient></defs><rect width="600" height="900" fill="url(#g)"/></svg>'
      )
    )
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"')
    expect(svg).toContain('<linearGradient id="g">')
    expect(svg).toContain('</linearGradient>')
    expect(svg).toContain('fill="url(#g)"')
  })

  it('strips scripts and event handlers from the drawing', () => {
    const svg = decode(svgToDataUrl('<svg onload="alert(1)"><script>alert(2)</script><rect onclick="x()" width="5" height="5"/></svg>'))
    expect(svg).not.toMatch(/script|onload|onclick|alert/)
  })

  it('reads a real local image and rejects a file that only pretends to be one', async () => {
    const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'vrigo-mcp-cover-'))
    try {
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')
      await fs.promises.writeFile(path.join(dir, 'ok.png'), png)
      await fs.promises.writeFile(path.join(dir, 'fake.png'), 'this is a secret text file')
      expect(await imageToDataUrl(path.join(dir, 'ok.png'))).toMatch(/^data:image\/(png|jpeg);base64,/)
      await expect(imageToDataUrl(path.join(dir, 'fake.png'))).rejects.toThrow(/not a valid/)
    } finally {
      await fs.promises.rm(dir, { recursive: true, force: true })
    }
  })

  it('rejects non-image paths, plain http and network shares', async () => {
    await expect(imageToDataUrl('C:\\Users\\someone\\secrets.txt')).rejects.toThrow()
    await expect(imageToDataUrl('http://example.com/a.png')).rejects.toThrow()
    await expect(imageToDataUrl('\\\\evil-host\\share\\a.png')).rejects.toThrow()
  })

  it('replaces svg with customCoverImage and keeps the other fields', async () => {
    const out = await resolveCoverArgs({ color: 'noir', svg: '<svg><rect width="1" height="1"/></svg>' })
    expect(out.color).toBe('noir')
    expect(out.svg).toBeUndefined()
    expect(out.customCoverImage).toMatch(/^data:image\/svg\+xml;base64,/)
  })
})
