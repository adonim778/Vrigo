import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import os from 'os'
import { ProjectService } from '../src/main/services/ProjectService'
import { ExportService } from '../src/main/services/ExportService'
import { PROJECT_TEMPLATES, getTemplate } from '../src/shared/projectTemplates'

describe('Project templates and screenplay support', () => {
  let dir: string

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vrigo-templates-'))
  })

  afterEach(() => {
    try {
      fs.rmSync(dir, { recursive: true, force: true })
    } catch {
      /* temp cleanup is best effort */
    }
  })

  it('ships every template in both languages with matching structure sizes', () => {
    expect(PROJECT_TEMPLATES.length).toBeGreaterThanOrEqual(6)
    for (const tpl of PROJECT_TEMPLATES) {
      expect(tpl.structure.tr.length).toBeGreaterThan(0)
      expect(tpl.structure.tr.length).toBe(tpl.structure.en.length)
      tpl.structure.tr.forEach((chapter, i) => {
        expect(chapter.scenes.length).toBe(tpl.structure.en[i].scenes.length)
      })
    }
    expect(getTemplate('does-not-exist').id).toBe(PROJECT_TEMPLATES[0].id)
  })

  it('creates a Hollywood screenplay with the 15-beat structure and screenplay-ready scenes', async () => {
    const tpl = getTemplate('screenplay-feature')
    const project = await ProjectService.createProject({
      title: 'Night Train',
      author: 'A. Writer',
      parentDirectory: dir,
      projectType: tpl.projectType,
      screenplayTemplate: tpl.screenplayTemplate,
      structure: tpl.structure.en
    })

    expect(project.metadata.projectType).toBe('screenplay')
    expect(project.metadata.screenplayTemplate).toBe('feature')
    expect(project.chapters.map((c) => c.title)).toEqual(['Act I', 'Act II', 'Act III'])

    const sceneCount = Object.values(project.scenes).reduce((n, list) => n + list.length, 0)
    expect(sceneCount).toBe(15)

    const first = project.scenes[project.chapters[0].id][0]
    expect(first.title).toBe('Opening image')
    expect(first.content.content[0].attrs.sp).toBe('scene_heading')

    // It must survive a reload from disk, not just exist in memory.
    const reloaded = await ProjectService.loadProject(project.path)
    expect(reloaded.chapters).toHaveLength(3)
    expect(reloaded.metadata.projectType).toBe('screenplay')
  })

  it('keeps the old behaviour when no template is given', async () => {
    const project = await ProjectService.createProject({ title: 'Plain', author: 'A', parentDirectory: dir })
    expect(project.metadata.projectType).toBe('novel')
    expect(project.chapters).toHaveLength(1)
    expect(Object.values(project.scenes)[0]).toHaveLength(1)
  })

  it('ignores oversized structures instead of creating thousands of files', async () => {
    const structure = Array.from({ length: 500 }, (_, i) => ({ title: `C${i}`, scenes: [{ title: 'S' }] }))
    const project = await ProjectService.createProject({ title: 'Big', author: 'A', parentDirectory: dir, structure })
    expect(project.chapters.length).toBe(40)
  })

  it('exports a screenplay as Fountain with the right element syntax', async () => {
    const tpl = getTemplate('screenplay-short')
    const project = await ProjectService.createProject({
      title: 'Short',
      author: 'A. Writer',
      parentDirectory: dir,
      projectType: 'screenplay',
      screenplayTemplate: 'short',
      structure: tpl.structure.en
    })
    const chapter = project.chapters[0]
    const scene = project.scenes[chapter.id][0]
    const p = (text: string, sp: string) => ({ type: 'paragraph', attrs: { sp }, content: [{ type: 'text', text }] })
    scene.content = {
      type: 'doc',
      content: [
        p('int. kitchen - night', 'scene_heading'),
        p('Rain on the window.', 'action'),
        p('Mara', 'character'),
        p('quietly', 'parenthetical'),
        p('Is anyone there?', 'dialogue'),
        p('Cut to', 'transition')
      ]
    }

    const out = path.join(dir, 'short.fountain')
    const result = await ExportService.exportManuscript(project, {
      format: 'fountain',
      outputPath: out,
      includeAllChapters: true
    })
    expect(result.success).toBe(true)

    const text = fs.readFileSync(out, 'utf8')
    expect(text).toContain('Title: Short')
    expect(text).toContain('INT. KITCHEN - NIGHT')
    expect(text).toContain('@Mara') // mixed case needs the Fountain "@" force marker
    expect(text).toContain('(quietly)')
    expect(text).toContain('Is anyone there?')
    expect(text).toContain('> CUT TO')
  })
})
