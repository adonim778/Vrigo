import './userDataDir'
import { app, shell, BrowserWindow, screen, dialog, ipcMain } from 'electron'
import { THEMES, normalizeTheme } from '../shared/themes'
import { ProjectService } from './services/ProjectService'
import path from 'path'
import fs from 'fs'
import { registerIpcHandlers } from './ipc'
import { SettingsService } from './services/SettingsService'
import { StorageService } from './services/StorageService'
import { WindowBounds } from './types'
import { setupAiNetwork } from './services/ai/aiNetwork'
import { initMcpService } from './services/mcp/McpService'

// Configure robust IPv4-first DNS and HTTP Agent
setupAiNetwork()

// ── Hardware Acceleration & Smooth GPU Compositing ──
app.commandLine.appendSwitch("ignore-gpu-blocklist");
app.commandLine.appendSwitch("enable-gpu-rasterization");
app.commandLine.appendSwitch(
  "enable-features",
  "CanvasOopRasterization,SmoothScrolling"
);

// ── Startup diagnostics (writes to a log file for debugging installed builds) ──
function getDiagLogPath(): string {
  try {
    if (app?.getPath) {
      return path.join(app.getPath('userData'), 'startup-diagnostics.log')
    }
  } catch {
    // fallback
  }
  return path.join(process.cwd(), 'startup-diagnostics.log')
}

function diagLog(msg: string): void {
  const timestamp = new Date().toISOString()
  const line = `[${timestamp}] ${msg}\n`
  try {
    const diagPath = getDiagLogPath()
    fs.mkdirSync(path.dirname(diagPath), { recursive: true })
    fs.appendFileSync(diagPath, line)
  } catch {
    // If even writing fails, nothing we can do
  }
}

/**
 * Startup background color matched to the user's persisted theme. Reads the
 * saved theme from settings.json synchronously (best-effort, never fatal) so
 * the very first paint matches the palette instead of flashing espresso-black
 * for light-theme users (and vice versa).
 */
const THEME_BG_COLORS: Record<string, string> = Object.fromEntries(THEMES.map((t) => [t.id, t.windowBg]))
function getStartupBackgroundColor(): string {
  try {
    if (app?.getPath) {
      const settingsPath = path.join(app.getPath('userData'), 'settings.json')
      if (fs.existsSync(settingsPath)) {
        const raw = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'))
        const theme = raw?.theme
        const normalized = normalizeTheme(theme)
        if (normalized !== 'system' && THEME_BG_COLORS[normalized]) return THEME_BG_COLORS[normalized]
        if (theme === 'system') {
          const { nativeTheme } = require('electron') as typeof Electron
          return nativeTheme.shouldUseDarkColors ? '#150f0e' : '#f1f4f6'
        }
      }
    }
  } catch {
    // Any failure falls back to the classic espresso canvas below
  }
  return '#150f0e'
}

// Start fresh log on each launch
try {
  const diagPath = getDiagLogPath()
  fs.mkdirSync(path.dirname(diagPath), { recursive: true })
  fs.writeFileSync(diagPath, `=== Vrigo Startup Diagnostics ===\n`)
} catch {
  // ignore
}

diagLog(`app.isPackaged: ${app?.isPackaged}`)
diagLog(`process.resourcesPath: ${process.resourcesPath}`)
diagLog(`__dirname: ${__dirname}`)
diagLog(`app.getAppPath(): ${app?.getAppPath ? app.getAppPath() : ''}`)
diagLog(`process.execPath: ${process.execPath}`)
diagLog(`process.cwd(): ${process.cwd()}`)
diagLog(`process.argv: ${JSON.stringify(process.argv)}`)

// Catch uncaught errors at the top level
process.on('uncaughtException', (err) => {
  diagLog(`UNCAUGHT EXCEPTION: ${err.stack || err.message}`)
})

process.on('unhandledRejection', (reason) => {
  diagLog(`UNHANDLED REJECTION: ${reason instanceof Error ? reason.stack || reason.message : String(reason)}`)
})

let mainWindow: BrowserWindow | null = null

