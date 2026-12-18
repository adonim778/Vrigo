/**
 * Renderer side of the MCP server: executes tool calls coming from external AI clients against the
 * same stores (and live editor) the writer uses. See main/services/mcp/McpService.ts.
 */

import { useProjectStore } from '../store/projectStore'
import { useRecentStore } from '../store/recentStore'
import { useSettingsStore } from '../store/settingsStore'
import { useUiStore } from '../store/uiStore'
import { showToast } from '../store/toastStore'
import { executeAppAction, type ActionOutcome } from '../components/ai/appActionExecutor'
import { executeSaveFlush } from './saveCoordinator'
import { findExact, readFromProject, searchProject, PROJECT_READ_TOOLS } from '../../../shared/mcp/reading'
import { MCP_TOOLS, MCP_INSTRUCTIONS } from '../../../shared/mcp/tools'
import { resolveCoverArgs } from './coverImage'
import { THEME_IDS } from '../../../shared/themes'
import { LANGUAGE_CODES } from '../../../shared/i18n/languages'
import {
  DEFAULT_BOOKSHELF_ID,
  extractPlainTextFromDoc,
  migratePlainTextToDoc,
  type BookCover,
  type Chapter,
  type ProjectData,
  type RecentProject,
  type Scene,
  type VrigoSettings
} from '../types'

type Args = Record<string, any>

const P = () => useProjectStore.getState()
const R = () => useRecentStore.getState()
const api = () => (window as any).vrigoApi
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const key = (s: unknown): string => String(s ?? '').trim().toLocaleLowerCase('tr-TR')
const fail = (message: string): never => {
  throw new Error(message)
}

const isLocked = (cover?: BookCover | null): boolean => Boolean(cover?.isLocked)

const shelfOf = (b: RecentProject): string => b.bookshelfId || DEFAULT_BOOKSHELF_ID

async function readSettings(): Promise<VrigoSettings> {
  const res = await api().getSettings()
  if (!res?.success || !res.data) fail(res?.error || 'The settings could not be read.')
  return res.data
}

/** Books of every bookshelf; the ones on the shelf currently shown come first. */
async function allBooks(): Promise<{ books: RecentProject[]; settings: VrigoSettings }> {
  const settings = await readSettings()
  const active = settings.activeBookshelfId || DEFAULT_BOOKSHELF_ID
  const books = [...(settings.recentProjects || [])].sort((a, b) => Number(shelfOf(b) === active) - Number(shelfOf(a) === active))
  return { books, settings }
}

async function findBook(ref: unknown): Promise<RecentProject> {
  await R().loadRecent()
  const { books } = await allBooks()
  const onScreen = R().recentProjects
  // A title that is unique on the visible bookshelf wins over namesakes on other shelves.
  const local = onScreen.filter((b) => key(b.title) === key(ref))
  const book = books.find((b) => b.id === ref) || (local.length === 1 ? local[0] : findExact(books, (b) => b.title, ref, 'book'))
  if (isLocked(book.cover)) fail(`"${book.title}" is password protected and cannot be accessed by AI connections.`)
  return book
}

/** The book's data for reading. Uses the live project when it is open, otherwise loads it without showing it. */
async function loadForReading(book: RecentProject): Promise<ProjectData> {
  const open = P().project
  if (open?.path === book.path) {
    await flushEditor()
    const fresh = P().project!
    if (isLocked(fresh.metadata.cover)) fail(`"${book.title}" is password protected and cannot be accessed by AI connections.`)
    return fresh
  }
  const res = await api().mcp.peekProject(book.path)
  if (!res?.success || !res.data) fail(res?.error || `"${book.title}" could not be read.`)
  return res.data
}

async function flushEditor(): Promise<void> {
  const res = await executeSaveFlush()
  if (!res.success) fail(res.error || "The writer's unsaved changes could not be saved, so nothing was done.")
}

/** Makes `book` the open project, saving whatever the writer was typing first. */
async function ensureBook(ref: unknown): Promise<ProjectData> {
  const book = await findBook(ref)
  await flushEditor()
  const open = P().project
  if (open?.path === book.path) {
    if (isLocked(open.metadata.cover)) fail(`"${book.title}" is password protected and cannot be accessed by AI connections.`)
    return open
  }
  if (open) {
    P().closeProject()
    // Let the previous book's editor unmount before another project takes its place.
    await sleep(120)
  }
  if (shelfOf(book) !== R().activeBookshelfId) await R().switchBookshelf(shelfOf(book))
  if (!(await P().openProject(book.path))) fail(P().error || `"${book.title}" could not be opened.`)
  const project = P().project!
  if (isLocked(project.metadata.cover)) {
    P().closeProject()
    fail(`"${book.title}" is password protected and cannot be accessed by AI connections.`)
  }
  await sleep(120)
  return project
}

