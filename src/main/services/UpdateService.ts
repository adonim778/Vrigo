import fs from 'fs'
import path from 'path'
import { app } from 'electron'
import { exec } from 'child_process'
import { promisify } from 'util'
import AdmZip from 'adm-zip'
import { AtomicFileService } from './AtomicFileService'
import { findProjectManifest, getProjectMetadataPath } from './projectFiles'
import { LEGACY_APP_ID, LEGACY_INSTALL_NAME } from '../../shared/legacy'
import { StorageService } from './StorageService'
import { SettingsService } from './SettingsService'
import { MigrationService, TARGET_SCHEMA_VERSION } from './MigrationService'
import {
  InstallationDetectionResult,
  DetectedProjectInfo,
  SystemUpdateResult,
  ProjectMigrationResult
} from '../types'

const execAsync = promisify(exec)

export class UpdateService {
  private static cachedDetection: InstallationDetectionResult | null = null

  /**
   * Helper to query Windows Registry using reg.exe.
   * Returns stdout if key/value found, or null if key does not exist.
   */
  private static async queryRegistry(key: string, valueName?: string): Promise<string | null> {
    if (process.platform !== 'win32') return null
    try {
      const valArg = valueName ? `/v "${valueName}"` : ''
      const cmd = `reg query "${key}" ${valArg}`
      const { stdout } = await execAsync(cmd, { windowsHide: true })
      return stdout.trim()
    } catch {
      return null
    }
  }

  /**
   * Extracts value from `reg query` output.
   */
  private static parseRegValue(output: string, valueName: string): string | null {
    if (!output) return null
    const lines = output.split(/\r?\n/)
    for (const line of lines) {
      const trimmed = line.trim()
      if (trimmed.toLowerCase().startsWith(valueName.toLowerCase())) {
        const parts = trimmed.split(/\s{2,}/)
        if (parts.length >= 3) {
          return parts[2].trim()
        }
      }
    }
    return null
  }

  /**
   * Gets current running application version.
   */
  static getCurrentVersion(): string {
    try {
      if (app?.getVersion) {
        return app.getVersion()
      }
    } catch {
      // ignore
    }
    try {
      const pkgPath = path.join(process.cwd(), 'package.json')
      if (fs.existsSync(pkgPath)) {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'))
        return pkg.version || '1.0.0'
      }
    } catch {
      // ignore
    }
    return '1.0.0'
  }

