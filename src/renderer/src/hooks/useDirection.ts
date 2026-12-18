import { useRef } from 'react'
import { NAV_GROUPS } from '../components/shell/navGroups'
import type { NavigationSection } from '../store/projectStore'

export type Dir = 'right' | 'left' | 'down' | 'up' | undefined

const FLAT: NavigationSection[] = ['manuscript', 'storyboard', 'export']

function groupIndex(s: NavigationSection): number {
  const i = NAV_GROUPS.findIndex((g) => g.tabs.some((t) => t.id === s))
  return i
}

/** Which way a switch between two screens travels: sideways inside a group or the top views, vertically between sidebar groups. */
export function sectionDirection(prev: NavigationSection, next: NavigationSection): Dir {
  if (prev === next) return undefined
  const pg = groupIndex(prev)
  const ng = groupIndex(next)
  if (pg !== -1 && pg === ng) {
    const tabs = NAV_GROUPS[pg].tabs.map((t) => t.id)
    return tabs.indexOf(next) > tabs.indexOf(prev) ? 'right' : 'left'
  }
  if (FLAT.includes(prev) && FLAT.includes(next)) return FLAT.indexOf(next) > FLAT.indexOf(prev) ? 'right' : 'left'
  // Anything else moves along the sidebar: the manuscript sits above the groups, export below.
  const rank = (s: NavigationSection) => (FLAT.includes(s) ? (s === 'export' ? 100 : -1) : groupIndex(s))
  return rank(next) > rank(prev) ? 'down' : 'up'
}

/** Direction of an index change (tabs inside a screen). The first render has none. */
export function useIndexDirection(index: number): Dir {
  const prev = useRef(index)
  const dir = useRef<Dir>(undefined)
  if (prev.current !== index) {
    dir.current = index > prev.current ? 'right' : 'left'
    prev.current = index
  }
  return dir.current
}

export function useSectionDirection(section: NavigationSection): Dir {
  const prev = useRef(section)
  const dir = useRef<Dir>(undefined)
  if (prev.current !== section) {
    dir.current = sectionDirection(prev.current, section)
    prev.current = section
  }
  return dir.current
}