function locateChapter(title: unknown): Chapter {
  return findExact(P().project!.chapters, (c) => c.title, title, 'chapter')
}

function locateScene(args: Args): { chapter: Chapter; scene: Scene } {
  const chapter = locateChapter(args.chapterTitle)
  const scene = findExact(P().project!.scenes[chapter.id] || [], (s) => s.title, args.sceneTitle, 'scene')
  return { chapter, scene: { ...scene, chapterId: chapter.id } }
}

function docOf(scene: Scene): any {
  return scene.content?.content ? scene.content : migratePlainTextToDoc(scene.body || '')
}

/** The mounted editor for `sceneId`, waiting briefly if React has not mounted it yet. */
async function editorFor(sceneId: string): Promise<any | null> {
  if (P().activeSceneId !== sceneId || P().activeSection !== 'manuscript') return null
  for (let i = 0; i < 30; i++) {
    const editor = (window as any).__activeNovelEditor
    if (editor && !editor.isDestroyed) return editor
    await sleep(50)
  }
  return null
}

async function commitScene(chapterId: string, sceneId: string, content: any): Promise<void> {
  const editor = await editorFor(sceneId)
  if (editor) editor.commands.setContent(content, { emitUpdate: false })
  const scene = P().project?.scenes[chapterId]?.find((s) => s.id === sceneId)
  if (!scene) fail('The scene disappeared while it was being written.')
  const ok = await P().updateScene({
    ...scene!,
    chapterId,
    content,
    body: extractPlainTextFromDoc(content),
    updatedAt: new Date().toISOString()
  })
  if (!ok) fail(P().error || 'The scene could not be saved to disk.')
}

const isEmptyDoc = (doc: any): boolean => !extractPlainTextFromDoc(doc).trim()

async function writeScene(args: Args): Promise<ActionOutcome> {
  const { chapter, scene } = locateScene(args)
  const mode = args.mode || 'append'
  if (!['append', 'prepend', 'replace'].includes(mode)) fail('mode must be append, prepend or replace.')
  const text = String(args.text)
  const added = migratePlainTextToDoc(text).content
  const current = docOf(scene)
  let nodes = added
  if (mode === 'replace') {
    if (!isEmptyDoc(current) && !(await P().createSnapshot(`AI · rewrite ${scene.title}`, 'auto_structure'))) {
      fail('A safety snapshot could not be taken, so the scene was not replaced.')
    }
  } else if (!isEmptyDoc(current)) {
    // Keep the existing nodes as they are so the writer's formatting survives.
    nodes = mode === 'prepend' ? [...added, ...current.content] : [...current.content, ...added]
  }
  await commitScene(chapter.id, scene.id, { type: 'doc', content: nodes })
  const words = text.trim().split(/\s+/).length
  return { ok: true, message: `Wrote ${words} words to "${scene.title}" (${chapter.title}, ${mode}).` }
}

async function replaceInScene(args: Args): Promise<ActionOutcome> {
  const { chapter, scene } = locateScene(args)
  const find = String(args.find)
  const replacement = String(args.replace ?? '')
  if (!find) fail('find must not be empty.')
  let count = 0
  const walk = (node: any): any => {
    if (node.type === 'text' && typeof node.text === 'string') {
      if (!node.text.includes(find) || (!args.all && count > 0)) return node
      if (args.all) {
        const parts = node.text.split(find)
        count += parts.length - 1
        return { ...node, text: parts.join(replacement) }
      }
      count++
      return { ...node, text: node.text.replace(find, () => replacement) }
    }
    if (!Array.isArray(node.content)) return node
    // ProseMirror does not allow empty text nodes.
    return { ...node, content: node.content.map(walk).filter((n: any) => n.type !== 'text' || n.text) }
  }
  const next = walk(docOf(scene))
  if (!count) fail('That text was not found in the scene. It must match exactly and lie within a single paragraph run; read_scene to check.')
  await commitScene(chapter.id, scene.id, next)
  return { ok: true, message: `Replaced ${count} occurrence(s) in "${scene.title}".` }
}

