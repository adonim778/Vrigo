import { describe, it, expect } from 'vitest'
import { sortLibrary, moveBook } from '../src/shared/library/sortLibrary'

const book = (path: string, day: number, order?: number) => ({
  path,
  lastOpenedAt: `2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`,
  order
})
const paths = (books: { path: string }[]) => books.map((b) => b.path)

describe('library order', () => {
  const books = [book('eski', 1, 0), book('yeni', 9, 2), book('orta', 5, 1)]

  it('shows the most recently opened first until the writer arranges books', () => {
    expect(paths(sortLibrary(books, false))).toEqual(['yeni', 'orta', 'eski'])
  })

  it('keeps the writer’s arrangement afterwards, whatever was opened last', () => {
    expect(paths(sortLibrary(books, true))).toEqual(['eski', 'orta', 'yeni'])
  })

  it('puts a book that has never been placed in front', () => {
    expect(paths(sortLibrary([...books, book('taze', 2)], true))).toEqual(['taze', 'eski', 'orta', 'yeni'])
  })

  it('gives a dropped book the place of the one it was dropped on', () => {
    expect(moveBook(['a', 'b', 'c', 'd'], 'a', 'c')).toEqual(['b', 'c', 'a', 'd'])
    expect(moveBook(['a', 'b', 'c', 'd'], 'd', 'b')).toEqual(['a', 'd', 'b', 'c'])
    expect(moveBook(['a', 'b'], 'x', 'b')).toEqual(['a', 'b'])
  })
})
