/**
 * How the writer has arranged the app: which panels sit on which side, how wide they are,
 * the interface style and font, and how the library is shown. Persisted per device.
 */

import { create } from 'zustand'

export type PanelId = 'book' | 'chapters' | 'menu' | 'characters' | 'notes' | 'goal' | 'timer' | 'stats' | 'synopsis'
export type Side = 'left' | 'right'
export type UiStyle = 'clean' | 'minimal' | 'technical' | 'playful'
export type LibraryLayout = 'grid' | 'compact' | 'list'
/** The writing surface: a sheet on a desk, or text straight on the window. */
export type PageStyle = 'paper' | 'plain'

/** The floating toolbar: how it lies, whether it is folded away, and where it sits (0..1 of the free space). */
export interface FloatState {
  vertical: boolean
  collapsed: boolean
  fade: boolean
  x: number
  y: number
}

export const FLOAT_DEFAULT: FloatState = { vertical: false, collapsed: false, fade: true, x: 0.5, y: 1 }

export const PANEL_IDS: PanelId[] = ['chapters', 'menu', 'book', 'characters', 'notes', 'goal', 'timer', 'stats', 'synopsis']
export const UI_STYLES: UiStyle[] = ['clean', 'minimal', 'technical', 'playful']

/** Below this a dock shows icons only; below CLOSE_AT it is closed altogether. */
export const RAIL_AT = 150
export const CLOSE_AT = 36
export const RAIL_WIDTH = 56
export const MAX_DOCK = 560
/** Below this the editor toolbar is hidden. */
export const TOOLBAR_CLOSE_AT = 20
export const TOOLBAR_MAX = 76

export interface DockState {
  /** 0 = closed, RAIL_WIDTH = icons only. */
  width: number
  /** Width to come back to after being closed. */
  openWidth: number
  panels: PanelId[]
}

interface Persisted {
  left: DockState
  right: DockState
  toolbarHeight: number
  statusBar: boolean
  style: UiStyle
  uiFont: string
  libraryLayout: LibraryLayout
  float: FloatState
  pageStyle: PageStyle
  /** Indented paragraphs with no gap between them, as in a printed novel. */
  novelParagraphs: boolean
}

const dock = (width: number, panels: PanelId[]): DockState => ({ width, openWidth: width, panels })

const PRESETS: Record<UiStyle, Pick<Persisted, 'left' | 'right' | 'toolbarHeight' | 'statusBar'>> = {
  clean: { left: dock(248, ['chapters', 'menu']), right: dock(280, []), toolbarHeight: 48, statusBar: true },
  minimal: { left: dock(216, ['chapters', 'menu']), right: dock(280, []), toolbarHeight: 38, statusBar: false },
  technical: { left: dock(248, ['chapters', 'menu']), right: dock(280, ['stats', 'synopsis', 'notes']), toolbarHeight: 44, statusBar: true },
  playful: { left: dock(264, ['book', 'chapters', 'menu']), right: dock(264, ['goal', 'timer']), toolbarHeight: 54, statusBar: true }
}

const DEFAULTS: Persisted = { ...PRESETS.clean, style: 'clean', uiFont: '', libraryLayout: 'grid', float: FLOAT_DEFAULT, pageStyle: 'paper', novelParagraphs: true }

const KEY = 'vrigo_layout_v1'

function cleanDock(raw: any, fallback: DockState, taken: Set<PanelId>): DockState {
  const panels: PanelId[] = []
  for (const id of Array.isArray(raw?.panels) ? raw.panels : fallback.panels) {
    if (PANEL_IDS.includes(id) && !taken.has(id)) {
      taken.add(id)
      panels.push(id)
    }
  }
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(MAX_DOCK, Math.max(0, v)) : d)
  return { width: num(raw?.width, fallback.width), openWidth: Math.max(RAIL_AT, num(raw?.openWidth, fallback.openWidth)), panels }
}

function load(): Persisted {
  let raw: any = null
  try {
    raw = JSON.parse(localStorage.getItem(KEY) || 'null')
  } catch {
    raw = null
  }
  const taken = new Set<PanelId>()
  const tb = raw?.toolbarHeight
  return {
    left: cleanDock(raw?.left, DEFAULTS.left, taken),
    right: cleanDock(raw?.right, DEFAULTS.right, taken),
    toolbarHeight: typeof tb === 'number' && tb >= 0 && tb <= TOOLBAR_MAX ? tb : DEFAULTS.toolbarHeight,
    statusBar: typeof raw?.statusBar === 'boolean' ? raw.statusBar : DEFAULTS.statusBar,
    style: UI_STYLES.includes(raw?.style) ? raw.style : DEFAULTS.style,
    uiFont: typeof raw?.uiFont === 'string' ? raw.uiFont : '',
    libraryLayout: ['grid', 'compact', 'list'].includes(raw?.libraryLayout) ? raw.libraryLayout : 'grid',
    float: cleanFloat(raw?.float),
    pageStyle: raw?.pageStyle === 'plain' ? 'plain' : 'paper',
    novelParagraphs: typeof raw?.novelParagraphs === 'boolean' ? raw.novelParagraphs : true
  }
}

function cleanFloat(raw: any): FloatState {
  const unit = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d)
  const flag = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d)
  return {
    vertical: flag(raw?.vertical, FLOAT_DEFAULT.vertical),
    collapsed: flag(raw?.collapsed, FLOAT_DEFAULT.collapsed),
    fade: flag(raw?.fade, FLOAT_DEFAULT.fade),
    x: unit(raw?.x, FLOAT_DEFAULT.x),
    y: unit(raw?.y, FLOAT_DEFAULT.y)
  }
}