async function createScene(args: Args): Promise<ActionOutcome> {
  const chapter = locateChapter(args.chapterTitle)
  const before = new Set((P().project!.scenes[chapter.id] || []).map((s) => s.id))
  if ((P().project!.scenes[chapter.id] || []).some((s) => key(s.title) === key(args.title))) {
    fail(`"${chapter.title}" already has a scene named "${args.title}".`)
  }
  if (!(await P().createScene(chapter.id, String(args.title), args.synopsis, args.status))) fail(P().error || 'The scene could not be created.')
  const created = (P().project!.scenes[chapter.id] || []).find((s) => !before.has(s.id))
  if (!created) fail('The scene was created but could not be found again.')
  if (args.body?.trim()) await commitScene(chapter.id, created!.id, migratePlainTextToDoc(String(args.body)))
  return { ok: true, message: `Scene created: "${args.title}" in "${chapter.title}".` }
}

async function seriesId(name: unknown): Promise<string> {
  await R().loadRecent()
  const existing = R().folders.find((f) => key(f.name) === key(name))
  if (existing) return existing.id
  const id = await R().createFolder(String(name), [])
  return id
}

function coverPatch(input: Args): Partial<BookCover> {
  const patch: Args = {}
  for (const k of ['color', 'style', 'textColor', 'hideCoverText', 'customCoverImage']) {
    if (input[k] !== undefined && input[k] !== null && input[k] !== '') patch[k] = input[k]
  }
  return patch as Partial<BookCover>
}

async function createBook(args: Args): Promise<ActionOutcome> {
  await flushEditor()
  const chapters: any[] = Array.isArray(args.chapters) ? args.chapters : []
  if (chapters.length > 40) fail('create_book accepts at most 40 chapters. Create the rest with create_chapter.')
  for (const c of chapters) {
    if (!c || typeof c.title !== 'string' || !c.title.trim()) fail('Every chapter needs a title.')
    if (c.scenes !== undefined && !Array.isArray(c.scenes)) fail(`scenes of "${c.title}" must be an array.`)
    if ((c.scenes?.length || 0) > 60) fail(`"${c.title}" has more than 60 scenes.`)
  }
  const structure = chapters.map((c) => ({
    title: c.title,
    scenes: (c.scenes?.length ? c.scenes : [{ title: c.title }]).map((s: any) => ({ title: String(s?.title || c.title), synopsis: s?.synopsis ? String(s.synopsis) : '' }))
  }))
  const cover = { color: 'espresso', style: 'classic-gold', ...coverPatch(args.cover || {}) } as BookCover
  const res = await api().createProject({
    title: String(args.title),
    author: String(args.author || useSettingsStore.getState().settings?.authorName || ''),
    description: args.description ? String(args.description) : '',
    cover,
    ...(structure.length ? { structure } : {})
  })
  if (!res?.success || !res.data) fail(res?.error || 'The book could not be created.')
  const created: ProjectData = res.data

  // Prose is written before the book is opened, so no editor can autosave an empty scene over it.
  let words = 0
  for (let ci = 0; ci < chapters.length; ci++) {
    const chapter = created.chapters[ci]
    const scenes = created.scenes[chapter.id] || []
    const planned: any[] = chapters[ci].scenes || []
    for (let si = 0; si < planned.length; si++) {
      const text = typeof planned[si]?.text === 'string' ? planned[si].text : ''
      if (!text.trim() || !scenes[si]) continue
      const content = migratePlainTextToDoc(text)
      const saved = await api().updateScene(created.path, { ...scenes[si], content, body: extractPlainTextFromDoc(content) })
      if (!saved?.success) fail(`The book "${created.metadata.title}" was created, but the text of "${scenes[si].title}" could not be saved: ${saved?.error || 'unknown error'}`)
      words += text.trim().split(/\s+/).length
    }
  }

  if (args.series?.trim()) {
    const id = await seriesId(args.series)
    await R().moveBookToFolder(created.path, id)
    await R().loadRecent()
    await R().moveBookToFolder(created.path, id)
  }
  await R().loadRecent()
  await ensureBook(created.metadata.id)

  const outline = created.chapters
    .map((c, i) => `${i + 1}. "${c.title}": ${(created.scenes[c.id] || []).map((s) => `"${s.title}"`).join(', ')}`)
    .join('\n')
  return {
    ok: true,
    message: `Book created: "${created.metadata.title}"${args.series ? ` in series "${args.series}"` : ''}${words ? `, ${words} words written` : ''}.`,
    data: `id: ${created.metadata.id}\n${outline}`
  }
}

async function listBooks(): Promise<ActionOutcome> {
  const { books, settings } = await allBooks()
  const folders = settings.libraryFolders || []
  const shelves = settings.bookshelves || []
  const lines = books.map((b) => {
    if (isLocked(b.cover)) return `- id: ${b.id} | "${b.title}" | password protected`
    const series = folders.find((f) => f.id === b.folderId)?.name
    const shelf = shelves.length > 1 ? shelves.find((x) => x.id === shelfOf(b))?.name : undefined
    return `- id: ${b.id} | "${b.title}" | ${b.author || '—'}${series ? ` | series: "${series}"` : ''}${shelf ? ` | bookshelf: "${shelf}"` : ''}${b.totalWordCount ? ` | ${b.totalWordCount} words` : ''}${b.isArchived ? ' | archived' : ''}`
  })
  return { ok: true, message: `${lines.length} book(s) in the library.`, data: lines.join('\n') || undefined }
}