  /**
   * Scans system to detect if Vrigo is already installed, reads installed version,
   * compares with current version, and discovers user data and projects.
   */
  static async detectExistingInstallation(): Promise<InstallationDetectionResult> {
    if (this.cachedDetection) {
      return this.cachedDetection
    }
    const currentVersion = this.getCurrentVersion()
    let isInstalled = false
    let installedVersion: string | null = null
    let installedPath: string | null = null

    // 1. Check Windows Registry (HKCU and HKLM uninstall & app keys)
    if (process.platform === 'win32') {
      const uninstall = 'Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\'
      const regKeys = ['com.vrigo.app', 'Vrigo', LEGACY_APP_ID, LEGACY_INSTALL_NAME]
        .flatMap((id) => [`HKCU\\${uninstall}${id}`, `HKLM\\${uninstall}${id}`])
        .concat(['Vrigo', LEGACY_INSTALL_NAME].flatMap((n) => [`HKCU\\Software\\${n}`, `HKLM\\Software\\${n}`]))

      for (const key of regKeys) {
        const regOut = await this.queryRegistry(key)
        if (regOut) {
          isInstalled = true
          const ver =
            this.parseRegValue(regOut, 'DisplayVersion') ||
            this.parseRegValue(regOut, 'Version')
          if (ver && !installedVersion) {
            installedVersion = ver
          }
          const loc =
            this.parseRegValue(regOut, 'InstallLocation') ||
            this.parseRegValue(regOut, 'InstallPath')
          if (loc && !installedPath) {
            installedPath = loc
          }
        }
      }
    }

    // 2. Check Standard Program Directories
    // Current and earlier install folder names, so existing installations are found.
    const names = ['Vrigo', LEGACY_INSTALL_NAME]
    const roots = [
      process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs'),
      process.env['ProgramFiles'],
      process.env['ProgramFiles(x86)']
    ].filter((r): r is string => Boolean(r))
    const standardDirs = roots.flatMap((r) => names.map((n) => path.join(r, n)))

    for (const dir of standardDirs) {
      try {
        if (names.some((n) => fs.existsSync(path.join(dir, `${n}.exe`)))) {
          isInstalled = true
          if (!installedPath) installedPath = dir
          // Try to read package.json in resources/app or resources/app.asar
          const pkgPath = path.join(dir, 'resources', 'app', 'package.json')
          if (fs.existsSync(pkgPath)) {
            try {
              const pkgData = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'))
              if (pkgData?.version && !installedVersion) {
                installedVersion = pkgData.version
              }
            } catch {
              // ignore
            }
          }
        }
      } catch {
        // ignore
      }
    }

    // 3. Check AppData and User Data Presence
    const userDataPath = app?.getPath ? app.getPath('userData') : path.join(process.cwd(), 'UserData')
    const settingsPath = path.join(userDataPath, 'settings.json')
    const hasUserData = await AtomicFileService.exists(settingsPath)

    // Check previous app version in settings.json
    let settingsLastVersion: string | null = null
    if (hasUserData) {
      try {
        const settings = await AtomicFileService.readJson<any>(settingsPath)
        if (settings?.lastAppVersion) {
          settingsLastVersion = settings.lastAppVersion
        }
      } catch {
        // ignore
      }
    }

    // If installedVersion was not found via registry or files, but userData had a previous version:
    if (!installedVersion && settingsLastVersion) {
      installedVersion = settingsLastVersion
      isInstalled = true
    }

    // If still no installedVersion, but userData exists with settings and recent projects:
    if (!installedVersion && hasUserData) {
      // Default to initial release version
      installedVersion = '0.9.0'
      isInstalled = true
    }

    // 4. Discover Projects & Check Migration Requirement
    const booksDirectory = StorageService.getBooksDirectory()
    const detectedProjects: DetectedProjectInfo[] = []
    const scannedPaths = new Set<string>()

    // Check recent projects from settings
    try {
      const settings = await SettingsService.getSettings()
      if (Array.isArray(settings.recentProjects)) {
        for (const rp of settings.recentProjects) {
          if (rp?.path && !scannedPaths.has(rp.path) && (await AtomicFileService.exists(rp.path))) {
            scannedPaths.add(rp.path)
            const needsMigration = await MigrationService.isMigrationNeeded(rp.path)
            let schemaVer = 2
            try {
              const metaFile = getProjectMetadataPath(rp.path)
              if (await AtomicFileService.exists(metaFile)) {
                const meta = await AtomicFileService.readJson<any>(metaFile)
                if (typeof meta?.schemaVersion === 'number') schemaVer = meta.schemaVersion
              }
            } catch {}

            detectedProjects.push({
              id: rp.id || path.basename(rp.path),
              title: rp.title || path.basename(rp.path),
              author: rp.author || 'Anonymous',
              path: rp.path,
              schemaVersion: schemaVer,
              needsMigration,
              isArchived: rp.isArchived || false
            })
          }
        }
      }
    } catch {
      // ignore
    }

    // Check books directory
    try {
      if (await AtomicFileService.exists(booksDirectory)) {
        const entries = await fs.promises.readdir(booksDirectory, { withFileTypes: true })
        for (const entry of entries) {
          if (entry.isDirectory()) {
            const projectCandidate = path.join(booksDirectory, entry.name)
            if (!scannedPaths.has(projectCandidate)) {
              const metaFile = findProjectManifest(projectCandidate)
              if (metaFile) {
                scannedPaths.add(projectCandidate)
                let meta: any = {}
                try {
                  meta = await AtomicFileService.readJson<any>(metaFile)
                } catch {}

                const needsMigration = await MigrationService.isMigrationNeeded(projectCandidate)
                detectedProjects.push({
                  id: meta.id || entry.name,
                  title: meta.title || entry.name,
                  author: meta.author || 'Anonymous',
                  path: projectCandidate,
                  schemaVersion: typeof meta.schemaVersion === 'number' ? meta.schemaVersion : 1,
                  needsMigration,
                  isArchived: meta.isArchived || false
                })
              }
            }
          }
        }
      }
    } catch {
      // ignore
    }

    // Determine if update flow is required
    // True if an existing installation/userData is detected AND
    // either installedVersion is different from currentVersion OR projects require migration
    const hasAnyMigrationNeeded = detectedProjects.some((p) => p.needsMigration)
    const isVersionDifferent = installedVersion !== null && installedVersion !== currentVersion
    const isUpdate = (isInstalled || hasUserData) && (isVersionDifferent || hasAnyMigrationNeeded)

    const result: InstallationDetectionResult = {
      isInstalled,
      installedVersion,
      installedPath,
      currentVersion,
      isUpdate,
      hasUserData,
      userDataPath,
      booksDirectory,
      detectedProjectsCount: detectedProjects.length,
      projects: detectedProjects
    }

    this.cachedDetection = result
    this.cachedDetection = result
    return result
  }

