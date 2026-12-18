/**
 * AIAppControl.ts
 *
 * Tool / action architecture for the Vrigo AI assistant.
 *
 * Any model (Ollama, OpenAI, Gemini, Claude, OpenRouter, custom) drives the app through the same
 * text protocol: one or more ```vrigo_action fenced JSON blocks at the end of a reply. Tools are
 * grouped by risk:
 *   read         – inspect the app/book; runs instantly, result is fed back to the model
 *   write        – create / edit things; reviewed once by the writer (or run automatically in autonomous mode)
 *   destructive  – deletes / restores; always confirmed by the writer
 *
 * The registry below is the single source of truth: the prompt, the parser, the permission rules and
 * the renderer-side executor are all derived from it.
 */

import type { CapabilityTier, ModelCapabilities } from './ModelCapabilities'
import { THEME_IDS } from '../themes'

export type AppActionCategory =
  | 'library'
  | 'book'
  | 'story'
  | 'editor'
  | 'character'
  | 'relationship'
  | 'location'
  | 'world'
  | 'notes'
  | 'timeline'
  | 'snapshot'
  | 'navigation'
  | 'settings'
  | 'ai'

export type AppActionRisk = 'read' | 'write' | 'destructive'

export interface AppActionParam {
  type: 'string' | 'number' | 'boolean' | 'string[]' | 'object'
  required?: boolean
  /** Short English description (models read English parameter docs well in either UI language). */
  desc: string
}

export interface AppActionDefinition {
  name: string
  category: AppActionCategory
  risk: AppActionRisk
  descriptionTr: string
  descriptionEn: string
  parameters: Record<string, AppActionParam>
  isDestructive?: boolean
}

const str = (desc: string, required = false): AppActionParam => ({ type: 'string', required, desc })
const num = (desc: string, required = false): AppActionParam => ({ type: 'number', required, desc })
const bool = (desc: string): AppActionParam => ({ type: 'boolean', required: false, desc })
const list = (desc: string): AppActionParam => ({ type: 'string[]', required: false, desc })

const defs: AppActionDefinition[] = []
function def(
  name: string,
  category: AppActionCategory,
  risk: AppActionRisk,
  descriptionTr: string,
  descriptionEn: string,
  parameters: Record<string, AppActionParam> = {}
): void {
  defs.push({ name, category, risk, descriptionTr, descriptionEn, parameters, isDestructive: risk === 'destructive' })
}

// ─────────────────────────────── Library ───────────────────────────────
def('list_books', 'library', 'read', 'Kitaplıktaki kitapları listeler.', 'Lists the books in the library.')
def('open_book', 'library', 'write', 'Bir kitabı başlığına göre açar.', 'Opens a book by title.', {
  titleOrPath: str('Book title or path', true)
})
def('create_book', 'library', 'write', 'Yeni bir kitap projesi oluşturur ve açar.', 'Creates and opens a new book.', {
  title: str('Book title', true),
  author: str('Author name'),
  description: str('Short description')
})
def('archive_book', 'library', 'write', 'Kitabı arşivler veya arşivden çıkarır.', 'Archives or restores a book.', {
  title: str('Book title (defaults to the open book)'),
  archive: bool('true to archive, false to restore')
})
def('delete_book', 'library', 'destructive', 'Kitabı kitaplıktan kaldırır.', 'Removes a book from the library.', {
  title: str('Book title (defaults to the open book)')
})

// ──────────────────────────────── Book ─────────────────────────────────
def('get_book_info', 'book', 'read', 'Açık kitabın künyesini ve istatistiklerini verir.', 'Returns the open book metadata and statistics.')
def('update_book_settings', 'book', 'write', 'Kitap başlığını veya yazar adını günceller.', 'Updates the book title or author.', {
  title: str('New title'),
  author: str('New author')
})
def('change_cover', 'book', 'write', 'Kitap kapağının rengini veya stilini değiştirir.', 'Changes the book cover colour or style.', {
  color: str('Hex colour, e.g. #4e1e44'),
  style: str('classic-gold, vintage, embossed-leather, minimal-leather, modern, editorial, art-deco, dark-academia, journal…')
})