async function searchLibrary(query: unknown): Promise<ActionOutcome> {
  const { books } = await allBooks()
  const out: string[] = []
  const unreadable: string[] = []
  let found = 0
  for (const book of books) {
    if (isLocked(book.cover) || found >= 120) continue
    let project: ProjectData
    try {
      project = await loadForReading(book)
    } catch {
      unreadable.push(`"${book.title}"`)
      continue
    }
    const hits = searchProject(project, query, Math.min(15, 120 - found))
    if (!hits.length) continue
    found += hits.length
    out.push(`## ${book.title}\n${hits.join('\n')}`)
  }
  if (unreadable.length) out.push(`(Could not search: ${unreadable.join(', ')})`)
  return { ok: true, message: `${found} result(s) for "${query}" across the library.`, data: out.join('\n\n') || 'No results.' }
}

async function getSettings(): Promise<ActionOutcome> {
  const s = await readSettings()
  const { apiKey, ...ai } = s.ai
  const data = {
    theme: s.theme,
    language: s.language,
    authorName: s.authorName || '',
    animationsEnabled: s.animationsEnabled !== false,
    dailyWordGoal: parseInt(localStorage.getItem('vrigo_daily_goal') || '', 10) || 500,
    editor: s.editorPreferences,
    ai: { ...ai, apiKey: apiKey ? '(saved, hidden)' : '(not set)' },
    maxBackups: s.backupPreferences?.maxBackups,
    shortcuts: s.shortcuts || {},
    writingMacros: s.writingMacros || [],
    booksDirectory: s.booksDirectory || '(default)'
  }
  return { ok: true, message: 'Current settings.', data: JSON.stringify(data, null, 2) }
}

type FieldRule = 'string' | 'boolean' | [min: number, max: number] | readonly string[]

const EDITOR_RULES: Record<string, FieldRule> = {
  fontFamily: 'string',
  fontSize: [10, 48],
  lineHeight: [1, 4],
  paragraphSpacing: [0, 6],
  textAlign: ['left', 'justify'],
  focusDimming: 'boolean'
}

const AI_RULES: Record<string, FieldRule> = {
  enabled: 'boolean',
  provider: ['gemini', 'openai', 'anthropic', 'openrouter', 'ollama', 'custom'],
  model: 'string',
  endpoint: 'string',
  thinkingEnabled: 'boolean',
  thinkingLevel: ['off', 'low', 'medium', 'high', 'custom'],
  thinkingBudget: [0, 200_000],
  characterHighlight: 'boolean',
  aiWarningsEnabled: 'boolean',
  warningSound: 'boolean',
  consistencyWarnings: 'boolean',
  writingMode: ['standard', 'adult_fiction', 'custom_local'],
  maxContextTokens: [512, 2_000_000]
}

function checkField(label: string, value: unknown, rule: FieldRule): void {
  if (rule === 'string' || rule === 'boolean') {
    if (typeof value !== rule) fail(`${label} must be a ${rule}.`)
  } else if (typeof rule[0] === 'number') {
    const [min, max] = rule as [number, number]
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) fail(`${label} must be a number between ${min} and ${max}.`)
  } else if (!(rule as readonly string[]).includes(value as string)) {
    fail(`${label} must be one of: ${(rule as readonly string[]).join(', ')}.`)
  }
}

function checkGroup(label: string, input: Args, rules: Record<string, FieldRule>): void {
  for (const [k, v] of Object.entries(input)) {
    if (!rules[k]) fail(`${label}.${k} cannot be changed here. Available: ${Object.keys(rules).join(', ')}.`)
    checkField(`${label}.${k}`, v, rules[k])
  }
}

