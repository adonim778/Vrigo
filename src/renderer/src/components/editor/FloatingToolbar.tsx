/**
 * The toolbar off the top bar: a pill the writer can drag anywhere over the page, stand upright,
 * fold into a small button, or pin back to the top. All of that is on the pill itself.
 */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Editor } from '@tiptap/react'
import { Check, GripHorizontal, GripVertical, Minus, MoreHorizontal, MoreVertical, PanelTop, PencilLine, RectangleHorizontal, RectangleVertical } from 'lucide-react'
import { useLayoutStore, FLOAT_DEFAULT } from '../../store/layoutStore'
import { useUiStore } from '../../store/uiStore'
import { useTranslation } from '../../i18n/i18nStore'
import { EditorToolbar } from './EditorToolbar'
import { placeMenu } from './placeMenu'
import './floatingToolbar.css'

/** Room kept free: the top bar with the chapter name; the word count line and the button that reopens the side panel. */
const EDGE = 12
const TOP = 58
const BOTTOM = 80
/** Below this much height an upright bar stands in two columns, so no button hides behind a scroll. */
const ONE_COLUMN = 600

interface Box { W: number; H: number; w: number; h: number }

const place = (fraction: number, start: number, free: number) => start + fraction * Math.max(0, free)

export const FloatingToolbar: React.FC<{ editor: Editor | null; typing: boolean; onWake: () => void }> = ({ editor, typing, onWake }) => {
  const { t } = useTranslation()
  const float = useLayoutStore((s) => s.float)
  const setFloat = useLayoutStore((s) => s.setFloat)
  const setToolbarMode = useUiStore((s) => s.setToolbarMode)
  const ref = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<Box>({ W: 0, H: 0, w: 0, h: 0 })
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null)

  useLayoutEffect(() => {
    const el = ref.current
    const parent = el?.offsetParent as HTMLElement | null
    if (!el || !parent) return
    const measure = () => setBox({ W: parent.clientWidth, H: parent.clientHeight, w: el.offsetWidth, h: el.offsetHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(parent)
    observer.observe(el)
    return () => observer.disconnect()
  }, [float.vertical, float.collapsed])

  const freeX = box.W - box.w - EDGE * 2
  const freeY = box.H - box.h - TOP - BOTTOM
  const at = drag ?? float

  const startDrag = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    e.preventDefault()
    const from = { px: e.clientX, py: e.clientY, left: place(float.x, EDGE, freeX), top: place(float.y, TOP, freeY) }
    let last: { x: number; y: number } | null = null
    const unit = (v: number, free: number) => (free > 0 ? Math.min(1, Math.max(0, v / free)) : 0.5)
    const move = (ev: PointerEvent) => {
      last = { x: unit(from.left + ev.clientX - from.px - EDGE, freeX), y: unit(from.top + ev.clientY - from.py - TOP, freeY) }
      setDrag(last)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      if (last) setFloat(last)
      setDrag(null)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  // How the bar sits, in one menu: flat, upright, or back on the top bar.
  const [menu, setMenu] = useState<React.CSSProperties | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const moreRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!menu) return
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (!menuRef.current?.contains(target) && !moreRef.current?.contains(target)) setMenu(null)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenu(null)
        moreRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onDown, true)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown, true)
      document.removeEventListener('keydown', onKey)
    }
  }, [menu])

  const button = (id: string, label: string, icon: React.ReactNode, onClick: () => void) => (
    <button type="button" className="ft-btn" data-testid={`float-${id}`} title={label} aria-label={label} onClick={onClick}>
      {icon}
    </button>
  )

  const item = (id: string, label: string, icon: React.ReactNode, onClick: () => void, checked?: boolean) => (
    <button
      type="button"
      className="ft-item"
      data-testid={`float-${id}`}
      role={checked === undefined ? 'menuitem' : 'menuitemradio'}
      aria-checked={checked}
      onClick={() => {
        setMenu(null)
        onClick()
      }}
    >
      {icon}
      <span>{label}</span>
      {checked && <Check size={13} />}
    </button>
  )

  const more = (
    <button
      ref={moreRef}
      type="button"
      className="ft-btn"
      data-testid="float-more"
      title={t('floatUi.place')}
      aria-label={t('floatUi.place')}
      aria-haspopup="menu"
      aria-expanded={menu !== null}
      onClick={(e) => setMenu(menu ? null : placeMenu(e.currentTarget.getBoundingClientRect(), 200, float.vertical))}
    >
      {float.vertical ? <MoreVertical size={15} /> : <MoreHorizontal size={15} />}
    </button>
  )

  return (
    <div
      ref={ref}
      className="editor-float-toolbar"
      data-testid="float-toolbar"
      data-vertical={float.vertical}
      data-short={float.vertical && box.H > 0 && box.H - TOP - BOTTOM < ONE_COLUMN}
      data-collapsed={float.collapsed}
      data-typing={float.fade && typing && !drag}
      onMouseEnter={onWake}
      onFocus={onWake}
      style={{
        left: place(at.x, EDGE, freeX),
        top: place(at.y, TOP, freeY),
        maxWidth: box.W ? box.W - EDGE * 2 : undefined,
        maxHeight: box.H ? box.H - TOP - BOTTOM : undefined,
        visibility: box.W ? 'visible' : 'hidden'
      }}
    >
      <div
        className="ft-grip"
        data-testid="float-grip"
        title={t('floatUi.drag')}
        onPointerDown={startDrag}
        onDoubleClick={() => setFloat({ x: FLOAT_DEFAULT.x, y: FLOAT_DEFAULT.y })}
      >
        {float.vertical ? <GripHorizontal size={15} /> : <GripVertical size={15} />}
      </div>

      {float.collapsed ? (
        button('expand', t('floatUi.expand'), <PencilLine size={16} />, () => setFloat({ collapsed: false }))
      ) : (
        <>
          <EditorToolbar editor={editor} vertical={float.vertical} />
          <span className="ft-sep" aria-hidden="true" />
          {button('collapse', t('floatUi.collapse'), <Minus size={15} />, () => setFloat({ collapsed: true }))}
        </>
      )}
      {more}
      {menu &&
        createPortal(
          <div ref={menuRef} className="ft-menu" role="menu" aria-label={t('floatUi.place')} data-testid="float-menu" style={{ position: 'fixed', ...menu }}>
            {item('flat', t('floatUi.horizontalShort'), <RectangleHorizontal size={14} />, () => setFloat({ vertical: false }), !float.vertical)}
            {item('upright', t('floatUi.verticalShort'), <RectangleVertical size={14} />, () => setFloat({ vertical: true }), float.vertical)}
            <span className="ft-menu-line" aria-hidden="true" />
            {item('dock', t('floatUi.dock'), <PanelTop size={14} />, () => setToolbarMode('docked'))}
          </div>,
          document.body
        )}
    </div>
  )
}
