import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeftRight, ExternalLink, Link2, Maximize2, Minus, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, Plus, Search, Shuffle, Trash2, X } from 'lucide-react'
import { useProjectStore } from '../../store/projectStore'
import { tt } from '../../i18n/i18nStore'
import { Character, CharacterRelationship } from '../../types'

interface Pos {
  x: number
  y: number
}
interface View {
  x: number
  y: number
  k: number
}

const NODE_R = 24
const W = 1000
const H = 700

const QUICK_KEYS = ["auto.85a570db", "auto.6ffa229b", "auto.8695d20f", "auto.dba36d7c", "auto.027d9592", "auto.279b8bc7", "auto.0cefaf62", "auto.938d06eb", "auto.b61a8487"]

const CSS = `
.rw { display: grid; grid-template-columns: var(--rw-l, 260px) minmax(0, 1fr); height: 100%; min-height: 0; background: var(--bg-canvas); color: var(--text-main); transition: grid-template-columns .38s cubic-bezier(.16,1,.3,1); }
.rw--insp { grid-template-columns: var(--rw-l, 260px) minmax(0, 1fr) var(--rw-r, 320px); }
.rw-list, .rw-insp { overflow-x: hidden; }
.rw-rail { display: flex; flex-direction: column; align-items: center; padding: 12px 0; gap: 10px; }
.rw-fold { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; border-radius: 7px; border: 0; background: transparent; color: var(--text-muted); cursor: pointer; transition: background-color .15s ease, color .15s ease; flex-shrink: 0; }
.rw-fold:hover { background: var(--bg-surface-hover); color: var(--text-main); }
.rw-list-title { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.rw-handle { cursor: crosshair; animation: rw-pop .18s cubic-bezier(.16,1,.3,1); transform-origin: center; transform-box: fill-box; }
@keyframes rw-pop { from { transform: scale(.2); opacity: 0; } to { transform: scale(1); opacity: 1; } }
.rw-node circle.rw-body { transition: r .2s ease; }
.rw-rope { pointer-events: none; }
.rw-list { display: flex; flex-direction: column; min-height: 0; border-right: 1px solid var(--border-subtle); background: var(--bg-surface); }
.rw-list-head { padding: 16px 16px 10px; }
.rw-h { margin: 0; font: 500 21px var(--font-display); letter-spacing: -0.015em; }
.rw-search { position: relative; margin-top: 12px; }
.rw-search svg { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); color: var(--text-faint); pointer-events: none; }
.rw-input { width: 100%; box-sizing: border-box; height: 34px; padding: 0 10px 0 32px; border-radius: 8px; border: 1px solid var(--border-subtle); background: var(--bg-canvas); color: var(--text-main); font: 400 13px var(--font-sans); }
.rw-input--plain { padding-left: 10px; }
.rw-input:focus, .rw-area:focus { outline: none; border-color: var(--text-muted); box-shadow: var(--focus-ring); }
.rw-people { flex: 1; min-height: 0; overflow-y: auto; padding: 4px 8px 12px; }
.rw-person { display: flex; align-items: center; gap: 10px; width: 100%; padding: 7px 8px; border: 0; border-radius: 8px; background: transparent; color: var(--text-muted); text-align: left; cursor: pointer; font: 500 13px var(--font-sans); }
.rw-person:hover { background: var(--bg-surface-hover); color: var(--text-main); }
.rw-person[aria-current='true'] { background: var(--bg-surface-active); color: var(--text-main); }
.rw-person:focus-visible, .rw-tool:focus-visible, .rw-btn:focus-visible, .rw-chip:focus-visible, .rw-row:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.rw-av { width: 26px; height: 26px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; background: var(--bg-canvas); border: 1px solid var(--border-strong); font: 600 11px var(--font-sans); color: var(--text-main); }
.rw-person-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rw-count { font: 500 11.5px var(--font-sans); color: var(--text-faint); }
.rw-stage { position: relative; min-width: 0; min-height: 0; overflow: hidden; }
.rw-stage { background: radial-gradient(ellipse at 50% 45%, var(--bg-surface) 0%, var(--bg-canvas) 70%); }
.rw-svg { width: 100%; height: 100%; display: block; touch-action: none; cursor: grab;
  background-image:
    radial-gradient(1.2px 1.2px at 12% 18%, var(--text-faint) 50%, transparent 51%),
    radial-gradient(1px 1px at 63% 32%, var(--text-faint) 50%, transparent 51%),
    radial-gradient(1.5px 1.5px at 81% 71%, var(--text-muted) 50%, transparent 51%),
    radial-gradient(1px 1px at 33% 84%, var(--text-faint) 50%, transparent 51%),
    radial-gradient(1px 1px at 47% 9%, var(--text-faint) 50%, transparent 51%),
    radial-gradient(1.2px 1.2px at 92% 12%, var(--text-faint) 50%, transparent 51%),
    radial-gradient(1px 1px at 6% 62%, var(--text-faint) 50%, transparent 51%);
  background-size: 420px 380px; opacity: 1; }
.rw-svg[data-pan='true'] { cursor: grabbing; }
.rw-svg[data-link='true'] { cursor: crosshair; }
.rw-bar { position: absolute; top: 14px; left: 14px; right: 14px; display: flex; justify-content: space-between; gap: 10px; pointer-events: none; }
.rw-bar > div { display: flex; gap: 6px; align-items: center; pointer-events: auto; }
.rw-tool { display: inline-flex; align-items: center; gap: 7px; height: 32px; min-width: 32px; justify-content: center; padding: 0 10px; border-radius: 8px; border: 1px solid var(--border-subtle); background: var(--bg-surface); color: var(--text-muted); font: 500 12.5px var(--font-sans); cursor: pointer; }
.rw-tool:hover { color: var(--text-main); border-color: var(--border-strong); }
.rw-tool[aria-pressed='true'] { background: var(--bg-surface-active); color: var(--text-main); border-color: var(--border-strong); }
.rw-banner { position: absolute; left: 50%; bottom: 18px; transform: translateX(-50%); padding: 8px 14px; border-radius: 999px; background: var(--bg-surface); border: 1px solid var(--border-strong); font: 500 13px var(--font-sans); box-shadow: 0 12px 30px -12px rgba(0,0,0,.5); }
.rw-node { cursor: pointer; }
.rw-node text { pointer-events: none; user-select: none; }
.rw-empty { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; text-align: center; padding: 24px; }
.rw-empty h2 { margin: 0; font: 500 26px var(--font-display); letter-spacing: -0.02em; }
.rw-empty p { margin: 0; max-width: 420px; font: 400 14px/1.6 var(--font-sans); color: var(--text-muted); }
.rw-insp { display: flex; flex-direction: column; min-height: 0; overflow-y: auto; border-left: 1px solid var(--border-subtle); background: var(--bg-surface); padding: 18px 16px 24px; gap: 18px; }
.rw-insp h3 { margin: 0; font: 500 20px var(--font-display); letter-spacing: -0.01em; overflow-wrap: anywhere; }
.rw-meta { margin: 2px 0 0; font: 400 12.5px var(--font-sans); color: var(--text-muted); }
.rw-sec { font: 600 12.5px var(--font-sans); color: var(--text-muted); margin-bottom: 8px; display: block; }
.rw-row { display: flex; align-items: center; gap: 8px; width: 100%; padding: 8px 10px; border: 1px solid var(--border-subtle); border-radius: 9px; background: var(--bg-canvas); color: var(--text-main); text-align: left; cursor: pointer; font: 500 13px var(--font-sans); margin-bottom: 6px; }
.rw-row:hover { border-color: var(--border-strong); }
.rw-row small { color: var(--text-faint); font: 400 12px var(--font-sans); }
.rw-btn { display: inline-flex; align-items: center; justify-content: center; gap: 7px; height: 34px; padding: 0 14px; border-radius: 8px; border: 1px solid var(--border-strong); background: transparent; color: var(--text-main); font: 600 13px var(--font-sans); cursor: pointer; }
.rw-btn:hover { background: var(--bg-surface-hover); }
.rw-btn--primary { background: var(--accent); color: var(--accent-contrast); border-color: transparent; }
.rw-btn--primary:hover { background: var(--accent-hover); }
.rw-btn--danger { color: var(--severity-high); }
.rw-btn[disabled] { opacity: .5; cursor: not-allowed; }
.rw-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.rw-chip { height: 26px; padding: 0 10px; border-radius: 999px; border: 1px solid var(--border-subtle); background: transparent; color: var(--text-muted); font: 500 12px var(--font-sans); cursor: pointer; }
.rw-chip:hover { color: var(--text-main); border-color: var(--border-strong); }
.rw-area { width: 100%; box-sizing: border-box; min-height: 76px; padding: 8px 10px; resize: vertical; border-radius: 8px; border: 1px solid var(--border-subtle); background: var(--bg-canvas); color: var(--text-main); font: 400 13px/1.5 var(--font-sans); }
.rw-pair { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 8px; }
.rw-pair div { padding: 8px 10px; border-radius: 8px; background: var(--bg-canvas); border: 1px solid var(--border-subtle); font: 500 13px var(--font-sans); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: center; }
@media (max-width: 760px) { .rw, .rw.rw--insp { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr) auto; } .rw-list { max-height: 150px; border-right: 0; border-bottom: 1px solid var(--border-subtle); } .rw-insp { border-left: 0; border-top: 1px solid var(--border-subtle); max-height: 45%; } }
`

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toLocaleUpperCase('tr'))
    .join('')

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