/** Puts the style and the interface font on <html>, where the stylesheet reads them. */
function applyToDocument(state: Pick<Persisted, 'style' | 'uiFont'>): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.dataset.ui = state.style
  if (state.uiFont) {
    const stack = `${JSON.stringify(state.uiFont)}, 'Plus Jakarta Sans Variable', 'Segoe UI', system-ui, sans-serif`
    root.style.setProperty('--font-sans', stack)
    root.style.setProperty('--font-ui', stack)
  } else {
    root.style.removeProperty('--font-sans')
    root.style.removeProperty('--font-ui')
  }
}

interface LayoutState extends Persisted {
  /** True while the writer is rearranging panels. Not persisted. */
  editing: boolean
  setEditing: (on: boolean) => void
  resizeDock: (side: Side, width: number) => void
  /** Ends a drag: the widths it passed through on the way down are not remembered. */
  settleDock: (side: Side, before: DockState, closed: boolean) => void
  /** Opens a side at a usable width, even if it was closed while showing icons only. */
  openDock: (side: Side) => void
  toggleDock: (side: Side) => void
  movePanel: (id: PanelId, side: Side, index?: number) => void
  removePanel: (id: PanelId) => void
  setToolbarHeight: (h: number) => void
  setStatusBar: (on: boolean) => void
  setStyle: (style: UiStyle) => void
  setUiFont: (font: string) => void
  setLibraryLayout: (layout: LibraryLayout) => void
  setFloat: (patch: Partial<FloatState>) => void
  setPageStyle: (style: PageStyle) => void
  setNovelParagraphs: (on: boolean) => void
  reset: () => void
}

export const useLayoutStore = create<LayoutState>((set, get) => {
  const commit = (patch: Partial<Persisted>) => {
    set(patch)
    const s = get()
    const out: Persisted = { left: s.left, right: s.right, toolbarHeight: s.toolbarHeight, statusBar: s.statusBar, style: s.style, uiFont: s.uiFont, libraryLayout: s.libraryLayout, float: s.float, pageStyle: s.pageStyle, novelParagraphs: s.novelParagraphs }
    try {
      localStorage.setItem(KEY, JSON.stringify(out))
    } catch {
      /* storage unavailable: the layout just resets next time */
    }
  }
  const initial = load()
  applyToDocument(initial)

  return {
    ...initial,
    editing: false,
    setEditing: (on) => set({ editing: on }),
    resizeDock: (side, raw) => {
      const current = get()[side]
      const width = raw < CLOSE_AT ? 0 : raw < RAIL_AT ? RAIL_WIDTH : Math.min(MAX_DOCK, Math.round(raw))
      commit({ [side]: { ...current, width, openWidth: width >= RAIL_AT ? width : current.openWidth } } as Partial<Persisted>)
    },
    settleDock: (side, before, closed) => {
      const current = get()[side]
      if (!closed && current.width >= RAIL_AT) return
      // The left side keeps its closed state elsewhere, so its width stays ready for reopening.
      const width = closed ? (side === 'left' ? before.width : 0) : current.width
      commit({ [side]: { ...current, width, openWidth: before.openWidth } } as Partial<Persisted>)
    },
    openDock: (side) => {
      const current = get()[side]
      if (current.width >= RAIL_AT) return
      commit({ [side]: { ...current, width: current.openWidth } } as Partial<Persisted>)
    },
    toggleDock: (side) => {
      const current = get()[side]
      commit({ [side]: { ...current, width: current.width === 0 ? current.openWidth : 0 } } as Partial<Persisted>)
    },
    movePanel: (id, side, index) => {
      const other: Side = side === 'left' ? 'right' : 'left'
      const from = get()
      const target = from[side].panels.filter((p) => p !== id)
      target.splice(index === undefined ? target.length : Math.max(0, Math.min(index, target.length)), 0, id)
      const dest = from[side]
      commit({
        [side]: { ...dest, panels: target, width: dest.width < RAIL_AT ? dest.openWidth : dest.width },
        [other]: { ...from[other], panels: from[other].panels.filter((p) => p !== id) }
      } as Partial<Persisted>)
    },
    removePanel: (id) => {
      const s = get()
      commit({
        left: { ...s.left, panels: s.left.panels.filter((p) => p !== id) },
        right: { ...s.right, panels: s.right.panels.filter((p) => p !== id) }
      })
    },
    setToolbarHeight: (h) => commit({ toolbarHeight: h < TOOLBAR_CLOSE_AT ? 0 : Math.min(TOOLBAR_MAX, Math.max(28, Math.round(h))) }),
    setStatusBar: (on) => commit({ statusBar: on }),
    setStyle: (style) => {
      commit({ ...PRESETS[style], style })
      applyToDocument(get())
    },
    setUiFont: (font) => {
      commit({ uiFont: font })
      applyToDocument(get())
    },
    setLibraryLayout: (layout) => commit({ libraryLayout: layout }),
    setFloat: (patch) => commit({ float: cleanFloat({ ...get().float, ...patch }) }),
    setPageStyle: (pageStyle) => commit({ pageStyle }),
    setNovelParagraphs: (novelParagraphs) => commit({ novelParagraphs }),
    reset: () => {
      commit({ ...DEFAULTS })
      applyToDocument(get())
    }
  }
})