// ──────────────────────────────── Story ────────────────────────────────
def('get_outline', 'story', 'read', 'Bölüm/sahne yapısını, kelime sayılarını ve durumları listeler.', 'Lists chapters, scenes, word counts and statuses.')
def('read_chapter', 'story', 'read', 'Bir bölümün tüm sahnelerini okur.', 'Reads every scene of a chapter.', {
  chapterTitle: str('Chapter title (defaults to the active chapter)')
})
def('read_scene', 'story', 'read', 'Bir sahnenin metnini ve notlarını okur.', 'Reads the text and notes of a scene.', {
  sceneTitle: str('Scene title (defaults to the active scene)'),
  chapterTitle: str('Chapter title, to disambiguate'),
  maxChars: num('Limit returned characters')
})
def('create_chapter', 'story', 'write', 'Yeni bölüm ekler.', 'Creates a new chapter.', {
  title: str('Chapter title', true)
})
def('rename_chapter', 'story', 'write', 'Bir bölümü yeniden adlandırır.', 'Renames a chapter.', {
  chapterTitle: str('Current chapter title', true),
  newTitle: str('New title', true)
})
def('delete_chapter', 'story', 'destructive', 'Bir bölümü ve sahnelerini siler.', 'Deletes a chapter and its scenes.', {
  chapterTitle: str('Chapter title', true)
})
def('create_scene', 'story', 'write', 'Bir bölüme yeni sahne ekler.', 'Creates a scene in a chapter.', {
  title: str('Scene title', true),
  chapterTitle: str('Target chapter (defaults to the active chapter)'),
  synopsis: str('Scene synopsis'),
  status: str('draft | in_progress | complete | needs_revision | final'),
  body: str('Initial prose of the scene')
})
def('update_scene', 'story', 'write', 'Sahne başlığı, özeti, durumu ve notlarını günceller.', 'Updates scene title, synopsis, status and notes.', {
  sceneTitle: str('Scene to update (defaults to the active scene)', false),
  chapterTitle: str('Chapter title, to disambiguate'),
  title: str('New title'),
  synopsis: str('New synopsis'),
  status: str('draft | in_progress | complete | needs_revision | final'),
  notes: str('Scene notes'),
  goal: str('Scene goal'),
  conflict: str('Scene conflict'),
  outcome: str('Scene outcome'),
  povCharacter: str('POV character name'),
  location: str('Primary location name')
})
def('delete_scene', 'story', 'destructive', 'Bir sahneyi siler.', 'Deletes a scene.', {
  sceneTitle: str('Scene title', true),
  chapterTitle: str('Chapter title, to disambiguate')
})
def('move_scene', 'story', 'write', 'Bir sahneyi başka bir bölüme taşır.', 'Moves a scene to another chapter.', {
  sceneTitle: str('Scene title', true),
  toChapterTitle: str('Destination chapter', true)
})

// ──────────────────────────────── Editor ───────────────────────────────
def('write_scene', 'editor', 'write', 'Sahne metnini yazar: değiştirir, sonuna veya başına ekler.', 'Writes scene prose: replace, append or prepend.', {
  text: str('The prose to write', true),
  mode: str('replace | append | prepend (default append)'),
  sceneTitle: str('Scene title (defaults to the active scene)'),
  chapterTitle: str('Chapter title, to disambiguate')
})
def('replace_in_scene', 'editor', 'write', 'Sahne içinde bir ifadeyi bulup değiştirir.', 'Finds and replaces text inside a scene.', {
  find: str('Exact text to find', true),
  replace: str('Replacement text', true),
  all: bool('Replace every occurrence'),
  sceneTitle: str('Scene title (defaults to the active scene)')
})
def('search_text', 'editor', 'read', 'Tüm el yazmasında arama yapar.', 'Searches the whole manuscript.', {
  query: str('Word or phrase', true)
})
def('get_stats', 'editor', 'read', 'Kelime sayısı ve ilerleme istatistikleri.', 'Word counts and progress statistics.')
def('check_spelling_grammar', 'editor', 'read', 'Sahne metnini yazım/dilbilgisi denetimi için getirir; sonra düzeltmeleri replace_in_scene ile öner.', 'Fetches the scene for a spelling/grammar pass; then propose fixes with replace_in_scene.', {
  sceneTitle: str('Scene title (defaults to the active scene)')
})

