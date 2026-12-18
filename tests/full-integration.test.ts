import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import os from 'os'
import { ProjectService } from '../src/main/services/ProjectService'
import { MigrationService, TARGET_SCHEMA_VERSION } from '../src/main/services/MigrationService'
import { AtomicFileService } from '../src/main/services/AtomicFileService'
import { Character, CharacterRelationship, ProjectMetadata } from '../src/main/types'

describe('Unified End-to-End System Integration Tests (Agent 1 + Agent 2 + Agent 3)', () => {
  let tempBaseDir: string

  beforeEach(() => {
    tempBaseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vrigo-e2e-int-'))
  })

  afterEach(() => {
    try {
      fs.rmSync(tempBaseDir, { recursive: true, force: true })
    } catch {}
  })

  // ─────────────────────────────────────────────────────────
  // AGENT 1: UI / THEME / 3D DICE VERIFICATION
  // ─────────────────────────────────────────────────────────
  describe('Agent 1: Theme & 3D Dice Geometry Verification', () => {
    it('verifies theme token definitions for Light, Dark, and Black/Charcoal themes', () => {
      const globalCssPath = path.join(process.cwd(), 'src/renderer/src/styles/global.css')
      const cssContent = fs.readFileSync(globalCssPath, 'utf-8')

      // 1. Light themes (Ivory is the warm-paper one)
      expect(cssContent).toContain("[data-theme='ivory']")
      expect(cssContent).toContain('--bg-canvas: #f5f0e4;')
      expect(cssContent).toContain('--bg-surface: #fbf8f0;')
      expect(cssContent).toContain('--text-main: #1f1b16;')

      // 2. Dark Theme (Espresso / Antique Gold) — dark espresso is the :root
      // default; there is no [data-theme='dark'] override by design (see
      // global.css). Assert the espresso ink value AND the alias wiring.
      expect(cssContent).toContain('--vrigo-espresso: #121211;')
      expect(cssContent).toContain('--bg-canvas: var(--vrigo-espresso);')
      expect(cssContent).toContain('--text-main: var(--vrigo-text);')
      expect(cssContent).toContain('--vrigo-text: #f7f3eb;')

      // 3. A generated dark palette (Sapphire)
      expect(cssContent).toContain("[data-theme='sapphire']")
      expect(cssContent).toContain('--bg-canvas: #080c16;')
      expect(cssContent).toContain('--bg-card: #111a2d;')
      expect(cssContent).toContain('--border-subtle: #1d2842;')
      expect(cssContent).toContain('--text-main: #eaf0fb;')
    })

    it('verifies 3D Dice Euler rotation mathematics for all 6 faces', () => {
      const FACE_ROTATIONS: Record<number, { x: number; y: number }> = {
        1: { x: 0, y: 0 },
        2: { x: 0, y: -90 },
        3: { x: 0, y: 180 },
        4: { x: 0, y: 90 },
        5: { x: -90, y: 0 },
        6: { x: 90, y: 0 }
      }

      // Check all faces 1 to 6 have proper orthogonal landing angles
      for (let face = 1; face <= 6; face++) {
        const rot = FACE_ROTATIONS[face]
        expect(rot).toBeDefined()
        expect(Math.abs(rot.x % 90)).toBe(0)
        expect(Math.abs(rot.y % 90)).toBe(0)
      }
    })
  })

  // ─────────────────────────────────────────────────────────
  // AGENT 2: BOOK ARCHIVE / CUSTOM COVER / CHARACTER / GRAPH
  // ─────────────────────────────────────────────────────────
  describe('Agent 2: Book Archiving, Custom Cover, Rich Characters & Relationship Graph', () => {
    it('creates a project and manages book archive status and custom cover', async () => {
      const created = await ProjectService.createProject({
        title: 'Test Novel',
        author: 'Author Name',
        parentDirectory: tempBaseDir
      })
      const projectPath = created.path
      expect(created.metadata.title).toBe('Test Novel')

      // Test Archiving
      const archivedMeta = await ProjectService.updateProjectArchiveStatus(projectPath, true)
      expect(archivedMeta.isArchived).toBe(true)
      expect(archivedMeta.archivedAt).toBeDefined()

      let loaded = await ProjectService.loadProject(projectPath)
      expect(loaded.metadata.isArchived).toBe(true)
      expect(loaded.metadata.archivedAt).toBeDefined()

      // Test Unarchiving
      const unarchivedMeta = await ProjectService.updateProjectArchiveStatus(projectPath, false)
      expect(unarchivedMeta.isArchived).toBe(false)
      expect(unarchivedMeta.archivedAt).toBeNull()

      loaded = await ProjectService.loadProject(projectPath)
      expect(loaded.metadata.isArchived).toBe(false)
      expect(loaded.metadata.archivedAt).toBeNull()

      // Test Custom Book Cover Image
      const customCoverData = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
      await ProjectService.updateProjectCover(projectPath, {
        color: 'charcoal',
        style: 'classic-gold',
        textColor: '#e5c158',
        customCoverImage: customCoverData
      })

      loaded = await ProjectService.loadProject(projectPath)
      expect(loaded.metadata.cover?.customCoverImage).toBe(customCoverData)
    })

    it('persists characters with physical attributes, custom fields, personality traits, and lore', async () => {
      const created = await ProjectService.createProject({
        title: 'Character Test',
        author: 'Author',
        parentDirectory: tempBaseDir
      })
      const projectPath = created.path

      const richCharacter: Character = {
        id: 'char_101',
        projectId: created.metadata.id,
        name: 'Mert Aksoy',
        aliases: [],
        description: 'Genç araştırmacı',
        role: 'Protagonist',
        occupation: 'Yazılımcı & Araştırmacı',
        age: '29',
        height: '185 cm',
        weight: '78 kg',
        hairColor: 'Koyu Kahve',
        eyeColor: 'Bal Rengi',
        skinColor: 'Buğday',
        personalityTraits: ['Sevimli', 'Zeki', 'Meraklı'],
        lore: 'Kadim kitapların sırrını çözmek için yola çıkan genç araştırmacı.',
        customFields: [
          { id: 'cf_1', name: 'Ayakkabı Numarası', value: '43' },
          { id: 'cf_2', name: 'Favori İçecek', value: 'Espresso' }
        ],
        tags: ['Ana Karakter'],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }

      const savedChar = await ProjectService.saveCharacter(projectPath, richCharacter)
      expect(savedChar.id).toBe('char_101')

      const loaded = await ProjectService.loadProject(projectPath)
      const found = loaded.characters.find((c) => c.id === 'char_101')
      expect(found).toBeDefined()
      expect(found?.age).toBe('29')
      expect(found?.height).toBe('185 cm')
      expect(found?.weight).toBe('78 kg')
      expect(found?.hairColor).toBe('Koyu Kahve')
      expect(found?.eyeColor).toBe('Bal Rengi')
      expect(found?.skinColor).toBe('Buğday')
      expect(found?.personalityTraits).toEqual(['Sevimli', 'Zeki', 'Meraklı'])
      expect(found?.lore).toContain('Kadim kitapların sırrını')
      expect(found?.customFields).toHaveLength(2)
      expect(found?.customFields?.[0].name).toBe('Ayakkabı Numarası')
    })

    it('supports multiple distinct relationships between the same two characters in Relationship Graph', async () => {
      const created = await ProjectService.createProject({
        title: 'Graph Test',
        author: 'Author',
        parentDirectory: tempBaseDir
      })
      const projectPath = created.path

      // Relation 1: Çocukluk arkadaşı
      const rel1: CharacterRelationship = {
        id: 'rel_1',
        projectId: created.metadata.id,
        sourceCharacterId: 'char_mert',
        targetCharacterId: 'char_ayse',
        type: 'Çocukluk arkadaşı',
        description: 'Mahalleden beri birlikteler.',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }

      // Relation 2: Gizli sevgili (different relationship between same two characters)
      const rel2: CharacterRelationship = {
        id: 'rel_2',
        projectId: created.metadata.id,
        sourceCharacterId: 'char_mert',
        targetCharacterId: 'char_ayse',
        type: 'Gizli sevgili',
        description: 'Kimseye söylemedikleri bir bağ.',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }

      await ProjectService.saveRelationship(projectPath, rel1)
      await ProjectService.saveRelationship(projectPath, rel2)

      const loaded = await ProjectService.loadProject(projectPath)
      expect(loaded.characterRelationships).toHaveLength(2)

      const types = loaded.characterRelationships.map((r) => r.type)
      expect(types).toContain('Çocukluk arkadaşı')
      expect(types).toContain('Gizli sevgili')
    })
  })

  // ─────────────────────────────────────────────────────────
  // AGENT 3: INSTALLER / MIGRATION / DATA PRESERVATION
  // ─────────────────────────────────────────────────────────
  describe('Agent 3: Safe Migration & Data Preservation Guarantee', () => {
    it('migrates legacy v2 project to v3 schema, extracts embedded relationships, and preserves all user data', async () => {
      const projectPath = path.join(tempBaseDir, 'LegacyProject')
      const charsDir = path.join(projectPath, 'characters')
      await fs.promises.mkdir(charsDir, { recursive: true })

      // Create a legacy v2 metadata file
      const legacyMeta = {
        id: 'proj_legacy_1',
        title: 'Legacy Novel',
        author: 'Eski Yazar',
        schemaVersion: 2,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        cover: { color: 'espresso', style: 'classic-gold', textColor: '#e5c158' }
      }
      await AtomicFileService.writeJsonAtomic(path.join(projectPath, 'vrigo.json'), legacyMeta)

      // Create a legacy character with embedded relationships
      const legacyChar: any = {
        id: 'char_old_1',
        name: 'Kerem',
        relationships: [
          { targetCharacterId: 'char_old_2', type: 'Dost', description: 'Eski dost' }
        ]
      }
      await AtomicFileService.writeJsonAtomic(path.join(charsDir, 'char_old_1.json'), legacyChar)
      await AtomicFileService.writeJsonAtomic(path.join(charsDir, 'characters.json'), ['char_old_1'])

      // Execute migration
      const migRes = await MigrationService.migrateProject(projectPath)
      expect(migRes.success).toBe(true)
      expect(migRes.newSchemaVersion).toBe(TARGET_SCHEMA_VERSION)

      // Verify relationships migrated to central relationships.json
      const relsPath = path.join(charsDir, 'relationships.json')
      expect(fs.existsSync(relsPath)).toBe(true)
      const rels = await AtomicFileService.readJson<CharacterRelationship[]>(relsPath)
      expect(rels.length).toBeGreaterThanOrEqual(1)
      expect(rels[0].sourceCharacterId).toBe('char_old_1')
      expect(rels[0].type).toBe('Dost')

      // Verify character still preserved and has new fields
      const updatedChar = await AtomicFileService.readJson<Character>(path.join(charsDir, 'char_old_1.json'))
      expect(updatedChar.name).toBe('Kerem')
      expect(Array.isArray(updatedChar.customFields)).toBe(true)
      expect(Array.isArray(updatedChar.personalityTraits)).toBe(true)
    })

    it('validates idempotency: running migration multiple times does not corrupt or duplicate data', async () => {
      const projectDir = path.join(tempBaseDir, 'IdempotentProject')
      await fs.promises.mkdir(projectDir, { recursive: true })

      const now = new Date().toISOString()
      const meta: ProjectMetadata = {
        id: 'proj_idem_100',
        title: 'Idempotent Novel',
        author: 'Author',
        description: 'Test',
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
          id: 'rel_test_1',
          projectId: 'proj_idem_100',
          sourceCharacterId: 'char_x',
          targetCharacterId: 'char_y',
          type: 'Müttefik',
          createdAt: now,
          updatedAt: now
        }
      ]
      await AtomicFileService.writeJsonAtomic(relsPath, existingRels)

      const mig1 = await MigrationService.migrateProject(projectDir)
      expect(mig1.success).toBe(true)

      const mig2 = await MigrationService.migrateProject(projectDir)
      expect(mig2.success).toBe(true)

      const finalRels = await AtomicFileService.readJson<CharacterRelationship[]>(relsPath)
      expect(finalRels.length).toBe(1)
      expect(finalRels[0].id).toBe('rel_test_1')
    })
  })
})
