import { ProjectData } from '../../main/types'
import { normalizeSearchText, createContextExcerpt, ExcerptMatch } from './searchNormalizer'

export type NavigationSection =
  | 'manuscript'
  | 'storyboard'
  | 'characters'
  | 'locations'
  | 'ideas'
  | 'notes'
  | 'world'
  | 'research'
  | 'timeline'
  | 'snapshots'
  | 'export'
  | 'wheels'

export type SearchCategory =
  | 'all'
  | 'manuscript'
  | 'characters'
  | 'locations'
  | 'ideas'
  | 'notes'
  | 'world'
  | 'timeline'

export interface SearchTargetRef {
  section: NavigationSection
  chapterId?: string
  sceneId?: string
  entityId?: string
}

export interface SearchItem {
  id: string
  category: SearchCategory
  title: string
  subtitle?: string
  bodyText: string
  normalizedText: string
  targetRef: SearchTargetRef
}

export interface SearchResult {
  id: string
  category: SearchCategory
  title: string
  subtitle?: string
  excerpt: ExcerptMatch | null
  score: number
  targetRef: SearchTargetRef
}

export class SearchIndexService {
  private items: SearchItem[] = []
  private currentProjectId: string | null = null

  /**
   * Builds or rebuilds index from ProjectData in memory.
   * Guarantees strict project isolation.
   */
  public buildIndex(project: ProjectData): void {
    this.currentProjectId = project.metadata.id
    const newItems: SearchItem[] = []

    // 1. Index Manuscript (Chapters & Scenes)
    for (const chapter of project.chapters) {
      // Chapter item
      const chapNorm = normalizeSearchText(chapter.title)
      newItems.push({
        id: chapter.id,
        category: 'manuscript',
        title: chapter.title,
        subtitle: 'Chapter Overview',
        bodyText: chapter.title,
        normalizedText: chapNorm,
        targetRef: { section: 'manuscript', chapterId: chapter.id }
      })

      const scenes = project.scenes[chapter.id] || []
      for (const scene of scenes) {
        const fullProse = (scene.body || '') + ' ' + (scene.synopsis || '')
        const fullSearchable = `${scene.title} ${chapter.title} ${fullProse}`
        newItems.push({
          id: scene.id,
          category: 'manuscript',
          title: scene.title,
          subtitle: chapter.title,
          bodyText: fullProse,
          normalizedText: normalizeSearchText(fullSearchable),
          targetRef: { section: 'manuscript', chapterId: chapter.id, sceneId: scene.id }
        })
      }
    }

    // 2. Index Characters
    for (const char of project.characters || []) {
      const aliasStr = (char.aliases || []).join(' ')
      const tagStr = (char.tags || []).join(' ')
      const fullContent = `${char.name} ${char.role || ''} ${char.occupation || ''} ${aliasStr} ${char.description || ''} ${char.goals || ''} ${char.fears || ''} ${char.characterArc || ''} ${char.background || ''} ${char.appearance || ''} ${char.notes || ''} ${tagStr}`
      newItems.push({
        id: char.id,
        category: 'characters',
        title: char.name,
        subtitle: char.role ? `Character (${char.role})` : 'Character',
        bodyText: char.description || char.goals || char.occupation || 'Character Profile',
        normalizedText: normalizeSearchText(fullContent),
        targetRef: { section: 'characters', entityId: char.id }
      })
    }

    // 3. Index Locations
    for (const loc of project.locations || []) {
      const tagStr = (loc.tags || []).join(' ')
      const fullContent = `${loc.name} ${loc.type || ''} ${loc.atmosphere || ''} ${loc.description || ''} ${loc.importantObjects || ''} ${loc.residents || ''} ${loc.notes || ''} ${tagStr}`
      newItems.push({
        id: loc.id,
        category: 'locations',
        title: loc.name,
        subtitle: loc.type ? `Location (${loc.type})` : 'Location',
        bodyText: loc.atmosphere || loc.description || 'Location Setting',
        normalizedText: normalizeSearchText(fullContent),
        targetRef: { section: 'locations', entityId: loc.id }
      })
    }

    // 4. Index Ideas
    for (const idea of project.ideas || []) {
      const tagStr = (idea.tags || []).join(' ')
      const fullContent = `${idea.title} ${idea.content || ''} ${idea.status} ${tagStr}`
      newItems.push({
        id: idea.id,
        category: 'ideas',
        title: idea.title,
        subtitle: `Idea (${idea.status})`,
        bodyText: idea.content || 'Brainstorming note',
        normalizedText: normalizeSearchText(fullContent),
        targetRef: { section: 'ideas', entityId: idea.id }
      })
    }

    // 5. Index Notes
    for (const note of project.notes || []) {
      const tagStr = (note.tags || []).join(' ')
      const entityAttachment = note.attachedTo ? `Attached to ${note.attachedTo.entityType}` : 'Project Note'
      const fullContent = `${note.title} ${note.content || ''} ${entityAttachment} ${tagStr}`
      newItems.push({
        id: note.id,
        category: 'notes',
        title: note.title || 'Untitled Note',
        subtitle: entityAttachment,
        bodyText: note.content || 'Author Note',
        normalizedText: normalizeSearchText(fullContent),
        targetRef: { section: 'notes', entityId: note.id }
      })
    }

    // 6. Index World Elements
    for (const we of project.worldEntities || []) {
      const tagStr = (we.tags || []).join(' ')
      const fullContent = `${we.name} ${we.category} ${we.description || ''} ${we.content || ''} ${tagStr}`
      newItems.push({
        id: we.id,
        category: 'world',
        title: we.name,
        subtitle: `World (${we.category})`,
        bodyText: we.description || we.content || 'World Lore',
        normalizedText: normalizeSearchText(fullContent),
        targetRef: { section: 'world', entityId: we.id }
      })
    }

    // 7. Index Timeline Events
    for (const ev of project.timelineEvents || []) {
      const tagStr = (ev.tags || []).join(' ')
      const fullContent = `${ev.title} ${ev.description || ''} ${ev.dateText || ''} ${ev.endDateText || ''} ${tagStr}`
      newItems.push({
        id: ev.id,
        category: 'timeline',
        title: ev.title,
        subtitle: ev.dateText ? `Timeline (${ev.dateText})` : 'Timeline Event',
        bodyText: ev.description || ev.dateText || 'Timeline Event',
        normalizedText: normalizeSearchText(fullContent),
        targetRef: { section: 'timeline', entityId: ev.id }
      })
    }

    this.items = newItems
  }

