/**
 * Read-only views of a book for external AI clients. They work on a ProjectData value, so a book can be
 * read without opening it on screen.
 */

import type { Chapter, ProjectData, Scene } from '../../main/types'

interface ReadOutcome {
  ok: boolean
  message: string
  data?: string
}

function plainTextOf(node: any): string {
  if (!node) return ''
  if (node.type === 'text') return node.text || ''
  if (node.type === 'sceneBreak') return '* * *'
  if (!Array.isArray(node.content)) return ''
  return node.content.map(plainTextOf).join(node.type === 'doc' ? '\n\n' : '')
}

type Args = Record<string, any>

const DEFAULT_PAGE = 40_000
const MAX_PAGE = 120_000

const key = (s: unknown): string => String(s ?? '').trim().toLocaleLowerCase('tr-TR')

export function findExact<T>(items: T[], getName: (i: T) => string, query: unknown, kind: string): T {
  const matches = items.filter((i) => key(getName(i)) === key(query))
  if (matches.length === 1) return matches[0]
  if (matches.length > 1) throw new Error(`There are ${matches.length} items of type ${kind} named "${query}". Rename one of them first so the target is unambiguous.`)
  const names = items.slice(0, 40).map((i) => `"${getName(i)}"`)
  throw new Error(`No ${kind} named "${query}". ${names.length ? `Available: ${names.join(', ')}` : `There are no items of type ${kind} yet.`}`)
}

const textOf = (s: Scene): string => s.body || plainTextOf(s.content) || ''
const words = (t: string): number => (t.trim() ? t.trim().split(/\s+/).length : 0)
const scenesOf = (p: ProjectData, c: Chapter): Scene[] => p.scenes[c.id] || []

function page(text: string, args: Args): { text: string; note: string } {
  const offset = Math.max(0, Math.floor(Number(args.offset) || 0))
  const size = Math.min(MAX_PAGE, Math.max(1000, Math.floor(Number(args.maxChars) || DEFAULT_PAGE)))
  const end = offset + size
  if (end >= text.length) return { text: text.slice(offset), note: '' }
  return {
    text: text.slice(offset, end),
    note: `\n\n[${text.length - end} more characters. Call again with offset=${end} to continue reading.]`
  }
}

function chapterText(p: ProjectData, c: Chapter): string {
  const scenes = scenesOf(p, c).map((s) => `## ${s.title}\n\n${textOf(s) || '(empty)'}`)
  return `# ${c.title}\n\n${scenes.join('\n\n') || '(no scenes)'}`
}

