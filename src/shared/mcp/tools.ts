/**
 * Tool catalogue exposed to external AI clients over MCP (Claude, Claude Code, Codex, Cursor…).
 *
 * Most tools are the in-app assistant's tools (shared/ai/AIAppControl.ts) re-described as JSON Schema,
 * so both paths run the same code. A few are MCP-only (series, cover image, one-shot book creation).
 *
 * Unlike the in-app assistant, an external client cannot see which book is on screen, so every
 * book-scoped tool takes an explicit `book` argument.
 */

import { APP_TOOL_REGISTRY, type AppActionParam, type AppActionRisk } from '../ai/AIAppControl'
import { THEME_IDS } from '../themes'
import { LANGUAGE_CODES } from '../i18n/languages'

type JsonSchema = Record<string, any>

export interface McpToolDef {
  name: string
  description: string
  risk: AppActionRisk
  inputSchema: {
    type: 'object'
    properties: Record<string, JsonSchema>
    required: string[]
  }
}

const BOOK: JsonSchema = {
  type: 'string',
  description: 'Which book to work on: its exact title or its id from list_books.'
}

function paramSchema(p: AppActionParam): JsonSchema {
  if (p.type === 'string[]') return { type: 'array', items: { type: 'string' }, description: p.desc }
  return { type: p.type, description: p.desc }
}

interface FromRegistryOptions {
  description?: string
  /** Parameters that are optional in the app but mandatory here (no "currently open item" to fall back on). */
  require?: string[]
  describe?: Record<string, string>
}

function fromRegistry(name: string, opts: FromRegistryOptions = {}): McpToolDef {
  const def = APP_TOOL_REGISTRY[name]
  if (!def) throw new Error(`Unknown app tool: ${name}`)
  const properties: Record<string, JsonSchema> = { book: BOOK }
  const required = ['book']
  for (const [key, p] of Object.entries(def.parameters)) {
    properties[key] = paramSchema(p)
    if (opts.describe?.[key]) properties[key].description = opts.describe[key]
    if (p.required || opts.require?.includes(key)) required.push(key)
  }
  // Some in-app tools find the scene from what is on screen and have no chapter parameter at all.
  for (const key of opts.require ?? []) {
    if (properties[key]) continue
    properties[key] = { type: 'string', description: opts.describe?.[key] ?? key }
    required.push(key)
  }
  return {
    name,
    description: opts.description || def.descriptionEn,
    risk: def.risk,
    inputSchema: { type: 'object', properties, required }
  }
}

function custom(
  name: string,
  risk: AppActionRisk,
  description: string,
  properties: Record<string, JsonSchema>,
  required: string[]
): McpToolDef {
  return { name, description, risk, inputSchema: { type: 'object', properties, required } }
}

const COVER_PROPERTIES: Record<string, JsonSchema> = {
  color: {
    type: 'string',
    description:
      'Hex colour (#4e1e44) or a palette name: espresso, cognac, mahogany, burgundy, crimson, oxblood, midnight, navy, sapphire, slate, petrol, forest, emerald, olive, sage, plum, amethyst, rust, terracotta, copper, amber, ochre, dustyrose, noir, charcoal, graphite, onyx.'
  },
  style: {
    type: 'string',
    description:
      'Layout: classic-gold, art-deco, gilded-ornament, dark-academia, art-nouveau, heritage, fine-leather, vintage, antique, modern, editorial, ornamental, gilded, debossed, clothbound, library-edition, embossed-leather, minimal-leather, manuscript, collectors-edition, journal.'
  },
  textColor: { type: 'string', description: 'Hex colour of the title and author text.' },
  hideCoverText: { type: 'boolean', description: 'Hide the title/author overlay (for artwork that stands on its own).' },
  svg: {
    type: 'string',
    description:
      'THE way to generate a cover: draw the artwork yourself as a self-contained SVG, portrait 2:3 (viewBox="0 0 600 900"), full bleed. Keep it SIMPLE unless the writer asks for more: a flat background colour, two or three colours in total, one plain motif from the story made of a handful of shapes, lots of empty space. No scenery, no fine detail, no frames or ornaments. Use shapes, paths, linearGradient/radialGradient and presentation attributes (fill, stroke, opacity). <text>, <filter>, <mask>, <pattern>, CSS classes and external references are stripped: the app prints the title and author on top, so do not draw lettering and keep the lower third calm.'
  },
  image: {
    type: 'string',
    description: 'Only when the writer gives you an existing picture to use: an absolute path to a local png/jpg/webp file, an https:// URL, or a data:image/...;base64 URL. To generate a new cover, use svg instead.'
  }
}

