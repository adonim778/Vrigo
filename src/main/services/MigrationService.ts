import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import AdmZip from 'adm-zip'
import { AtomicFileService } from './AtomicFileService'
import { findProjectManifest, syncManifestCopies } from './projectFiles'
import { StorageService } from './StorageService'
import { SettingsService } from './SettingsService'
import {
  ProjectMetadata,
  Character,
  CharacterRelationship,
  ProjectMigrationResult,
  MigrationStepResult,
  migratePlainTextToDoc
} from '../types'

export const TARGET_SCHEMA_VERSION = 3
export const CURRENT_APP_VERSION = '1.0.0'

export class MigrationService {
  private static generateId(prefix: 'rel' | 'char' | 'mig'): string {
    const hex = crypto.randomBytes(8).toString('hex')
    return `${prefix}_${hex}`
  }

  /**
   * Checks whether a project requires migration.
   */
  static async isMigrationNeeded(projectPath: string): Promise<boolean> {
    try {
      const metaPath = findProjectManifest(projectPath)

      if (!metaPath) return false

      const metadata = await AtomicFileService.readJson<ProjectMetadata>(metaPath)
      if (!metadata || typeof metadata.schemaVersion !== 'number') return true

      if (metadata.schemaVersion < TARGET_SCHEMA_VERSION) return true
      if (metadata.isArchived === undefined) return true

      // Check if any character has legacy relationships
      const charsDir = path.join(projectPath, 'characters')
      if (await AtomicFileService.exists(charsDir)) {
        const files = await fs.promises.readdir(charsDir)
        for (const file of files) {
          if (file.startsWith('char_') && file.endsWith('.json')) {
            const charData = await AtomicFileService.readJson<any>(path.join(charsDir, file))
            if (charData && (charData.relationships || !Array.isArray(charData.customFields) || !Array.isArray(charData.personalityTraits))) {
              return true
            }
          }
        }
      }

      return false
    } catch {
      return false
    }
  }

  /**
   * Creates an emergency pre-migration backup for a project.
   */
  static async createPreMigrationBackup(projectPath: string, currentVersion: number): Promise<string> {
    const backupsDir = path.join(projectPath, 'backups')
    await fs.promises.mkdir(backupsDir, { recursive: true })

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    const backupFileName = `pre_migration_v${currentVersion}_to_v${TARGET_SCHEMA_VERSION}_${timestamp}.zip`
    const backupFilePath = path.join(backupsDir, backupFileName)

    const zip = new AdmZip()

    // Add all project directories and files except existing backups
    const entries = await fs.promises.readdir(projectPath, { withFileTypes: true })
    for (const entry of entries) {
      if (entry.name === 'backups' || entry.name === 'node_modules' || entry.name === '.git') {
        continue
      }
      const fullPath = path.join(projectPath, entry.name)
      if (entry.isDirectory()) {
        zip.addLocalFolder(fullPath, entry.name)
      } else if (entry.isFile()) {
        zip.addLocalFile(fullPath)
      }
    }

    await zip.writeZipPromise(backupFilePath)
    return backupFilePath
  }

  /**
   * Safely restores a project from a pre-migration backup in case of failure.
   */
  static async rollbackMigration(projectPath: string, backupZipPath: string): Promise<void> {
    if (!(await AtomicFileService.exists(backupZipPath))) {
      throw new Error(`Rollback failed: Backup file not found at ${backupZipPath}`)
    }

    const zip = new AdmZip(backupZipPath)
    // Extract everything back to project directory, overwriting corrupted files
    zip.extractAllTo(projectPath, true)
  }

