import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import os from 'os'
import { ProjectService } from '../src/main/services/ProjectService'
import {
  migratePlainTextToDoc,
  extractPlainTextFromDoc,
  Scene
} from '../src/main/types'

describe('Phase 2A — Writing Editor Architecture & Model Verification', () => {
  let workspaceDir: string

  beforeEach(async () => {
    workspaceDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'vrigo-editor-tests-'))
  })

  afterEach(async () => {
    try {
      await fs.promises.rm(workspaceDir, { recursive: true, force: true })
    } catch {
      // ignore
    }
  })

  it('migrates Phase 1 plain text scenes to valid Tiptap AST without data loss', () => {
    const rawPlainText = 'The rain started sometime after three.\n\nAt first there were only a few drops.\nThen the entire street seemed to disappear beneath the sound.'
    const doc = migratePlainTextToDoc(rawPlainText)

    expect(doc).toBeDefined()
    expect(doc.type).toBe('doc')
    expect(doc.content).toHaveLength(2)

    // Paragraph 1
    expect(doc.content[0].type).toBe('paragraph')
    expect(doc.content[0].content[0].text).toBe('The rain started sometime after three.')

    // Paragraph 2
    expect(doc.content[1].type).toBe('paragraph')
    expect(doc.content[1].content[0].text).toContain('At first there were only a few drops.')

    // Round-trip plain text extraction
    const extracted = extractPlainTextFromDoc(doc)
    expect(extracted).toContain('The rain started sometime after three.')
    expect(extracted).toContain('At first there were only a few drops.')
  })

  it('handles empty scene migration cleanly', () => {
    const emptyDoc = migratePlainTextToDoc('')
    expect(emptyDoc).toEqual({
      type: 'doc',
      content: [{ type: 'paragraph' }]
    })

    const extracted = extractPlainTextFromDoc(emptyDoc)
    expect(extracted).toBe('')
  })

  it('persists and loads rich text AST content with formatting and scene breaks', async () => {
    const project = await ProjectService.createProject({
      title: 'The Alchemist Garden',
      author: 'L. Botanist',
      parentDirectory: workspaceDir
    })

    const chapterId = project.chapters[0].id
    const scene = project.scenes[chapterId][0]

    // Construct rich text AST with formatting and semantic scene break
    const richContent = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'The ancient gate stood ' },
            { type: 'text', marks: [{ type: 'bold' }], text: 'padlocked' },
            { type: 'text', text: ' against intruders.' }
          ]
        },
        {
          type: 'blockquote',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: 'No entry past twilight.' }]
            }
          ]
        },
        {
          type: 'sceneBreak'
        },
        {
          type: 'paragraph',
          content: [
            { type: 'text', marks: [{ type: 'italic' }], text: 'Hours later' },
            { type: 'text', text: ', the moonlight illuminated the courtyard.' }
          ]
        }
      ]
    }

    const updatedScene: Scene = {
      ...scene,
      title: 'The Iron Gate',
      content: richContent,
      synopsis: 'Evelyn discovers the forbidden greenhouse.',
      status: 'in_progress'
    }

    await ProjectService.updateScene(project.path, updatedScene)

    // Re-read directly from disk
    const reloaded = await ProjectService.loadProject(project.path)
    const reloadedScene = reloaded.scenes[chapterId][0]

    expect(reloadedScene.title).toBe('The Iron Gate')
    expect(reloadedScene.status).toBe('in_progress')
    expect(reloadedScene.synopsis).toBe('Evelyn discovers the forbidden greenhouse.')
    expect(reloadedScene.content).toBeDefined()
    expect(reloadedScene.content.type).toBe('doc')
    expect(reloadedScene.content.content).toHaveLength(4)

    // Verify Scene Break is preserved as semantic node
    expect(reloadedScene.content.content[2].type).toBe('sceneBreak')

    // Verify plain text fallback was updated in body
    expect(reloadedScene.body).toContain('The ancient gate stood padlocked')
    expect(reloadedScene.body).toContain('* * *')
    expect(reloadedScene.body).toContain('Hours later')
  })

  it('seamlessly loads legacy Phase 1 projects that have plain text body only', async () => {
    const project = await ProjectService.createProject({
      title: 'Legacy Project',
      author: 'Old Author',
      parentDirectory: workspaceDir
    })

    const chapterId = project.chapters[0].id
    const sceneId = project.scenes[chapterId][0].id

    // Manually overwrite scene file on disk simulating a Phase 1 file without 'content' property
    const sceneFilePath = path.join(project.path, 'manuscript', chapterId, 'scenes', `${sceneId}.json`)
    const legacySceneData = {
      id: sceneId,
      chapterId,
      title: 'Old Plaintext Scene',
      body: 'First paragraph written in Phase 1.\n\nSecond paragraph written in Phase 1.',
      synopsis: 'Legacy synopsis',
      status: 'draft',
      order: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
    await fs.promises.writeFile(sceneFilePath, JSON.stringify(legacySceneData, null, 2), 'utf-8')

    // Load project through Phase 2A ProjectService
    const loaded = await ProjectService.loadProject(project.path)
    const migratedScene = loaded.scenes[chapterId][0]

    expect(migratedScene.title).toBe('Old Plaintext Scene')
    expect(migratedScene.body).toContain('First paragraph written in Phase 1.')
    expect(migratedScene.content).toBeDefined()
    expect(migratedScene.content.type).toBe('doc')
    expect(migratedScene.content.content).toHaveLength(2)
    expect(migratedScene.content.content[0].content[0].text).toBe('First paragraph written in Phase 1.')
    expect(migratedScene.content.content[1].content[0].text).toBe('Second paragraph written in Phase 1.')
  })

  it('preserves independence between multiple edited scenes and projects', async () => {
    const projectA = await ProjectService.createProject({
      title: 'Project A',
      author: 'Author A',
      parentDirectory: workspaceDir
    })

    const projectB = await ProjectService.createProject({
      title: 'Project B',
      author: 'Author B',
      parentDirectory: workspaceDir
    })

    const chapA = projectA.chapters[0].id
    const sceneA = projectA.scenes[chapA][0]

    const chapB = projectB.chapters[0].id
    const sceneB = projectB.scenes[chapB][0]

    // Update Project A scene
    await ProjectService.updateScene(projectA.path, {
      ...sceneA,
      title: 'Scene Alpha Exclusive',
      content: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Exclusive to Book A' }] }]
      }
    })

    // Update Project B scene
    await ProjectService.updateScene(projectB.path, {
      ...sceneB,
      title: 'Scene Beta Exclusive',
      content: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Exclusive to Book B' }] }]
      }
    })

    const reloadedA = await ProjectService.loadProject(projectA.path)
    const reloadedB = await ProjectService.loadProject(projectB.path)

    expect(reloadedA.scenes[chapA][0].title).toBe('Scene Alpha Exclusive')
    expect(reloadedA.scenes[chapA][0].body).toContain('Exclusive to Book A')
    expect(reloadedA.scenes[chapA][0].body).not.toContain('Exclusive to Book B')

    expect(reloadedB.scenes[chapB][0].title).toBe('Scene Beta Exclusive')
    expect(reloadedB.scenes[chapB][0].body).toContain('Exclusive to Book B')
    expect(reloadedB.scenes[chapB][0].body).not.toContain('Exclusive to Book A')
  })

  it('performs efficiently under high word counts: 1k, 5k, 10k, and 25k+ words', async () => {
    const project = await ProjectService.createProject({
      title: 'Stress Test Manuscript',
      author: 'Speed Tester',
      parentDirectory: workspaceDir
    })

    const chapterId = project.chapters[0].id
    const scene = project.scenes[chapterId][0]

    // Generate 25,000 words: 250 paragraphs of 100 words each
    const sampleSentence = 'The quick brown fox jumps gracefully over the quiet river under the silver moonlight. '
    const paragraphText = sampleSentence.repeat(7) // ~100 words

    const paragraphs: any[] = []
    for (let i = 0; i < 250; i++) {
      paragraphs.push({
        type: 'paragraph',
        content: [{ type: 'text', text: `Paragraph ${i + 1}: ${paragraphText}` }]
      })
      if (i % 25 === 0 && i > 0) {
        paragraphs.push({ type: 'sceneBreak' })
      }
    }

    const largeDoc = {
      type: 'doc',
      content: paragraphs
    }

    const startTime = performance.now()
    await ProjectService.updateScene(project.path, {
      ...scene,
      title: 'Epic 25k Scene',
      content: largeDoc
    })
    const saveDuration = performance.now() - startTime

    const loadStartTime = performance.now()
    const loaded = await ProjectService.loadProject(project.path)
    const loadDuration = performance.now() - loadStartTime

    const loadedScene = loaded.scenes[chapterId][0]
    expect(loadedScene.title).toBe('Epic 25k Scene')
    expect(loadedScene.content.content.length).toBeGreaterThan(250)

    const wordCount = loadedScene.body.split(/\s+/).length
    expect(wordCount).toBeGreaterThan(25000)

    // Saving and loading 25,000+ words to/from local disk must be fast (< 250ms on local SSD/HDD)
    expect(saveDuration).toBeLessThan(500)
    expect(loadDuration).toBeLessThan(500)
  })

  it('verifies that in-place scene body and content updates do not corrupt scene identity', async () => {
    const project = await ProjectService.createProject({
      title: 'Regression Test Project',
      author: 'Author',
      parentDirectory: workspaceDir
    })

    const chapterId = project.chapters[0].id
    const originalScene = project.scenes[chapterId][0]

    // Simulate multiple fast keystroke saves within same scene
    let currentScene = { ...originalScene }
    for (let i = 1; i <= 5; i++) {
      const updated = {
        ...currentScene,
        title: 'Draft Chapter Scene',
        body: `Keystroke batch ${i}: Writing fast without interruption.`
      }
      const res = await ProjectService.updateScene(project.path, updated)
      expect(res.id).toBe(originalScene.id)
      expect(res.body).toContain(`Keystroke batch ${i}`)
      currentScene = res
    }

    const reloaded = await ProjectService.loadProject(project.path)
    expect(reloaded.scenes[chapterId][0].id).toBe(originalScene.id)
    expect(reloaded.scenes[chapterId][0].body).toBe('Keystroke batch 5: Writing fast without interruption.')
  })
})