function getValidatedBounds(savedBounds?: WindowBounds): { x?: number; y?: number; width: number; height: number; isMaximized: boolean } {
  const defaultBounds = {
    width: 1280,
    height: 800,
    isMaximized: false
  }

  if (!savedBounds) {
    return defaultBounds
  }

  const { x, y, width, height, isMaximized } = savedBounds

  // Verify that dimensions are reasonable
  const safeWidth = typeof width === 'number' && width >= 960 ? width : 1280
  const safeHeight = typeof height === 'number' && height >= 640 ? height : 800

  // Check if saved position is within any visible display area
  if (typeof x === 'number' && typeof y === 'number') {
    const displays = screen.getAllDisplays()
    const isVisibleOnAnyDisplay = displays.some((display) => {
      const { x: dx, y: dy, width: dw, height: dh } = display.bounds
      // Window should have at least 100x100px visible on the display
      return (
        x + 100 > dx &&
        x < dx + dw - 100 &&
        y + 100 > dy &&
        y < dy + dh - 100
      )
    })

    if (isVisibleOnAnyDisplay) {
      return { x, y, width: safeWidth, height: safeHeight, isMaximized: !!isMaximized }
    }
  }

  // If outside visible area or coordinates missing, safely center
  return { width: safeWidth, height: safeHeight, isMaximized: !!isMaximized }
}