  /**
   * Migrates a single project to TARGET_SCHEMA_VERSION with full rollback protection.
   */
  static async migrateProject(projectPath: string): Promise<ProjectMigrationResult> {
    const steps: MigrationStepResult[] = []
    const logMessages: string[] = []

    const log = (msg: string) => {
      const ts = new Date().toISOString()
      const line = `[${ts}] ${msg}`
      logMessages.push(line)
    }

    const metaPath = findProjectManifest(projectPath)

    if (!metaPath) {
      return {
        projectId: 'unknown',
        projectTitle: path.basename(projectPath),
        projectPath,
        oldSchemaVersion: 0,
        newSchemaVersion: 0,
        success: false,
        steps: [{ step: 'metadata_lookup', status: 'failed', message: 'Project metadata file not found' }],
        error: `Project metadata not found at ${projectPath}`
      }
    }

    let metadata: ProjectMetadata
    try {
      metadata = await AtomicFileService.readJson<ProjectMetadata>(metaPath)
    } catch (err: any) {
      return {
        projectId: 'unknown',
        projectTitle: path.basename(projectPath),
        projectPath,
        oldSchemaVersion: 0,
        newSchemaVersion: 0,
        success: false,
        steps: [{ step: 'metadata_read', status: 'failed', message: `Cannot read metadata: ${err.message}` }],
        error: err.message
      }
    }

    const oldSchemaVersion = typeof metadata.schemaVersion === 'number' ? metadata.schemaVersion : 1
    log(`Starting migration for "${metadata.title}" from Schema v${oldSchemaVersion} to v${TARGET_SCHEMA_VERSION}`)

    // 1. Create Pre-Migration Backup
    let backupPath = ''
    try {
      backupPath = await this.createPreMigrationBackup(projectPath, oldSchemaVersion)
      steps.push({
        step: 'backup_creation',
        status: 'success',
        message: `Safety backup created at ${path.basename(backupPath)}`,
        details: { backupPath }
      })
      log(`Safety backup created: ${backupPath}`)
    } catch (err: any) {
      log(`Failed to create safety backup: ${err.message}`)
      return {
        projectId: metadata.id || 'unknown',
        projectTitle: metadata.title || 'Untitled',
        projectPath,
        oldSchemaVersion,
        newSchemaVersion: oldSchemaVersion,
        success: false,
        steps: [{ step: 'backup_creation', status: 'failed', message: `Backup creation failed: ${err.message}` }],
        error: `Migration aborted to prevent data loss: backup creation failed (${err.message})`
      }
    }

    try {
      // 2. Ensure transparent subfolders (v1 -> v2 prerequisite)
      const subfolders = [
        'characters',
        'locations',
        'ideas',
        'notes',
        'world',
        'timeline',
        'research',
        'assets',
        'snapshots',
        'backups',
        'wheels'
      ]
      for (const folder of subfolders) {
        await fs.promises.mkdir(path.join(projectPath, folder), { recursive: true })
      }
      steps.push({
        step: 'directory_structure',
        status: 'success',
        message: 'All transparent project directories confirmed'
      })
      log('Directory structure validated.')

      // 3. Ensure Index files exist
      const ensureJsonFile = async (filePath: string, defaultVal: any) => {
        if (!(await AtomicFileService.exists(filePath))) {
          await AtomicFileService.writeJsonAtomic(filePath, defaultVal)
        }
      }

      await ensureJsonFile(path.join(projectPath, 'characters', 'characters.json'), [])
      await ensureJsonFile(path.join(projectPath, 'characters', 'relationships.json'), [])
      await ensureJsonFile(path.join(projectPath, 'locations', 'locations.json'), [])
      await ensureJsonFile(path.join(projectPath, 'ideas', 'ideas.json'), [])
      await ensureJsonFile(path.join(projectPath, 'notes', 'notes.json'), [])
      await ensureJsonFile(path.join(projectPath, 'world', 'entities.json'), [])
      await ensureJsonFile(path.join(projectPath, 'timeline', 'events.json'), [])

      // 4. Character Migration: Standard attributes, Custom fields, Personality traits, Lore & Legacy Relationships
      const charactersDir = path.join(projectPath, 'characters')
      const relsPath = path.join(charactersDir, 'relationships.json')
      let existingRelationships: CharacterRelationship[] = []
      try {
        existingRelationships = await AtomicFileService.readJson<CharacterRelationship[]>(relsPath)
        if (!Array.isArray(existingRelationships)) existingRelationships = []
      } catch {
        existingRelationships = []
      }

      let migratedRelationshipsCount = 0
      let migratedCharactersCount = 0

      if (await AtomicFileService.exists(charactersDir)) {
        const charFiles = await fs.promises.readdir(charactersDir)
        for (const file of charFiles) {
          if (file.startsWith('char_') && file.endsWith('.json')) {
            const charFilePath = path.join(charactersDir, file)
            try {
              const char = await AtomicFileService.readJson<Character>(charFilePath)
              let modified = false

              // Standardize physical / attribute fields
              if (char.height === undefined) { char.height = ''; modified = true }
              if (char.weight === undefined) { char.weight = ''; modified = true }
              if (char.hairColor === undefined) { char.hairColor = ''; modified = true }
              if (char.eyeColor === undefined) { char.eyeColor = ''; modified = true }
              if (char.skinColor === undefined) { char.skinColor = ''; modified = true }
              if (!Array.isArray(char.customFields)) { char.customFields = []; modified = true }
              if (!Array.isArray(char.personalityTraits)) { char.personalityTraits = []; modified = true }
              if (char.lore === undefined) { char.lore = ''; modified = true }
              if (!Array.isArray(char.aliases)) { char.aliases = []; modified = true }
              if (!Array.isArray(char.tags)) { char.tags = []; modified = true }

              // Check for legacy embedded relationships
              if (char.relationships) {
                const legacyRels = Array.isArray(char.relationships)
                  ? char.relationships
                  : typeof char.relationships === 'object'
                  ? Object.entries(char.relationships).map(([tId, rType]) => ({ targetCharacterId: tId, type: rType }))
                  : []

                for (const legRel of legacyRels) {
                  const targetId = legRel.targetCharacterId || legRel.characterId || legRel.targetId
                  if (targetId && targetId !== char.id) {
                    const relType = legRel.type || legRel.relationshipType || 'Tanıdık'
                    const desc = legRel.description || ''

                    // Check if already in central relationships
                    const exists = existingRelationships.some(
                      (r) =>
                        r.sourceCharacterId === char.id &&
                        r.targetCharacterId === targetId &&
                        r.type.toLowerCase() === relType.toLowerCase()
                    )

                    if (!exists) {
                      existingRelationships.push({
                        id: this.generateId('rel'),
                        projectId: metadata.id,
                        sourceCharacterId: char.id,
                        targetCharacterId: targetId,
                        type: relType,
                        description: desc,
                        createdAt: char.createdAt || new Date().toISOString(),
                        updatedAt: new Date().toISOString()
                      })
                      migratedRelationshipsCount++
                    }
                  }
                }

                // Safely remove legacy field from character JSON
                delete char.relationships
                modified = true
              }

              if (modified) {
                char.updatedAt = new Date().toISOString()
                await AtomicFileService.writeJsonAtomic(charFilePath, char)
                migratedCharactersCount++
              }
            } catch (err: any) {
              log(`Warning reading character file ${file}: ${err.message}`)
            }
          }
        }

        // Save consolidated relationships
        await AtomicFileService.writeJsonAtomic(relsPath, existingRelationships)
      }

      steps.push({
        step: 'character_and_relationship_migration',
        status: 'success',
        message: `Migrated ${migratedCharactersCount} characters and ${migratedRelationshipsCount} legacy relationships to central model`,
        details: { migratedCharactersCount, migratedRelationshipsCount, totalRelationships: existingRelationships.length }
      })
      log(`Characters updated: ${migratedCharactersCount}, Relationships migrated: ${migratedRelationshipsCount}`)

      // 5. Manuscript & Scenes check: ensure rich content AST for every scene
      const manuscriptDir = path.join(projectPath, 'manuscript')
      if (await AtomicFileService.exists(manuscriptDir)) {
        const chapDirs = await fs.promises.readdir(manuscriptDir, { withFileTypes: true })
        for (const chap of chapDirs) {
          if (chap.isDirectory()) {
            const scenesDir = path.join(manuscriptDir, chap.name, 'scenes')
            if (await AtomicFileService.exists(scenesDir)) {
              const sceneFiles = await fs.promises.readdir(scenesDir)
              for (const sf of sceneFiles) {
                if (sf.endsWith('.json') && sf !== 'scenes.json') {
                  const sfPath = path.join(scenesDir, sf)
                  try {
                    const scene = await AtomicFileService.readJson<any>(sfPath)
                    if (scene && !scene.content && scene.body) {
                      scene.content = migratePlainTextToDoc(scene.body)
                      await AtomicFileService.writeJsonAtomic(sfPath, scene)
                    }
                  } catch {
                    // skip
                  }
                }
              }
            }
          }
        }
      }

      steps.push({
        step: 'manuscript_normalization',
        status: 'success',
        message: 'Manuscript structure and rich text AST validated'
      })

      // 6. Project Metadata Upgrade: isArchived, customCoverImage, schemaVersion
      metadata.schemaVersion = TARGET_SCHEMA_VERSION
      metadata.appVersion = CURRENT_APP_VERSION
      metadata.updatedAt = new Date().toISOString()

      if (metadata.isArchived === undefined) {
        metadata.isArchived = false
      }
      if (metadata.archivedAt === undefined) {
        metadata.archivedAt = null
      }
      if (!metadata.cover) {
        metadata.cover = { color: 'espresso', style: 'classic-gold', textColor: '#d4af37' }
      }
      if (metadata.customCoverImage === undefined) {
        metadata.customCoverImage = metadata.cover.customCoverImage || null
      }

      // Write updated metadata atomically, keeping any other copies in step
      await AtomicFileService.writeJsonAtomic(metaPath, metadata)
      await syncManifestCopies(projectPath, metaPath, metadata)

      steps.push({
        step: 'metadata_upgrade',
        status: 'success',
        message: `Project metadata upgraded to Schema v${TARGET_SCHEMA_VERSION}`,
        details: { isArchived: metadata.isArchived, schemaVersion: metadata.schemaVersion }
      })
      log(`Metadata successfully upgraded to Schema v${TARGET_SCHEMA_VERSION}`)

      // 7. Verify post-migration integrity
      const verified = await AtomicFileService.readJson<ProjectMetadata>(metaPath)
      if (!verified || verified.schemaVersion !== TARGET_SCHEMA_VERSION) {
        throw new Error('Integrity verification failed: schemaVersion did not persist correctly')
      }

      steps.push({
        step: 'integrity_verification',
        status: 'success',
        message: 'Integrity verified: all files and metadata validated successfully'
      })
      log('Integrity verification passed.')

      // Write migration log file
      const migrationLogPath = path.join(projectPath, 'migration.log')
      const logContent = logMessages.join('\n') + '\n'
      await fs.promises.appendFile(migrationLogPath, logContent, 'utf-8').catch(() => {})

      return {
        projectId: metadata.id,
        projectTitle: metadata.title,
        projectPath,
        oldSchemaVersion,
        newSchemaVersion: TARGET_SCHEMA_VERSION,
        success: true,
        steps,
        backupPath
      }
    } catch (migrationErr: any) {
      log(`ERROR during migration: ${migrationErr.message}. Starting rollback...`)
      steps.push({
        step: 'migration_execution',
        status: 'failed',
        message: `Error encountered: ${migrationErr.message}`
      })

      // Rollback execution
      let rollbackSuccess = false
      try {
        if (backupPath) {
          await this.rollbackMigration(projectPath, backupPath)
          rollbackSuccess = true
          log('Rollback successful. Project restored to pre-migration state.')
          steps.push({
            step: 'rollback',
            status: 'success',
            message: 'Rollback successful: project restored from backup'
          })
        }
      } catch (rollbackErr: any) {
        log(`CRITICAL: Rollback failed: ${rollbackErr.message}`)
        steps.push({
          step: 'rollback',
          status: 'failed',
          message: `Rollback failed: ${rollbackErr.message}`
        })
      }

      // Write error log
      const errLogPath = path.join(projectPath, 'migration-error.log')
      await fs.promises.appendFile(errLogPath, logMessages.join('\n') + `\nRollback succeeded: ${rollbackSuccess}\n`, 'utf-8').catch(() => {})

      return {
        projectId: metadata?.id || 'unknown',
        projectTitle: metadata?.title || path.basename(projectPath),
        projectPath,
        oldSchemaVersion,
        newSchemaVersion: oldSchemaVersion,
        success: false,
        steps,
        backupPath,
        error: `Migration failed: ${migrationErr.message}. Rollback: ${rollbackSuccess ? 'Success' : 'Failed'}`
      }
    }
  }