/** Fruchterman–Reingold: connected people pull together, everyone pushes apart. Deterministic start so reloads look alike. */
function layout(chars: Character[], rels: CharacterRelationship[], seed: Record<string, Pos> = {}): Record<string, Pos> {
  const n = chars.length
  const out: Record<string, Pos> = {}
  if (n === 0) return out
  chars.forEach((c, i) => {
    const a = (2 * Math.PI * i) / n
    out[c.id] = seed[c.id] ? { ...seed[c.id] } : { x: W / 2 + Math.cos(a) * 260, y: H / 2 + Math.sin(a) * 200 }
  })
  if (n === 1) {
    out[chars[0].id] = { x: W / 2, y: H / 2 }
    return out
  }
  const ids = chars.map((c) => c.id)
  const edges = rels.filter((r) => out[r.sourceCharacterId] && out[r.targetCharacterId])
  const area = W * H
  const kk = Math.sqrt(area / n) * 0.62
  let temp = W / 8
  for (let it = 0; it < 260; it++) {
    const disp: Record<string, Pos> = Object.fromEntries(ids.map((id) => [id, { x: 0, y: 0 }]))
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = out[ids[i]]
        const b = out[ids[j]]
        let dx = a.x - b.x
        let dy = a.y - b.y
        let d = Math.hypot(dx, dy)
        if (d < 0.01) {
          dx = Math.random() - 0.5
          dy = Math.random() - 0.5
          d = 0.5
        }
        const f = (kk * kk) / d
        disp[ids[i]].x += (dx / d) * f
        disp[ids[i]].y += (dy / d) * f
        disp[ids[j]].x -= (dx / d) * f
        disp[ids[j]].y -= (dy / d) * f
      }
    }
    for (const e of edges) {
      const a = out[e.sourceCharacterId]
      const b = out[e.targetCharacterId]
      const dx = a.x - b.x
      const dy = a.y - b.y
      const d = Math.max(Math.hypot(dx, dy), 0.01)
      const f = (d * d) / kk
      disp[e.sourceCharacterId].x -= (dx / d) * f
      disp[e.sourceCharacterId].y -= (dy / d) * f
      disp[e.targetCharacterId].x += (dx / d) * f
      disp[e.targetCharacterId].y += (dy / d) * f
    }
    for (const id of ids) {
      const d = disp[id]
      // gentle pull to the centre so isolated people stay in view
      d.x += (W / 2 - out[id].x) * 0.8
      d.y += (H / 2 - out[id].y) * 0.8
      const len = Math.max(Math.hypot(d.x, d.y), 0.01)
      const step = Math.min(len, temp)
      out[id].x += (d.x / len) * step
      out[id].y += (d.y / len) * step
    }
    temp *= 0.975
  }
  return out
}

