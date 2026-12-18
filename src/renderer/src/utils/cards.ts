import type { Idea, IdeaStatus, Location, Note, NoteClue, NoteTodoItem, ProjectData, WorldEntity } from '../types'
import { tt } from '../i18n/i18nStore'

/**
 * Cards are one view over data that already has a home on disk:
 * notes (also to-dos and clues), ideas, places and world entries.
 * Nothing is moved; each card writes back to its own record.
 */
export type CardType = 'note' | 'idea' | 'clue' | 'world' | 'place' | 'todo'

export const CARD_TYPES: CardType[] = ['note', 'idea', 'todo', 'clue', 'place', 'world']

export const DEFAULT_CARD_COLORS: Record<CardType, string> = {
  note: '#d6b65c',
  idea: '#6ea4d8',
  todo: '#5fb8a5',
  clue: '#d9788c',
  place: '#a98fd4',
  world: '#8db38f'
}

const COLOR_KEY = 'vrigo_card_colors'

export function readCardColors(): Record<CardType, string> {
  try {
    const raw = JSON.parse(localStorage.getItem(COLOR_KEY) || '{}')
    const out = { ...DEFAULT_CARD_COLORS }
    for (const t of CARD_TYPES) if (typeof raw[t] === 'string' && /^#[0-9a-f]{6}$/i.test(raw[t])) out[t] = raw[t]
    return out
  } catch {
    return { ...DEFAULT_CARD_COLORS }
  }
}

export function saveCardColors(colors: Record<CardType, string>) {
  try {
    localStorage.setItem(COLOR_KEY, JSON.stringify(colors))
  } catch {
    /* storage unavailable: colours just reset next time */
  }
}

export const CARD_LABELS: Record<CardType, { tr: string; en: string }> = {
  note: { get tr() { return tt("auto.6f2f9c17") }, get en() { return tt("auto.6f2f9c17") } },
  idea: { get tr() { return tt("auto.e40b1ee2") }, get en() { return tt("auto.e40b1ee2") } },
  todo: { get tr() { return tt("auto.d8cb91d0") }, get en() { return tt("auto.d8cb91d0") } },
  clue: { get tr() { return tt("auto.d6d08ee6") }, get en() { return tt("auto.d6d08ee6") } },
  place: { get tr() { return tt("auto.e671ca15") }, get en() { return tt("auto.e671ca15") } },
  world: { get tr() { return tt("auto.46f0f7df") }, get en() { return tt("auto.46f0f7df") } }
}

export interface Card {
  uid: string
  id: string
  type: CardType
  title: string
  excerpt: string
  tags: string[]
  updatedAt: string
  createdAt: string
  /** Type specific bits shown on the face of the card. */
  badge?: string
  todos?: NoteTodoItem[]
  collapsed?: boolean
  source: Note | Idea | Location | WorldEntity
}

const clip = (s: string, n: number) => {
  const t = (s || '').replace(/\s+/g, ' ').trim()
  return t.length > n ? `${t.slice(0, n - 1)}…` : t
}

export const IDEA_STATUS_LABEL: Record<IdeaStatus, { tr: string; en: string }> = {
  inbox: { get tr() { return tt("auto.71b31ff1") }, get en() { return tt("auto.71b31ff1") } },
  considering: { get tr() { return tt("auto.6c9e3f0e") }, get en() { return tt("auto.6c9e3f0e") } },
  accepted: { get tr() { return tt("auto.dddb8028") }, get en() { return tt("auto.dddb8028") } },
  rejected: { get tr() { return tt("auto.45078acf") }, get en() { return tt("auto.45078acf") } },
  implemented: { get tr() { return tt("auto.236c2966") }, get en() { return tt("auto.236c2966") } }
}

export const CLUE_STATUS_LABEL = {
  planted: { get tr() { return tt("auto.0461f6d1") }, get en() { return tt("auto.0461f6d1") } },
  foreshadowed: { get tr() { return tt("auto.08e14508") }, get en() { return tt("auto.08e14508") } },
  fired: { get tr() { return tt("auto.efbab7e1") }, get en() { return tt("auto.efbab7e1") } }
} as const

export const CLUE_TYPE_LABEL = {
  object: { get tr() { return tt("auto.b35e3d27") }, get en() { return tt("auto.b35e3d27") } },
  secret: { get tr() { return tt("auto.afdf703f") }, get en() { return tt("auto.afdf703f") } },
  weapon: { get tr() { return tt("auto.0e6184f5") }, get en() { return tt("auto.0e6184f5") } },
  prophecy: { get tr() { return tt("auto.3ff2a78c") }, get en() { return tt("auto.3ff2a78c") } },
  promise: { get tr() { return tt("auto.03b01594") }, get en() { return tt("auto.03b01594") } }
} as const

export function buildCards(project: ProjectData | null, lang: 'tr' | 'en'): Card[] {
  if (!project) return []
  const cards: Card[] = []
  for (const n of project.notes || []) {
    const type: CardType = n.kind === 'todo' ? 'todo' : n.kind === 'clue' ? 'clue' : 'note'
    const done = (n.todos || []).filter((t) => t.done).length
    cards.push({
      uid: `${type}:${n.id}`,
      id: n.id,
      type,
      title: n.title,
      excerpt: type === 'todo' ? '' : clip(n.content, 220),
      tags: n.tags || [],
      createdAt: n.createdAt,
      updatedAt: n.updatedAt,
      todos: n.todos,
      collapsed: n.collapsed,
      badge: type === 'todo' ? `${done}/${(n.todos || []).length}` : type === 'clue' && n.clue ? CLUE_STATUS_LABEL[n.clue.status][lang] : undefined,
      source: n
    })
  }
  for (const i of project.ideas || []) {
    cards.push({ uid: `idea:${i.id}`, id: i.id, type: 'idea', title: i.title, excerpt: clip(i.content, 220), tags: i.tags || [], createdAt: i.createdAt, updatedAt: i.updatedAt, badge: IDEA_STATUS_LABEL[i.status]?.[lang], source: i })
  }
  for (const l of project.locations || []) {
    cards.push({ uid: `place:${l.id}`, id: l.id, type: 'place', title: l.name, excerpt: clip(l.description || l.atmosphere || '', 220), tags: l.tags || [], createdAt: l.createdAt, updatedAt: l.updatedAt, badge: l.type || undefined, source: l })
  }
  for (const w of project.worldEntities || []) {
    cards.push({ uid: `world:${w.id}`, id: w.id, type: 'world', title: w.name, excerpt: clip(w.description || w.content, 220), tags: w.tags || [], createdAt: w.createdAt, updatedAt: w.updatedAt, badge: w.category || undefined, source: w })
  }
  return cards.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
}

export const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`

/* ───────────── Clues that used to live only in localStorage ───────────── */

interface LegacyClue {
  id: string
  name: string
  type: NoteClue['type']
  status: NoteClue['status']
  description: string
  plantedSceneId?: string | null
  resolvedSceneId?: string | null
  notes?: string
  createdAt: string
  updatedAt: string
}

const migratedKey = (projectId: string) => `vrigo_chekhov_migrated_${projectId}`

/** Clues kept in the old list are copied into the project as notes once. The old list stays as a backup. */
export function legacyCluesToNotes(projectId: string): Note[] {
  try {
    if (localStorage.getItem(migratedKey(projectId))) return []
    const raw = localStorage.getItem(`vrigo_chekhov_${projectId}`)
    if (!raw) return []
    const items = JSON.parse(raw) as LegacyClue[]
    if (!Array.isArray(items)) return []
    return items.map((c) => ({
      id: `note_clue_${c.id}`,
      projectId,
      title: c.name || 'Clue',
      content: [c.description, c.notes].filter(Boolean).join('\n\n'),
      kind: 'clue' as const,
      clue: { type: c.type, status: c.status, plantedSceneId: c.plantedSceneId || null, resolvedSceneId: c.resolvedSceneId || null },
      tags: [],
      createdAt: c.createdAt,
      updatedAt: c.updatedAt
    }))
  } catch {
    return []
  }
}

export function markCluesMigrated(projectId: string) {
  try {
    localStorage.setItem(migratedKey(projectId), '1')
  } catch {
    /* ignore */
  }
}
