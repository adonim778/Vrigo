/**
 * appActionExecutor.ts
 *
 * Renderer-side runtime for the AI tool protocol defined in shared/ai/AIAppControl.ts.
 * Every tool resolves items by human title/name (the model never sees internal ids), talks to the
 * real stores, and returns a short `message` for the writer plus an optional `data` payload that is
 * fed back to the model (for read tools).
 */

import { useProjectStore, NavigationSection } from '../../store/projectStore'
import { useSettingsStore } from '../../store/settingsStore'
import { useRecentStore } from '../../store/recentStore'
import { useUiStore } from '../../store/uiStore'
import {
  Character,
  Location,
  Scene,
  Chapter,
  SceneStatus,
  Note,
  Idea,
  WorldEntity,
  TimelineEvent,
  extractPlainTextFromDoc,
  migratePlainTextToDoc
} from '../../types'
import { THEME_IDS } from '../../../../shared/themes'
import { detectCandidateCharacters } from '../../../../shared/ai/CharacterDetector'

export interface ActionOutcome {
  ok: boolean
  /** One-line, human readable result shown on the action row. */
  message: string
  /** Larger payload returned to the model (read tools). */
  data?: string
}

type Params = Record<string, any>
type Lang = 'tr' | 'en'

const SCENE_STATUSES: SceneStatus[] = ['draft', 'in_progress', 'complete', 'needs_revision', 'final']
const SECTIONS: NavigationSection[] = [
  'manuscript', 'storyboard', 'characters', 'relationships', 'locations', 'ideas', 'notes',
  'names', 'chekhov', 'world', 'research', 'timeline', 'snapshots', 'export', 'wheels'
]

const norm = (s: unknown): string => String(s ?? '').toLocaleLowerCase('tr-TR').trim()
const uid = (prefix: string): string => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
const nowIso = (): string => new Date().toISOString()
const words = (t: string): number => (t.trim() ? t.trim().split(/\s+/).length : 0)
const clip = (t: string, max: number): string => (t.length > max ? `${t.slice(0, max)}…` : t)
const str = (v: unknown): string | undefined => (v === undefined || v === null || v === '' ? undefined : String(v))

function pick<T>(items: T[], getName: (i: T) => string, query: unknown): T | undefined {
  const q = norm(query)
  if (!q) return undefined
  return (
    items.find((i) => norm(getName(i)) === q) ||
    items.find((i) => norm(getName(i)).startsWith(q)) ||
    items.find((i) => norm(getName(i)).includes(q)) ||
    items.find((i) => q.includes(norm(getName(i))) && norm(getName(i)).length > 2)
  )
}

const P = () => useProjectStore.getState()
const sceneText = (s: Scene): string => s.body || extractPlainTextFromDoc(s.content) || ''

function requireProject(lang: Lang) {
  const project = P().project
  if (!project) throw new Error(lang === 'tr' ? 'Açık bir kitap yok.' : 'No book is open.')
  return project
}

function resolveChapter(query: unknown, lang: Lang): Chapter {
  const project = requireProject(lang)
  const chapter = query
    ? pick(project.chapters, (c) => c.title, query)
    : project.chapters.find((c) => c.id === P().activeChapterId) || project.chapters[0]
  if (!chapter) {
    throw new Error(lang === 'tr' ? `Bölüm bulunamadı: ${query ?? ''}` : `Chapter not found: ${query ?? ''}`)
  }
  return chapter
}

function resolveScene(params: Params, lang: Lang): { chapter: Chapter; scene: Scene } {
  const project = requireProject(lang)
  const title = params.sceneTitle
  if (!title) {
    const { activeChapterId, activeSceneId } = P()
    const chapter = project.chapters.find((c) => c.id === activeChapterId)
    const scene = activeChapterId && activeSceneId ? project.scenes[activeChapterId]?.find((s) => s.id === activeSceneId) : undefined
    if (chapter && scene) return { chapter, scene }
    throw new Error(lang === 'tr' ? 'Açık bir sahne yok; sahne başlığı belirt.' : 'No scene is open; specify a scene title.')
  }
  const scoped = params.chapterTitle ? [resolveChapter(params.chapterTitle, lang)] : project.chapters
  // Prefer the active chapter when titles collide.
  const ordered = [...scoped].sort((a, b) => (a.id === P().activeChapterId ? -1 : b.id === P().activeChapterId ? 1 : 0))
  for (const chapter of ordered) {
    const scene = pick(project.scenes[chapter.id] || [], (s) => s.title, title)
    if (scene) return { chapter, scene }
  }
  throw new Error(lang === 'tr' ? `Sahne bulunamadı: ${title}` : `Scene not found: ${title}`)
}

function resolveCharacter(name: unknown, lang: Lang): Character {
  const project = requireProject(lang)
  const found = pick(project.characters || [], (c) => c.name, name)
  if (!found) throw new Error(lang === 'tr' ? `Karakter bulunamadı: ${name}` : `Character not found: ${name}`)
  return found
}

function activeEditor(): any | null {
  const editor = (window as any).__activeNovelEditor
  return editor && !editor.isDestroyed ? editor : null
}

async function snapshotSafety(label: string): Promise<void> {
  try {
    await P().createSnapshot(`AI · ${label}`, 'auto_structure')
  } catch {
    // snapshots are a best-effort safety net
  }
}

async function writeSceneBody(chapter: Chapter, scene: Scene, body: string): Promise<void> {
  const content = migratePlainTextToDoc(body)
  const editor = activeEditor()
  if (editor && P().activeSceneId === scene.id) {
    try {
      editor.commands.setContent(content)
    } catch {
      // fall through to store write
    }
  }
  await P().updateScene({ ...scene, chapterId: chapter.id, body, content, updatedAt: nowIso() })
}

