import { describe, expect, it } from 'vitest'
import {
  analyseText,
  dayKey,
  diffParagraphs,
  findConsistencyIssues,
  findMarkers,
  mentionCount,
  splitSentences,
  streaks
} from './insights'

const now = new Date().toISOString()
const scene = (id: string, chapterId: string, order: number, body: string) =>
  ({ id, chapterId, projectId: 'p', title: id, synopsis: '', status: 'draft', order, body, createdAt: now, updatedAt: now }) as any

const project = (body: string, extra: any = {}) =>
  ({
    metadata: { id: 'p', title: 'T' },
    chapters: [{ id: 'c', projectId: 'p', title: 'C', order: 0 }],
    scenes: { c: [scene('s1', 'c', 0, body)] },
    characters: [{ id: 'ch', projectId: 'p', name: 'Selim', aliases: [], eyeColor: 'mavi', age: '30', ...extra }],
    ...{}
  }) as any

describe('text analysis', () => {
  it('counts words, sentences and dialogue share', () => {
    const text = 'Gece çöktü. Rüzgâr esti.\n— Burası olmalı, dedi Selim.\nSessizlik oldu.'
    const s = analyseText(text)
    expect(s.words).toBeGreaterThan(8)
    expect(s.sentences).toBeGreaterThanOrEqual(3)
    expect(s.dialogueRatio).toBeGreaterThan(0)
  })

  it('leaves character names out of the repeated-word list', () => {
    const text = Array(6).fill('Selim yürüdü. Yağmur yağdı.').join(' ')
    const plain = analyseText(text)
    const filtered = analyseText(text, ['Selim'])
    expect(plain.topWords.some((w) => w.word === 'selim')).toBe(true)
    expect(filtered.topWords.some((w) => w.word === 'selim')).toBe(false)
  })

  it('splits sentences on Turkish capitals', () => {
    expect(splitSentences('Gitti. İçeri girdi. Çıktı!').length).toBe(3)
  })
})

describe('mentions', () => {
  it('matches names with Turkish suffixes but not longer names', () => {
    const c = { name: 'Selim', aliases: [] } as any
    expect(mentionCount("Selim'in evi. Selim yürüdü.", c)).toBe(2)
    expect(mentionCount('Müselim geldi.', c)).toBe(0)
  })
})

describe('consistency', () => {
  it('flags a different eye colour and a different age', () => {
    const issues = findConsistencyIssues(project('Gözleri yeşil olan Selim güldü. Selim 45 yaşındaydı.'))
    expect(issues.map((i) => i.kind).sort()).toEqual(['age', 'eye'])
  })

  it('stays quiet when the text agrees with the sheet', () => {
    expect(findConsistencyIssues(project('Mavi gözlü Selim 30 yaşındaydı.'))).toEqual([])
  })
})

describe('draft markers', () => {
  it('finds [[ ]] notes and stops a TODO at the end of its sentence', () => {
    const m = findMarkers(project('Metin. [[kısalt]] Devam. TODO: diyalog güçlendir. Sonraki cümle burada.'))
    expect(m.map((x) => x.kind)).toEqual(['note', 'todo'])
    expect(m[1].text).toBe('diyalog güçlendir')
  })
})

describe('streaks', () => {
  const day = (offset: number) => {
    const d = new Date()
    d.setDate(d.getDate() - offset)
    return dayKey(d)
  }
  it('counts consecutive days ending today or yesterday', () => {
    expect(streaks({ [day(0)]: 10, [day(1)]: 5, [day(2)]: 1, [day(4)]: 9 }).current).toBe(3)
    expect(streaks({ [day(1)]: 10, [day(2)]: 5 }).current).toBe(2)
    expect(streaks({ [day(3)]: 10 }).current).toBe(0)
  })
  it('remembers the best run', () => {
    expect(streaks({ [day(10)]: 1, [day(9)]: 1, [day(8)]: 1, [day(1)]: 1 }).best).toBe(3)
  })
})

describe('paragraph diff', () => {
  it('reports added, removed and unchanged paragraphs', () => {
    const ops = diffParagraphs('Bir\nİki\nÜç', 'Bir\nÜç\nDört')
    expect(ops.map((o) => `${o.type}:${o.text}`)).toEqual(['same:Bir', 'del:İki', 'same:Üç', 'add:Dört'])
  })
})