const PAGING: Record<string, JsonSchema> = {
  offset: { type: 'number', description: 'Character position to continue from, as given by a previous call. Default 0.' },
  maxChars: { type: 'number', description: 'Maximum characters to return (default 40000, max 120000).' }
}

function withPaging(def: McpToolDef): McpToolDef {
  return { ...def, inputSchema: { ...def.inputSchema, properties: { ...def.inputSchema.properties, ...PAGING } } }
}

const str = (description: string): JsonSchema => ({ type: 'string', description })
const strings = (description: string): JsonSchema => ({ type: 'array', items: { type: 'string' }, description })

const inChapter = { chapterTitle: 'Exact title of the chapter that contains the scene.' }
const sceneRef = { require: ['sceneTitle', 'chapterTitle'], describe: { sceneTitle: 'Exact scene title.', ...inChapter } }

export const MCP_TOOLS: McpToolDef[] = [
  // ── Library ──
  custom('list_books', 'read', "Lists every book in the writer's library, across all bookshelves: id, title, author, series, bookshelf and word count.", {}, []),
  custom('read_book', 'read', 'Reads the full text of a book, all chapters and scenes in order, without opening it on screen. Long books come in pages.', { book: BOOK, ...PAGING }, ['book']),
  custom('read_story_bible', 'read', 'Reads everything around the story of a book: characters, relationships, locations, world-building, notes, ideas and timeline.', { book: BOOK, ...PAGING }, ['book']),
  custom('search_library', 'read', 'Searches the text of all books in the library at once (password-protected books are skipped).', { query: str('Word or phrase.') }, ['query']),
  custom(
    'create_book',
    'write',
    'Creates a new book in one call: title, cover, optional series, and the whole chapter/scene skeleton, optionally with prose already written. Opens it in the app so the writer can watch.',
    {
      title: { type: 'string', description: 'Book title.' },
      author: { type: 'string', description: "Author name. Defaults to the writer's name from Vrigo's settings." },
      description: { type: 'string', description: 'Premise / back-cover summary.' },
      series: { type: 'string', description: 'Name of the series to put the book in. Created if it does not exist.' },
      cover: { type: 'object', description: 'Cover design.', properties: COVER_PROPERTIES },
      chapters: {
        type: 'array',
        description: 'Chapters in order (max 40). Omit for a single empty chapter.',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            scenes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  synopsis: { type: 'string' },
                  text: { type: 'string', description: 'Prose of the scene. Separate paragraphs with a blank line.' }
                },
                required: ['title']
              }
            }
          },
          required: ['title']
        }
      }
    },
    ['title']
  ),
  custom('set_cover', 'write', 'Generates or changes the cover of a book. When the writer asks to make, generate, draw or redo a cover, read what the book is about and pass your own drawing in `svg`. Also changes colour and layout.', {
    book: BOOK,
    ...COVER_PROPERTIES,
    removeImage: { type: 'boolean', description: 'Remove the current artwork and go back to the plain cover.' }
  }, ['book']),
  custom('list_series', 'read', 'Lists the series (book groups) in the library and the books inside each.', {}, []),
  custom('create_series', 'write', 'Creates a series (a group of books on the shelf).', {
    name: { type: 'string', description: 'Series name.' }
  }, ['name']),
  custom('add_book_to_series', 'write', 'Puts an existing book into a series, creating the series if needed.', {
    book: BOOK,
    series: { type: 'string', description: 'Series name.' }
  }, ['book', 'series']),
  { ...fromRegistry('archive_book', { description: 'Archives a book, or restores it with archive=false.' }), inputSchema: { type: 'object', properties: { book: BOOK, archive: { type: 'boolean', description: 'true to archive, false to restore' } }, required: ['book'] } },
  { ...fromRegistry('delete_book', { description: 'Removes a book from the library. The writer is asked to confirm in the app.' }), inputSchema: { type: 'object', properties: { book: BOOK }, required: ['book'] } },

  // ── Book & manuscript ──
  fromRegistry('get_book_info', { description: 'Returns the book metadata and statistics.' }),
  fromRegistry('update_book_settings', { description: 'Updates the book title or author.' }),
  fromRegistry('get_outline'),
  withPaging(fromRegistry('read_chapter', { require: ['chapterTitle'], describe: { chapterTitle: 'Exact chapter title.' } })),
  withPaging(fromRegistry('read_scene', sceneRef)),
  fromRegistry('create_chapter'),
  fromRegistry('rename_chapter'),
  fromRegistry('delete_chapter'),
  fromRegistry('create_scene', { require: ['chapterTitle'] }),
  fromRegistry('update_scene', sceneRef),
  fromRegistry('delete_scene', sceneRef),
  custom('move_scene', 'write', 'Moves a scene to another chapter.', {
    book: BOOK,
    sceneTitle: { type: 'string', description: 'Exact scene title.' },
    chapterTitle: { type: 'string', description: inChapter.chapterTitle },
    toChapterTitle: { type: 'string', description: 'Exact title of the destination chapter.' }
  }, ['book', 'sceneTitle', 'chapterTitle', 'toChapterTitle']),
  fromRegistry('write_scene', {
    ...sceneRef,
    description: 'Writes prose into a scene. mode: append (default), prepend, or replace (a snapshot is taken first). Separate paragraphs with a blank line.'
  }),
  fromRegistry('replace_in_scene', sceneRef),
  fromRegistry('search_text'),
  fromRegistry('get_stats'),

  // ── Story bible ──
  fromRegistry('list_characters'),
  fromRegistry('get_character'),
  fromRegistry('create_character'),
  fromRegistry('update_character'),
  fromRegistry('delete_character'),
  fromRegistry('link_character_to_scene', sceneRef),
  fromRegistry('get_relationships'),
  fromRegistry('create_relationship'),
  fromRegistry('delete_relationship'),
  fromRegistry('list_locations'),
  fromRegistry('create_location'),
  fromRegistry('update_location'),
  fromRegistry('delete_location'),
  fromRegistry('list_world'),
  fromRegistry('create_world_entity'),
  fromRegistry('update_world_entity'),
  fromRegistry('delete_world_entity'),
  fromRegistry('list_notes'),
  fromRegistry('create_note'),
  fromRegistry('create_idea'),
  fromRegistry('delete_note'),
  fromRegistry('delete_idea'),
  fromRegistry('list_timeline'),
  fromRegistry('create_timeline_event'),
  fromRegistry('delete_timeline_event'),

  fromRegistry('list_snapshots'),
  fromRegistry('create_snapshot'),
  fromRegistry('restore_snapshot'),
  custom('delete_snapshot', 'destructive', 'Deletes a snapshot of a book. The writer is asked to confirm in the app.', { book: BOOK, label: str('Exact snapshot label or id.') }, ['book', 'label']),
  custom('list_backups', 'read', 'Lists the backups of a book.', { book: BOOK }, ['book']),
  custom('create_backup', 'write', 'Takes a backup of a book.', { book: BOOK }, ['book']),
  custom('restore_backup', 'destructive', 'Restores a book from one of its backups. The writer is asked to confirm in the app.', { book: BOOK, id: str('Backup id from list_backups.') }, ['book', 'id']),

  // ── Further manuscript & bible editing ──
  custom('reorder_chapters', 'write', 'Puts the chapters of a book in a new order.', { book: BOOK, chapterTitles: strings('All chapter titles of the book, in the new order.') }, ['book', 'chapterTitles']),
  custom('reorder_scenes', 'write', 'Puts the scenes of a chapter in a new order.', { book: BOOK, chapterTitle: str('Exact chapter title.'), sceneTitles: strings('All scene titles of the chapter, in the new order.') }, ['book', 'chapterTitle', 'sceneTitles']),
  custom('update_note', 'write', 'Edits a note.', { book: BOOK, title: str('Exact current title.'), newTitle: str('New title.'), content: str('New content.'), tags: strings('New tags.') }, ['book', 'title']),
  custom('update_idea', 'write', 'Edits an idea.', { book: BOOK, title: str('Exact current title.'), newTitle: str('New title.'), content: str('New content.'), status: str('inbox | considering | accepted | rejected | implemented'), tags: strings('New tags.') }, ['book', 'title']),
  custom('update_timeline_event', 'write', 'Edits a timeline event.', { book: BOOK, title: str('Exact current title.'), newTitle: str('New title.'), description: str('New description.'), dateText: str('New date text.') }, ['book', 'title']),
  custom('export_book', 'write', "Exports a book to a file in the writer's Downloads folder.", { book: BOOK, format: str('epub | docx | pdf | fountain') }, ['book', 'format']),

  // ── Series & bookshelves ──
  custom('rename_series', 'write', 'Renames a series.', { name: str('Exact current name.'), newName: str('New name.') }, ['name', 'newName']),
  custom('delete_series', 'destructive', 'Dissolves a series. Its books stay in the library. The writer is asked to confirm in the app.', { name: str('Exact series name.') }, ['name']),
  custom('remove_book_from_series', 'write', 'Takes a book out of its series.', { book: BOOK }, ['book']),
  custom('list_bookshelves', 'read', "Lists the writer's bookshelves (separate libraries) and which one is on screen.", {}, []),
  custom('switch_bookshelf', 'write', 'Shows another bookshelf in the app.', { name: str('Exact bookshelf name.') }, ['name']),

  // ── App ──
  custom('get_settings', 'read', "Reads all of the writer's Vrigo settings (API keys are never included).", {}, []),
  custom('update_settings', 'write', 'Changes Vrigo settings. Pass only what should change. Changing ai.provider or ai.endpoint asks the writer for approval.', {
    theme: str(`${THEME_IDS.join(' | ')} | system`),
    language: str(LANGUAGE_CODES.join(' | ')),
    authorName: str('Author name / pen name.'),
    animationsEnabled: { type: 'boolean', description: 'Interface animations.' },
    dailyWordGoal: { type: 'number', description: 'Daily writing goal in words.' },
    editor: {
      type: 'object',
      description: 'Editor preferences.',
      properties: {
        fontFamily: { type: 'string' },
        fontSize: { type: 'number' },
        lineHeight: { type: 'number' },
        paragraphSpacing: { type: 'number' },
        textAlign: { type: 'string', enum: ['left', 'justify'] },
        focusDimming: { type: 'boolean' }
      }
    },
    ai: {
      type: 'object',
      description: "Settings of Vrigo's built-in AI assistant.",
      properties: {
        enabled: { type: 'boolean' },
        provider: { type: 'string', enum: ['gemini', 'openai', 'anthropic', 'openrouter', 'ollama', 'custom'] },
        model: { type: 'string' },
        endpoint: { type: 'string' },
        thinkingEnabled: { type: 'boolean' },
        thinkingLevel: { type: 'string', enum: ['off', 'low', 'medium', 'high', 'custom'] },
        thinkingBudget: { type: 'number' },
        characterHighlight: { type: 'boolean' },
        aiWarningsEnabled: { type: 'boolean' },
        warningSound: { type: 'boolean' },
        consistencyWarnings: { type: 'boolean' },
        writingMode: { type: 'string', enum: ['standard', 'adult_fiction', 'custom_local'] },
        maxContextTokens: { type: 'number' },
        permissions: {
          type: 'object',
          properties: { allowDocumentEdit: { type: 'boolean' }, allowAppControl: { type: 'boolean' } }
        }
      }
    },
    maxBackups: { type: 'number', description: 'How many backups are kept per book.' },
    shortcuts: { type: 'object', description: 'Keyboard shortcuts to change, e.g. {"focusMode": "F10"}. See get_settings for the names.' },
    writingMacros: {
      type: 'array',
      description: 'The complete new list of writing macros (replaces the current list).',
      items: {
        type: 'object',
        properties: { id: { type: 'string' }, name: { type: 'string' }, shortcut: { type: 'string' }, template: { type: 'string' }, description: { type: 'string' } },
        required: ['name', 'shortcut', 'template']
      }
    }
  }, []),
  custom('show_in_app', 'write', 'Shows something on the writer\'s screen: a book, a scene in it, or one of its sections.', {
    book: BOOK,
    chapterTitle: str('Open this chapter\'s scene (use together with sceneTitle).'),
    sceneTitle: str('Exact scene title to open in the editor.'),
    section: str('manuscript | storyboard | characters | relationships | cards | timeline | snapshots | export | insights')
  }, ['book']),
  custom('show_library', 'write', 'Closes the open book and shows the library.', {}, []),
  custom('set_focus_mode', 'write', 'Turns distraction-free focus mode on or off.', { enabled: { type: 'boolean', description: 'true = on' } }, ['enabled'])
]

