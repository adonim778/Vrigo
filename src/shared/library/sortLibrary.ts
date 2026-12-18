/**
 * The order books appear in on the library screen. Until the writer drags a book, the most recently
 * opened come first; after that their own arrangement is kept, with books not yet placed in front.
 */
interface Shelved {
  path: string
  lastOpenedAt: string
  order?: number
}

const openedAt = (book: Shelved): number => new Date(book.lastOpenedAt).getTime() || 0

export function sortLibrary<T extends Shelved>(books: T[], arranged: boolean): T[] {
  return [...books].sort((a, b) => {
    if (arranged) {
      const placedA = typeof a.order === 'number'
      const placedB = typeof b.order === 'number'
      if (placedA !== placedB) return placedA ? 1 : -1
      if (placedA && a.order !== b.order) return a.order! - b.order!
    }
    return openedAt(b) - openedAt(a)
  })
}

/** Paths in their new order after `source` is dropped onto `target`: it takes the target's place. */
export function moveBook(paths: string[], source: string, target: string): string[] {
  const from = paths.indexOf(source)
  const to = paths.indexOf(target)
  if (from < 0 || to < 0 || from === to) return paths
  const next = [...paths]
  next.splice(from, 1)
  next.splice(to, 0, source)
  return next
}
