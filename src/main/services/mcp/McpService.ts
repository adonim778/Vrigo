/**
 * Local MCP server for external AI clients.
 *
 *   AI client ──HTTP (127.0.0.1 + bearer token)──▶ main ──IPC──▶ renderer (stores, editor, autosave)
 *
 * Tool calls are executed in the renderer on purpose: it owns the in-memory project and the editor's
 * autosave. Writing to disk from here would be overwritten by the next autosave.
 */

import { app, dialog, ipcMain, type BrowserWindow } from 'electron'
import http from 'http'
import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { SettingsService } from '../SettingsService'
import { ProjectService } from '../ProjectService'
import { StorageService } from '../StorageService'
import { BRIDGE_SCRIPT } from './bridgeScript'
import { resolveCoverArgs } from './coverImage'
import type { McpStatus } from '../../../shared/mcp/types'
import { createMcpHttpHandler } from './httpHandler'
import { initializeResult, listToolsResult, needsApproval, type ToolOutcome } from './protocol'

interface McpConfig {
  enabled: boolean
  port: number
  token: string
}


const DEFAULT_PORT = 47821
const RENDERER_TIMEOUT_MS = 60_000
const CONFIRM_TIMEOUT_MS = 120_000

const newToken = (): string => crypto.randomBytes(24).toString('base64url')

let config: McpConfig = { enabled: false, port: DEFAULT_PORT, token: '' }
let server: http.Server | null = null
let lastError: string | null = null
let getWindow: () => BrowserWindow | null = () => null
let queue: Promise<unknown> = Promise.resolve()
const pending = new Map<string, (outcome: ToolOutcome) => void>()

const dir = (): string => path.join(app.getPath('userData'), 'mcp')
const configPath = (): string => path.join(dir(), 'config.json')

function loadConfig(): void {
  try {
    const raw = JSON.parse(fs.readFileSync(configPath(), 'utf-8'))
    config = {
      enabled: raw.enabled === true,
      port: Number.isInteger(raw.port) && raw.port > 1023 && raw.port < 65536 ? raw.port : DEFAULT_PORT,
      token: typeof raw.token === 'string' ? raw.token : ''
    }
  } catch {
    config = { enabled: false, port: DEFAULT_PORT, token: '' }
  }
}

function saveConfig(): void {
  fs.mkdirSync(dir(), { recursive: true })
  const tmp = `${configPath()}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(config, null, 2))
  fs.renameSync(tmp, configPath())
}

function writeBridgeFiles(): void {
  fs.mkdirSync(dir(), { recursive: true })
  fs.writeFileSync(path.join(dir(), 'vrigo-mcp-bridge.cjs'), BRIDGE_SCRIPT)
  fs.writeFileSync(
    path.join(dir(), 'offline.json'),
    JSON.stringify({ initialize: initializeResult(undefined, app.getVersion()), tools: listToolsResult() })
  )
}

function callRenderer(name: string, args: Record<string, any>): Promise<ToolOutcome> {
  const win = getWindow()
  if (!win || win.isDestroyed()) return Promise.resolve({ ok: false, message: 'The Vrigo window is not open.' })
  const id = crypto.randomUUID()
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pending.delete(id)
      resolve({ ok: false, message: 'Vrigo did not answer in time. The operation may or may not have completed; read the book state before retrying.' })
    }, RENDERER_TIMEOUT_MS)
    pending.set(id, (outcome) => {
      clearTimeout(timer)
      pending.delete(id)
      resolve(outcome)
    })
    win.webContents.send('mcp:tool-call', { id, name, args })
  })
}

async function confirmDestructive(name: string, args: Record<string, any>): Promise<boolean> {
  const win = getWindow()
  if (!win || win.isDestroyed()) return false
  const settings = await SettingsService.getSettings().catch(() => null)
  const tr = (settings?.language ?? 'tr') === 'tr'
  const labels: Record<string, [string, string]> = {
    delete_book: ['Kitabı kitaplıktan kaldır', 'Remove book from the library'],
    delete_chapter: ['Bölümü ve sahnelerini sil', 'Delete chapter and its scenes'],
    delete_scene: ['Sahneyi sil', 'Delete scene'],
    delete_character: ['Karakteri sil', 'Delete character'],
    delete_relationship: ['İlişkiyi sil', 'Delete relationship'],
    delete_location: ['Mekânı sil', 'Delete location'],
    delete_world_entity: ['Dünya girdisini sil', 'Delete world entry'],
    delete_note: ['Notu sil', 'Delete note'],
    delete_idea: ['Fikri sil', 'Delete idea'],
    delete_timeline_event: ['Zaman çizelgesi olayını sil', 'Delete timeline event'],
    restore_snapshot: ['Kitabı eski bir anlık görüntüye döndür', 'Restore the book to an older snapshot'],
    restore_backup: ['Kitabı eski bir yedeğe döndür', 'Restore the book from a backup'],
    delete_snapshot: ['Anlık görüntüyü sil', 'Delete snapshot'],
    delete_series: ['Seriyi dağıt (kitaplar silinmez)', 'Dissolve series (books are kept)'],
    update_settings: ['Uygulama içi yapay zekânın bağlandığı servisi değiştir (kayıtlı API anahtarın oraya gönderilir)', "Change which service the in-app AI talks to (your saved API key will be sent there)"]
  }
  const label = labels[name]?.[tr ? 0 : 1] ?? name
  const detail = Object.entries(args)
    .map(([k, v]) => `${k === 'book' ? (tr ? 'Kitap' : 'Book') : k}: ${(typeof v === 'object' ? JSON.stringify(v) : String(v)).slice(0, 300)}`)
    .join('\n')

  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
  const { response } = await dialog.showMessageBox(win, {
    type: 'warning',
    buttons: tr ? ['Reddet', 'İzin ver'] : ['Deny', 'Allow'],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
    title: tr ? 'Yapay zekâ onay istiyor' : 'An AI is asking for approval',
    message: label,
    detail,
    signal: AbortSignal.timeout(CONFIRM_TIMEOUT_MS)
  })
  return response === 1
}

async function execute(name: string, args: Record<string, any>): Promise<ToolOutcome> {
  let finalArgs = args
  if (name === 'set_cover') {
    const { book, ...cover } = args
    finalArgs = { book, ...(await resolveCoverArgs(cover)) }
  } else if (name === 'create_book' && args.cover) {
    finalArgs = { ...args, cover: await resolveCoverArgs(args.cover) }
  }
  if (needsApproval(name, args) && !(await confirmDestructive(name, args))) {
    return { ok: false, message: 'The writer did not approve this action in Vrigo. Nothing was changed; do not retry unless they ask.' }
  }
  return callRenderer(name, finalArgs)
}

/** One tool call at a time: they share a single open project and editor. */
function runSerial(name: string, args: Record<string, any>): Promise<ToolOutcome> {
  const next = queue.then(() => execute(name, args))
  queue = next.catch(() => undefined)
  return next
}

async function stopServer(): Promise<void> {
  const s = server
  server = null
  if (!s) return
  await new Promise<void>((resolve) => {
    s.close(() => resolve())
    s.closeAllConnections()
  })
}

async function startServer(): Promise<void> {
  await stopServer()
  lastError = null
  if (!config.enabled) return
  const s = http.createServer(createMcpHttpHandler(() => config.token, runSerial, app.getVersion()))
  s.requestTimeout = 0
  try {
    await new Promise<void>((resolve, reject) => {
      s.once('error', reject)
      s.listen(config.port, '127.0.0.1', () => {
        s.off('error', reject)
        resolve()
      })
    })
    s.on('error', (err) => {
      lastError = err.message
    })
    server = s
  } catch (err: any) {
    lastError = err?.code === 'EADDRINUSE' ? `EADDRINUSE:${config.port}` : err?.message || String(err)
  }
}

function status(): McpStatus {
  return {
    enabled: config.enabled,
    running: Boolean(server?.listening),
    port: config.port,
    token: config.token,
    url: `http://127.0.0.1:${config.port}/mcp`,
    error: lastError,
    command: process.execPath,
    scriptPath: path.join(dir(), 'vrigo-mcp-bridge.cjs')
  }
}

