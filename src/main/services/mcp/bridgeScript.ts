/**
 * Source of the stdio bridge. MCP clients that launch servers as a command (Claude Desktop, Codex)
 * run this file with Vrigo's own executable in Node mode; it relays stdin/stdout to the local HTTP
 * endpoint. Port and token are read from config.json next to the script, so client configs hold no secret.
 *
 * When Vrigo is closed it still answers initialize and tools/list (from a cache written by the app),
 * so the client keeps the server registered and the model gets a clear "open Vrigo" message.
 */
export const BRIDGE_SCRIPT = String.raw`'use strict'
const fs = require('fs')
const path = require('path')
const http = require('http')
const readline = require('readline')

const readJson = (name) => {
  try { return JSON.parse(fs.readFileSync(path.join(__dirname, name), 'utf8')) } catch { return null }
}

function post(body) {
  const cfg = readJson('config.json')
  if (!cfg || !cfg.enabled || !cfg.token || !cfg.port) return Promise.reject(new Error('disabled'))
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: '127.0.0.1', port: cfg.port, path: '/mcp', method: 'POST',
      headers: {
        'content-type': 'application/json',
        'accept': 'application/json, text/event-stream',
        'authorization': 'Bearer ' + cfg.token,
        'content-length': Buffer.byteLength(body)
      }
    }, (res) => {
      const chunks = []
      res.on('data', (c) => chunks.push(c))
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8')
        if (res.statusCode === 202) return resolve(null)
        if (res.statusCode !== 200) return reject(new Error('http ' + res.statusCode))
        resolve(text)
      })
    })
    req.on('error', reject)
    req.end(body)
  })
}

function offline(msg) {
  if (!msg || msg.id === undefined || msg.id === null || typeof msg.method !== 'string') return null
  const cache = readJson('offline.json') || {}
  const ok = (result) => ({ jsonrpc: '2.0', id: msg.id, result })
  switch (msg.method) {
    case 'initialize': return ok(cache.initialize || { protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'vrigo', version: '0' } })
    case 'ping': return ok({})
    case 'tools/list': return ok(cache.tools || { tools: [] })
    case 'tools/call': return ok({ isError: true, content: [{ type: 'text', text: 'Vrigo is not reachable. Ask the user to open the Vrigo app and make sure Settings > AI is set to their own AI app, then try again.' }] })
    default: return { jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: 'Method not found: ' + msg.method } }
  }
}

let pending = 0
let closed = false
const done = () => { if (closed && pending === 0) process.exitCode = 0 }

readline.createInterface({ input: process.stdin, crlfDelay: Infinity })
  .on('line', async (line) => {
    if (!line.trim()) return
    let msg
    try { msg = JSON.parse(line) } catch {
      process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }) + '\n')
      return
    }
    pending++
    try {
      const text = await post(line)
      if (text) process.stdout.write(JSON.stringify(JSON.parse(text)) + '\n')
    } catch {
      const reply = offline(msg)
      if (reply) process.stdout.write(JSON.stringify(reply) + '\n')
    }
    pending--
    done()
  })
  .on('close', () => { closed = true; done() })
`