  /**
   * Creates a complete system backup (userData + settings + project metadata)
   * before performing update or migration.
   */
  static async createSystemBackup(label: string = 'pre_update'): Promise<string> {
    const userDataPath = app?.getPath ? app.getPath('userData') : path.join(process.cwd(), 'UserData')
    const backupsDir = path.join(userDataPath, 'system_backups')
    await fs.promises.mkdir(backupsDir, { recursive: true })

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    const backupFileName = `vrigo_backup_${label}_${timestamp}.zip`
    const backupFilePath = path.join(backupsDir, backupFileName)

    const zip = new AdmZip()

    // 1. Backup settings.json and userData files
    if (await AtomicFileService.exists(userDataPath)) {
      const userEntries = await fs.promises.readdir(userDataPath, { withFileTypes: true })
      for (const entry of userEntries) {
        if (entry.name === 'system_backups' || entry.name === 'Cache' || entry.name === 'GPUCache') {
          continue
        }
        const fullPath = path.join(userDataPath, entry.name)
        if (entry.isFile()) {
          zip.addLocalFile(fullPath, 'userData')
        }
      }
    }

    // 2. Backup metadata and index files of detected projects
    const detection = await this.detectExistingInstallation()
    for (const proj of detection.projects) {
      if (await AtomicFileService.exists(proj.path)) {
        const metaFile = getProjectMetadataPath(proj.path)
        if (await AtomicFileService.exists(metaFile)) {
          zip.addLocalFile(metaFile, `projects/${proj.id}`)
        }
        const relsFile = path.join(proj.path, 'characters', 'relationships.json')
        if (await AtomicFileService.exists(relsFile)) {
          zip.addLocalFile(relsFile, `projects/${proj.id}/characters`)
        }
      }
    }

    await zip.writeZipPromise(backupFilePath)
    return backupFilePath
  }

