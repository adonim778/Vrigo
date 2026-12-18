import { describe, it, expect } from 'vitest'
import { SearchIndexService } from '../src/shared/search/SearchService'
import { normalizeSearchText, createContextExcerpt } from '../src/shared/search/searchNormalizer'

const book = (over: Record<string, unknown> = {}) =>
  ({
    metadata: { id: 'p1', title: 'Aranan Roman' },
    path: 'x',
    chapters: [{ id: 'c1', title: 'Bir', order: 0 }],
    scenes: {
      c1: [{
        id: 's1', chapterId: 'c1', title: 'Yüzleşme', order: 0, synopsis: 'Alacakaranlıkta gergin bir buluşma.',
        body: 'Katedralin gölgesinde Marcus yasak parolayı fısıldadı.', characterIds: [], locationIds: []
      }]
    },
    characters: [{ id: 'k1', name: 'Şeref Işık', aliases: ['Bekçi'], description: '', tags: [] }],
    characterRelationships: [],
    locations: [],
    ideas: [],
    notes: [],
    worldEntities: [],
    timelineEvents: [{
      id: 'e1', title: 'Büyük yangın', description: '', dateText: '12 Eylül 1987', order: 0, precision: 'exact',
      characterIds: [], locationIds: [], sceneIds: [], tags: ['felaket']
    }],
    ...over
  }) as any

describe('global search', () => {
  it('Requirement 1: Unicode and Turkish normalization handles dotted/dotless I and case folding', () => {
    expect(normalizeSearchText('Ali')).toBe('ali')
    expect(normalizeSearchText('ALİ')).toBe('ali')
    expect(normalizeSearchText('IŞIK')).toBe('ısık')
    expect(normalizeSearchText('ışık')).toBe('ısık')
    expect(normalizeSearchText('İstanbul')).toBe('istanbul')
    expect(normalizeSearchText('İSTANBUL')).toBe('istanbul')
    expect(normalizeSearchText('Şeref')).toBe('seref')
    expect(normalizeSearchText('Özgür')).toBe('ozgur')
    expect(normalizeSearchText('Çalışkan')).toBe('calıskan')
  })

  it('Requirement 2: Contextual excerpt generation extracts clean snippet with highlighted match', () => {
    const prose = '<p>The rain had already stopped when <strong>Ali</strong> entered the dimly lit room and sighed.</p>'
    const excerpt = createContextExcerpt(prose, 'Ali', 20)

    expect(excerpt).not.toBeNull()
    expect(excerpt?.match).toBe('Ali')
    expect(excerpt?.prefix).toContain('stopped when')
    expect(excerpt?.suffix).toContain('entered')
  })

  it('finds scenes by title and prose, characters and timeline events', () => {
    const index = new SearchIndexService()
    index.buildIndex(book())
    expect(index.search('Yüzleşme')[0].targetRef.sceneId).toBe('s1')
    expect(index.search('yasak parolayı')[0].category).toBe('manuscript')
    expect(index.search('şeref').length).toBeGreaterThan(0)
    for (const query of ['Büyük yangın', '1987', 'felaket']) expect(index.search(query).length, query).toBeGreaterThan(0)
  })

  it('never returns another book’s items after switching books', () => {
    const index = new SearchIndexService()
    index.buildIndex(book())
    index.buildIndex(book({ metadata: { id: 'p2', title: 'Başka' }, scenes: { c1: [] }, characters: [], timelineEvents: [] }))
    expect(index.search('Büyük yangın')).toEqual([])
    expect(index.search('parolayı')).toEqual([])
  })
})