// ────────────────────────────── Characters ─────────────────────────────
const characterFields: Record<string, AppActionParam> = {
  role: str('Role (protagonist, antagonist, supporting…)'),
  age: str('Age'),
  occupation: str('Occupation'),
  description: str('Short description'),
  appearance: str('Appearance'),
  personality: str('Personality'),
  background: str('Background'),
  goals: str('Goals'),
  fears: str('Fears'),
  characterArc: str('Character arc'),
  speechStyle: str('Speech style'),
  notes: str('Notes'),
  aliases: list('Nicknames / aliases')
}
def('list_characters', 'character', 'read', 'Karakterleri özetler.', 'Summarises all characters.')
def('get_character', 'character', 'read', 'Bir karakterin tüm kartını getirir.', 'Returns a character’s full card.', {
  name: str('Character name', true)
})
def('create_character', 'character', 'write', 'Yeni karakter kartı oluşturur.', 'Creates a character card.', {
  name: str('Full name', true),
  ...characterFields
})
def('update_character', 'character', 'write', 'Mevcut karakter kartını günceller.', 'Updates an existing character card.', {
  name: str('Existing character name', true),
  newName: str('Rename the character'),
  ...characterFields
})
def('delete_character', 'character', 'destructive', 'Karakteri siler.', 'Deletes a character.', {
  name: str('Character name', true)
})
def('extract_characters_from_scene', 'character', 'read', 'Sahnedeki kayıtsız aday karakterleri tespit eder.', 'Detects unregistered candidate characters in the scene.', {
  sceneTitle: str('Scene title (defaults to the active scene)')
})
def('link_character_to_scene', 'character', 'write', 'Bir karakteri sahneye bağlar.', 'Links a character to a scene.', {
  characterName: str('Character name', true),
  sceneTitle: str('Scene title (defaults to the active scene)')
})

// ───────────────────────────── Relationships ───────────────────────────
def('get_relationships', 'relationship', 'read', 'Karakter ilişkilerini listeler.', 'Lists character relationships.', {
  characterName: str('Filter by character')
})
def('create_relationship', 'relationship', 'write', 'İki karakter arasında ilişki kurar.', 'Creates a relationship between two characters.', {
  sourceCharacter: str('First character', true),
  targetCharacter: str('Second character', true),
  relationshipType: str('sibling, friend, rival, lover…', true),
  description: str('Details')
})
def('delete_relationship', 'relationship', 'destructive', 'İki karakter arasındaki ilişkiyi siler.', 'Deletes the relationship between two characters.', {
  sourceCharacter: str('First character', true),
  targetCharacter: str('Second character', true)
})

// ───────────────────────────── Locations ───────────────────────────────
const locationFields: Record<string, AppActionParam> = {
  type: str('Location type (room, city, castle…)'),
  description: str('Description'),
  atmosphere: str('Atmosphere'),
  importantObjects: str('Important objects'),
  residents: str('Residents'),
  notes: str('Notes')
}
def('list_locations', 'location', 'read', 'Mekânları listeler.', 'Lists locations.')
def('create_location', 'location', 'write', 'Yeni mekân kartı oluşturur.', 'Creates a location card.', {
  name: str('Location name', true),
  ...locationFields
})
def('update_location', 'location', 'write', 'Mekân kartını günceller.', 'Updates a location card.', {
  name: str('Existing location name', true),
  newName: str('Rename the location'),
  ...locationFields
})
def('delete_location', 'location', 'destructive', 'Mekânı siler.', 'Deletes a location.', {
  name: str('Location name', true)
})

