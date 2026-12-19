import type React from 'react'

/** Where a toolbar dropdown opens: below its button, above it when there is no room, or beside an upright bar. */
export function placeMenu(anchor: DOMRect, width: number, side: boolean): React.CSSProperties {
  const gap = 6
  const edge = 8
  const vw = window.innerWidth
  const vh = window.innerHeight
  const clampLeft = (x: number) => Math.max(edge, Math.min(x, vw - width - edge))

  if (side) {
    const left = vw - anchor.right - gap - edge >= width ? anchor.right + gap : clampLeft(anchor.left - width - gap)
    // Grow from the end of the window that has more room.
    if (anchor.top < vh / 2) {
      const top = Math.max(edge, anchor.top)
      return { left, top, maxHeight: vh - top - edge }
    }
    const bottom = Math.max(edge, vh - anchor.bottom)
    return { left, bottom, maxHeight: vh - bottom - edge }
  }

  const below = vh - anchor.bottom - gap - edge
  const above = anchor.top - gap - edge
  const left = clampLeft(anchor.left)
  return below >= 260 || below >= above
    ? { left, top: anchor.bottom + gap, maxHeight: below }
    : { left, bottom: vh - anchor.top + gap, maxHeight: above }
}