async function updateSettings(args: Args): Promise<ActionOutcome> {
  // Everything is validated before anything is applied, so a bad value leaves no half-made change.
  if (args.theme !== undefined) checkField('theme', args.theme, [...THEME_IDS, 'system'])
  if (args.language !== undefined) checkField('language', args.language, LANGUAGE_CODES)
  if (args.dailyWordGoal !== undefined) checkField('dailyWordGoal', args.dailyWordGoal, [1, 1_000_000])
  if (args.maxBackups !== undefined) checkField('maxBackups', args.maxBackups, [1, 1000])
  if (args.editor) checkGroup('editor', args.editor, EDITOR_RULES)
  let permissions: Args | undefined
  let ai: Args = {}
  if (args.ai) {
    if ('apiKey' in args.ai) fail('API keys cannot be read or changed by AI connections. Ask the writer to enter the key in Settings.')
    const { permissions: p, ...rest } = args.ai
    ai = rest
    checkGroup('ai', ai, AI_RULES)
    if (p !== undefined) {
      if (!p || typeof p !== 'object') fail('ai.permissions must be an object.')
      checkGroup('ai.permissions', p, { allowDocumentEdit: 'boolean', allowAppControl: 'boolean' })
      permissions = p
    }
  }
  if (args.shortcuts) {
    for (const [k, v] of Object.entries(args.shortcuts)) if (typeof v !== 'string') fail(`shortcuts.${k} must be a string.`)
  }
  if (args.writingMacros) {
    for (const m of args.writingMacros) {
      if (!m || typeof m.name !== 'string' || typeof m.shortcut !== 'string' || typeof m.template !== 'string') fail('Every writing macro needs name, shortcut and template as text.')
    }
  }

  const S = () => useSettingsStore.getState()
  // Some store setters save the whole settings object, so it must be current before they run.
  await S().loadSettings()
  if (!S().settings) fail('The settings could not be loaded.')
  const changed: string[] = []
  if (args.theme !== undefined) { await S().setTheme(args.theme); changed.push('theme') }
  if (args.language !== undefined) { await S().setLanguage(args.language); changed.push('language') }
  if (args.authorName !== undefined) { await S().setAuthorName(String(args.authorName)); changed.push('authorName') }
  if (args.animationsEnabled !== undefined) { await S().setAnimationsEnabled(args.animationsEnabled); changed.push('animationsEnabled') }
  if (args.dailyWordGoal !== undefined) { localStorage.setItem('vrigo_daily_goal', String(Math.round(args.dailyWordGoal))); changed.push('dailyWordGoal') }
  if (args.editor && Object.keys(args.editor).length) { await S().updateEditorPreferences(args.editor); changed.push(...Object.keys(args.editor).map((k) => `editor.${k}`)) }
  if (Object.keys(ai).length || permissions) {
    const current = S().settings!.ai.permissions || { allowDocumentEdit: true, allowAppControl: true }
    await S().updateAi({ ...ai, ...(permissions ? { permissions: { ...current, ...permissions } } : {}) })
    changed.push(...Object.keys(ai).map((k) => `ai.${k}`), ...(permissions ? ['ai.permissions'] : []))
  }
  if (args.maxBackups !== undefined) { await S().updateBackupPreferences({ maxBackups: Math.round(args.maxBackups) }); changed.push('maxBackups') }
  if (args.shortcuts && Object.keys(args.shortcuts).length) { await S().updateShortcuts(args.shortcuts); changed.push('shortcuts') }
  if (args.writingMacros) {
    await S().updateWritingMacros(args.writingMacros.map((m: Args, i: number) => ({ ...m, id: m.id || `macro_${Date.now()}_${i}`, description: m.description || '' })))
    changed.push('writingMacros')
  }
  if (!changed.length) fail('No setting to change was given.')
  return { ok: true, message: `Settings updated: ${changed.join(', ')}.` }
}

async function findSeries(name: unknown) {
  await R().loadRecent()
  return findExact(R().folders, (f) => f.name, name, 'series')
}

function reordered<T>(items: T[], getName: (i: T) => string, titles: unknown, kind: string): T[] {
  const list = Array.isArray(titles) ? titles : []
  const next = list.map((t) => findExact(items, getName, t, kind))
  if (next.length !== items.length || new Set(next).size !== items.length) fail(`Give every ${kind} exactly once: ${items.map((i) => `"${getName(i)}"`).join(', ')}`)
  return next
}

function edited<T extends { title: string }>(item: T, args: Args, keys: string[]): T {
  const next: Record<string, any> = { ...item, updatedAt: new Date().toISOString() }
  for (const k of keys) if (args[k] !== undefined && args[k] !== null) next[k] = args[k]
  if (args.newTitle?.trim()) next.title = String(args.newTitle)
  return next as T
}

const SECTIONS = ['manuscript', 'storyboard', 'characters', 'relationships', 'cards', 'timeline', 'snapshots', 'export', 'insights'] as const

async function listSeries(): Promise<ActionOutcome> {
  await R().loadRecent()
  const { recentProjects, folders } = R()
  const lines = folders.map((f) => {
    const books = recentProjects.filter((b) => b.folderId === f.id).map((b) => `"${b.title}"`)
    return `- "${f.name}": ${books.join(', ') || '(empty)'}`
  })
  return { ok: true, message: `${lines.length} series.`, data: lines.join('\n') || undefined }
}