async function createWindow(): Promise<void> {
  diagLog('createWindow() called')
  const isWin = process.platform === 'win32'
  let iconPath = isWin
    ? path.join(__dirname, '../../resources/icon.ico')
    : path.join(__dirname, '../../resources/icon.png')
  if (!fs.existsSync(iconPath) && app.isPackaged) {
    iconPath = isWin
      ? path.join(app.getAppPath(), 'resources/icon.ico')
      : path.join(app.getAppPath(), 'resources/icon.png')
  }
  if (!fs.existsSync(iconPath)) {
    iconPath = path.join(__dirname, '../../resources/icon.png')
  }
  diagLog(`iconPath: ${iconPath}, exists: ${fs.existsSync(iconPath)}`)

  const settings = await SettingsService.getSettings()
  diagLog(`settings loaded, windowBounds: ${JSON.stringify(settings.windowBounds)}`)
  const bounds = getValidatedBounds(settings.windowBounds)
  diagLog(`validated bounds: ${JSON.stringify(bounds)}`)

  const preloadPath = path.join(__dirname, '../preload/index.js')
  diagLog(`preload path: ${preloadPath}, exists: ${fs.existsSync(preloadPath)}`)

  const rendererPath = path.join(__dirname, '../renderer/index.html')
  diagLog(`renderer path: ${rendererPath}, exists: ${fs.existsSync(rendererPath)}`)

  const isScreenshotMode = !app.isPackaged && Boolean(process.env.VRIGO_SCREENSHOT_PATH)

  mainWindow = new BrowserWindow({
    width: isScreenshotMode ? 1440 : bounds.width,
    height: isScreenshotMode ? 1020 : bounds.height,
    ...(typeof bounds.x === 'number' && typeof bounds.y === 'number' && !isScreenshotMode ? { x: bounds.x, y: bounds.y } : {}),
    minWidth: 960,
    minHeight: 640,
    show: false,
    autoHideMenuBar: true,
    title: 'Vrigo',
    backgroundColor: getStartupBackgroundColor(),
    ...(fs.existsSync(iconPath) ? { icon: iconPath } : {}),
    webPreferences: {
      preload: preloadPath,
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: true
    }
  })
  diagLog('BrowserWindow created')

  // Register IPC handlers
  diagLog('Registering IPC handlers...')
  registerIpcHandlers(mainWindow)
  diagLog('IPC handlers registered')

  if (bounds.isMaximized) {
    mainWindow.maximize()
  }

  // Safety fallback: ensure window is shown even if ready-to-show is delayed
  let hasShown = false
  const showWindowSafely = (source: string): void => {
    diagLog(`showWindowSafely called from: ${source}, hasShown: ${hasShown}`)
    if (mainWindow && !hasShown) {
      hasShown = true
      if (mainWindow.isMinimized()) {
        mainWindow.restore()
      }
      mainWindow.show()
      mainWindow.focus()
      diagLog(`Window shown and focused (source: ${source})`)
    }
  }

  mainWindow.once('ready-to-show', () => {
    diagLog('ready-to-show event fired')
    showWindowSafely('ready-to-show')
  })

  // Fallback timer: if ready-to-show didn't fire within 500ms, force show
  setTimeout(() => {
    showWindowSafely('fallback-timer-500ms')
  }, 500)

  // Save window bounds on resize/move
  const saveCurrentBounds = async (): Promise<void> => {
    if (!mainWindow || mainWindow.isDestroyed()) return
    try {
      const isMaximized = mainWindow.isMaximized()
      const currentBounds = mainWindow.getNormalBounds()
      const currentSettings = await SettingsService.getSettings()
      currentSettings.windowBounds = {
        x: currentBounds.x,
        y: currentBounds.y,
        width: currentBounds.width,
        height: currentBounds.height,
        isMaximized
      }
      await SettingsService.saveSettings(currentSettings)
    } catch {
      // Ignore background save errors
    }
  }

  let saveTimeout: NodeJS.Timeout | null = null
  const debouncedSaveBounds = (): void => {
    if (saveTimeout) clearTimeout(saveTimeout)
    saveTimeout = setTimeout(saveCurrentBounds, 500)
  }

  mainWindow.on('resize', debouncedSaveBounds)
  mainWindow.on('move', debouncedSaveBounds)
  let isClosingControlled = false
  let isForceClosing = false

  mainWindow.on('close', async (event) => {
    if (isForceClosing) {
      saveCurrentBounds()
      return
    }

    event.preventDefault()

    if (isClosingControlled) {
      return
    }

    isClosingControlled = true
    saveCurrentBounds()

    try {
      if (!mainWindow || mainWindow.isDestroyed() || !mainWindow.webContents) {
        isForceClosing = true
        mainWindow?.close()
        return
      }

      // Generate correlation token to prevent stale or duplicate IPC resolution
      const closeRequestId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`

      let onFlushCompleted: ((event: any, res: any) => void) | null = null
      const flushPromise = new Promise<{ success: boolean; error?: string }>((resolve) => {
        const timer = setTimeout(() => {
          cleanup()
          resolve({
            success: false,
            error: 'Editör kaydetme isteğine 4 saniye içinde yanıt vermedi (zaman aşımı).'
          })
        }, 4000)

        onFlushCompleted = (_evt: any, res: any) => {
          if (res && res.closeRequestId && res.closeRequestId !== closeRequestId) {
            return
          }
          clearTimeout(timer)
          cleanup()
          resolve({
            success: Boolean(res?.success),
            error: res?.error
          })
        }

        function cleanup() {
          if (onFlushCompleted) {
            ipcMain.removeListener('app:close-flush-completed', onFlushCompleted)
            onFlushCompleted = null
          }
        }

        ipcMain.on('app:close-flush-completed', onFlushCompleted)
      })

      mainWindow.webContents.send('app:prepare-to-close', { closeRequestId })
      const flushResult = await flushPromise

      // Ensure all queued async writes in ProjectService settle and check for disk errors
      const pendingWritesResult = await ProjectService.waitForPendingWrites()
      if (!pendingWritesResult.success) {
        const errorMsg = pendingWritesResult.errors?.join('; ') || 'Disk yazma hatası'
        flushResult.success = false
        flushResult.error = flushResult.error ? `${flushResult.error} | ${errorMsg}` : errorMsg
      }

      if (!flushResult.success) {
        const choice = dialog.showMessageBoxSync(mainWindow, {
          type: 'warning',
          buttons: ['Yine de Kapat', 'İptal'],
          defaultId: 1,
          cancelId: 1,
          title: 'Kaydedilmemiş Değişiklikler',
          message: 'Son değişiklikler diske güvenli biçimde yazılamadı.',
          detail: `Hata: ${flushResult.error || 'Bilinmeyen yazma hatası'}\n\nPencereyi şimdi kapatırsanız son yazdıklarınız kaybolabilir. Yine de kapatmak istiyor musunuz?`
        })

        if (choice === 0) {
          isForceClosing = true
          mainWindow.close()
        } else {
          isClosingControlled = false
        }
        return
      }

      isForceClosing = true
      mainWindow.close()
    } catch (err: any) {
      diagLog(`Error during graceful shutdown: ${err?.message || String(err)}`)
      isForceClosing = true
      mainWindow?.close()
    } finally {
      isClosingControlled = false
    }
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    diagLog(`RENDERER DID-FAIL-LOAD: code=${errorCode}, desc=${errorDescription}, url=${validatedURL}`)
  })

  mainWindow.webContents.on('did-finish-load', () => {
    diagLog('RENDERER did-finish-load')
    if (isScreenshotMode) {
      setTimeout(async () => {
        try {
          if (mainWindow) {
            if (process.env.VRIGO_SCREENSHOT_SCRIPT) {
              const res = await mainWindow.webContents.executeJavaScript(process.env.VRIGO_SCREENSHOT_SCRIPT)
              diagLog(`[SCREENSHOT_SCRIPT_RESULT] ${JSON.stringify(res)}`)
              console.log(`[SCREENSHOT_SCRIPT_RESULT]`, res)
              await new Promise((r) => setTimeout(r, 1200))
            }
            const image = await mainWindow.webContents.capturePage()
            fs.writeFileSync(process.env.VRIGO_SCREENSHOT_PATH!, image.toPNG())
            diagLog(`[SCREENSHOT_SUCCESS] Captured to ${process.env.VRIGO_SCREENSHOT_PATH}`)
            console.log(`[SCREENSHOT_SUCCESS] Captured to ${process.env.VRIGO_SCREENSHOT_PATH}`)
          }
        } catch (e: any) {
          diagLog(`[SCREENSHOT_ERROR] ${e.message}`)
          console.error('[SCREENSHOT_ERROR]', e)
        } finally {
          app.quit()
        }
      }, 3000)
    }
  })

  mainWindow.webContents.on('console-message', (_event, level, message, line, sourceId) => {
    diagLog(`RENDERER CONSOLE [${level}]: ${message} (${sourceId}:${line})`)
  })

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    diagLog(`RENDERER PROCESS GONE: reason=${details.reason}, exitCode=${details.exitCode}`)
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (process.env['ELECTRON_RENDERER_URL']) {
    diagLog(`Loading dev URL: ${process.env['ELECTRON_RENDERER_URL']}`)
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    diagLog(`Loading file: ${rendererPath}`)
    mainWindow.loadFile(rendererPath).then(() => {
      diagLog('loadFile() resolved')
    }).catch((err) => {
      diagLog(`loadFile() REJECTED: ${err.message}`)
    })
  }
}

const gotSingleInstanceLock = app.requestSingleInstanceLock()
diagLog(`Single instance lock acquired: ${gotSingleInstanceLock}`)

if (!gotSingleInstanceLock) {
  diagLog('Another instance already running, quitting.')
  app.quit()
} else {
  app.on('second-instance', () => {
    diagLog('second-instance event received')
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.show()
      mainWindow.focus()
    }
  })

  app.whenReady().then(async () => {
    diagLog('app.whenReady() resolved')
    try {
      // Ensure permanent Vrigo books directory exists on startup
      const settings = await SettingsService.getSettings()
      if (settings.booksDirectory) {
        await StorageService.setBooksDirectory(settings.booksDirectory)
      } else {
        const defaultBooksDir = StorageService.getDefaultBooksDirectory()
        await StorageService.ensureDirectoryExists(defaultBooksDir)
      }
      // Mount the ACTIVE bookshelf (vault-style root) - takes precedence over the default root
      const activeShelf = await SettingsService.getActiveBookshelf()
      await StorageService.setBooksDirectory(activeShelf.resolvedPath)
      diagLog(`Vrigo books directory initialized: ${StorageService.getBooksDirectory()} (bookshelf: ${activeShelf.shelf?.name || activeShelf.shelf?.id})`)
    } catch (err: any) {
      diagLog(`ERROR initializing books directory: ${err.message}`)
    }

    try {
      await createWindow()
      diagLog('createWindow() completed successfully')
    } catch (err) {
      diagLog(`ERROR creating main window: ${err instanceof Error ? err.stack || err.message : String(err)}`)
    }

    try {
      await initMcpService(() => mainWindow)
    } catch (err: any) {
      diagLog(`ERROR starting AI connections (MCP): ${err?.message || String(err)}`)
    }

    app.on('activate', async function () {
      if (BrowserWindow.getAllWindows().length === 0) await createWindow()
    })
  })

  app.on('window-all-closed', () => {
    diagLog('window-all-closed event')
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })
}

// Export core services for programmatic access and test verification
export { ProjectService } from './services/ProjectService'
export { StorageService } from './services/StorageService'
export { SettingsService } from './services/SettingsService'
export { AtomicFileService } from './services/AtomicFileService'
export { MigrationService } from './services/MigrationService'
export { UpdateService } from './services/UpdateService'