// ──────────────────────────────── World ────────────────────────────────
def('list_world', 'world', 'read', 'Dünya kurgusu girdilerini listeler.', 'Lists world-building entries.')
def('create_world_entity', 'world', 'write', 'Dünya kurgusuna girdi ekler.', 'Adds a world-building entry.', {
  name: str('Entry name', true),
  category: str('Category (magic, politics, history, culture…)'),
  description: str('Short description'),
  content: str('Long-form content')
})
def('update_world_entity', 'world', 'write', 'Dünya kurgusu girdisini günceller.', 'Updates a world-building entry.', {
  name: str('Existing entry name', true),
  category: str('Category'),
  description: str('Short description'),
  content: str('Long-form content')
})
def('delete_world_entity', 'world', 'destructive', 'Dünya girdisini siler.', 'Deletes a world-building entry.', {
  name: str('Entry name', true)
})

// ──────────────────────────── Notes & Ideas ────────────────────────────
def('list_notes', 'notes', 'read', 'Notları ve fikirleri listeler.', 'Lists notes and ideas.')
def('create_note', 'notes', 'write', 'Yeni not oluşturur.', 'Creates a note.', {
  title: str('Note title', true),
  content: str('Note content'),
  tags: list('Tags')
})
def('create_idea', 'notes', 'write', 'Fikir kutusuna fikir ekler.', 'Adds an idea to the idea box.', {
  title: str('Idea title', true),
  content: str('Idea details'),
  status: str('inbox | considering | accepted | rejected | implemented'),
  tags: list('Tags')
})
def('delete_note', 'notes', 'destructive', 'Notu siler.', 'Deletes a note.', { title: str('Note title', true) })
def('delete_idea', 'notes', 'destructive', 'Fikri siler.', 'Deletes an idea.', { title: str('Idea title', true) })

// ─────────────────────────────── Timeline ──────────────────────────────
def('list_timeline', 'timeline', 'read', 'Zaman çizelgesi olaylarını listeler.', 'Lists timeline events.')
def('create_timeline_event', 'timeline', 'write', 'Zaman çizelgesine olay ekler.', 'Adds a timeline event.', {
  title: str('Event title', true),
  description: str('What happens'),
  dateText: str('Human or fictional date, e.g. "Three days later"'),
  characters: list('Character names involved'),
  locations: list('Location names involved')
})
def('delete_timeline_event', 'timeline', 'destructive', 'Zaman çizelgesi olayını siler.', 'Deletes a timeline event.', {
  title: str('Event title', true)
})

// ─────────────────────────────── Snapshots ─────────────────────────────
def('list_snapshots', 'snapshot', 'read', 'Anlık görüntüleri listeler.', 'Lists snapshots.')
def('create_snapshot', 'snapshot', 'write', 'Kitabın anlık görüntüsünü alır.', 'Takes a snapshot of the book.', {
  label: str('Snapshot label')
})
def('restore_snapshot', 'snapshot', 'destructive', 'Bir anlık görüntüyü geri yükler.', 'Restores a snapshot.', {
  label: str('Snapshot label or id', true)
})