async function setCover(args: Args): Promise<ActionOutcome> {
  const book = await findBook(args.book)
  const patch = coverPatch(args)
  if (args.removeImage) patch.customCoverImage = null
  if (!Object.keys(patch).length) fail('Nothing to change: pass color, style, textColor, hideCoverText, svg, image or removeImage.')
  const current: BookCover = book.cover || { color: 'espresso', style: 'classic-gold' }
  const res = await api().updateProjectCover(book.path, {
    ...current,
    customCoverImage: current.customCoverImage ?? book.customCoverImage ?? null,
    ...patch
  })
  if (!res?.success) fail(res?.error || 'The cover could not be saved.')
  const open = P().project
  if (open?.path === book.path) useProjectStore.setState({ project: { ...open, metadata: res.data } })
  return { ok: true, message: `Cover of "${book.title}" updated.` }
}

/** Items the in-app tools look up by name. Checked for an exact match first, so a near miss never hits the wrong item. */
function assertTargets(name: string, args: Args): void {
  const project = P().project!
  const character = (n: unknown) => findExact(project.characters || [], (c) => c.name, n, 'character')
  switch (name) {
    case 'read_chapter':
    case 'rename_chapter':
    case 'delete_chapter':
      locateChapter(args.chapterTitle)
      break
    case 'read_scene':
    case 'update_scene':
    case 'delete_scene':
    case 'link_character_to_scene':
      locateScene(args)
      if (name === 'link_character_to_scene') character(args.characterName)
      break
    case 'get_character':
    case 'update_character':
    case 'delete_character':
      character(args.name)
      break
    case 'create_relationship':
    case 'delete_relationship':
      character(args.sourceCharacter)
      character(args.targetCharacter)
      break
    case 'update_location':
    case 'delete_location':
      findExact(project.locations || [], (l) => l.name, args.name, 'location')
      break
    case 'update_world_entity':
    case 'delete_world_entity':
      findExact(project.worldEntities || [], (w) => w.name, args.name, 'world entry')
      break
    case 'delete_note':
      findExact(project.notes || [], (n) => n.title, args.title, 'note')
      break
    case 'delete_idea':
      findExact(project.ideas || [], (i) => i.title, args.title, 'idea')
      break
    case 'delete_timeline_event':
      findExact(project.timelineEvents || [], (e) => e.title, args.title, 'timeline event')
      break
  }
}