function fields(item: Record<string, any>, skip: string[] = []): string {
  const hidden = new Set(['id', 'projectId', 'createdAt', 'updatedAt', 'relationships', ...skip])
  return Object.entries(item)
    .filter(([k, v]) => !hidden.has(k) && v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length))
    .map(([k, v]) => `  ${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
    .join('\n')
}

function characters(p: ProjectData): string {
  return (p.characters || []).map((c) => `- ${c.name}\n${fields(c, ['name', 'imageAssetId'])}`).join('\n')
}

function relationships(p: ProjectData, only?: unknown): string {
  const nameOf = (id: string) => p.characters.find((c) => c.id === id)?.name || '?'
  const focus = only ? findExact(p.characters || [], (c) => c.name, only, 'character') : null
  return (p.characterRelationships || [])
    .filter((r) => !focus || r.sourceCharacterId === focus.id || r.targetCharacterId === focus.id)
    .map((r) => `- ${nameOf(r.sourceCharacterId)} ↔ ${nameOf(r.targetCharacterId)}: ${r.type}${r.description ? ` (${r.description})` : ''}`)
    .join('\n')
}

const locations = (p: ProjectData): string => (p.locations || []).map((l) => `- ${l.name}\n${fields(l, ['name'])}`).join('\n')
const world = (p: ProjectData): string => (p.worldEntities || []).map((w) => `- ${w.name}\n${fields(w, ['name', 'relatedEntityIds'])}`).join('\n')
const notes = (p: ProjectData): string =>
  [
    ...(p.notes || []).map((n) => `- [note] ${n.title}\n${fields(n, ['title', 'attachedTo', 'collapsed'])}`),
    ...(p.ideas || []).map((i) => `- [idea] ${i.title}\n${fields(i, ['title', 'relatedSceneIds', 'relatedCharacterIds'])}`)
  ].join('\n')
const timeline = (p: ProjectData): string =>
  [...(p.timelineEvents || [])]
    .sort((a, b) => a.order - b.order)
    .map((e) => `- ${e.dateText ? `[${e.dateText}] ` : ''}${e.title}${e.description ? ` — ${e.description}` : ''}`)
    .join('\n')

/** Lines of `project` that contain `query`, with a little context. */
export function searchProject(project: ProjectData, query: unknown, limit = 40): string[] {
  const q = key(query)
  if (!q) throw new Error('The search query is empty.')
  const hits: string[] = []
  for (const chapter of project.chapters) {
    for (const scene of scenesOf(project, chapter)) {
      const text = textOf(scene)
      const lower = text.toLocaleLowerCase('tr-TR')
      let idx = lower.indexOf(q)
      let count = 0
      while (idx !== -1 && count < 5 && hits.length < limit) {
        hits.push(`- ${chapter.title} › ${scene.title}: …${text.slice(Math.max(0, idx - 80), idx + q.length + 120).replace(/\s+/g, ' ')}…`)
        count++
        idx = lower.indexOf(q, idx + q.length)
      }
    }
  }
  return hits
}

/** Read tools that only need the book's data. Returns null for names it does not handle. */
export function readFromProject(name: string, p: ProjectData, args: Args): ReadOutcome | null {
  const title = p.metadata.title
  const allScenes = p.chapters.flatMap((c) => scenesOf(p, c))
  const total = allScenes.reduce((n, s) => n + words(textOf(s)), 0)
  const some = (message: string, data: string, empty: string): ReadOutcome => ({ ok: true, message, data: data || empty })

  switch (name) {
    case 'read_book': {
      const part = page(p.chapters.map((c) => chapterText(p, c)).join('\n\n\n'), args)
      return { ok: true, message: `"${title}" — ${p.chapters.length} chapter(s), ${total} words.`, data: `${part.text || '(the book has no text yet)'}${part.note}` }
    }
    case 'read_chapter': {
      const chapter = findExact(p.chapters, (c) => c.title, args.chapterTitle, 'chapter')
      const part = page(chapterText(p, chapter), args)
      return { ok: true, message: `Read chapter "${chapter.title}".`, data: `${part.text}${part.note}` }
    }
    case 'read_scene': {
      const chapter = findExact(p.chapters, (c) => c.title, args.chapterTitle, 'chapter')
      const scene = findExact(scenesOf(p, chapter), (s) => s.title, args.sceneTitle, 'scene')
      const part = page(textOf(scene), args)
      const meta = [
        `chapter: ${chapter.title}`,
        `scene: ${scene.title} [${scene.status}]`,
        scene.synopsis ? `synopsis: ${scene.synopsis}` : '',
        scene.notes ? `notes: ${scene.notes}` : '',
        `words: ${words(textOf(scene))}`
      ].filter(Boolean)
      return { ok: true, message: `Read scene "${scene.title}".`, data: `${meta.join('\n')}\n---\n${part.text}${part.note}` }
    }
    case 'read_story_bible': {
      const sections = [
        ['Characters', characters(p)],
        ['Relationships', relationships(p)],
        ['Locations', locations(p)],
        ['World', world(p)],
        ['Notes and ideas', notes(p)],
        ['Timeline', timeline(p)]
      ].map(([label, body]) => `# ${label}\n${body || '(none)'}`)
      const part = page(sections.join('\n\n'), args)
      return { ok: true, message: `Story bible of "${title}".`, data: `${part.text}${part.note}` }
    }
    case 'get_outline': {
      const data = p.chapters
        .map((c, i) => {
          const scenes = scenesOf(p, c).map((s) => `    - "${s.title}" [${s.status}] ${words(textOf(s))}w${s.synopsis ? ` — ${s.synopsis}` : ''}`)
          return `${i + 1}. "${c.title}"\n${scenes.join('\n') || '    (empty)'}`
        })
        .join('\n')
      return some(`Outline of "${title}".`, data, '(no chapters)')
    }
    case 'get_book_info':
      return {
        ok: true,
        message: `Info for "${title}".`,
        data: [
          `title: ${title}`,
          `author: ${p.metadata.author || '—'}`,
          `description: ${p.metadata.description || '—'}`,
          `chapters: ${p.chapters.length}, scenes: ${allScenes.length}, words: ${total}`,
          `characters: ${p.characters?.length || 0}, locations: ${p.locations?.length || 0}, world entries: ${p.worldEntities?.length || 0}`
        ].join('\n')
      }
    case 'get_stats':
      return {
        ok: true,
        message: `${total} words total.`,
        data: p.chapters.map((c) => `- ${c.title}: ${scenesOf(p, c).reduce((n, s) => n + words(textOf(s)), 0)}w (${scenesOf(p, c).length} scenes)`).join('\n')
      }
    case 'search_text': {
      const hits = searchProject(p, args.query)
      return some(`${hits.length} result(s) for "${args.query}".`, hits.join('\n'), 'No results.')
    }
    case 'list_characters':
      return some(`${p.characters?.length || 0} character(s).`, characters(p), 'No characters.')
    case 'get_character': {
      const c = findExact(p.characters || [], (x) => x.name, args.name, 'character')
      const rels = relationships(p, c.name)
      return { ok: true, message: `Character "${c.name}".`, data: `${fields(c, ['imageAssetId'])}${rels ? `\nRelationships:\n${rels}` : ''}` }
    }
    case 'get_relationships':
      return some('Relationships.', relationships(p, args.characterName), 'No relationships.')
    case 'list_locations':
      return some(`${p.locations?.length || 0} location(s).`, locations(p), 'No locations.')
    case 'list_world':
      return some(`${p.worldEntities?.length || 0} world entries.`, world(p), 'No entries.')
    case 'list_notes':
      return some(`${p.notes?.length || 0} note(s), ${p.ideas?.length || 0} idea(s).`, notes(p), 'No notes or ideas.')
    case 'list_timeline':
      return some(`${p.timelineEvents?.length || 0} event(s).`, timeline(p), 'No events.')
    default:
      return null
  }
}

/** Tools answered by readFromProject. */
export const PROJECT_READ_TOOLS = new Set([
  'read_book', 'read_chapter', 'read_scene', 'read_story_bible', 'get_outline', 'get_book_info', 'get_stats', 'search_text',
  'list_characters', 'get_character', 'get_relationships', 'list_locations', 'list_world', 'list_notes', 'list_timeline'
])
