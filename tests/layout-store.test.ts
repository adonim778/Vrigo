import { describe, it, expect, beforeEach } from 'vitest'

const memory = new Map<string, string>()
;(globalThis as any).localStorage = {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, v),
  removeItem: (k: string) => void memory.delete(k)
}

import { useLayoutStore, RAIL_WIDTH } from '../src/renderer/src/store/layoutStore'

const s = () => useLayoutStore.getState()

describe('layout store', () => {
  beforeEach(() => s().reset())

  it('starts with chapters and the menu on the left and nothing on the right', () => {
    expect(s().left.panels).toEqual(['chapters', 'menu'])
    expect(s().right.panels).toEqual([])
  })

  it('a dock snaps to closed, to icons, or keeps the dragged width', () => {
    s().resizeDock('left', 10)
    expect(s().left.width).toBe(0)
    s().resizeDock('left', 90)
    expect(s().left.width).toBe(RAIL_WIDTH)
    s().resizeDock('left', 333)
    expect(s().left.width).toBe(333)
  })

  it('reopens at the width it had before it was closed', () => {
    s().resizeDock('left', 310)
    s().toggleDock('left')
    expect(s().left.width).toBe(0)
    s().toggleDock('left')
    expect(s().left.width).toBe(310)
  })

  it('dragging a dock shut keeps the width it had, not the ones passed on the way', () => {
    for (const side of ['left', 'right'] as const) {
      s().resizeDock(side, 310)
      const before = s()[side]
      s().resizeDock(side, 160)
      s().resizeDock(side, 90)
      if (side === 'right') s().resizeDock(side, 5)
      s().settleDock(side, before, true)
      expect(s()[side].openWidth).toBe(310)
      expect(s()[side].width).toBe(side === 'left' ? 310 : 0)
    }
  })

  it('opens wide again after being shut from the icon strip', () => {
    s().resizeDock('left', 345)
    let before = s().left
    s().resizeDock('left', 160)
    s().resizeDock('left', 90)
    s().settleDock('left', before, false)
    before = s().left
    s().settleDock('left', before, true)
    s().openDock('left')
    expect(s().left.width).toBe(345)
  })

  it('a panel lives in exactly one place', () => {
    s().movePanel('menu', 'right')
    expect(s().left.panels).toEqual(['chapters'])
    expect(s().right.panels).toEqual(['menu'])
    s().movePanel('timer', 'right', 0)
    expect(s().right.panels).toEqual(['timer', 'menu'])
    s().movePanel('menu', 'left', 0)
    expect(s().left.panels).toEqual(['menu', 'chapters'])
    s().removePanel('menu')
    expect([...s().left.panels, ...s().right.panels]).not.toContain('menu')
  })

  it('the toolbar can be resized and closed', () => {
    s().setToolbarHeight(5)
    expect(s().toolbarHeight).toBe(0)
    s().setToolbarHeight(500)
    expect(s().toolbarHeight).toBe(76)
  })

  it('a style brings its own arrangement', () => {
    s().setStyle('technical')
    expect(s().right.panels).toContain('stats')
    s().setStyle('minimal')
    expect(s().statusBar).toBe(false)
  })
})

describe('floating toolbar and writing page', () => {
  it('keeps the float settings inside their range and survives a reload', async () => {
    const { useLayoutStore } = await import('../src/renderer/src/store/layoutStore')
    useLayoutStore.getState().setFloat({ vertical: true, collapsed: true, x: 4, y: -1 })
    useLayoutStore.getState().setPageStyle('plain')
    useLayoutStore.getState().setNovelParagraphs(false)
    expect(useLayoutStore.getState().float).toMatchObject({ vertical: true, collapsed: true, x: 1, y: 0, fade: true })
    const saved = JSON.parse(localStorage.getItem('vrigo_layout_v1') ?? '{}')
    expect(saved).toMatchObject({ pageStyle: 'plain', novelParagraphs: false, float: { vertical: true } })
  })
})
