import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import os from 'os'
import { MigrationService, TARGET_SCHEMA_VERSION, CURRENT_APP_VERSION } from '../src/main/services/MigrationService'
import { UpdateService } from '../src/main/services/UpdateService'
import { ProjectService } from '../src/main/services/ProjectService'
import { AtomicFileService } from '../src/main/services/AtomicFileService'
import { SettingsService } from '../src/main/services/SettingsService'
import { Character, CharacterRelationship, ProjectMetadata } from '../src/main/types'

describe('Agent 3 - Kurulum / Güncelleme / Migration / Veri Koruma Entegrasyon Testleri', () => {
  let tempDir: string

  beforeEach(async () => {
    tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'vrigo-migration-test-'))
  })

  afterEach(async () => {
    try {
      await fs.promises.rm(tempDir, { recursive: true, force: true })
    } catch {
      // ignore cleanup errors
    }
  })

  it('1. Vrigo INSTALLER & MEVCUT KURULUM TESPİTİ: Sürüm karşılaştırması ve proje tespiti', async () => {
    const detection = await UpdateService.detectExistingInstallation()
    expect(detection).toBeDefined()
    expect(detection.currentVersion).toBe('1.1.0')
    expect(typeof detection.isInstalled).toBe('boolean')
    expect(typeof detection.isUpdate).toBe('boolean')
    expect(Array.isArray(detection.projects)).toBe(true)
    expect(typeof detection.booksDirectory).toBe('string')
  })

  it('2. DATA PRESERVATION & SCHEMA MIGRATION: Eski v2 projeyi v3 şemasına %100 veri korumalı yükseltir', async () => {
    const projectDir = path.join(tempDir, 'Eski_Roman')
    await fs.promises.mkdir(projectDir, { recursive: true })

    // Create legacy v2 metadata without isArchived or customCoverImage
    const now = new Date().toISOString()
    const legacyMetadata = {
      id: 'proj_legacy_001',
      title: 'Eski Roman',
      author: 'Ahmet Mithat',
      description: 'Klasik bir dönem romanı',
      createdAt: now,
      updatedAt: now,
      schemaVersion: 2,
      appVersion: '0.1.0',
      cover: {
        color: 'leather-brown',
        style: 'vintage',
        textColor: '#d4af37'
      }
    }
    await AtomicFileService.writeJsonAtomic(path.join(projectDir, 'vrigo.json'), legacyMetadata)
    await AtomicFileService.writeJsonAtomic(path.join(projectDir, 'vrigo.json'), legacyMetadata)

    // Create characters directory with legacy character having embedded relationships
    const charsDir = path.join(projectDir, 'characters')
    await fs.promises.mkdir(charsDir, { recursive: true })

    const char1: any = {
      id: 'char_felatun',
      projectId: 'proj_legacy_001',
      name: 'Felâtun Bey',
      aliases: ['Beyefendi'],
      description: 'Batılılaşma heveslisi genç bir mirasyedi.',
      age: '27',
      // Legacy embedded relationships model:
      relationships: [
        {
          targetCharacterId: 'char_rakim',
          type: 'Arkadaş / Karşıt',
          description: 'Zıt karakterli çocukluk tanıdığı'
        }
      ],
      createdAt: now,
      updatedAt: now
    }

    const char2: any = {
      id: 'char_rakim',
      projectId: 'proj_legacy_001',
      name: 'Râkım Efendi',
      aliases: ['Çalışkan Râkım'],
      description: 'Kendi emeğiyle geçinen aydın genç.',
      age: '28',
      createdAt: now,
      updatedAt: now
    }

    await AtomicFileService.writeJsonAtomic(path.join(charsDir, 'char_felatun.json'), char1)
    await AtomicFileService.writeJsonAtomic(path.join(charsDir, 'char_rakim.json'), char2)
    await AtomicFileService.writeJsonAtomic(path.join(charsDir, 'characters.json'), ['char_felatun', 'char_rakim'])

    // Create manuscript with scene having body but no rich text AST
    const chapDir = path.join(projectDir, 'manuscript', 'chap_01')
    const scenesDir = path.join(chapDir, 'scenes')
    await fs.promises.mkdir(scenesDir, { recursive: true })

    const legacyScene = {
      id: 'scene_01',
      chapterId: 'chap_01',
      title: 'Beyoğlu Akşamı',
      body: 'Felâtun Bey şık bastonuyla caddeden geçiyordu.\n\nRâkım Efendi ise kütüphanesinde çalışıyordu.',
      synopsis: 'Giriş sahnesi',
      status: 'draft',
      order: 0,
      createdAt: now,
      updatedAt: now
    }
    await AtomicFileService.writeJsonAtomic(path.join(scenesDir, 'scene_01.json'), legacyScene)
    await AtomicFileService.writeJsonAtomic(path.join(scenesDir, 'scenes.json'), ['scene_01'])

    // 1. Verify MigrationService detects migration requirement
    const needed = await MigrationService.isMigrationNeeded(projectDir)
    expect(needed).toBe(true)

    // 2. Perform Migration
    const migResult = await MigrationService.migrateProject(projectDir)
    expect(migResult.success).toBe(true)
    expect(migResult.oldSchemaVersion).toBe(2)
    expect(migResult.newSchemaVersion).toBe(TARGET_SCHEMA_VERSION)
    expect(migResult.backupPath).toBeDefined()
    expect(fs.existsSync(migResult.backupPath!)).toBe(true)

    // 3. Verify upgraded metadata
    const upgradedMeta = await AtomicFileService.readJson<ProjectMetadata>(path.join(projectDir, 'vrigo.json'))
    expect(upgradedMeta.schemaVersion).toBe(3)
    expect(upgradedMeta.appVersion).toBe(CURRENT_APP_VERSION)
    expect(upgradedMeta.isArchived).toBe(false)
    expect(upgradedMeta.archivedAt).toBeNull()
    expect(upgradedMeta.customCoverImage).toBeNull()

    // 4. Verify character normalization & attribute preservation
    const updatedChar1 = await AtomicFileService.readJson<Character>(path.join(charsDir, 'char_felatun.json'))
    expect(updatedChar1.name).toBe('Felâtun Bey')
    expect(updatedChar1.age).toBe('27')
    expect(updatedChar1.height).toBe('')
    expect(updatedChar1.weight).toBe('')
    expect(updatedChar1.hairColor).toBe('')
    expect(Array.isArray(updatedChar1.customFields)).toBe(true)
    expect(Array.isArray(updatedChar1.personalityTraits)).toBe(true)
    expect(updatedChar1.lore).toBe('')
    // Legacy embedded relationships must be cleanly removed from character JSON
    expect(updatedChar1.relationships).toBeUndefined()

    // 5. Verify legacy relationships migrated to central relationships.json
    const relsPath = path.join(charsDir, 'relationships.json')
    expect(fs.existsSync(relsPath)).toBe(true)
    const rels = await AtomicFileService.readJson<CharacterRelationship[]>(relsPath)
    expect(rels.length).toBe(1)
    expect(rels[0].sourceCharacterId).toBe('char_felatun')
    expect(rels[0].targetCharacterId).toBe('char_rakim')
    expect(rels[0].type).toBe('Arkadaş / Karşıt')
    expect(rels[0].description).toBe('Zıt karakterli çocukluk tanıdığı')

    // 6. Verify scene body was migrated to rich text content AST
    const updatedScene = await AtomicFileService.readJson<any>(path.join(scenesDir, 'scene_01.json'))
    expect(updatedScene.content).toBeDefined()
    expect(updatedScene.content.type).toBe('doc')
    expect(updatedScene.body).toContain('Felâtun Bey')

    // 7. Verify migration log exists
    const logExists = fs.existsSync(path.join(projectDir, 'migration.log'))
    expect(logExists).toBe(true)

    // 8. Verify isMigrationNeeded is now false
    const neededAfter = await MigrationService.isMigrationNeeded(projectDir)
    expect(neededAfter).toBe(false)
  })

  it('3. IDEMPOTENCY: Zaten v3 olan projede tekrar migration veri bozmaz ve ilişki kopyalamaz', async () => {
    const projectDir = path.join(tempDir, 'Idempotent_Roman')
    await fs.promises.mkdir(projectDir, { recursive: true })

    const now = new Date().toISOString()
    const meta: ProjectMetadata = {
      id: 'proj_idem_001',
      title: 'İdempotent Roman',
      author: 'Yazar',
      description: 'Açıklama',
      createdAt: now,
      updatedAt: now,
      schemaVersion: 3,
      appVersion: '1.0.0',
      isArchived: false,
      archivedAt: null,
      customCoverImage: null
    }
    await AtomicFileService.writeJsonAtomic(path.join(projectDir, 'vrigo.json'), meta)
    await AtomicFileService.writeJsonAtomic(path.join(projectDir, 'vrigo.json'), meta)

    const charsDir = path.join(projectDir, 'characters')
    await fs.promises.mkdir(charsDir, { recursive: true })
    const relsPath = path.join(charsDir, 'relationships.json')
    const existingRels: CharacterRelationship[] = [
      {
        id: 'rel_001',
        projectId: 'proj_idem_001',
        sourceCharacterId: 'char_a',
        targetCharacterId: 'char_b',
        type: 'Dost',
        createdAt: now,
        updatedAt: now
      }
    ]
    await AtomicFileService.writeJsonAtomic(relsPath, existingRels)

    // Run migration twice
    const res1 = await MigrationService.migrateProject(projectDir)
    expect(res1.success).toBe(true)

    const res2 = await MigrationService.migrateProject(projectDir)
    expect(res2.success).toBe(true)

    // Relationships count must remain exactly 1, no duplication
    const finalRels = await AtomicFileService.readJson<CharacterRelationship[]>(relsPath)
    expect(finalRels.length).toBe(1)
    expect(finalRels[0].id).toBe('rel_001')
  })

  it('4. FAILURE & ROLLBACK: Hata durumunda proje .backup yedeğinden kusursuz geri yüklenir', async () => {
    const projectDir = path.join(tempDir, 'Rollback_Test')
    await fs.promises.mkdir(projectDir, { recursive: true })

    const now = new Date().toISOString()
    const originalMeta = {
      id: 'proj_rb_001',
      title: 'Orijinal Başlık',
      author: 'Orijinal Yazar',
      description: 'Önemli veriler',
      createdAt: now,
      updatedAt: now,
      schemaVersion: 2,
      appVersion: '0.1.0'
    }
    await AtomicFileService.writeJsonAtomic(path.join(projectDir, 'vrigo.json'), originalMeta)

    // Create backup
    const backupPath = await MigrationService.createPreMigrationBackup(projectDir, 2)
    expect(fs.existsSync(backupPath)).toBe(true)

    // Simulate corruption: write corrupt/garbled metadata and delete file
    await AtomicFileService.writeAtomic(path.join(projectDir, 'vrigo.json'), 'CORRUPTED DATA {{{{')

    // Perform rollback
    await MigrationService.rollbackMigration(projectDir, backupPath)

    // Verify original valid data was restored
    const restoredMeta = await AtomicFileService.readJson<any>(path.join(projectDir, 'vrigo.json'))
    expect(restoredMeta.title).toBe('Orijinal Başlık')
    expect(restoredMeta.author).toBe('Orijinal Yazar')
    expect(restoredMeta.schemaVersion).toBe(2)
  })

  it('5. SYSTEM INTEGRATION: ProjectService ve RecentStore arşivleme ve özel kapak entegrasyonu', async () => {
    const project = await ProjectService.createProject({
      title: 'Entegrasyon Kitabı',
      author: 'Test Yazarı',
      parentDirectory: tempDir,
      cover: {
        color: 'sapphire',
        style: 'art-deco',
        textColor: '#ffffff',
        customCoverImage: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
      }
    })

    expect(project.metadata.schemaVersion).toBe(3)
    expect(project.metadata.isArchived).toBe(false)
    expect(project.metadata.customCoverImage).toContain('data:image/png;base64')

    // Test archive toggle
    const archived = await ProjectService.updateProjectArchiveStatus(project.path, true)
    expect(archived.isArchived).toBe(true)
    expect(archived.archivedAt).toBeDefined()

    const unarchived = await ProjectService.updateProjectArchiveStatus(project.path, false)
    expect(unarchived.isArchived).toBe(false)
    expect(unarchived.archivedAt).toBeNull()

    // Test custom cover update
    const updatedCover = await ProjectService.updateProjectCover(project.path, {
      color: 'emerald',
      style: 'gilded',
      customCoverImage: 'data:image/jpeg;base64,newCoverImage'
    })
    expect(updatedCover.cover?.color).toBe('emerald')
    expect(updatedCover.customCoverImage).toBe('data:image/jpeg;base64,newCoverImage')
  })
})