// ────────────────────────────── Navigation ─────────────────────────────
def('navigate', 'navigation', 'write', 'Uygulamada bir bölüme geçer.', 'Switches to an app section.', {
  section: str('manuscript | storyboard | characters | relationships | locations | ideas | notes | names | chekhov | world | research | timeline | snapshots | export | wheels', true)
})
def('go_to_scene', 'navigation', 'write', 'Bir sahneyi editörde açar.', 'Opens a scene in the editor.', {
  sceneTitle: str('Scene title', true),
  chapterTitle: str('Chapter title, to disambiguate')
})
def('open_search', 'navigation', 'write', 'Arama penceresini açar.', 'Opens the search dialog.', {
  query: str('Search text')
})
def('toggle_focus_mode', 'navigation', 'write', 'Odak modunu açar/kapatır.', 'Toggles focus mode.', {
  enabled: bool('Force on/off; omit to toggle')
})

// ─────────────────────────────── Settings ──────────────────────────────
def('get_settings', 'settings', 'read', 'Uygulama ve yapay zekâ ayarlarını gösterir.', 'Shows app and AI settings.')
def('update_settings', 'settings', 'write', 'Tema, dil, yazar adı, yazarlık modu gibi ayarları değiştirir.', 'Changes theme, language, author name, writing mode and similar settings.', {
  theme: str(`${THEME_IDS.join(' | ')} | system`),
  language: str('tr | en'),
  authorName: str('Author name'),
  writingMode: str('standard | adult_fiction | custom_local'),
  thinkingLevel: str('off | low | medium | high'),
  animationsEnabled: bool('Interface animations'),
  editorPreferences: { type: 'object', desc: 'Partial editor preferences object (fontSize, lineHeight…)' }
})

export const APP_TOOL_REGISTRY: Record<string, AppActionDefinition> = Object.fromEntries(defs.map((d) => [d.name, d]))
export const APP_TOOLS: AppActionDefinition[] = defs

/** Subset offered to small local models: the highest-value, lowest-ambiguity tools. */
const COMPACT_TOOLS = new Set([
  'get_outline', 'read_scene', 'search_text', 'list_characters', 'get_character',
  'create_chapter', 'create_scene', 'update_scene', 'write_scene', 'replace_in_scene',
  'create_character', 'update_character', 'create_relationship', 'create_location',
  'create_note', 'create_idea', 'go_to_scene', 'navigate', 'delete_character', 'delete_scene'
])

export function isToolDestructive(toolName: string): boolean {
  return APP_TOOL_REGISTRY[toolName]?.risk === 'destructive'
}
export function getToolRisk(toolName: string): AppActionRisk {
  return APP_TOOL_REGISTRY[toolName]?.risk ?? 'write'
}
export function getToolCategory(toolName: string): string | undefined {
  return APP_TOOL_REGISTRY[toolName]?.category
}

function signature(d: AppActionDefinition, lang: 'tr' | 'en', withDescription: boolean): string {
  const params = Object.entries(d.parameters)
    .map(([k, p]) => `${k}${p.required ? '*' : '?'}`)
    .join(', ')
  const desc = lang === 'tr' ? d.descriptionTr : d.descriptionEn
  const tag = d.risk === 'read' ? ' [read]' : d.risk === 'destructive' ? ' [destructive]' : ''
  return withDescription ? `- ${d.name}(${params})${tag} — ${desc}` : `- ${d.name}(${params})${tag}`
}

function toolCatalog(tier: CapabilityTier, lang: 'tr' | 'en'): string {
  const pool = tier === 'compact' ? defs.filter((d) => COMPACT_TOOLS.has(d.name)) : defs
  const order: AppActionCategory[] = [
    'story', 'editor', 'character', 'relationship', 'location', 'world', 'notes', 'timeline',
    'snapshot', 'book', 'library', 'navigation', 'settings', 'ai'
  ]
  const lines: string[] = []
  for (const cat of order) {
    const group = pool.filter((d) => d.category === cat)
    if (!group.length) continue
    lines.push(`# ${cat}`)
    for (const d of group) lines.push(signature(d, lang, tier !== 'compact'))
  }
  if (tier === 'full') {
    lines.push('', lang === 'tr' ? 'Parametre ayrıntıları:' : 'Parameter details:')
    for (const d of pool) {
      const detail = Object.entries(d.parameters)
        .filter(([, p]) => p.desc)
        .map(([k, p]) => `${k}: ${p.type}${p.required ? ' (required)' : ''} – ${p.desc}`)
        .join('; ')
      if (detail) lines.push(`  ${d.name} → ${detail}`)
    }
  }
  return lines.join('\n')
}