function mergeFields<T extends Record<string, any>>(target: T, params: Params, keys: string[]): T {
  const next: Record<string, any> = { ...target }
  for (const key of keys) {
    if (params[key] === undefined || params[key] === null) continue
    next[key] = key === 'aliases' && !Array.isArray(params[key]) ? String(params[key]).split(/\s*,\s*/) : params[key]
  }
  return next as T
}

const CHARACTER_KEYS = ['role', 'age', 'occupation', 'description', 'appearance', 'personality', 'background', 'goals', 'fears', 'characterArc', 'speechStyle', 'notes', 'aliases']
const LOCATION_KEYS = ['type', 'description', 'atmosphere', 'importantObjects', 'residents', 'notes']

function findProjectPath(title: unknown, lang: Lang): { path: string; title: string } {
  const recents = useRecentStore.getState().recentProjects
  if (title) {
    const rp = pick(recents, (r) => r.title, title) || recents.find((r) => r.path === title)
    if (!rp) throw new Error(lang === 'tr' ? `Kitap bulunamadı: ${title}` : `Book not found: ${title}`)
    return { path: rp.path, title: rp.title }
  }
  const project = P().project
  if (!project) throw new Error(lang === 'tr' ? 'Açık bir kitap yok; kitap adını belirt.' : 'No book is open; specify a book title.')
  return { path: project.path, title: project.metadata.title }
}

// ───────────────────────────── App state summary ─────────────────────────────

/** Compact snapshot of the app so the model can use real names instead of guessing. */
export function buildAppStateSummary(lang: Lang): string {
  const { project, activeChapterId, activeSceneId, activeSection } = P()
  const recents = useRecentStore.getState().recentProjects
  const lines: string[] = []

  if (recents.length) {
    lines.push(
      `${lang === 'tr' ? 'Kitaplık' : 'Library'} (${recents.length}): ${recents
        .slice(0, 25)
        .map((r) => `"${r.title}"${r.isArchived ? ' (archived)' : ''}`)
        .join(', ')}`
    )
  }

  if (!project) {
    lines.push(lang === 'tr' ? 'Şu an açık kitap yok (kitaplık ekranı).' : 'No book is open right now (library view).')
    return lines.join('\n')
  }

  let totalWords = 0
  const outline: string[] = []
  let sceneBudget = 80
  project.chapters.forEach((chapter, ci) => {
    const scenes = project.scenes[chapter.id] || []
    const parts: string[] = []
    for (const s of scenes) {
      const w = words(sceneText(s))
      totalWords += w
      if (sceneBudget-- > 0) parts.push(`"${s.title}" [${s.status}, ${w}w]`)
    }
    outline.push(`  ${ci + 1}. "${chapter.title}": ${parts.join('; ') || '—'}`)
  })

  const ch = project.chapters.find((c) => c.id === activeChapterId)
  const sc = ch && activeSceneId ? project.scenes[ch.id]?.find((s) => s.id === activeSceneId) : undefined
  lines.push(
    `${lang === 'tr' ? 'Açık kitap' : 'Open book'}: "${project.metadata.title}" — ${project.metadata.author || '—'} — ${totalWords}w`,
    `${lang === 'tr' ? 'Aktif bölüm' : 'Section'}: ${activeSection}${ch ? ` | ${lang === 'tr' ? 'bölüm' : 'chapter'}: "${ch.title}"` : ''}${sc ? ` | ${lang === 'tr' ? 'sahne' : 'scene'}: "${sc.title}"` : ''}`,
    `${lang === 'tr' ? 'Yapı' : 'Outline'}:`,
    ...outline
  )

  const list = (label: string, items: string[], cap = 40) => {
    if (items.length) lines.push(`${label} (${items.length}): ${items.slice(0, cap).join(', ')}${items.length > cap ? ', …' : ''}`)
  }
  list(lang === 'tr' ? 'Karakterler' : 'Characters', (project.characters || []).map((c) => (c.role ? `${c.name} (${c.role})` : c.name)))
  list(lang === 'tr' ? 'Mekânlar' : 'Locations', (project.locations || []).map((l) => l.name))
  list(lang === 'tr' ? 'Dünya' : 'World', (project.worldEntities || []).map((w) => w.name), 20)
  list(lang === 'tr' ? 'Notlar' : 'Notes', (project.notes || []).map((n) => n.title), 15)
  list(lang === 'tr' ? 'Fikirler' : 'Ideas', (project.ideas || []).map((i) => i.title), 15)
  list(lang === 'tr' ? 'Zaman çizelgesi' : 'Timeline', (project.timelineEvents || []).map((e) => e.title), 20)
  return lines.join('\n')
}

// ──────────────────────────────── Executor ────────────────────────────────

export async function executeAppAction(name: string, params: Params, lang: Lang): Promise<ActionOutcome> {
  const T = (tr: string, en: string): string => (lang === 'tr' ? tr : en)
  try {
    return await run(name, params || {}, lang, T)
  } catch (err: any) {
    return { ok: false, message: err?.message || T('İşlem gerçekleştirilemedi.', 'The action could not be completed.') }
  }
}