  /**
   * Clears the index on project close.
   */
  public clear(): void {
    this.items = []
    this.currentProjectId = null
  }

  public getProjectId(): string | null {
    return this.currentProjectId
  }

  /**
   * Search across indexed documents with optional category filter.
   */
  public search(query: string, category: SearchCategory = 'all', maxResults: number = 40): SearchResult[] {
    const trimmed = query.trim()
    if (!trimmed || this.items.length === 0) return []

    const normalizedQuery = normalizeSearchText(trimmed)
    const results: SearchResult[] = []

    for (const item of this.items) {
      if (category !== 'all' && item.category !== category) {
        continue
      }

      const titleNorm = normalizeSearchText(item.title)
      const subNorm = item.subtitle ? normalizeSearchText(item.subtitle) : ''
      const isTitleMatch = titleNorm.includes(normalizedQuery)
      const isSubMatch = subNorm.includes(normalizedQuery)
      const isContentMatch = item.normalizedText.includes(normalizedQuery)

      if (isTitleMatch || isSubMatch || isContentMatch) {
        // Scoring: exact title = 100, title prefix = 80, title substring = 50, content = 20
        let score = 0
        if (titleNorm === normalizedQuery) score += 100
        else if (titleNorm.startsWith(normalizedQuery)) score += 80
        else if (isTitleMatch) score += 50

        if (isSubMatch) score += 30
        if (isContentMatch) score += 20

        const excerpt = createContextExcerpt(item.bodyText, trimmed)

        results.push({
          id: item.id,
          category: item.category,
          title: item.title,
          subtitle: item.subtitle,
          excerpt,
          score,
          targetRef: item.targetRef
        })
      }
    }

    // Sort descending by score
    results.sort((a, b) => b.score - a.score)
    return results.slice(0, maxResults)
  }
}

export const searchIndex = new SearchIndexService()