/**
 * Builds the application-control section of the system prompt, sized to the model.
 * `state` is an optional compact snapshot of the app (outline, characters…) so the model can
 * address things by their real names instead of guessing.
 */
export function buildAppControlPrompt(
  lang: 'tr' | 'en' = 'tr',
  caps?: Pick<ModelCapabilities, 'tier' | 'maxActionsPerTurn' | 'maxAgentSteps'>,
  state?: string
): string {
  const tier: CapabilityTier = caps?.tier ?? 'standard'
  const maxActions = caps?.maxActionsPerTurn ?? 4
  const maxSteps = caps?.maxAgentSteps ?? 3
  const catalog = toolCatalog(tier, lang)
  const stateBlock = state?.trim()
    ? `\n\n${lang === 'tr' ? '[UYGULAMANIN ŞU ANKİ DURUMU]' : '[CURRENT APP STATE]'}\n${state.trim()}`
    : ''

  if (lang === 'tr') {
    return `
[VRIGO UYGULAMA KONTROLÜ]
Sen yalnızca sohbet etmezsin; Vrigo'nun tamamını yazarın adına yönetebilirsin: kitaplık, bölüm/sahne, metin, karakter, ilişki, mekân, dünya kurgusu, notlar, zaman çizelgesi, anlık görüntüler, gezinme ve ayarlar.

PROTOKOL
Bir işlem gerektiğinde yanıtının SONUNA her eylem için ayrı bir blok ekle:
\`\`\`vrigo_action
{"action":"ARAC_ADI","description":"Yazara gösterilecek kısa cümle","parameters":{ ... }}
\`\`\`
- Tek yanıtta en fazla ${maxActions} eylem verebilirsin; sırayla çalıştırılır.
- [read] araçlar anında çalışır ve sonuç bir sonraki mesajda "[ARAÇ SONUCU]" olarak sana döner. Bir şeyin içeriğinden emin değilsen UYDURMA: önce oku/listele, sonuç gelince devam et. Okuma ve işlem turlarını ${maxSteps} adıma kadar zincirleyebilirsin.
- Diğer araçlar yazara onaya sunulur (ya da otonom modda doğrudan uygulanır). [destructive] araçlar her zaman onay ister.
- Kitap öğelerine başlık/isimle atıf yap (büyük-küçük harf önemsiz, kısmi eşleşme olur). Aşağıdaki durum özetindeki gerçek adları kullan.
- Eylemi uygulandı gibi anlatma: ne yapacağını kısaca söyle, sonucu uygulama gösterecek. Olmayan araç uydurma.
- Sohbet/analiz/fikir sorularında blok ekleme; yalnızca işlem istendiğinde ekle.
- Yukarıda bir [VARLIK KARTI TALİMATI] varsa karakter/mekân kartı için \`\`\`entity bloğunu kullan; aynı kart için ayrıca create_character/create_location EKLEME.
- Metin düzenleme talimatı (\`\`\`action replace_text/append_text) varsa metin değişikliği için onu kullan; write_scene yalnızca sahneyi başka bir sahnede veya yeni yazarken kullan.

ARAÇLAR (* zorunlu, ? isteğe bağlı)
${catalog}${stateBlock}
`
  }

  return `
[VRIGO APPLICATION CONTROL]
You are not just a chat partner: you can operate all of Vrigo on the writer's behalf — library, chapters/scenes, prose, characters, relationships, locations, world-building, notes, timeline, snapshots, navigation and settings.

PROTOCOL
When an operation is needed, append one block per action at the END of your reply:
\`\`\`vrigo_action
{"action":"TOOL_NAME","description":"Short sentence shown to the writer","parameters":{ ... }}
\`\`\`
- At most ${maxActions} action(s) per reply; they run in order.
- [read] tools run instantly and their output returns in the next message as "[TOOL RESULT]". If you are unsure about content, DO NOT guess: read/list first, then continue once results arrive. You may chain read and act rounds for up to ${maxSteps} step(s).
- Other tools are presented to the writer for approval (or applied directly in autonomous mode). [destructive] tools always need approval.
- Refer to book items by title/name (case-insensitive, partial match works). Use the real names from the state summary below.
- Never narrate an action as already done: say briefly what you are doing; the app reports the outcome. Never invent tools.
- For pure discussion, analysis or brainstorming, add no block — only when an operation is requested.
- If an [ENTITY PROPOSAL DIRECTIVE] appears above, use the \`\`\`entity block for character/location cards; do NOT also emit create_character/create_location for the same card.
- If an [ACTION DIRECTIVE] (\`\`\`action replace_text/append_text) appears above, use it for edits to the visible text; use write_scene only for other or new scenes.

TOOLS (* required, ? optional)
${catalog}${stateBlock}
`
}

