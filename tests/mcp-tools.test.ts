import { describe, it, expect } from 'vitest'
import { MCP_TOOLS } from '../src/shared/mcp/tools'
import { readFromProject } from '../src/shared/mcp/reading'

describe('MCP tools and book reading', () => {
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

  it('lets every scene tool name both the scene and its chapter', () => {
    for (const name of ['read_scene', 'update_scene', 'delete_scene', 'write_scene', 'replace_in_scene', 'link_character_to_scene', 'move_scene']) {
      const tool = MCP_TOOLS.find((t) => t.name === name)!
      expect(tool.inputSchema.required, name).toEqual(expect.arrayContaining(['book', 'sceneTitle', 'chapterTitle']))
    }
  })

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
