/**
 * One side of the workspace. Holds the panels the writer put there, can be dragged from fully
 * closed to very wide, and in edit mode lets panels be reordered, moved across, added or removed.
 */

import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowDown, ArrowLeftRight, ArrowUp, Check, ChevronLeft, GripVertical, LayoutDashboard, PanelLeftClose, PanelLeftOpen,
  PanelRightClose, PanelRightOpen, Plus, Search, Settings as SettingsIcon, Sparkles, X
} from 'lucide-react'
import { useAiEnabled } from '../../hooks/useAiEnabled'
import { useProjectStore } from '../../store/projectStore'
import { useUiStore } from '../../store/uiStore'
import { useSettingsStore } from '../../store/settingsStore'
import { useLayoutStore, CLOSE_AT, PANEL_IDS, RAIL_AT, type PanelId, type Side } from '../../store/layoutStore'
import { useTranslation } from '../../i18n/i18nStore'
import { MenuPanel, PANELS } from './panels'
import './dock.css'

const DRAG_TYPE = 'application/x-vrigo-panel'

export const Dock: React.FC<{ side: Side; hidden?: boolean }> = ({ side, hidden = false }) => {
  const { t } = useTranslation()
  const dock = useLayoutStore((s) => s[side])
  const otherPanels = useLayoutStore((s) => s[side === 'left' ? 'right' : 'left'].panels)
  const { editing, setEditing, resizeDock, settleDock, openDock, toggleDock, movePanel, removePanel } = useLayoutStore()
  const { isSidebarCollapsed, setSidebarCollapsed, isAiPanelOpen, toggleAiPanel, openSearch } = useUiStore()
  const closeProject = useProjectStore((s) => s.closeProject)
  const openSettings = useSettingsStore((s) => s.openSettings)
  const animationsEnabled = useSettingsStore((s) => s.settings?.animationsEnabled)
  const aiOn = useAiEnabled()
  const [dragging, setDragging] = useState(false)
  const [overId, setOverId] = useState<PanelId | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const draggingRef = useRef(false)

  const isLeft = side === 'left'
  const closedByUser = isLeft ? isSidebarCollapsed : dock.width === 0
  let width = closedByUser ? 0 : dock.width || dock.openWidth
  if (!isLeft && !dock.panels.length) width = 0
  if (editing) width = Math.max(width, 264)
  if (hidden) width = 0
  const railed = !editing && width > 0 && width < RAIL_AT

  // Whatever brings the left menu back (button, Ctrl+Backslash, palette) shows it at a usable width, not as icons.
  const wasCollapsed = useRef(isSidebarCollapsed)
  useEffect(() => {
    if (isLeft && wasCollapsed.current && !isSidebarCollapsed && !draggingRef.current) openDock('left')
    wasCollapsed.current = isSidebarCollapsed
  }, [isLeft, isSidebarCollapsed, openDock])

  const applyWidth = (raw: number) => {
    if (isLeft) {
      if (raw < CLOSE_AT) return setSidebarCollapsed(true)
      if (useUiStore.getState().isSidebarCollapsed) setSidebarCollapsed(false)
    }
    resizeDock(side, raw)
  }
  const reopen = () => {
    openDock(side)
    if (isLeft) setSidebarCollapsed(false)
  }
  const close = () => (isLeft ? setSidebarCollapsed(true) : toggleDock('right'))

  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragging(true)
    draggingRef.current = true
    const rtl = document.documentElement.dir === 'rtl'
    const fromLeftEdge = isLeft !== rtl
    const rect = ref.current!.getBoundingClientRect()
    const anchor = fromLeftEdge ? rect.left : rect.right
    const before = useLayoutStore.getState()[side]
    let moved = false
    const move = (ev: PointerEvent) => {
      moved = true
      applyWidth(fromLeftEdge ? ev.clientX - anchor : anchor - ev.clientX)
    }
    const up = () => {
      draggingRef.current = false
      setDragging(false)
      if (moved) {
        const closed = isLeft ? useUiStore.getState().isSidebarCollapsed : useLayoutStore.getState().right.width === 0
        settleDock(side, before, closed)
      }
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  const dropOn = (index: number | undefined) => (e: React.DragEvent) => {
    const id = e.dataTransfer.getData(DRAG_TYPE) as PanelId
    setOverId(null)
    if (!id || !PANEL_IDS.includes(id)) return
    e.preventDefault()
    e.stopPropagation()
    movePanel(id, side, index)
  }
  const allowDrop = (e: React.DragEvent) => {
    if (e.dataTransfer.types.includes(DRAG_TYPE)) e.preventDefault()
  }

  const unused = PANEL_IDS.filter((id) => !dock.panels.includes(id) && !otherPanels.includes(id))

  const tool = (id: string, icon: React.ReactNode, label: string, onClick: () => void, extra: Record<string, unknown> = {}) => (
    <button key={id} type="button" className="dk-icon" data-testid={`sidebar-${id}`} title={label} aria-label={label} onClick={onClick} {...extra}>
      {icon}
    </button>
  )

  const smooth = !dragging && animationsEnabled !== false
  const back = t('settingsUi.backToLibrary')

  return (
    <div
      ref={ref}
      className="dk"
      data-side={side}
      data-testid={`dock-${side}`}
      style={{ width, order: isLeft ? 0 : 2, transition: smooth ? 'width .22s cubic-bezier(.16,1,.3,1)' : 'none' }}
    >
      {width > 0 && (
        <aside className="dk-body" aria-label={isLeft ? t('nav.sidebar', 'Kitap gezintisi') : t('panels.rightDock')}>
          {isLeft &&
            (railed ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '10px 0 4px' }}>
                <button type="button" className="dk-icon" data-testid="sidebar-back" onClick={closeProject} title={back} aria-label={back}>
                  <ChevronLeft size={18} className="rtl-flip" />
                </button>
              </div>
            ) : (
              <button type="button" className="dk-back" data-testid="sidebar-back" onClick={closeProject}>
                <ChevronLeft size={16} className="rtl-flip" />
                {back}
              </button>
            ))}

          {editing ? (
            <div className="dk-panels" onDragOver={allowDrop} onDrop={dropOn(undefined)}>
              <div className="dk-edit">
                <div className="dk-edit-hint">{t(isLeft ? 'layoutUi.hintLeft' : 'layoutUi.hintRight')}</div>
                {dock.panels.map((id, index) => (
                  <div
                    key={id}
                    className="dk-card"
                    data-over={overId === id}
                    data-testid={`panel-card-${id}`}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, id)}
                    onDragOver={(e) => {
                      allowDrop(e)
                      setOverId(id)
                    }}
                    onDragLeave={() => setOverId((cur) => (cur === id ? null : cur))}
                    onDrop={dropOn(index)}
                  >
                    <div className="dk-card-head">
                      <GripVertical size={15} />
                      {PANELS[id].icon}
                      <span className="dk-label">{t(PANELS[id].labelKey)}</span>
                    </div>
                    <div className="dk-card-actions">
                      <button type="button" title={t('layoutUi.up')} aria-label={t('layoutUi.up')} onClick={() => movePanel(id, side, index - 1)}><ArrowUp size={15} /></button>
                      <button type="button" title={t('layoutUi.down')} aria-label={t('layoutUi.down')} onClick={() => movePanel(id, side, index + 1)}><ArrowDown size={15} /></button>
                      <button type="button" data-testid={`panel-swap-${id}`} title={t(isLeft ? 'layoutUi.toRight' : 'layoutUi.toLeft')} aria-label={t(isLeft ? 'layoutUi.toRight' : 'layoutUi.toLeft')} onClick={() => movePanel(id, isLeft ? 'right' : 'left')}><ArrowLeftRight size={15} /></button>
                      <button type="button" data-testid={`panel-remove-${id}`} title={t('layoutUi.remove')} aria-label={t('layoutUi.remove')} onClick={() => removePanel(id)}><X size={15} /></button>
                    </div>
                  </div>
                ))}
                {unused.length > 0 && (
                  <div className="dk-pool">
                    <div className="dk-title" style={{ margin: '6px 4px 4px' }}>{t('layoutUi.add')}</div>
                    {unused.map((id) => (
                      <button key={id} type="button" className="dk-item" data-testid={`panel-add-${side}-${id}`} onClick={() => movePanel(id, side)}>
                        {PANELS[id].icon}
                        <span className="dk-label">{t(PANELS[id].labelKey)}</span>
                        <Plus size={15} />
                      </button>
                    ))}
                  </div>
                )}
                <button type="button" className="dk-done" data-testid={`layout-done-${side}`} onClick={() => setEditing(false)}>
                  <Check size={16} />
                  {t('layoutUi.done')}
                </button>
              </div>
            </div>
          ) : railed ? (
            <div className="dk-panels">{dock.panels.includes('menu') && <MenuPanel railed side={side} />}</div>
          ) : (
            <div className="dk-panels">
              {dock.panels.map((id) => {
                const Body = PANELS[id].Body
                return (
                  <div key={id} className="dk-slot" data-panel={id} data-testid={`panel-${id}`} data-tour={id === 'chapters' ? 'sidebar-manuscript' : undefined}>
                    {id === 'menu' ? <MenuPanel side={side} /> : <Body />}
                  </div>
                )
              })}
            </div>
          )}

          {!editing && (
            <div className="dk-tools" data-railed={railed}>
              {isLeft && (
                <>
                  {tool('search', <Search size={17} />, t('header.searchTitle', 'Genel arama (Ctrl+Shift+F)'), openSearch)}
                  {aiOn && tool('ai', <Sparkles size={17} />, t('nav.aiAssistantTooltip', 'Yapay Zeka Yazı Asistanı (Ctrl+J)'), toggleAiPanel, { 'aria-pressed': isAiPanelOpen, 'data-tour': 'nav-ai' })}
                  {tool('settings', <SettingsIcon size={17} />, t('nav.settings', 'Ayarlar'), () => openSettings('general'), { 'data-tour': 'btn-theme' })}
                  {tool('layout', <LayoutDashboard size={17} />, t('layoutUi.edit'), () => setEditing(true))}
                </>
              )}
              {tool(`close-${side}`, isLeft ? <PanelLeftClose size={17} className="rtl-flip" /> : <PanelRightClose size={17} className="rtl-flip" />, t('layoutUi.close'), close)}
            </div>
          )}
        </aside>
      )}

      {!hidden && !editing && width === 0 && (isLeft || dock.panels.length > 0) && (
        <button type="button" className="dk-reopen" data-testid={`dock-open-${side}`} onClick={reopen} title={t('layoutUi.open')} aria-label={t('layoutUi.open')}>
          {isLeft ? <PanelLeftOpen size={18} className="rtl-flip" /> : <PanelRightOpen size={18} className="rtl-flip" />}
        </button>
      )}

      {!hidden && !editing && (isLeft || dock.panels.length > 0) && (
        <div className="dk-handle" data-testid={`dock-handle-${side}`} data-active={dragging} onPointerDown={startResize} onDoubleClick={width === 0 ? reopen : close} title={t('layoutUi.resize')} />
      )}
    </div>
  )
}