export const MCP_TOOL_MAP: Record<string, McpToolDef> = Object.fromEntries(MCP_TOOLS.map((t) => [t.name, t]))

export const MCP_INSTRUCTIONS = `Vrigo is a desktop writing studio. These tools let you build and edit the writer's books directly; changes appear live in the app.

- You can read all of the writer's books whenever they ask: list_books, then read_book / read_story_bible, or search_library. Reading does not change what is on their screen.
- You can also change the app itself (get_settings / update_settings, series, bookshelves, backups, export).
- Books contain chapters, chapters contain scenes, and prose lives in scenes.
- Every book-scoped tool takes "book" (exact title or id from list_books). Address chapters, scenes and other items by their exact titles; call get_outline when unsure.
- For a new book, prefer one create_book call with cover, series and chapters. For long books, create the skeleton first, then fill scenes one by one with write_scene.
- Covers: when the writer asks you to make / generate / draw a cover ("kapak üret", "kapak yap", "kapak çiz"), ALWAYS draw it yourself as SVG and pass it as "svg" (set_cover, or cover.svg in create_book). Do not use an image generator, and do not just pick a colour. Use "image" only for a picture the writer gives you.
- Deletions, restores, and redirecting the built-in AI to another provider or endpoint wait for the writer to approve a dialog in Vrigo.
- Password-protected books are not accessible.`