async function dispatch(name: string, args: Args): Promise<ActionOutcome> {
  if (PROJECT_READ_TOOLS.has(name)) {
    const project = await loadForReading(await findBook(args.book))
    return readFromProject(name, project, args)!
  }

  switch (name) {
    case 'list_books':
      return listBooks()
    case 'search_library':
      return searchLibrary(args.query)
    case 'list_series':
      return listSeries()
    case 'get_settings':
      return getSettings()
    case 'update_settings':
      return updateSettings(args)
    case 'rename_series': {
      const series = await findSeries(args.name)
      await R().renameFolder(series.id, String(args.newName))
      return { ok: true, message: `Series renamed to "${args.newName}".` }
    }
    case 'delete_series': {
      const series = await findSeries(args.name)
      await R().deleteFolder(series.id)
      return { ok: true, message: `Series "${series.name}" was dissolved. Its books are still in the library.` }
    }
    case 'remove_book_from_series': {
      const book = await findBook(args.book)
      await R().moveBookToFolder(book.path, null)
      return { ok: true, message: `"${book.title}" is no longer in a series.` }
    }
    case 'list_bookshelves': {
      const { settings } = await allBooks()
      const lines = (settings.bookshelves || []).map((x) => `- "${x.name}"${x.id === settings.activeBookshelfId ? ' (on screen)' : ''}${x.path ? ` — ${x.path}` : ''}`)
      return { ok: true, message: `${lines.length} bookshelf/bookshelves.`, data: lines.join('\n') || undefined }
    }
    case 'switch_bookshelf': {
      const { settings } = await allBooks()
      const shelf = findExact(settings.bookshelves || [], (x) => x.name, args.name, 'bookshelf')
      await flushEditor()
      if (P().project) {
        P().closeProject()
        await sleep(120)
      }
      await R().switchBookshelf(shelf.id)
      return { ok: true, message: `Showing the bookshelf "${shelf.name}".` }
    }
    case 'show_library': {
      await flushEditor()
      P().closeProject()
      return { ok: true, message: 'Showing the library.' }
    }
    case 'set_focus_mode': {
      useUiStore.getState().setFocusMode(args.enabled === true)
      return { ok: true, message: `Focus mode ${args.enabled ? 'on' : 'off'}.` }
    }
    case 'create_book':
      return createBook(args)
    case 'set_cover':
      return setCover(args)
    case 'create_series': {
      await seriesId(args.name)
      return { ok: true, message: `Series ready: "${args.name}".` }
    }
    case 'add_book_to_series': {
      const book = await findBook(args.book)
      await R().moveBookToFolder(book.path, await seriesId(args.series))
      return { ok: true, message: `"${book.title}" is now in the series "${args.series}".` }
    }
    case 'archive_book': {
      const book = await findBook(args.book)
      const archive = args.archive !== false
      const res = await api().updateArchiveStatus(book.path, archive)
      if (!res?.success) fail(res?.error || 'The archive status could not be changed.')
      return { ok: true, message: `"${book.title}" ${archive ? 'archived' : 'restored'}.` }
    }
    case 'delete_book': {
      const book = await findBook(args.book)
      if (P().project?.path === book.path) {
        await flushEditor()
        P().closeProject()
        await sleep(120)
      }
      await R().removeRecent(book.path)
      return { ok: true, message: `"${book.title}" was removed from the library.` }
    }
  }

  const { book, ...rest } = args
  await ensureBook(book)
  assertTargets(name, rest)

  switch (name) {
    case 'show_in_app': {
      if (rest.sceneTitle) {
        if (!rest.chapterTitle) fail('Pass chapterTitle together with sceneTitle.')
        const { chapter, scene } = locateScene(rest)
        P().setActiveSection('manuscript')
        P().selectScene(chapter.id, scene.id)
        return { ok: true, message: `Opened "${scene.title}".` }
      }
      const section = rest.section || 'manuscript'
      if (!SECTIONS.includes(section)) fail(`section must be one of: ${SECTIONS.join(', ')}.`)
      P().setActiveSection(section)
      return { ok: true, message: `Showing ${section} of "${P().project!.metadata.title}".` }
    }
    case 'reorder_chapters': {
      const next = reordered(P().project!.chapters, (c) => c.title, rest.chapterTitles, 'chapter')
      if (!(await P().reorderChapters(next.map((c) => c.id)))) fail(P().error || 'The chapters could not be reordered.')
      return { ok: true, message: 'Chapters reordered.' }
    }
    case 'reorder_scenes': {
      const chapter = locateChapter(rest.chapterTitle)
      const next = reordered(P().project!.scenes[chapter.id] || [], (s) => s.title, rest.sceneTitles, 'scene')
      if (!(await P().reorderScenes(chapter.id, next.map((s) => s.id)))) fail(P().error || 'The scenes could not be reordered.')
      return { ok: true, message: `Scenes of "${chapter.title}" reordered.` }
    }
    case 'update_note': {
      const note = findExact(P().project!.notes || [], (n) => n.title, rest.title, 'note')
      if (!(await P().saveNote(edited(note, rest, ['content', 'tags'])))) fail(P().error || 'The note could not be saved.')
      return { ok: true, message: `Note "${rest.newTitle || note.title}" updated.` }
    }
    case 'update_idea': {
      const idea = findExact(P().project!.ideas || [], (i) => i.title, rest.title, 'idea')
      if (rest.status !== undefined) checkField('status', rest.status, ['inbox', 'considering', 'accepted', 'rejected', 'implemented'])
      if (!(await P().saveIdea(edited(idea, rest, ['content', 'status', 'tags'])))) fail(P().error || 'The idea could not be saved.')
      return { ok: true, message: `Idea "${rest.newTitle || idea.title}" updated.` }
    }
    case 'update_timeline_event': {
      const event = findExact(P().project!.timelineEvents || [], (e) => e.title, rest.title, 'timeline event')
      if (!(await P().saveTimelineEvent(edited(event, rest, ['description', 'dateText'])))) fail(P().error || 'The event could not be saved.')
      return { ok: true, message: `Timeline event "${rest.newTitle || event.title}" updated.` }
    }
    case 'export_book': {
      checkField('format', rest.format, ['epub', 'docx', 'pdf', 'fountain'])
      const project = P().project!
      const target = await api().mcp.exportPath(project.metadata.title, rest.format)
      if (!target?.success) fail(target?.error || 'No export location is available.')
      const res = await api().exportManuscript(project.path, { format: rest.format, outputPath: target.data, includeAllChapters: true, includeChapterTitles: true })
      if (!res?.success || !res.data) fail(res?.error || 'The book could not be exported.')
      return { ok: true, message: `Exported "${project.metadata.title}" to ${res.data.outputPath}` }
    }
    case 'list_snapshots': {
      const snaps = await P().listSnapshots()
      const lines = snaps.map((x) => `- ${x.label || x.id} | id: ${x.id} | ${x.wordCount}w`)
      return { ok: true, message: `${snaps.length} snapshot(s).`, data: lines.join('\n') || undefined }
    }
    case 'delete_snapshot': {
      const snaps = await P().listSnapshots()
      const snap = snaps.find((x) => x.id === rest.label) || findExact(snaps, (x) => x.label || x.id, rest.label, 'snapshot')
      if (!(await P().deleteSnapshot(snap.id))) fail(P().error || 'The snapshot could not be deleted.')
      return { ok: true, message: `Snapshot "${snap.label || snap.id}" deleted.` }
    }
    case 'list_backups': {
      const backups = await P().listBackups()
      return { ok: true, message: `${backups.length} backup(s).`, data: backups.map((b) => `- ${JSON.stringify(b)}`).join('\n') || undefined }
    }
    case 'create_backup': {
      const backup = await P().createBackup('manual')
      if (!backup) fail(P().error || 'The backup could not be created.')
      return { ok: true, message: `Backup created (id: ${backup!.id}).` }
    }
    case 'restore_backup': {
      const backups = await P().listBackups()
      const backup = backups.find((b) => b.id === rest.id) || fail(`No backup with id "${rest.id}". Call list_backups first.`)
      P().setActiveSection('snapshots')
      await sleep(400)
      if (!(await P().restoreBackup(backup.id))) fail(P().error || 'The backup could not be restored.')
      return { ok: true, message: 'Backup restored.' }
    }
    case 'write_scene':
      return writeScene(rest)
    case 'replace_in_scene':
      return replaceInScene(rest)
    case 'create_scene':
      return createScene(rest)
    case 'move_scene': {
      const { chapter, scene } = locateScene(rest)
      const target = locateChapter(rest.toChapterTitle)
      if (!(await P().moveSceneToChapter(chapter.id, target.id, scene.id))) fail(P().error || 'The scene could not be moved.')
      return { ok: true, message: `Moved "${scene.title}" to "${target.title}".` }
    }
    case 'restore_snapshot': {
      const snaps = await P().listSnapshots()
      const snap = snaps.find((s) => s.id === rest.label) || findExact(snaps, (s) => s.label || s.id, rest.label, 'snapshot')
      // Leave the manuscript first: a mounted editor would autosave the old text back over the restore.
      P().setActiveSection('snapshots')
      await sleep(400)
      if (!(await P().restoreSnapshot(snap.id))) fail(P().error || 'The snapshot could not be restored.')
      return { ok: true, message: `Restored snapshot "${snap.label || snap.id}".` }
    }
    default: {
      P().clearError()
      const outcome = await executeAppAction(name, rest, 'en')
      // Store actions report disk failures through `error` rather than by throwing.
      if (outcome.ok && P().error) return { ok: false, message: P().error! }
      return outcome
    }
  }
}