// ─────────────────────────────── Parsing ───────────────────────────────

export interface ParsedAppAction {
  actionName: string
  category: AppActionCategory
  risk: AppActionRisk
  parameters: Record<string, any>
  description: string
  destructive: boolean
}

function sanitize(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:vrigo_action|action|json)?/i, '')
    .replace(/```$/i, '')
    .replace(/,\s*([}\]])/g, '$1')
    .trim()
}

function toParsed(obj: any): ParsedAppAction | null {
  if (!obj || typeof obj !== 'object') return null
  const actionName: string | undefined = obj.action || obj.tool || obj.actionName || obj.name
  if (!actionName || typeof actionName !== 'string') return null
  const d = APP_TOOL_REGISTRY[actionName]
  if (!d) return null
  let parameters: Record<string, any> =
    obj.parameters && typeof obj.parameters === 'object' ? obj.parameters : obj.args && typeof obj.args === 'object' ? obj.args : {}
  if (!obj.parameters && !obj.args) {
    const { action, tool, actionName: _a, name: _n, description: _d, category: _c, destructive: _x, ...rest } = obj
    parameters = rest
  }
  return {
    actionName,
    category: d.category,
    risk: d.risk,
    parameters,
    description: String(obj.description || (d.descriptionTr)),
    destructive: d.risk === 'destructive' || Boolean(obj.destructive)
  }
}

/** Extracts every registered app action from a model reply (fenced blocks, arrays, `actions: []`). */
export function parseAppActionBlocks(text: string, limit = 10): ParsedAppAction[] {
  if (!text) return []
  const out: ParsedAppAction[] = []
  const seen = new Set<string>()
  const push = (p: ParsedAppAction | null) => {
    if (!p) return
    const key = `${p.actionName}:${JSON.stringify(p.parameters)}`
    if (seen.has(key)) return
    seen.add(key)
    out.push(p)
  }

  const fence = /```(?:vrigo_action|action|json)?\s*([\s\S]*?)```/gi
  let m: RegExpExecArray | null
  while ((m = fence.exec(text)) !== null) {
    try {
      const parsed = JSON.parse(sanitize(m[1]))
      if (Array.isArray(parsed)) parsed.forEach((o) => push(toParsed(o)))
      else if (Array.isArray(parsed?.actions)) parsed.actions.forEach((o: any) => push(toParsed(o)))
      else push(toParsed(parsed))
    } catch {
      // not an action block (or malformed) – ignore
    }
  }
  return out.slice(0, limit)
}

/** Back-compat single-action parser. */
export function parseAppActionBlock(text: string): ParsedAppAction | null {
  return parseAppActionBlocks(text, 1)[0] ?? null
}