async function run(name: string, params: Params, lang: Lang, T: (tr: string, en: string) => string): Promise<ActionOutcome> {
  const store = P()
  const settingsStore = useSettingsStore.getState()

  switch (name) {
    // ───────── Library ─────────
    case 'list_books': {
      const recents = useRecentStore.getState().recentProjects
      const data = recents
        .map((r) => `- "${r.title}" — ${r.author || '—'}${r.isArchived ? ' [archived]' : ''}${r.totalWordCount ? ` — ${r.totalWordCount}w` : ''}`)
        .join('\n')
      return { ok: true, message: T(`${recents.length} kitap listelendi`, `Listed ${recents.length} books`), data: data || T('Kitaplık boş.', 'Library is empty.') }
    }
    case 'open_book': {
      const target = findProjectPath(params.titleOrPath, lang)
      const ok = await store.openProject(target.path)
      return ok ? { ok: true, message: T(`Kitap açıldı: ${target.title}`, `Opened book: ${target.title}`) } : { ok: false, message: T('Kitap açılamadı.', 'Could not open the book.') }
    }
    case 'create_book': {
      const title = str(params.title)
      if (!title) throw new Error(T('Kitap başlığı gerekli.', 'A book title is required.'))
      const author = str(params.author) || settingsStore.settings?.authorName || ''
      const ok = await store.createProject({ title, author, description: str(params.description) } as any)
      if (ok) void useRecentStore.getState().loadRecent()
      return ok ? { ok: true, message: T(`Kitap oluşturuldu: ${title}`, `Book created: ${title}`) } : { ok: false, message: T('Kitap oluşturulamadı.', 'Could not create the book.') }
    }
    case 'archive_book': {
      const target = findProjectPath(params.title, lang)
      const archive = params.archive !== false
      await useRecentStore.getState().updateArchiveStatus(target.path, archive)
      return { ok: true, message: archive ? T(`Arşivlendi: ${target.title}`, `Archived: ${target.title}`) : T(`Arşivden çıkarıldı: ${target.title}`, `Restored: ${target.title}`) }
    }
    case 'delete_book': {
      const target = findProjectPath(params.title, lang)
      await useRecentStore.getState().removeRecent(target.path)
      return { ok: true, message: T(`Kitaplıktan kaldırıldı: ${target.title}`, `Removed from library: ${target.title}`) }
    }

    // ───────── Book ─────────
    case 'get_book_info': {
      const project = requireProject(lang)
      const scenes = Object.values(project.scenes).flat()
      const total = scenes.reduce((n, s) => n + words(sceneText(s)), 0)
      const data = [
        `title: ${project.metadata.title}`,
        `author: ${project.metadata.author || '—'}`,
        `description: ${project.metadata.description || '—'}`,
        `chapters: ${project.chapters.length}, scenes: ${scenes.length}, words: ${total}`,
        `characters: ${project.characters?.length || 0}, locations: ${project.locations?.length || 0}, world entries: ${project.worldEntities?.length || 0}`
      ].join('\n')
      return { ok: true, message: T('Kitap bilgisi okundu', 'Read book info'), data }
    }
    case 'update_book_settings': {
      const project = requireProject(lang)
      const title = str(params.title) || project.metadata.title
      const author = str(params.author) ?? project.metadata.author
      const res = await (window as any).vrigoApi?.renameProject?.(project.path, title, author)
      if (!res?.success) throw new Error(res?.error || T('Kitap bilgileri güncellenemedi.', 'Could not update book details.'))
      useProjectStore.setState((s) => (s.project ? { project: { ...s.project, metadata: { ...s.project.metadata, ...(res.data || { title, author }) } } } : {}))
      void useRecentStore.getState().loadRecent()
      return { ok: true, message: T('Kitap bilgileri güncellendi', 'Book details updated') }
    }
    case 'change_cover': {
      const target = findProjectPath(undefined, lang)
      const recents = useRecentStore.getState().recentProjects
      const current = recents.find((r) => r.path === target.path)?.cover || P().project?.metadata.cover
      const cover = {
        ...(current || { color: '#2a2825', style: 'classic-gold' }),
        ...(str(params.color) ? { color: String(params.color) } : {}),
        ...(str(params.style) ? { style: String(params.style) } : {})
      } as any
      await useRecentStore.getState().updateCover(target.path, cover)
      return { ok: true, message: T('Kapak güncellendi', 'Cover updated') }
    }

    // ───────── Story ─────────
    case 'get_outline': {
      const project = requireProject(lang)
      const data = project.chapters
        .map((c, i) => {
          const scenes = (project.scenes[c.id] || []).map((s) => `    - "${s.title}" [${s.status}] ${words(sceneText(s))}w${s.synopsis ? ` — ${clip(s.synopsis, 120)}` : ''}`)
          return `${i + 1}. "${c.title}"\n${scenes.join('\n') || '    (empty)'}`
        })
        .join('\n')
      return { ok: true, message: T('Kitap yapısı okundu', 'Read outline'), data }
    }
    case 'read_chapter': {
      const chapter = resolveChapter(params.chapterTitle, lang)
      const scenes = requireProject(lang).scenes[chapter.id] || []
      const data = scenes.map((s) => `## ${s.title}\n${clip(sceneText(s), 6000)}`).join('\n\n')
      return { ok: true, message: T(`Bölüm okundu: ${chapter.title}`, `Read chapter: ${chapter.title}`), data: data || T('(boş)', '(empty)') }
    }
    case 'read_scene': {
      const { chapter, scene } = resolveScene(params, lang)
      const text = sceneText(scene)
      const max = Math.min(Number(params.maxChars) || 12000, 30000)
      const meta = [
        `chapter: ${chapter.title}`,
        `scene: ${scene.title} [${scene.status}]`,
        scene.synopsis ? `synopsis: ${scene.synopsis}` : '',
        scene.notes ? `notes: ${scene.notes}` : '',
        `words: ${words(text)}`
      ].filter(Boolean)
      return { ok: true, message: T(`Sahne okundu: ${scene.title} (${words(text)} kelime)`, `Read scene: ${scene.title} (${words(text)} words)`), data: `${meta.join('\n')}\n---\n${clip(text, max)}` }
    }
    case 'create_chapter': {
      const title = str(params.title) || T('Yeni Bölüm', 'New Chapter')
      const ok = await store.createChapter(title)
      return ok ? { ok: true, message: T(`Bölüm oluşturuldu: ${title}`, `Chapter created: ${title}`) } : { ok: false, message: T('Bölüm oluşturulamadı.', 'Could not create the chapter.') }
    }
    case 'rename_chapter': {
      const chapter = resolveChapter(params.chapterTitle, lang)
      const newTitle = str(params.newTitle)
      if (!newTitle) throw new Error(T('Yeni başlık gerekli.', 'A new title is required.'))
      await store.updateChapter(chapter.id, newTitle)
      return { ok: true, message: T(`Bölüm yeniden adlandırıldı: ${newTitle}`, `Chapter renamed: ${newTitle}`) }
    }
    case 'delete_chapter': {
      const chapter = resolveChapter(params.chapterTitle, lang)
      await snapshotSafety(`delete chapter ${chapter.title}`)
      await store.deleteChapter(chapter.id)
      return { ok: true, message: T(`Bölüm silindi: ${chapter.title}`, `Chapter deleted: ${chapter.title}`) }
    }
    case 'create_scene': {
      const chapter = resolveChapter(params.chapterTitle, lang)
      const title = str(params.title) || T('Yeni Sahne', 'New Scene')
      const status = SCENE_STATUSES.includes(params.status) ? (params.status as SceneStatus) : undefined
      const ok = await store.createScene(chapter.id, title, str(params.synopsis), status)
      if (!ok) return { ok: false, message: T('Sahne oluşturulamadı.', 'Could not create the scene.') }
      if (str(params.body)) {
        const created = [...(P().project?.scenes[chapter.id] || [])].reverse().find((s) => s.title === title)
        if (created) await writeSceneBody(chapter, created, String(params.body))
      }
      return { ok: true, message: T(`Sahne oluşturuldu: ${title} (${chapter.title})`, `Scene created: ${title} (${chapter.title})`) }
    }
    case 'update_scene': {
      const { chapter, scene } = resolveScene(params, lang)
      const project = requireProject(lang)
      const next: Scene = { ...scene }
      if (str(params.title)) next.title = String(params.title)
      if (params.synopsis !== undefined) next.synopsis = String(params.synopsis)
      if (SCENE_STATUSES.includes(params.status)) next.status = params.status
      if (params.notes !== undefined) next.notes = String(params.notes)
      if (params.goal !== undefined) next.goal = String(params.goal)
      if (params.conflict !== undefined) next.conflict = String(params.conflict)
      if (params.outcome !== undefined) next.outcome = String(params.outcome)
      if (str(params.povCharacter)) next.povCharacterId = pick(project.characters || [], (c) => c.name, params.povCharacter)?.id ?? scene.povCharacterId
      if (str(params.location)) next.primaryLocationId = pick(project.locations || [], (l) => l.name, params.location)?.id ?? scene.primaryLocationId
      await store.updateScene({ ...next, chapterId: chapter.id, updatedAt: nowIso() })
      return { ok: true, message: T(`Sahne güncellendi: ${next.title}`, `Scene updated: ${next.title}`) }
    }
    case 'delete_scene': {
      const { chapter, scene } = resolveScene({ sceneTitle: params.sceneTitle, chapterTitle: params.chapterTitle }, lang)
      await snapshotSafety(`delete scene ${scene.title}`)
      await store.deleteScene(chapter.id, scene.id)
      return { ok: true, message: T(`Sahne silindi: ${scene.title}`, `Scene deleted: ${scene.title}`) }
    }
    case 'move_scene': {
      const { chapter, scene } = resolveScene({ sceneTitle: params.sceneTitle }, lang)
      const target = resolveChapter(params.toChapterTitle, lang)
      await store.moveSceneToChapter(chapter.id, target.id, scene.id)
      return { ok: true, message: T(`Sahne taşındı: ${scene.title} → ${target.title}`, `Scene moved: ${scene.title} → ${target.title}`) }
    }

    // ───────── Editor / prose ─────────
    case 'write_scene': {
      const { chapter, scene } = resolveScene(params, lang)
      const text = str(params.text)
      if (!text) throw new Error(T('Yazılacak metin boş.', 'There is no text to write.'))
      const mode = ['replace', 'append', 'prepend'].includes(params.mode) ? params.mode : 'append'
      const current = sceneText(scene)
      if (mode === 'replace') await snapshotSafety(`rewrite ${scene.title}`)
      const body = mode === 'replace' ? text : mode === 'prepend' ? (current ? `${text}\n\n${current}` : text) : current ? `${current}\n\n${text}` : text
      await writeSceneBody(chapter, scene, body)
      const verb = mode === 'replace' ? T('değiştirildi', 'replaced') : mode === 'prepend' ? T('başa eklendi', 'prepended') : T('sona eklendi', 'appended')
      return { ok: true, message: T(`Sahne metni ${verb}: ${scene.title} (${words(text)} kelime)`, `Scene text ${verb}: ${scene.title} (${words(text)} words)`) }
    }
    case 'replace_in_scene': {
      const { chapter, scene } = resolveScene(params, lang)
      const find = String(params.find ?? '')
      if (!find) throw new Error(T('Aranacak metin boş.', 'The text to find is empty.'))
      const current = sceneText(scene)
      if (!current.includes(find)) throw new Error(T('Metin sahnede bulunamadı.', 'The text was not found in the scene.'))
      const replacement = String(params.replace ?? '')
      const body = params.all ? current.split(find).join(replacement) : current.replace(find, () => replacement)
      await writeSceneBody(chapter, scene, body)
      return { ok: true, message: T(`Metin değiştirildi: ${scene.title}`, `Text replaced in: ${scene.title}`) }
    }
    case 'search_text': {
      const project = requireProject(lang)
      const q = norm(params.query)
      if (!q) throw new Error(T('Arama metni boş.', 'The search query is empty.'))
      const hits: string[] = []
      for (const chapter of project.chapters) {
        for (const scene of project.scenes[chapter.id] || []) {
          const text = sceneText(scene)
          const lower = text.toLocaleLowerCase('tr-TR')
          let idx = lower.indexOf(q)
          let count = 0
          while (idx !== -1 && count < 3 && hits.length < 30) {
            hits.push(`- ${chapter.title} › ${scene.title}: …${text.slice(Math.max(0, idx - 50), idx + q.length + 70).replace(/\s+/g, ' ')}…`)
            count++
            idx = lower.indexOf(q, idx + q.length)
          }
        }
      }
      return { ok: true, message: T(`"${params.query}" için ${hits.length} sonuç`, `${hits.length} result(s) for "${params.query}"`), data: hits.join('\n') || T('Sonuç yok.', 'No results.') }
    }
    case 'get_stats': {
      const project = requireProject(lang)
      let total = 0
      const per = project.chapters.map((c) => {
        const w = (project.scenes[c.id] || []).reduce((n, s) => n + words(sceneText(s)), 0)
        total += w
        return `- ${c.title}: ${w}w (${(project.scenes[c.id] || []).length} scenes)`
      })
      return { ok: true, message: T(`Toplam ${total} kelime`, `${total} words total`), data: `total: ${total}w\n${per.join('\n')}` }
    }
    case 'check_spelling_grammar': {
      const { scene } = resolveScene(params, lang)
      return {
        ok: true,
        message: T(`Denetim için okundu: ${scene.title}`, `Read for proofing: ${scene.title}`),
        data: `Proofread this scene. List genuine spelling/grammar/punctuation errors and propose each fix with a replace_in_scene action (exact "find" text).\n---\n${clip(sceneText(scene), 12000)}`
      }
    }

    // ───────── Characters ─────────
    case 'list_characters': {
      const chars = requireProject(lang).characters || []
      const data = chars.map((c) => `- ${c.name}${c.role ? ` (${c.role})` : ''}${c.description ? ` — ${clip(c.description, 100)}` : ''}`).join('\n')
      return { ok: true, message: T(`${chars.length} karakter listelendi`, `Listed ${chars.length} characters`), data: data || T('Karakter yok.', 'No characters.') }
    }
    case 'get_character': {
      const c = resolveCharacter(params.name, lang)
      const rels = (requireProject(lang).characterRelationships || []).filter((r) => r.sourceCharacterId === c.id || r.targetCharacterId === c.id)
      const lines = Object.entries(c)
        .filter(([k, v]) => !['id', 'projectId', 'createdAt', 'updatedAt', 'relationships', 'customFields'].includes(k) && v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0))
        .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`)
      const chars = requireProject(lang).characters
      const relLines = rels.map((r) => {
        const other = chars.find((x) => x.id === (r.sourceCharacterId === c.id ? r.targetCharacterId : r.sourceCharacterId))
        return `relationship: ${r.type} — ${other?.name || '?'}`
      })
      return { ok: true, message: T(`Karakter okundu: ${c.name}`, `Read character: ${c.name}`), data: [...lines, ...relLines].join('\n') }
    }
    case 'create_character': {
      const project = requireProject(lang)
      const name = str(params.name)
      if (!name) throw new Error(T('Karakter adı gerekli.', 'A character name is required.'))
      if (pick(project.characters || [], (c) => c.name, name) && norm(pick(project.characters || [], (c) => c.name, name)!.name) === norm(name)) {
        throw new Error(T(`Bu isimde bir karakter zaten var: ${name}`, `A character named ${name} already exists.`))
      }
      const parts = name.split(/\s+/)
      const base: Character = {
        id: uid('char'), projectId: project.metadata.id, name,
        firstName: parts[0], surname: parts.slice(1).join(' '),
        aliases: [], description: '', tags: [], createdAt: nowIso(), updatedAt: nowIso()
      }
      await store.saveCharacter(mergeFields(base, params, CHARACTER_KEYS))
      return { ok: true, message: T(`Karakter eklendi: ${name}`, `Character added: ${name}`) }
    }
    case 'update_character': {
      const c = resolveCharacter(params.name, lang)
      const next = mergeFields({ ...c, updatedAt: nowIso() }, params, CHARACTER_KEYS)
      if (str(params.newName)) next.name = String(params.newName)
      await store.saveCharacter(next)
      return { ok: true, message: T(`Karakter güncellendi: ${next.name}`, `Character updated: ${next.name}`) }
    }
    case 'delete_character': {
      const c = resolveCharacter(params.name ?? params.characterName, lang)
      await store.deleteCharacter(c.id)
      return { ok: true, message: T(`Karakter silindi: ${c.name}`, `Character deleted: ${c.name}`) }
    }
    case 'extract_characters_from_scene': {
      const project = requireProject(lang)
      const { scene } = resolveScene(params, lang)
      const known = (project.characters || []).map((c) => c.name)
      const found = detectCandidateCharacters(sceneText(scene), known)
      const data = found.map((f) => `- ${f.name}: “${clip(f.snippet, 140)}”`).join('\n')
      return { ok: true, message: T(`${found.length} aday karakter bulundu`, `${found.length} candidate character(s) found`), data: data || T('Kayıtsız aday karakter yok.', 'No unregistered candidates.') }
    }
    case 'link_character_to_scene': {
      const c = resolveCharacter(params.characterName, lang)
      const { chapter, scene } = resolveScene(params, lang)
      await store.addCharacterToScene(chapter.id, scene.id, c.id)
      return { ok: true, message: T(`${c.name} → ${scene.title} bağlandı`, `Linked ${c.name} → ${scene.title}`) }
    }

    // ───────── Relationships ─────────
    case 'get_relationships': {
      const project = requireProject(lang)
      const filter = str(params.characterName) ? resolveCharacter(params.characterName, lang) : null
      const rels = (project.characterRelationships || []).filter((r) => !filter || r.sourceCharacterId === filter.id || r.targetCharacterId === filter.id)
      const nameOf = (id: string) => project.characters.find((c) => c.id === id)?.name || '?'
      const data = rels.map((r) => `- ${nameOf(r.sourceCharacterId)} ↔ ${nameOf(r.targetCharacterId)}: ${r.type}${r.description ? ` (${r.description})` : ''}`).join('\n')
      return { ok: true, message: T(`${rels.length} ilişki`, `${rels.length} relationship(s)`), data: data || T('İlişki yok.', 'No relationships.') }
    }
    case 'create_relationship': {
      const project = requireProject(lang)
      const src = resolveCharacter(params.sourceCharacter ?? params.sourceCharacterName, lang)
      const tgt = resolveCharacter(params.targetCharacter ?? params.targetCharacterName, lang)
      const type = str(params.relationshipType ?? params.relationType ?? params.type) || T('Bağlantı', 'Connection')
      await store.saveRelationship({
        id: uid('rel'), projectId: project.metadata.id, sourceCharacterId: src.id, targetCharacterId: tgt.id,
        type, description: str(params.description) || '', createdAt: nowIso(), updatedAt: nowIso()
      })
      return { ok: true, message: T(`İlişki kuruldu: ${src.name} ↔ ${tgt.name} (${type})`, `Relationship created: ${src.name} ↔ ${tgt.name} (${type})`) }
    }
    case 'delete_relationship': {
      const project = requireProject(lang)
      const a = resolveCharacter(params.sourceCharacter, lang)
      const b = resolveCharacter(params.targetCharacter, lang)
      const rels = (project.characterRelationships || []).filter(
        (r) => (r.sourceCharacterId === a.id && r.targetCharacterId === b.id) || (r.sourceCharacterId === b.id && r.targetCharacterId === a.id)
      )
      if (!rels.length) throw new Error(T('Bu iki karakter arasında ilişki yok.', 'No relationship between these characters.'))
      for (const r of rels) await store.deleteRelationship(r.id)
      return { ok: true, message: T(`İlişki silindi: ${a.name} ↔ ${b.name}`, `Relationship deleted: ${a.name} ↔ ${b.name}`) }
    }

    // ───────── Locations ─────────
    case 'list_locations': {
      const locs = requireProject(lang).locations || []
      const data = locs.map((l) => `- ${l.name}${l.type ? ` (${l.type})` : ''}${l.description ? ` — ${clip(l.description, 100)}` : ''}`).join('\n')
      return { ok: true, message: T(`${locs.length} mekân listelendi`, `Listed ${locs.length} locations`), data: data || T('Mekân yok.', 'No locations.') }
    }
    case 'create_location': {
      const project = requireProject(lang)
      const name = str(params.name)
      if (!name) throw new Error(T('Mekân adı gerekli.', 'A location name is required.'))
      const base: Location = { id: uid('loc'), projectId: project.metadata.id, name, description: '', tags: [], createdAt: nowIso(), updatedAt: nowIso() }
      await store.saveLocation(mergeFields(base, params, LOCATION_KEYS))
      return { ok: true, message: T(`Mekân eklendi: ${name}`, `Location added: ${name}`) }
    }
    case 'update_location': {
      const project = requireProject(lang)
      const loc = pick(project.locations || [], (l) => l.name, params.name)
      if (!loc) throw new Error(T(`Mekân bulunamadı: ${params.name}`, `Location not found: ${params.name}`))
      const next = mergeFields({ ...loc, updatedAt: nowIso() }, params, LOCATION_KEYS)
      if (str(params.newName)) next.name = String(params.newName)
      await store.saveLocation(next)
      return { ok: true, message: T(`Mekân güncellendi: ${next.name}`, `Location updated: ${next.name}`) }
    }
    case 'delete_location': {
      const loc = pick(requireProject(lang).locations || [], (l) => l.name, params.name)
      if (!loc) throw new Error(T(`Mekân bulunamadı: ${params.name}`, `Location not found: ${params.name}`))
      await store.deleteLocation(loc.id)
      return { ok: true, message: T(`Mekân silindi: ${loc.name}`, `Location deleted: ${loc.name}`) }
    }

    // ───────── World ─────────
    case 'list_world': {
      const items = requireProject(lang).worldEntities || []
      const data = items.map((w) => `- ${w.name} [${w.category}]${w.description ? ` — ${clip(w.description, 100)}` : ''}`).join('\n')
      return { ok: true, message: T(`${items.length} dünya girdisi`, `${items.length} world entries`), data: data || T('Girdi yok.', 'No entries.') }
    }
    case 'create_world_entity': {
      const project = requireProject(lang)
      const name = str(params.name)
      if (!name) throw new Error(T('Girdi adı gerekli.', 'An entry name is required.'))
      const entity: WorldEntity = {
        id: uid('world'), projectId: project.metadata.id, name,
        category: str(params.category) || 'general', description: str(params.description) || '', content: str(params.content) || '',
        tags: [], relatedEntityIds: [], createdAt: nowIso(), updatedAt: nowIso()
      }
      await store.saveWorldEntity(entity)
      return { ok: true, message: T(`Dünya girdisi eklendi: ${name}`, `World entry added: ${name}`) }
    }
    case 'update_world_entity': {
      const w = pick(requireProject(lang).worldEntities || [], (x) => x.name, params.name)
      if (!w) throw new Error(T(`Girdi bulunamadı: ${params.name}`, `Entry not found: ${params.name}`))
      await store.saveWorldEntity(mergeFields({ ...w, updatedAt: nowIso() }, params, ['category', 'description', 'content']))
      return { ok: true, message: T(`Dünya girdisi güncellendi: ${w.name}`, `World entry updated: ${w.name}`) }
    }
    case 'delete_world_entity': {
      const w = pick(requireProject(lang).worldEntities || [], (x) => x.name, params.name)
      if (!w) throw new Error(T(`Girdi bulunamadı: ${params.name}`, `Entry not found: ${params.name}`))
      await store.deleteWorldEntity(w.id)
      return { ok: true, message: T(`Dünya girdisi silindi: ${w.name}`, `World entry deleted: ${w.name}`) }
    }

    // ───────── Notes & ideas ─────────
    case 'list_notes': {
      const project = requireProject(lang)
      const notes = (project.notes || []).map((n) => `- [note] ${n.title}${n.content ? ` — ${clip(n.content, 100)}` : ''}`)
      const ideas = (project.ideas || []).map((i) => `- [idea:${i.status}] ${i.title}${i.content ? ` — ${clip(i.content, 100)}` : ''}`)
      return { ok: true, message: T(`${notes.length} not, ${ideas.length} fikir`, `${notes.length} note(s), ${ideas.length} idea(s)`), data: [...notes, ...ideas].join('\n') || T('Boş.', 'Empty.') }
    }
    case 'create_note': {
      const project = requireProject(lang)
      const title = str(params.title)
      if (!title) throw new Error(T('Not başlığı gerekli.', 'A note title is required.'))
      const note: Note = { id: uid('note'), projectId: project.metadata.id, title, content: str(params.content) || '', tags: Array.isArray(params.tags) ? params.tags : [], createdAt: nowIso(), updatedAt: nowIso() }
      await store.saveNote(note)
      return { ok: true, message: T(`Not eklendi: ${title}`, `Note added: ${title}`) }
    }
    case 'create_idea': {
      const project = requireProject(lang)
      const title = str(params.title)
      if (!title) throw new Error(T('Fikir başlığı gerekli.', 'An idea title is required.'))
      const status = (['inbox', 'considering', 'accepted', 'rejected', 'implemented'].includes(params.status) ? params.status : 'inbox') as Idea['status']
      const idea: Idea = { id: uid('idea'), projectId: project.metadata.id, title, content: str(params.content) || '', status, tags: Array.isArray(params.tags) ? params.tags : [], relatedSceneIds: [], relatedCharacterIds: [], createdAt: nowIso(), updatedAt: nowIso() }
      await store.saveIdea(idea)
      return { ok: true, message: T(`Fikir eklendi: ${title}`, `Idea added: ${title}`) }
    }
    case 'delete_note': {
      const n = pick(requireProject(lang).notes || [], (x) => x.title, params.title)
      if (!n) throw new Error(T(`Not bulunamadı: ${params.title}`, `Note not found: ${params.title}`))
      await store.deleteNote(n.id)
      return { ok: true, message: T(`Not silindi: ${n.title}`, `Note deleted: ${n.title}`) }
    }
    case 'delete_idea': {
      const i = pick(requireProject(lang).ideas || [], (x) => x.title, params.title)
      if (!i) throw new Error(T(`Fikir bulunamadı: ${params.title}`, `Idea not found: ${params.title}`))
      await store.deleteIdea(i.id)
      return { ok: true, message: T(`Fikir silindi: ${i.title}`, `Idea deleted: ${i.title}`) }
    }

    // ───────── Timeline ─────────
    case 'list_timeline': {
      const events = [...(requireProject(lang).timelineEvents || [])].sort((a, b) => a.order - b.order)
      const data = events.map((e) => `- ${e.dateText ? `[${e.dateText}] ` : ''}${e.title}${e.description ? ` — ${clip(e.description, 100)}` : ''}`).join('\n')
      return { ok: true, message: T(`${events.length} olay`, `${events.length} event(s)`), data: data || T('Olay yok.', 'No events.') }
    }
    case 'create_timeline_event': {
      const project = requireProject(lang)
      const title = str(params.title)
      if (!title) throw new Error(T('Olay başlığı gerekli.', 'An event title is required.'))
      const toIds = <X extends { id: string; name: string }>(names: unknown, items: X[]): string[] =>
        (Array.isArray(names) ? names : []).map((n) => pick(items, (i) => i.name, n)?.id).filter((x): x is string => Boolean(x))
      const event: TimelineEvent = {
        id: uid('evt'), projectId: project.metadata.id, title, description: str(params.description) || '',
        dateText: str(params.dateText) || '', precision: 'unknown', year: null,
        order: (project.timelineEvents || []).length,
        characterIds: toIds(params.characters, project.characters || []),
        locationIds: toIds(params.locations, project.locations || []),
        sceneIds: [], tags: [], createdAt: nowIso(), updatedAt: nowIso()
      }
      await store.saveTimelineEvent(event)
      return { ok: true, message: T(`Olay eklendi: ${title}`, `Event added: ${title}`) }
    }
    case 'delete_timeline_event': {
      const e = pick(requireProject(lang).timelineEvents || [], (x) => x.title, params.title)
      if (!e) throw new Error(T(`Olay bulunamadı: ${params.title}`, `Event not found: ${params.title}`))
      await store.deleteTimelineEvent(e.id)
      return { ok: true, message: T(`Olay silindi: ${e.title}`, `Event deleted: ${e.title}`) }
    }

    // ───────── Snapshots ─────────
    case 'list_snapshots': {
      const snaps = await store.listSnapshots()
      const data = snaps.map((s) => `- ${s.label || s.id} (${new Date(s.createdAt).toLocaleString()}, ${s.wordCount}w)`).join('\n')
      return { ok: true, message: T(`${snaps.length} anlık görüntü`, `${snaps.length} snapshot(s)`), data: data || T('Anlık görüntü yok.', 'No snapshots.') }
    }
    case 'create_snapshot': {
      const snap = await store.createSnapshot(str(params.label) || T('AI anlık görüntüsü', 'AI snapshot'), 'manual')
      return snap ? { ok: true, message: T('Anlık görüntü alındı', 'Snapshot created') } : { ok: false, message: T('Anlık görüntü alınamadı.', 'Could not create the snapshot.') }
    }
    case 'restore_snapshot': {
      const snaps = await store.listSnapshots()
      const s = snaps.find((x) => x.id === params.label) || pick(snaps, (x) => x.label || x.id, params.label)
      if (!s) throw new Error(T(`Anlık görüntü bulunamadı: ${params.label}`, `Snapshot not found: ${params.label}`))
      const ok = await store.restoreSnapshot(s.id)
      return ok ? { ok: true, message: T(`Geri yüklendi: ${s.label || s.id}`, `Restored: ${s.label || s.id}`) } : { ok: false, message: T('Geri yükleme başarısız.', 'Restore failed.') }
    }

    // ───────── Navigation ─────────
    case 'navigate': {
      const section = norm(params.section) as NavigationSection
      if (!SECTIONS.includes(section)) throw new Error(T(`Bilinmeyen bölüm: ${params.section}`, `Unknown section: ${params.section}`))
      store.setActiveSection(section)
      return { ok: true, message: T(`Açıldı: ${section}`, `Opened: ${section}`) }
    }
    case 'go_to_scene': {
      const { chapter, scene } = resolveScene(params, lang)
      store.setActiveSection('manuscript')
      store.selectScene(chapter.id, scene.id)
      return { ok: true, message: T(`Sahne açıldı: ${scene.title}`, `Opened scene: ${scene.title}`) }
    }
    case 'open_search': {
      const ui = useUiStore.getState()
      if (str(params.query)) ui.setSearchHighlightQuery(String(params.query))
      ui.openSearch()
      return { ok: true, message: T('Arama açıldı', 'Search opened') }
    }
    case 'toggle_focus_mode': {
      const ui = useUiStore.getState()
      ui.setFocusMode(typeof params.enabled === 'boolean' ? params.enabled : !ui.isFocusMode)
      return { ok: true, message: T('Odak modu değiştirildi', 'Focus mode toggled') }
    }

    // ───────── Settings ─────────
    case 'get_settings': {
      const s = settingsStore.settings
      const data = JSON.stringify(
        {
          theme: s?.theme, language: s?.language, authorName: s?.authorName,
          ai: { provider: s?.ai.provider, model: s?.ai.model, thinkingLevel: s?.ai.thinkingLevel, writingMode: s?.ai.writingMode, permissions: s?.ai.permissions },
          editor: s?.editorPreferences
        },
        null, 2
      )
      return { ok: true, message: T('Ayarlar okundu', 'Read settings'), data }
    }
    case 'update_settings': {
      const changed: string[] = []
      if (params.theme) {
        const wanted = String(params.theme).toLowerCase()
        if (wanted !== 'system' && !(THEME_IDS as string[]).includes(wanted)) throw new Error(T(`Bilinmeyen tema: ${params.theme}. Seçenekler: ${THEME_IDS.join(', ')}, system`, `Unknown theme: ${params.theme}. Options: ${THEME_IDS.join(', ')}, system`))
        await settingsStore.setTheme(wanted as any)
        changed.push('theme')
      }
      if (params.language === 'tr' || params.language === 'en') { await settingsStore.setLanguage(params.language); changed.push('language') }
      if (params.authorName !== undefined) { await settingsStore.setAuthorName(String(params.authorName)); changed.push('authorName') }
      if (['standard', 'adult_fiction', 'custom_local'].includes(params.writingMode)) { await settingsStore.updateAi({ writingMode: params.writingMode }); changed.push('writingMode') }
      if (['off', 'low', 'medium', 'high'].includes(params.thinkingLevel)) { await settingsStore.updateAi({ thinkingLevel: params.thinkingLevel, thinkingEnabled: params.thinkingLevel !== 'off' }); changed.push('thinkingLevel') }
      if (typeof params.animationsEnabled === 'boolean') { await settingsStore.setAnimationsEnabled(params.animationsEnabled); changed.push('animations') }
      if (params.editorPreferences && typeof params.editorPreferences === 'object') { await settingsStore.updateEditorPreferences(params.editorPreferences); changed.push('editor') }
      if (!changed.length) throw new Error(T('Değiştirilecek ayar belirtilmedi.', 'No setting to change was specified.'))
      return { ok: true, message: T(`Ayarlar güncellendi: ${changed.join(', ')}`, `Settings updated: ${changed.join(', ')}`) }
    }

    default:
      return { ok: false, message: T(`Bilinmeyen araç: ${name}`, `Unknown tool: ${name}`) }
  }
}