const QUIET = /^(list_|get_|read_|search_)/

/** Cover artwork arrives as SVG, a file or a link; turn it into stored data before the tool runs. */
async function withCover(name: string, args: Args): Promise<Args> {
  if (name === 'set_cover') {
    const { book, ...cover } = args
    return { book, ...(await resolveCoverArgs(cover)) }
  }
  if (name === 'create_book' && args.cover) return { ...args, cover: await resolveCoverArgs(args.cover) }
  return args
}

export async function runMcpTool(name: string, args: Args): Promise<ActionOutcome> {
  let outcome: ActionOutcome
  try {
    outcome = await dispatch(name, await withCover(name, args))
  } catch (err: any) {
    outcome = { ok: false, message: err?.message || String(err) }
  }
  if (!QUIET.test(name)) {
    // Keep both stores in step with disk: settings are saved as one object, and a stale copy would drop new books.
    await Promise.all([R().loadRecent(), useSettingsStore.getState().loadSettings()]).catch(() => {})
    if (outcome.ok) {
      const tr = useSettingsStore.getState().settings?.language !== 'en'
      showToast({ type: 'info', title: tr ? 'Yapay zekâ bağlantısı' : 'AI connection', message: outcome.message })
    }
  }
  return outcome
}

/** Starts listening for tool calls from AI clients and announces the tools. Returns an unsubscribe function. */
export function startMcpBridge(): () => void {
  const off = api()?.mcp?.onToolCall?.(runMcpTool) ?? (() => {})
  void api()?.mcp?.register?.(MCP_TOOLS, MCP_INSTRUCTIONS)
  return off
}