export async function initMcpService(windowGetter: () => BrowserWindow | null): Promise<void> {
  getWindow = windowGetter
  loadConfig()

  const fromApp = (event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent): boolean =>
    event.sender === getWindow()?.webContents

  ipcMain.on('mcp:tool-result', (event, payload: { id: string; outcome: ToolOutcome }) => {
    if (!fromApp(event)) return
    pending.get(payload?.id)?.(payload.outcome)
  })

  ipcMain.handle('mcp:getStatus', () => ({ success: true, data: status() }))

  // Lets an AI client read a book without opening it on screen (and without touching "recently opened").
  ipcMain.handle('mcp:peekProject', async (event, projectPath: string) => {
    if (!fromApp(event)) return { success: false, error: 'Forbidden' }
    try {
      const settings = await SettingsService.getSettings()
      const entry = settings.recentProjects.find((p) => p.path === projectPath)
      if (!entry) return { success: false, error: 'That book is not in the library.' }
      if (entry.cover?.isLocked) return { success: false, error: 'That book is password protected.' }
      const project = await ProjectService.loadProject(projectPath)
      if (project.metadata.cover?.isLocked) return { success: false, error: 'That book is password protected.' }
      return { success: true, data: project }
    } catch (err: any) {
      return { success: false, error: err?.message || String(err) }
    }
  })

  // Exports always go to the Downloads folder under a new name, so a client cannot pick or overwrite a path.
  ipcMain.handle('mcp:exportPath', (event, { title, ext }: { title: string; ext: string }) => {
    if (!fromApp(event)) return { success: false, error: 'Forbidden' }
    if (!['epub', 'docx', 'pdf', 'fountain'].includes(ext)) return { success: false, error: 'Unsupported export format.' }
    try {
      const folder = app.getPath('downloads')
      const base = StorageService.sanitizeBookFolderName(String(title))
      let candidate = path.join(folder, `${base}.${ext}`)
      for (let n = 2; fs.existsSync(candidate); n++) candidate = path.join(folder, `${base} (${n}).${ext}`)
      return { success: true, data: candidate }
    } catch (err: any) {
      return { success: false, error: err?.message || String(err) }
    }
  })

  ipcMain.handle('mcp:setEnabled', async (event, enabled: boolean) => {
    if (!fromApp(event)) return { success: false, error: 'Forbidden' }
    try {
      config.enabled = enabled === true
      if (config.enabled && !config.token) config.token = newToken()
      saveConfig()
      if (config.enabled) writeBridgeFiles()
      await startServer()
      return { success: true, data: status() }
    } catch (err: any) {
      return { success: false, error: err?.message || String(err) }
    }
  })

  ipcMain.handle('mcp:regenerateToken', async (event) => {
    if (!fromApp(event)) return { success: false, error: 'Forbidden' }
    try {
      config.token = newToken()
      saveConfig()
      await startServer()
      return { success: true, data: status() }
    } catch (err: any) {
      return { success: false, error: err?.message || String(err) }
    }
  })

  if (config.enabled) {
    try {
      writeBridgeFiles()
    } catch (err: any) {
      lastError = err?.message || String(err)
    }
    await startServer()
  }
}
