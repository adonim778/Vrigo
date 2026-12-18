import { NavigationSection } from '../../store/projectStore'

export interface NavTab {
  id: NavigationSection
  labelKey: string
  fallback: string
}

export interface NavGroup {
  id: 'characters' | 'cards' | 'timeline' | 'insights' | 'history'
  /** Section opened when the group is chosen from the sidebar. */
  entry: NavigationSection
  labelKey: string
  fallback: string
  /** Views reachable from the group's tab bar. A single-tab group shows no bar. */
  tabs: NavTab[]
  tour?: string
}

/** Seven sidebar entries collapse into four groups; no view was removed. */
export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'characters',
    entry: 'characters',
    labelKey: 'nav.groupCharacters',
    fallback: 'Karakterler',
    tour: 'nav-characters',
    tabs: [
      { id: 'characters', labelKey: 'nav.tabCharacters', fallback: 'Karakterler' },
      { id: 'relationships', labelKey: 'nav.relationships', fallback: 'İlişki Ağı' },
      { id: 'names', labelKey: 'nav.tabNames', fallback: 'İsimler' },
      { id: 'wheels', labelKey: 'nav.tabWheels', fallback: 'Hikâye zarı' }
    ]
  },
  {
    id: 'cards',
    entry: 'cards',
    labelKey: 'nav.groupCards',
    fallback: 'Kartlar',
    tour: 'nav-cards',
    tabs: [{ id: 'cards', labelKey: 'nav.groupCards', fallback: 'Kartlar' }]
  },
  {
    id: 'timeline',
    entry: 'timeline',
    labelKey: 'nav.groupTimeline',
    fallback: 'Zaman çizelgesi',
    tour: 'nav-timeline',
    tabs: [{ id: 'timeline', labelKey: 'nav.groupTimeline', fallback: 'Zaman çizelgesi' }]
  },
  {
    id: 'insights',
    entry: 'insights',
    labelKey: 'nav.groupInsights',
    fallback: 'Yazı merkezi',
    tour: 'nav-insights',
    tabs: [{ id: 'insights', labelKey: 'nav.groupInsights', fallback: 'Yazı merkezi' }]
  },
  {
    id: 'history',
    entry: 'snapshots',
    labelKey: 'nav.history',
    fallback: 'Geçmiş',
    tour: 'nav-history',
    tabs: [{ id: 'snapshots', labelKey: 'nav.history', fallback: 'Geçmiş' }]
  }
]

/** Screens that were folded into Cards still resolve to its sidebar entry. */
export const CARD_SECTIONS: NavigationSection[] = ['cards', 'notes', 'ideas', 'locations', 'world', 'chekhov']

export const groupForSection = (section: NavigationSection): NavGroup | undefined =>
  NAV_GROUPS.find((g) => g.tabs.some((t) => t.id === section)) ?? (CARD_SECTIONS.includes(section) ? NAV_GROUPS.find((g) => g.id === 'cards') : undefined)