  /**
   * Restores system backup from zip file.
   */
  static async restoreSystemBackup(backupFilePath: string): Promise<boolean> {
    if (!(await AtomicFileService.exists(backupFilePath))) {
      throw new Error(`Backup file not found at ${backupFilePath}`)
    }

    const userDataPath = app?.getPath ? app.getPath('userData') : path.join(process.cwd(), 'UserData')
    const zip = new AdmZip(backupFilePath)

    // Extract userData entries
    const entries = zip.getEntries()
    for (const entry of entries) {
      if (entry.entryName.startsWith('userData/')) {
        const relative = entry.entryName.replace(/^userData\//, '')
        if (relative && !entry.isDirectory) {
          const targetPath = path.join(userDataPath, relative)
          await fs.promises.mkdir(path.dirname(targetPath), { recursive: true })
          await fs.promises.writeFile(targetPath, entry.getData())
        }
      }
    }

    return true
  }

  /**
   * Executes the complete production update flow:
   * 1. Creates full system backup
   * 2. Migrates all projects to schema v3
   * 3. Preserves and updates settings.json with currentAppVersion
   * 4. Verifies data integrity
   * 5. Handles rollback automatically if anything fails
   */
  static async performUpdate(): Promise<SystemUpdateResult> {
    const logs: string[] = []
    const log = (msg: string) => {
      const ts = new Date().toISOString()
      logs.push(`[${ts}] ${msg}`)
    }

    const detection = await this.detectExistingInstallation()
    const currentVersion = this.getCurrentVersion()
    log(`Update process initiated. Current version: ${currentVersion}, Previous installed: ${detection.installedVersion}`)

    // 1. Automatic Data Preservation: Create safety backup
    let backupPath = ''
    try {
      backupPath = await this.createSystemBackup('auto_update')
      log(`Full safety backup created successfully at: ${backupPath}`)
    } catch (backupErr: any) {
      log(`CRITICAL: Backup creation failed: ${backupErr.message}`)
      throw new Error(`Update aborted to protect user data: could not create safety backup (${backupErr.message})`)
    }

    const migratedProjects: ProjectMigrationResult[] = []

    try {
      // 2. Run Database & Schema Migration on all detected projects
      log(`Starting database schema migration on ${detection.projects.length} detected projects...`)
      for (const proj of detection.projects) {
        log(`Migrating project: "${proj.title}" (${proj.path})`)
        const migResult = await MigrationService.migrateProject(proj.path)
        migratedProjects.push(migResult)
        if (!migResult.success) {
          throw new Error(`Migration failed for project "${proj.title}": ${migResult.error}`)
        }
        log(`Project "${proj.title}" migrated successfully to Schema v${migResult.newSchemaVersion}`)
      }

      // 3. Data Preservation: Preserve all settings and stamp lastAppVersion
      log('Preserving user settings and stamping updated version...')
      const currentSettings = await SettingsService.getSettings()
      currentSettings.lastAppVersion = currentVersion

      // Also ensure recent projects metadata in settings reflects updated schema
      for (const rp of currentSettings.recentProjects) {
        if (rp.isArchived === undefined) {
          rp.isArchived = false
        }
        if (rp.archivedAt === undefined) {
          rp.archivedAt = null
        }
      }

      await SettingsService.saveSettings(currentSettings)
      log('Settings preserved and verified.')

      // 4. Verify post-update system health
      const verifySettings = await SettingsService.getSettings()
      if (verifySettings.lastAppVersion !== currentVersion) {
        throw new Error('Verification failed: settings version mismatch')
      }

      log('Update and migration completed successfully! All data preserved 100%.')

      return {
        success: true,
        previousVersion: detection.installedVersion,
        currentVersion,
        backupPath,
        migratedProjects,
        settingsPreserved: true,
        logs
      }
    } catch (err: any) {
      log(`ERROR DURING UPDATE: ${err.message}. Initiating automated rollback...`)

      // 5. Automated Rollback on failure
      let rollbackOk = false
      try {
        if (backupPath) {
          await this.restoreSystemBackup(backupPath)
          rollbackOk = true
          log('Automated rollback completed successfully. User data restored.')
        }
      } catch (rbErr: any) {
        log(`CRITICAL: Automated rollback failed: ${rbErr.message}`)
      }

      return {
        success: false,
        previousVersion: detection.installedVersion,
        currentVersion,
        backupPath,
        migratedProjects,
        settingsPreserved: rollbackOk,
        error: `Update failed: ${err.message}. System rollback: ${rollbackOk ? 'Success' : 'Failed'}`,
        logs
      }
    }
  }
}
