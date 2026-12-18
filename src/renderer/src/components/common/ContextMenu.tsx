import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'

export interface ContextMenuItem {
  label?: string
  icon?: React.ReactNode
  shortcut?: string
  danger?: boolean
  /** Simgeyi vurgu (altın) renginde gösterir */
  accent?: boolean
  disabled?: boolean
  separator?: boolean
  onClick?: () => void
}

interface ContextMenuProps {
  x: number
  y: number
  items: ContextMenuItem[]
  onClose: () => void
  /** Menünün üstünde gösterilen başlık (ör. kitap adı) */
  header?: string
}

/**
 * Ortak sağ tık menüsü: ok tuşlarıyla gezinme, Esc ile kapatma,
 * ekran dışına taşmayan konumlandırma ve ekran okuyucu rolleri.
 */
export const ContextMenu: React.FC<ContextMenuProps> = ({ x, y, items, onClose, header }) => {
  const menuRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ left: x, top: y })

  useLayoutEffect(() => {
    const el = menuRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const margin = 8
    setPos({
      left: Math.max(margin, Math.min(x, window.innerWidth - rect.width - margin)),
      top: Math.max(margin, Math.min(y, window.innerHeight - rect.height - margin))
    })
    el.querySelector<HTMLButtonElement>('button.vg-menu-item:not(:disabled)')?.focus()
  }, [x, y, items.length])

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) onClose()
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
        return
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return
      const buttons = Array.from(
        menuRef.current?.querySelectorAll<HTMLButtonElement>('button.vg-menu-item:not(:disabled)') ?? []
      )
      if (buttons.length === 0) return
      e.preventDefault()
      const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
      let next = current
      if (e.key === 'ArrowDown') next = (current + 1) % buttons.length
      else if (e.key === 'ArrowUp') next = (current - 1 + buttons.length) % buttons.length
      else if (e.key === 'Home') next = 0
      else next = buttons.length - 1
      buttons[next].focus()
    }

    window.addEventListener('mousedown', handleClickOutside, true)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('mousedown', handleClickOutside, true)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [onClose])

  return (
    <div
      ref={menuRef}
      className="vg-menu"
      role="menu"
      aria-label={header}
      style={{ left: `${pos.left}px`, top: `${pos.top}px` }}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      {header && <div className="vg-menu-header">{header}</div>}
      {items.map((item, index) => {
        if (item.separator) return <div key={index} className="vg-menu-sep" role="separator" />
        const cls = ['vg-menu-item', item.danger ? 'vg-menu-item--danger' : '', item.accent ? 'vg-menu-item--accent' : '']
          .filter(Boolean)
          .join(' ')
        return (
          <button
            key={index}
            type="button"
            role="menuitem"
            className={cls}
            disabled={item.disabled}
            onClick={() => {
              if (!item.disabled && item.onClick) {
                item.onClick()
                onClose()
              }
            }}
          >
            {item.icon && (
              <span className="vg-menu-icon" aria-hidden="true">
                {item.icon}
              </span>
            )}
            <span className="vg-menu-label">{item.label}</span>
            {item.shortcut && <span className="vg-menu-shortcut">{item.shortcut}</span>}
          </button>
        )
      })}
    </div>
  )
}