export const RelationshipWebView: React.FC = () => {
  const project = useProjectStore((s) => s.project)
  const saveRelationship = useProjectStore((s) => s.saveRelationship)
  const deleteRelationship = useProjectStore((s) => s.deleteRelationship)
  const navigateToEntity = useProjectStore((s) => s.navigateToEntity)
  const setActiveSection = useProjectStore((s) => s.setActiveSection)

  const characters = useMemo(() => project?.characters ?? [], [project?.characters])
  const relationships = useMemo(() => project?.characterRelationships ?? [], [project?.characterRelationships])
  const byId = useMemo(() => new Map(characters.map((c) => [c.id, c])), [characters])

  const storageKey = project?.metadata?.id ? `vrigo_graph_pos_${project.metadata.id}` : null

  const [pos, setPos] = useState<Record<string, Pos>>({})
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 })
  const [selChar, setSelChar] = useState<string | null>(null)
  const [selRel, setSelRel] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [linking, setLinking] = useState<{ from: string | null } | null>(null)
  const [draft, setDraft] = useState<{ id?: string; source: string; target: string; type: string; description: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [listOpen, setListOpen] = useState(true)
  const [inspOpen, setInspOpen] = useState(true)
  const [hoverId, setHoverId] = useState<string | null>(null)
  const [rope, setRope] = useState<{ from: string; x: number; y: number; to: string | null } | null>(null)
  const ropeRef = useRef<{ from: string } | null>(null)
  const lastClick = useRef<{ id: string; t: number } | null>(null)

  // Physics: every character is a body pulled toward the centre, pushed off its neighbours and tied to its links.
  interface Body { x: number; y: number; vx: number; vy: number; phase: number; pinned: boolean }
  const sim = useRef<Record<string, Body>>({})
  const alpha = useRef(1)
  const charsRef = useRef<Character[]>([])
  const relsRef = useRef<CharacterRelationship[]>([])
  charsRef.current = characters
  relsRef.current = relationships

  const svgRef = useRef<SVGSVGElement>(null)
  const drag = useRef<{ kind: 'node' | 'pan'; id?: string; sx: number; sy: number; ox: number; oy: number; moved: boolean; lx?: number; ly?: number; lt?: number; vx?: number; vy?: number } | null>(null)
  const [panning, setPanning] = useState(false)

  // Restore saved positions, then lay out whoever has none.
  useEffect(() => {
    let saved: Record<string, Pos> = {}
    if (storageKey) {
      try {
        const raw = localStorage.getItem(storageKey)
        if (raw) saved = JSON.parse(raw)
      } catch {
        /* a corrupt cache just means a fresh layout */
      }
    }
    setPos((cur) => {
      const merged = { ...saved, ...cur }
      const missing = characters.some((c) => !merged[c.id])
      return missing ? layout(characters, relationships, merged) : merged
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [characters.length, storageKey])

  // Make sure every character has a body, then keep the simulation running.
  useEffect(() => {
    const cur = sim.current
    for (const c of characters) {
      if (!cur[c.id] && pos[c.id]) cur[c.id] = { x: pos[c.id].x, y: pos[c.id].y, vx: 0, vy: 0, phase: Math.random() * 6.28, pinned: false }
    }
    for (const id of Object.keys(cur)) if (!characters.some((c) => c.id === id)) delete cur[id]
  }, [characters, pos])

  // New character or new link: wake the simulation so everything resettles.
  useEffect(() => {
    alpha.current = Math.max(alpha.current, 0.7)
  }, [characters.length, relationships.length])

  useEffect(() => {
    let raf = 0
    let last = performance.now()
    let lastPaint = 0
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      // A hidden window has nothing to show; once settled, repaint at ~20fps instead of every frame.
      if (document.hidden) { last = now; return }
      const settled = alpha.current < 0.08 && !Object.values(sim.current).some((b) => b.pinned)
      if (settled && now - lastPaint < 50) return
      lastPaint = now
      const dt = Math.min(2.2, (now - last) / 16.67)
      last = now
      const bodies = sim.current
      const chars = charsRef.current
      const n = chars.length
      if (n === 0) return
      alpha.current += (0.05 - alpha.current) * 0.012 * dt
      const s = 0.4 + 0.6 * alpha.current
      const ids = chars.map((c) => c.id).filter((id) => bodies[id])
      const m = ids.length
      for (let i = 0; i < m; i++) {
        const a = bodies[ids[i]]
        for (let j = i + 1; j < m; j++) {
          const b = bodies[ids[j]]
          let dx = a.x - b.x
          let dy = a.y - b.y
          let d2 = dx * dx + dy * dy
          if (d2 < 1) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d2 = 1 }
          const d = Math.sqrt(d2)
          let f = Math.min(2.6, (5600 * s) / d2)
          const minD = NODE_R * 2 + 26
          if (d < minD) f += (minD - d) * 0.06
          const fx = (dx / d) * f * dt
          const fy = (dy / d) * f * dt
          if (!a.pinned) { a.vx += fx; a.vy += fy }
          if (!b.pinned) { b.vx -= fx; b.vy -= fy }
        }
      }
      for (const r of relsRef.current) {
        const a = bodies[r.sourceCharacterId]
        const b = bodies[r.targetCharacterId]
        if (!a || !b) continue
        const dx = b.x - a.x
        const dy = b.y - a.y
        const d = Math.max(Math.hypot(dx, dy), 1)
        const f = (d - 190) * 0.0085 * s * dt
        if (!a.pinned) { a.vx += (dx / d) * f; a.vy += (dy / d) * f }
        if (!b.pinned) { b.vx -= (dx / d) * f; b.vy -= (dy / d) * f }
      }
      const t = now * 0.0004
      const damp = Math.pow(0.9, dt)
      let moving = false
      for (const id of ids) {
        const b = bodies[id]
        if (b.pinned) continue
        b.vx += (W / 2 - b.x) * 0.0011 * s * dt + Math.sin(t + b.phase) * 0.012 * dt
        b.vy += (H / 2 - b.y) * 0.0011 * s * dt + Math.cos(t * 1.3 + b.phase) * 0.012 * dt
        b.vx *= damp
        b.vy *= damp
        const sp = Math.hypot(b.vx, b.vy)
        if (sp > 46) { b.vx = (b.vx / sp) * 46; b.vy = (b.vy / sp) * 46 }
        b.x += b.vx * dt
        b.y += b.vy * dt
        moving = true
      }
      if (moving || ids.some((id) => bodies[id].pinned)) {
        const next: Record<string, Pos> = {}
        for (const id of ids) next[id] = { x: bodies[id].x, y: bodies[id].y }
        setPos(next)
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  // Remember where everyone floated to.
  const posRef = useRef(pos)
  posRef.current = pos
  useEffect(() => {
    if (!storageKey) return
    const save = () => {
      if (Object.keys(posRef.current).length === 0) return
      try {
        localStorage.setItem(storageKey, JSON.stringify(posRef.current))
      } catch {
        /* storage full or unavailable */
      }
    }
    const id = window.setInterval(save, 2500)
    return () => {
      window.clearInterval(id)
      save()
    }
  }, [storageKey])

  const fit = useCallback(() => {
    const el = svgRef.current
    const pts = characters.map((c) => pos[c.id]).filter(Boolean)
    if (!el || pts.length === 0) return
    const r = el.getBoundingClientRect()
    if (r.width === 0) return
    const minX = Math.min(...pts.map((p) => p.x)) - 80
    const maxX = Math.max(...pts.map((p) => p.x)) + 80
    const minY = Math.min(...pts.map((p) => p.y)) - 80
    const maxY = Math.max(...pts.map((p) => p.y)) + 90
    const k = Math.max(0.35, Math.min(1.6, Math.min(r.width / (maxX - minX), r.height / (maxY - minY))))
    setView({ k, x: r.width / 2 - ((minX + maxX) / 2) * k, y: r.height / 2 - ((minY + maxY) / 2) * k })
  }, [characters, pos])

  // Fit once when positions first exist.
  const fitted = useRef(false)
  useEffect(() => {
    if (!fitted.current && Object.keys(pos).length > 0) {
      fitted.current = true
      window.setTimeout(fit, 30)
    }
  }, [pos, fit])

  // Wheel zoom around the cursor (needs a non-passive listener to stop the page scrolling).
  useEffect(() => {
    const el = svgRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      const mx = e.clientX - r.left
      const my = e.clientY - r.top
      setView((v) => {
        const k = Math.max(0.3, Math.min(2.5, v.k * (e.deltaY < 0 ? 1.1 : 1 / 1.1)))
        return { k, x: mx - ((mx - v.x) / v.k) * k, y: my - ((my - v.y) / v.k) * k }
      })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  })

  const zoomBy = (f: number) =>
    setView((v) => {
      const el = svgRef.current
      const r = el?.getBoundingClientRect()
      const cx = r ? r.width / 2 : 0
      const cy = r ? r.height / 2 : 0
      const k = Math.max(0.3, Math.min(2.5, v.k * f))
      return { k, x: cx - ((cx - v.x) / v.k) * k, y: cy - ((cy - v.y) / v.k) * k }
    })

  const arrange = () => {
    const fresh = layout(characters, relationships)
    for (const c of characters) {
      const b = sim.current[c.id]
      if (b && fresh[c.id]) Object.assign(b, { x: fresh[c.id].x, y: fresh[c.id].y, vx: 0, vy: 0 })
    }
    alpha.current = 1
    setPos(fresh)
    window.setTimeout(fit, 30)
  }

  // Edges grouped per pair so several relationships between the same two people fan out.
  const edges = useMemo(() => {
    const groups = new Map<string, CharacterRelationship[]>()
    for (const r of relationships) {
      if (!byId.has(r.sourceCharacterId) || !byId.has(r.targetCharacterId)) continue
      const key = [r.sourceCharacterId, r.targetCharacterId].sort().join('|')
      groups.set(key, [...(groups.get(key) || []), r])
    }
    const out: Array<{ rel: CharacterRelationship; index: number; total: number }> = []
    groups.forEach((list) => list.forEach((rel, index) => out.push({ rel, index, total: list.length })))
    return out
  }, [relationships, byId])

  const degree = useMemo(() => {
    const m = new Map<string, number>()
    for (const r of relationships) {
      m.set(r.sourceCharacterId, (m.get(r.sourceCharacterId) || 0) + 1)
      m.set(r.targetCharacterId, (m.get(r.targetCharacterId) || 0) + 1)
    }
    return m
  }, [relationships])

  const neighbours = useMemo(() => {
    const s = new Set<string>()
    if (!selChar) return s
    s.add(selChar)
    for (const r of relationships) {
      if (r.sourceCharacterId === selChar) s.add(r.targetCharacterId)
      if (r.targetCharacterId === selChar) s.add(r.sourceCharacterId)
    }
    return s
  }, [selChar, relationships])

  const toWorld = (clientX: number, clientY: number): Pos => {
    const r = svgRef.current!.getBoundingClientRect()
    return { x: (clientX - r.left - view.x) / view.k, y: (clientY - r.top - view.y) / view.k }
  }

  const onNodeDown = (e: React.PointerEvent, id: string) => {
    e.stopPropagation()
    ;(svgRef.current as SVGSVGElement).setPointerCapture(e.pointerId)
    const p = pos[id]
    const w = toWorld(e.clientX, e.clientY)
    drag.current = { kind: 'node', id, sx: w.x, sy: w.y, ox: p.x, oy: p.y, moved: false, lx: p.x, ly: p.y, lt: performance.now(), vx: 0, vy: 0 }
  }

  const onHandleDown = (e: React.PointerEvent, id: string) => {
    e.stopPropagation()
    ;(svgRef.current as SVGSVGElement).setPointerCapture(e.pointerId)
    const w = toWorld(e.clientX, e.clientY)
    ropeRef.current = { from: id }
    setRope({ from: id, x: w.x, y: w.y, to: null })
  }

  const nodeAt = (w: Pos, except: string): string | null => {
    let best: string | null = null
    let bd = NODE_R + 14
    for (const c of characters) {
      if (c.id === except) continue
      const p = pos[c.id]
      if (!p) continue
      const d = Math.hypot(p.x - w.x, p.y - w.y)
      if (d < bd) { bd = d; best = c.id }
    }
    return best
  }

  const onBgDown = (e: React.PointerEvent) => {
    ;(svgRef.current as SVGSVGElement).setPointerCapture(e.pointerId)
    drag.current = { kind: 'pan', sx: e.clientX, sy: e.clientY, ox: view.x, oy: view.y, moved: false }
    setPanning(true)
  }

  const onMove = (e: React.PointerEvent) => {
    if (ropeRef.current) {
      const w = toWorld(e.clientX, e.clientY)
      setRope({ from: ropeRef.current.from, x: w.x, y: w.y, to: nodeAt(w, ropeRef.current.from) })
      return
    }
    const d = drag.current
    if (!d) return
    if (d.kind === 'node' && d.id) {
      const w = toWorld(e.clientX, e.clientY)
      const dx = w.x - d.sx
      const dy = w.y - d.sy
      if (!d.moved && Math.hypot(dx, dy) * view.k < 3) return
      d.moved = true
      const nx = d.ox + dx
      const ny = d.oy + dy
      const now = performance.now()
      const body = sim.current[d.id]
      if (body) {
        const frames = Math.max(1, (now - (d.lt || now)) / 16.67)
        d.vx = 0.5 * (d.vx || 0) + 0.5 * ((nx - (d.lx ?? nx)) / frames)
        d.vy = 0.5 * (d.vy || 0) + 0.5 * ((ny - (d.ly ?? ny)) / frames)
        body.x = nx
        body.y = ny
        body.vx = 0
        body.vy = 0
        body.pinned = true
        alpha.current = Math.max(alpha.current, 0.45)
      }
      d.lx = nx
      d.ly = ny
      d.lt = now
    } else if (d.kind === 'pan') {
      const dx = e.clientX - d.sx
      const dy = e.clientY - d.sy
      if (Math.hypot(dx, dy) > 3) d.moved = true
      setView((v) => ({ ...v, x: d.ox + dx, y: d.oy + dy }))
    }
  }

  const startDraft = (source: string, target: string, existing?: CharacterRelationship) => {
    setSelRel(existing?.id ?? null)
    setDraft({
      id: existing?.id,
      source,
      target,
      type: existing?.type ?? '',
      description: existing?.description ?? ''
    })
  }

  const chooseCharacter = (id: string) => {
    if (linking) {
      if (!linking.from) {
        setLinking({ from: id })
        setSelChar(id)
      } else if (linking.from !== id) {
        startDraft(linking.from, id)
        setSelChar(id)
        setLinking(null)
      }
      return
    }
    setDraft(null)
    setSelRel(null)
    setSelChar(id)
  }

  const onUp = () => {
    if (ropeRef.current) {
      const r = rope
      ropeRef.current = null
      setRope(null)
      if (r && r.to && r.to !== r.from) {
        startDraft(r.from, r.to)
        setSelChar(r.to)
        setLinking(null)
      }
      return
    }
    const d = drag.current
    drag.current = null
    setPanning(false)
    if (!d) return
    if (d.kind === 'node' && d.id) {
      const body = sim.current[d.id]
      if (body && body.pinned) {
        body.pinned = false
        // flick: keep the pointer's last velocity so the bubble drifts on
        const sp = Math.hypot(d.vx || 0, d.vy || 0)
        const cap = sp > 40 ? 40 / sp : 1
        if (performance.now() - (d.lt || 0) < 90) {
          body.vx = (d.vx || 0) * cap
          body.vy = (d.vy || 0) * cap
        }
      }
    }
    if (d.kind === 'node' && d.id && !d.moved) {
      const nowT = performance.now()
      const prev = lastClick.current
      if (prev && prev.id === d.id && nowT - prev.t < 380) {
        lastClick.current = null
        navigateToEntity('characters', undefined, undefined, d.id)
        return
      }
      lastClick.current = { id: d.id, t: nowT }
      chooseCharacter(d.id)
    }
    if (d.kind === 'pan' && !d.moved && !linking) {
      setSelChar(null)
      setSelRel(null)
      setDraft(null)
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLinking(null)
        setDraft(null)
        setSelRel(null)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const focusOn = (id: string) => {
    chooseCharacter(id)
    const p = pos[id]
    const r = svgRef.current?.getBoundingClientRect()
    if (p && r) setView((v) => ({ ...v, x: r.width / 2 - p.x * v.k, y: r.height / 2 - p.y * v.k }))
  }

  const save = async () => {
    if (!draft || !draft.type.trim() || !project) return
    setSaving(true)
    try {
      const now = new Date().toISOString()
      const existing = draft.id ? relationships.find((r) => r.id === draft.id) : undefined
      await saveRelationship({
        id: draft.id || (crypto.randomUUID ? crypto.randomUUID() : `rel_${Date.now()}`),
        projectId: project.metadata.id,
        sourceCharacterId: draft.source,
        targetCharacterId: draft.target,
        type: draft.type.trim(),
        description: draft.description.trim() || undefined,
        createdAt: existing?.createdAt || now,
        updatedAt: now
      })
      setDraft(null)
      setSelRel(null)
    } finally {
      setSaving(false)
    }
  }

  const remove = async (id: string) => {
    await deleteRelationship(id)
    setDraft(null)
    setSelRel(null)
  }

  const nameOf = (id: string) => byId.get(id)?.name ?? '?'
  const q = query.trim().toLocaleLowerCase('tr')
  const list = characters.filter((c) => !q || c.name.toLocaleLowerCase('tr').includes(q))
  const selected = selChar ? byId.get(selChar) : undefined
  const selectedRels = selected ? relationships.filter((r) => r.sourceCharacterId === selected.id || r.targetCharacterId === selected.id) : []
  const showInspector = Boolean(selected || draft)
  const quick = QUICK_KEYS.map((k) => tt(k))

  if (characters.length === 0) {
    return (
      <div className="rw" style={{ display: 'block', position: 'relative' }}>
        <style>{CSS}</style>
        <div className="rw-empty">
          <h2>{tt("auto.7c45c56e")}</h2>
          <p>
            {tt("auto.9cc882f9")}
          </p>
          <button type="button" className="rw-btn rw-btn--primary" onClick={() => setActiveSection('characters')}>
            {tt("auto.58184737")}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div
      className={`rw ${showInspector ? 'rw--insp' : ''}`}
      data-testid="relationship-web"
      style={{ ['--rw-l' as any]: listOpen ? 'clamp(210px, 20vw, 260px)' : '48px', ['--rw-r' as any]: inspOpen ? 'clamp(260px, 24vw, 320px)' : '48px' }}
    >
      <style>{CSS}</style>

      <aside className="rw-list" aria-label={tt("auto.8dca3724")}>
        {!listOpen ? (
          <div className="rw-rail">
            <button type="button" className="rw-fold" onClick={() => setListOpen(true)} title={tt("auto.5b277ef4")} aria-label={tt("auto.5b277ef4")}>
              <PanelLeftOpen size={16} />
            </button>
          </div>
        ) : (
        <>
        <div className="rw-list-head">
          <div className="rw-list-title">
            <h2 className="rw-h">{tt("auto.516d3c00")}</h2>
            <button type="button" className="rw-fold" onClick={() => setListOpen(false)} title={tt("auto.2f1041f9")} aria-label={tt("auto.2f1041f9")}>
              <PanelLeftClose size={16} />
            </button>
          </div>
          <div className="rw-search">
            <Search size={14} />
            <input
              className="rw-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tt("auto.6db4b221")}
              aria-label={tt("auto.6db4b221")}
            />
          </div>
        </div>
        <div className="rw-people">
          {list.map((c) => (
            <button key={c.id} type="button" className="rw-person" aria-current={selChar === c.id} onClick={() => focusOn(c.id)}>
              <span className="rw-av" aria-hidden="true">{initials(c.name)}</span>
              <span className="rw-person-name">{c.name}</span>
              <span className="rw-count" title={tt("auto.8332a3c8")}>{degree.get(c.id) || ''}</span>
            </button>
          ))}
        </div>
        </>
        )}
      </aside>

      <div className="rw-stage">
        <svg
          ref={svgRef}
          className="rw-svg"
          data-pan={panning}
          data-link={Boolean(linking)}
          role="img"
          aria-label={tt("auto.6f0617c6")}
          onPointerDown={onBgDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        >
          <defs>
            <marker id="rw-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10 z" fill="var(--text-faint)" />
            </marker>
            <marker id="rw-arrow-on" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10 z" fill="var(--text-main)" />
            </marker>
          </defs>
          <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
            {edges.map(({ rel, index, total }) => {
              const a = pos[rel.sourceCharacterId]
              const b = pos[rel.targetCharacterId]
              if (!a || !b) return null
              const dx = b.x - a.x
              const dy = b.y - a.y
              const len = Math.max(Math.hypot(dx, dy), 1)
              const nx = -dy / len
              const ny = dx / len
              const bend = (index - (total - 1) / 2) * 64
              const cx = (a.x + b.x) / 2 + nx * bend
              const cy = (a.y + b.y) / 2 + ny * bend
              // end points sit on the node rim, not its centre
              const ta = Math.atan2(cy - a.y, cx - a.x)
              const tb = Math.atan2(cy - b.y, cx - b.x)
              const sx = a.x + Math.cos(ta) * NODE_R
              const sy = a.y + Math.sin(ta) * NODE_R
              const ex = b.x + Math.cos(tb) * (NODE_R + 4)
              const ey = b.y + Math.sin(tb) * (NODE_R + 4)
              const mx = 0.25 * sx + 0.5 * cx + 0.25 * ex
              const my = 0.25 * sy + 0.5 * cy + 0.25 * ey
              const on = selRel === rel.id || (selChar && (rel.sourceCharacterId === selChar || rel.targetCharacterId === selChar))
              const dim = selChar && !on
              const label = clip(rel.type, 22)
              const lw = label.length * 6.4 + 14
              const d = `M ${sx} ${sy} Q ${cx} ${cy} ${ex} ${ey}`
              return (
                <g key={rel.id} opacity={dim ? 0.18 : 1}>
                  <path d={d} fill="none" stroke={on ? 'var(--text-main)' : 'var(--text-faint)'} strokeWidth={on ? 1.8 : 1.2} markerEnd={on ? 'url(#rw-arrow-on)' : 'url(#rw-arrow)'} />
                  <path
                    d={d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={16}
                    style={{ cursor: 'pointer' }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => startDraft(rel.sourceCharacterId, rel.targetCharacterId, rel)}
                  />
                  <g transform={`translate(${mx} ${my})`} style={{ pointerEvents: 'none' }}>
                    <rect x={-lw / 2} y={-10} width={lw} height={20} rx={10} fill="var(--bg-canvas)" stroke={on ? 'var(--text-muted)' : 'var(--border-strong)'} />
                    <text textAnchor="middle" y={4} fontSize={11} fontFamily="var(--font-sans)" fontWeight={500} fill={on ? 'var(--text-main)' : 'var(--text-muted)'}>
                      {label}
                    </text>
                  </g>
                </g>
              )
            })}

            {characters.map((c) => {
              const p = pos[c.id]
              if (!p) return null
              const isSel = selChar === c.id
              const dim = selChar && !neighbours.has(c.id)
              const role = (c.role || '').toLowerCase()
              const lead = role.startsWith('prot')
              const foe = role.startsWith('antag')
              return (
                <g
                  key={c.id}
                  className="rw-node"
                  transform={`translate(${p.x} ${p.y})`}
                  opacity={dim ? 0.3 : 1}
                  onPointerDown={(e) => onNodeDown(e, c.id)}
                  onPointerEnter={() => setHoverId(c.id)}
                  onPointerLeave={() => setHoverId((h) => (h === c.id ? null : h))}
                  role="button"
                  aria-label={c.name}
                >
                  <circle r={NODE_R + 16} fill="transparent" />
                  {isSel && <circle r={NODE_R + 6} fill="none" stroke="var(--text-main)" strokeWidth={1.5} />}
                  {linking?.from === c.id && <circle r={NODE_R + 10} fill="none" stroke="var(--text-muted)" strokeDasharray="3 4" />}
                  <circle
                    className="rw-body"
                    r={rope?.to === c.id ? NODE_R + 4 : NODE_R}
                    style={{ filter: 'drop-shadow(0 0 10px rgba(var(--accent-rgb), 0.22))' }}
                    fill={lead ? 'var(--text-main)' : 'var(--bg-surface-active)'}
                    stroke={foe ? 'var(--text-main)' : 'var(--border-strong)'}
                    strokeWidth={foe ? 1.6 : 1.2}
                    strokeDasharray={foe ? '4 3' : undefined}
                  />
                  <text textAnchor="middle" y={4.5} fontSize={12.5} fontFamily="var(--font-sans)" fontWeight={600} fill={lead ? 'var(--bg-canvas)' : 'var(--text-main)'}>
                    {initials(c.name)}
                  </text>
                  <text textAnchor="middle" y={NODE_R + 17} fontSize={12.5} fontFamily="var(--font-sans)" fontWeight={500} fill="var(--text-main)">
                    {clip(c.name, 18)}
                  </text>
                  {(hoverId === c.id || rope?.from === c.id) && !linking && (
                    <g
                      className="rw-handle"
                      transform={`translate(${Math.cos(-Math.PI / 4) * (NODE_R + 3)} ${Math.sin(-Math.PI / 4) * (NODE_R + 3)})`}
                      onPointerDown={(e) => onHandleDown(e, c.id)}
                    >
                      <circle r={12} fill="transparent" />
                      <circle r={5.5} fill="var(--accent)" stroke="var(--bg-canvas)" strokeWidth={2} />
                      <title>{tt("auto.da52c8fb")}</title>
                    </g>
                  )}
                </g>
              )
            })}

            {rope && pos[rope.from] && (() => {
              const a = pos[rope.from]
              const sx = a.x + Math.cos(-Math.PI / 4) * (NODE_R + 3)
              const sy = a.y + Math.sin(-Math.PI / 4) * (NODE_R + 3)
              const tp = rope.to ? pos[rope.to] : null
              const ex = tp ? tp.x : rope.x
              const ey = tp ? tp.y : rope.y
              const sag = Math.min(60, Math.hypot(ex - sx, ey - sy) * 0.18)
              const d = `M ${sx} ${sy} Q ${(sx + ex) / 2} ${(sy + ey) / 2 + sag} ${ex} ${ey}`
              return (
                <g className="rw-rope">
                  <path d={d} fill="none" stroke="var(--accent)" strokeWidth={2.2} strokeLinecap="round" strokeDasharray={tp ? undefined : '1 6'} />
                  <circle cx={ex} cy={ey} r={5} fill="var(--accent)" />
                </g>
              )
            })()}
          </g>
        </svg>

        <div className="rw-bar">
          <div>
            <button
              type="button"
              className="rw-tool"
              aria-pressed={Boolean(linking)}
              onClick={() => {
                setDraft(null)
                setLinking((l) => (l ? null : { from: null }))
              }}
              disabled={characters.length < 2}
            >
              <Link2 size={15} />
              {tt("auto.70878db2")}
            </button>
          </div>
          <div>
            <button type="button" className="rw-tool" onClick={arrange} title={tt("auto.4bdca79b")} aria-label={tt("auto.4bdca79b")}>
              <Shuffle size={15} />
            </button>
            <button type="button" className="rw-tool" onClick={() => zoomBy(1 / 1.2)} aria-label={tt("auto.0a2bddb1")}>
              <Minus size={15} />
            </button>
            <button type="button" className="rw-tool" onClick={() => zoomBy(1.2)} aria-label={tt("auto.4905a3af")}>
              <Plus size={15} />
            </button>
            <button type="button" className="rw-tool" onClick={fit} title={tt("auto.5e36b6ae")} aria-label={tt("auto.5e36b6ae")}>
              <Maximize2 size={15} />
            </button>
          </div>
        </div>

        {linking && (
          <div className="rw-banner" role="status">
            {linking.from
              ? tt("auto.efe88dfa", undefined, { p0: nameOf(linking.from) })
              : tt("auto.84df608a")}
          </div>
        )}
      </div>

      {showInspector && (
        <aside className="rw-insp" aria-label={tt("auto.65fcfe26")} style={!inspOpen ? { padding: 0 } : undefined}>
          {!inspOpen ? (
            <div className="rw-rail">
              <button type="button" className="rw-fold" onClick={() => setInspOpen(true)} title={tt("auto.c7b3cd3a")} aria-label={tt("auto.c7b3cd3a")}>
                <PanelRightOpen size={16} />
              </button>
            </div>
          ) : (
          <>
          <div style={{ display: 'flex', justifyContent: 'flex-end', margin: '-6px -6px -10px 0' }}>
            <button type="button" className="rw-fold" onClick={() => setInspOpen(false)} title={tt("auto.8fe58eb5")} aria-label={tt("auto.8fe58eb5")}>
              <PanelRightClose size={16} />
            </button>
          </div>
          {draft ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                <h3>{draft.id ? (tt("auto.574d660f")) : tt("auto.7deaabd3")}</h3>
                <button type="button" className="rw-tool" style={{ height: 28, minWidth: 28, padding: 0 }} aria-label={tt("auto.05a86eba")} onClick={() => { setDraft(null); setSelRel(null) }}>
                  <X size={14} />
                </button>
              </div>
              <div className="rw-pair">
                <div title={nameOf(draft.source)}>{nameOf(draft.source)}</div>
                <button
                  type="button"
                  className="rw-tool"
                  style={{ height: 30, minWidth: 30, padding: 0 }}
                  title={tt("auto.3f482f7f")}
                  aria-label={tt("auto.3f482f7f")}
                  onClick={() => setDraft({ ...draft, source: draft.target, target: draft.source })}
                >
                  <ArrowLeftRight size={14} />
                </button>
                <div title={nameOf(draft.target)}>{nameOf(draft.target)}</div>
              </div>
              <div>
                <label className="rw-sec" htmlFor="rw-type">{tt("auto.e73f61de")}</label>
                <input
                  id="rw-type"
                  className="rw-input rw-input--plain"
                  value={draft.type}
                  maxLength={60}
                  autoFocus
                  onChange={(e) => setDraft({ ...draft, type: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && save()}
                  placeholder={tt("auto.8c37ce2f")}
                />
                <div className="rw-chips" style={{ marginTop: 10 }}>
                  {quick.map((s) => (
                    <button key={s} type="button" className="rw-chip" onClick={() => setDraft({ ...draft, type: s })}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="rw-sec" htmlFor="rw-desc">{tt("auto.04adf338")}</label>
                <textarea id="rw-desc" className="rw-area" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="rw-btn rw-btn--primary" onClick={save} disabled={saving || !draft.type.trim()}>
                  {tt("auto.b0ad98dc")}
                </button>
                {draft.id && (
                  <button type="button" className="rw-btn rw-btn--danger" onClick={() => remove(draft.id as string)}>
                    <Trash2 size={14} />
                    {tt("auto.e55f244f")}
                  </button>
                )}
              </div>
            </>
          ) : (
            selected && (
              <>
                <div>
                  <h3>{selected.name}</h3>
                  <p className="rw-meta">{selected.role || (tt("auto.a6287191"))}</p>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="rw-btn" onClick={() => navigateToEntity('characters', undefined, undefined, selected.id)}>
                    <ExternalLink size={14} />
                    {tt("auto.77ece27f")}
                  </button>
                  <button
                    type="button"
                    className="rw-btn"
                    onClick={() => {
                      setLinking({ from: selected.id })
                    }}
                    disabled={characters.length < 2}
                  >
                    <Link2 size={14} />
                    {tt("auto.70878db2")}
                  </button>
                </div>
                <div>
                  <span className="rw-sec">{tt("auto.4c45e687", undefined, { p0: selectedRels.length })}</span>
                  {selectedRels.length === 0 && (
                    <p className="rw-meta">{tt("auto.572147ea")}</p>
                  )}
                  {selectedRels.map((r) => {
                    const outgoing = r.sourceCharacterId === selected.id
                    const other = outgoing ? r.targetCharacterId : r.sourceCharacterId
                    return (
                      <button key={r.id} type="button" className="rw-row" onClick={() => startDraft(r.sourceCharacterId, r.targetCharacterId, r)}>
                        <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{nameOf(other)}</span>
                        <small>
                          {outgoing ? '→' : '←'} {clip(r.type, 18)}
                        </small>
                      </button>
                    )
                  })}
                </div>
              </>
            )
          )}
          </>
          )}
        </aside>
      )}
    </div>
  )
}