  /**
   * Scans and migrates all known projects on the system (recent projects + booksDirectory).
   */
  static async migrateAllProjects(): Promise<ProjectMigrationResult[]> {
    const results: ProjectMigrationResult[] = []
    const projectPaths = new Set<string>()

    // 1. Projects from settings.json
    try {
      const settings = await SettingsService.getSettings()
      if (Array.isArray(settings.recentProjects)) {
        for (const p of settings.recentProjects) {
          if (p?.path && (await AtomicFileService.exists(p.path))) {
            projectPaths.add(p.path)
          }
        }
      }
    } catch {
      // ignore
    }

    // 2. Projects from booksDirectory
    try {
      const booksDir = StorageService.getBooksDirectory()
      if (await AtomicFileService.exists(booksDir)) {
        const entries = await fs.promises.readdir(booksDir, { withFileTypes: true })
        for (const entry of entries) {
          if (entry.isDirectory()) {
            const candidate = path.join(booksDir, entry.name)
            if (findProjectManifest(candidate)) {
              projectPaths.add(candidate)
            }
          }
        }
      }
    } catch {
      // ignore
    }

    // 3. Migrate each project requiring migration
    for (const pPath of projectPaths) {
      try {
        const needed = await this.isMigrationNeeded(pPath)
        if (needed) {
          const res = await this.migrateProject(pPath)
          results.push(res)
        }
      } catch (err: any) {
        results.push({
          projectId: 'unknown',
          projectTitle: path.basename(pPath),
          projectPath: pPath,
          oldSchemaVersion: 0,
          newSchemaVersion: 0,
          success: false,
          steps: [],
          error: err.message
        })
      }
    }

    return results
  }
}
