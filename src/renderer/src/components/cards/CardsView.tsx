import React, { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Palette, Plus, Search, RotateCcw } from 'lucide-react'
import { useProjectStore } from '../../store/projectStore'
import { useI18nStore, tt } from '../../i18n/i18nStore'
import {
  CARD_LABELS,
  CARD_TYPES,
  DEFAULT_CARD_COLORS,
  buildCards,
  legacyCluesToNotes,
  markCluesMigrated,
  readCardColors,
  saveCardColors,
  type Card,
  type CardType
} from '../../utils/cards'
import { CardEditor } from './CardEditor'

const CSS = `
.cv { flex:1; min-height:0; display:flex; flex-direction:column; background:var(--bg-canvas); color:var(--text-main); }
.cv-head { padding:26px 36px 0; display:flex; flex-direction:column; gap:16px; }
.cv-row { display:flex; align-items:center; gap:12px; flex-wrap:wrap; }
.cv-title { font-family:var(--font-serif); font-size:28px; font-weight:600; letter-spacing:-0.015em; margin:0; }
.cv-search { display:flex; align-items:center; gap:8px; height:34px; padding:0 12px; width:260px; border:1px solid var(--border-subtle); border-radius:9px; background:var(--bg-surface); }
.cv-search input { border:0; outline:0; background:transparent; color:var(--text-main); font:400 13px var(--font-sans); width:100%; }
.cv-search input:focus-visible { box-shadow:none; }
.cv-btn { display:inline-flex; align-items:center; gap:7px; height:34px; padding:0 13px; border-radius:9px; border:1px solid var(--border-subtle); background:transparent; color:var(--text-muted); font:500 13px var(--font-sans); cursor:pointer; }
.cv-btn:hover { background:var(--bg-surface-hover); color:var(--text-main); }
.cv-btn.primary { background:var(--accent); color:var(--accent-contrast); border-color:transparent; font-weight:600; }
.cv-btn.primary:hover { background:var(--accent-hover); color:var(--accent-contrast); }
.cv-chips { display:flex; flex-wrap:wrap; gap:7px; }
.cv-chip { display:inline-flex; align-items:center; gap:8px; height:30px; padding:0 12px; border-radius:999px; border:1px solid var(--border-subtle); background:transparent; color:var(--text-muted); font:500 12.5px var(--font-sans); cursor:pointer; transition:background-color .18s ease, border-color .18s ease, color .18s ease; }
.cv-chip i { width:9px; height:9px; border-radius:50%; background:var(--c); }
.cv-chip small { color:var(--text-faint); font-size:11.5px; }
.cv-chip:hover { color:var(--text-main); }
.cv-chip[aria-pressed="true"] { color:var(--text-main); border-color:var(--c); background:color-mix(in srgb, var(--c) 14%, transparent); }
.cv-body { flex:1; min-height:0; overflow:auto; padding:22px 36px 56px; }
.cv-grid { column-width:248px; column-gap:16px; }
.cv-card { --c:#888; break-inside:avoid; margin:0 0 16px; position:relative; border-radius:12px; padding:14px 15px 13px; cursor:pointer; text-align:left; width:100%; display:block;
  background:color-mix(in srgb, var(--c) 11%, var(--bg-surface)); border:1px solid color-mix(in srgb, var(--c) 32%, var(--border-subtle));
  transition:transform .3s cubic-bezier(.16,1,.3,1), box-shadow .3s ease, border-color .2s ease; user-select:none; }
.cv-card::before { content:''; position:absolute; left:14px; right:14px; top:0; height:3px; border-radius:0 0 3px 3px; background:var(--c); opacity:.85; }
.cv-card:hover { transform:translateY(-2px); box-shadow:0 14px 26px -16px rgba(0,0,0,.6); border-color:color-mix(in srgb, var(--c) 55%, var(--border-subtle)); }
.cv-card:focus-visible { outline:none; box-shadow:0 0 0 2px var(--bg-canvas), 0 0 0 4px var(--c); }
.cv-card[aria-selected="true"] { border-color:var(--c); }
.cv-type { display:flex; align-items:center; justify-content:space-between; gap:8px; font:600 11px var(--font-sans); color:color-mix(in srgb, var(--c) 70%, var(--text-muted)); margin-bottom:8px; }
.cv-badge { font-weight:500; color:var(--text-muted); max-width:120px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.cv-ct { margin:0; font:600 15.5px/1.3 var(--font-serif); color:var(--text-main); overflow-wrap:anywhere; }
.cv-ex { margin:7px 0 0; font:400 12.5px/1.55 var(--font-sans); color:var(--text-muted); display:-webkit-box; -webkit-line-clamp:5; -webkit-box-orient:vertical; overflow:hidden; overflow-wrap:anywhere; }
.cv-tags { display:flex; flex-wrap:wrap; gap:5px; margin-top:10px; }
.cv-tag { padding:1px 7px; border-radius:999px; font:500 10.5px var(--font-sans); color:var(--text-muted); background:color-mix(in srgb, var(--c) 16%, transparent); }
.cv-todo { list-style:none; margin:8px 0 0; padding:0; display:flex; flex-direction:column; gap:5px; }
.cv-todo li { display:flex; align-items:flex-start; gap:8px; font:400 12.5px/1.4 var(--font-sans); color:var(--text-main); }
.cv-todo li[data-done="true"] span { color:var(--text-faint); text-decoration:line-through; }
.cv-todo input { margin-top:2px; accent-color:var(--c); cursor:pointer; flex-shrink:0; }
.cv-fold { border:0; background:transparent; color:var(--text-muted); cursor:pointer; display:inline-flex; padding:2px; border-radius:5px; }
.cv-fold:hover { background:var(--bg-surface-hover); color:var(--text-main); }
.cv-fold svg { transition:transform .28s cubic-bezier(.16,1,.3,1); }
.cv-fold[aria-expanded="false"] svg { transform:rotate(-90deg); }
.cv-meter { height:3px; border-radius:2px; background:color-mix(in srgb, var(--c) 18%, transparent); margin-top:10px; overflow:hidden; }
.cv-meter i { display:block; height:100%; background:var(--c); transition:width .4s cubic-bezier(.16,1,.3,1); }
.cv-collapse { display:grid; transition:grid-template-rows .32s cubic-bezier(.16,1,.3,1), opacity .25s ease; }
.cv-collapse > div { overflow:hidden; min-height:0; }
.cv-empty { padding:70px 20px; text-align:center; color:var(--text-muted); font-size:14px; }
.cv-pop { position:absolute; right:36px; top:70px; z-index:30; width:280px; padding:14px; border:1px solid var(--border-subtle); border-radius:12px; background:var(--bg-surface); box-shadow:0 20px 40px -16px rgba(0,0,0,.6); }
.cv-pop h4 { margin:0 0 10px; font:600 12.5px var(--font-sans); color:var(--text-muted); }
.cv-color { display:flex; align-items:center; justify-content:space-between; gap:10px; padding:6px 0; font:500 13px var(--font-sans); }
.cv-color input[type=color] { width:34px; height:26px; padding:0; border:1px solid var(--border-subtle); border-radius:6px; background:transparent; cursor:pointer; }
.cv-menu { position:absolute; z-index:30; margin-top:6px; min-width:190px; padding:6px; border:1px solid var(--border-subtle); border-radius:11px; background:var(--bg-surface); box-shadow:0 18px 36px -14px rgba(0,0,0,.6); }
.cv-menu button { display:flex; align-items:center; gap:9px; width:100%; padding:8px 10px; border:0; border-radius:7px; background:transparent; color:var(--text-main); font:500 13px var(--font-sans); cursor:pointer; text-align:left; }
.cv-menu button:hover { background:var(--bg-surface-hover); }
.cv-menu i { width:10px; height:10px; border-radius:50%; background:var(--c); }
@media (prefers-reduced-motion: reduce) { .cv-card, .cv-fold svg, .cv-collapse, .cv-meter i { transition:none; } }
`

type Draft = { type: CardType; id?: string }

export const CardsView: React.FC<{ initialType?: CardType; initialId?: string }> = ({ initialType, initialId }) => {
  const isTr = useI18nStore((s) => s.language) === 'tr'
  const lang = isTr ? 'tr' : 'en'
  const project = useProjectStore((s) => s.project)
  const saveNote = useProjectStore((s) => s.saveNote)
  const activeEntityId = useProjectStore((s) => s.activeEntityId)

  const [filter, setFilter] = useState<Set<CardType>>(() => new Set(initialType ? [initialType] : []))
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState<string | null>(null)
  const [colors, setColors] = useState(readCardColors)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [newOpen, setNewOpen] = useState(false)
  const [editing, setEditing] = useState<Draft | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const popRef = useRef<HTMLDivElement>(null)

  // Clues kept in the old local list move into the project once.
  const migrated = useRef(false)
  useEffect(() => {
    if (!project || migrated.current) return
    migrated.current = true
    const notes = legacyCluesToNotes(project.metadata.id)
    if (notes.length === 0) return
    ;(async () => {
      for (const n of notes) await saveNote(n)
      markCluesMigrated(project.metadata.id)
    })()
  }, [project, saveNote])

  const cards = useMemo(() => buildCards(project, lang), [project, lang])

  // Deep links (search results, older routes) can ask for one card.
  useEffect(() => {
    const id = initialId || activeEntityId
    if (!id) return
    const hit = cards.find((c) => c.id === id)
    if (hit) setEditing({ type: hit.type, id: hit.id })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialId, activeEntityId])

  useEffect(() => {
    if (!paletteOpen && !newOpen) return
    const onDown = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('.cv-pop, .cv-menu, .cv-anchor')) {
        setPaletteOpen(false)
        setNewOpen(false)
      }
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [paletteOpen, newOpen])

  const counts = useMemo(() => {
    const m = new Map<CardType, number>()
    for (const c of cards) m.set(c.type, (m.get(c.type) || 0) + 1)
    return m
  }, [cards])
  const allTags = useMemo(() => [...new Set(cards.flatMap((c) => c.tags))].sort(), [cards])

  const q = query.trim().toLocaleLowerCase('tr')
  const shown = cards.filter((c) => {
    if (filter.size && !filter.has(c.type)) return false
    if (tag && !c.tags.includes(tag)) return false
    if (!q) return true
    return `${c.title} ${c.excerpt} ${c.tags.join(' ')} ${(c.todos || []).map((t) => t.text).join(' ')}`.toLocaleLowerCase('tr').includes(q)
  })

  const toggleType = (t: CardType) =>
    setFilter((prev) => {
      const next = new Set(prev)
      if (next.has(t)) next.delete(t)
      else next.add(t)
      return next
    })

  const setColor = (t: CardType, value: string) => {
    const next = { ...colors, [t]: value }
    setColors(next)
    saveCardColors(next)
  }
  const resetColors = () => {
    setColors({ ...DEFAULT_CARD_COLORS })
    saveCardColors({ ...DEFAULT_CARD_COLORS })
  }

  const patchTodo = async (card: Card, changes: Partial<{ todos: NonNullable<Card['todos']>; collapsed: boolean }>) => {
    const note = card.source as any
    await saveNote({ ...note, ...changes })
  }

  if (!project) return null

  return (
    <div className="cv">
      <style>{CSS}</style>
      <div className="cv-head">
        <div className="cv-row">
          <h1 className="cv-title">{tt("auto.a3923188")}</h1>
          <div style={{ flex: 1 }} />
          <div className="cv-search">
            <Search size={14} color="var(--text-faint)" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tt("auto.a7ec3f83")} aria-label={tt("auto.a7ec3f83")} />
          </div>
          <button type="button" className="cv-btn cv-anchor" onClick={() => { setPaletteOpen((v) => !v); setNewOpen(false) }} aria-expanded={paletteOpen}>
            <Palette size={14} />
            {tt("auto.ea019b1d")}
          </button>
          <div style={{ position: 'relative' }} className="cv-anchor">
            <button type="button" className="cv-btn primary" onClick={() => { setNewOpen((v) => !v); setPaletteOpen(false) }} aria-expanded={newOpen}>
              <Plus size={14} />
              {tt("auto.479cc160")}
            </button>
            {newOpen && (
              <div className="cv-menu" role="menu" style={{ right: 0 }}>
                {CARD_TYPES.map((t) => (
                  <button key={t} type="button" role="menuitem" style={{ ['--c' as any]: colors[t] }} onClick={() => { setNewOpen(false); setEditing({ type: t }) }}>
                    <i />
                    {CARD_LABELS[t][lang]}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="cv-chips" role="group" aria-label={tt("auto.41df859e")}>
          {CARD_TYPES.map((t) => (
            <button key={t} type="button" className="cv-chip" style={{ ['--c' as any]: colors[t] }} aria-pressed={filter.has(t)} onClick={() => toggleType(t)}>
              <i />
              {CARD_LABELS[t][lang]}
              <small>{counts.get(t) || 0}</small>
            </button>
          ))}
          {allTags.length > 0 && <span style={{ width: 1, background: 'var(--border-subtle)', margin: '4px 4px' }} />}
          {allTags.slice(0, 10).map((tg) => (
            <button key={tg} type="button" className="cv-chip" style={{ ['--c' as any]: 'var(--text-muted)' }} aria-pressed={tag === tg} onClick={() => setTag(tag === tg ? null : tg)}>
              #{tg}
            </button>
          ))}
        </div>
      </div>

      {paletteOpen && (
        <div className="cv-pop" ref={popRef} role="dialog" aria-label={tt("auto.dc5ffb55")}>
          <h4>{tt("auto.001cf165")}</h4>
          {CARD_TYPES.map((t) => (
            <label key={t} className="cv-color">
              <span>{CARD_LABELS[t][lang]}</span>
              <input type="color" value={colors[t]} onChange={(e) => setColor(t, e.target.value)} aria-label={CARD_LABELS[t][lang]} />
            </label>
          ))}
          <button type="button" className="cv-btn" style={{ marginTop: 8 }} onClick={resetColors}>
            <RotateCcw size={13} />
            {tt("auto.b2d12ae3")}
          </button>
        </div>
      )}

      <div className="cv-body" onClick={() => setSelected(null)}>
        {shown.length === 0 ? (
          <div className="cv-empty">
            {cards.length === 0
              ? tt("auto.5a0cf69a")
              : tt("auto.404773b7")}
          </div>
        ) : (
          <div className="cv-grid">
            {shown.map((c) => (
              <CardFace
                key={c.uid}
                card={c}
                color={colors[c.type]}
                lang={lang}
                selected={selected === c.uid}
                onSelect={() => setSelected(c.uid)}
                onOpen={() => setEditing({ type: c.type, id: c.id })}
                onTodoChange={(todos) => patchTodo(c, { todos })}
                onFold={(collapsed) => patchTodo(c, { collapsed })}
              />
            ))}
          </div>
        )}
      </div>

      {editing && <CardEditor draft={editing} color={colors[editing.type]} onClose={() => setEditing(null)} />}
    </div>
  )
}

interface FaceProps {
  card: Card
  color: string
  lang: 'tr' | 'en'
  selected: boolean
  onSelect: () => void
  onOpen: () => void
  onTodoChange: (todos: NonNullable<Card['todos']>) => void
  onFold: (collapsed: boolean) => void
}

const CardFace: React.FC<FaceProps> = ({ card, color, lang, selected, onSelect, onOpen, onTodoChange, onFold }) => {
  const todos = card.todos || []
  const done = todos.filter((t) => t.done).length
  const isTodo = card.type === 'todo'
  const open = !card.collapsed

  return (
    <div
      className="cv-card"
      role="button"
      tabIndex={0}
      aria-selected={selected}
      aria-label={card.title}
      style={{ ['--c' as any]: color }}
      onClick={(e) => { e.stopPropagation(); onSelect() }}
      onDoubleClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onOpen()
      }}
    >
      <div className="cv-type">
        <span>{CARD_LABELS[card.type][lang]}</span>
        {isTodo ? (
          <button
            type="button"
            className="cv-fold"
            aria-expanded={open}
            aria-label={open ? (tt("auto.16a35337")) : tt("auto.0da823b5")}
            onClick={(e) => { e.stopPropagation(); onFold(open) }}
            onDoubleClick={(e) => e.stopPropagation()}
          >
            <ChevronDown size={15} />
          </button>
        ) : (
          card.badge && <span className="cv-badge">{card.badge}</span>
        )}
      </div>
      <h3 className="cv-ct">{card.title || (tt("auto.8f896ac5"))}</h3>

      {isTodo ? (
        <>
          <div className="cv-meter" aria-hidden="true"><i style={{ width: `${todos.length ? (done / todos.length) * 100 : 0}%` }} /></div>
          <div className="cv-collapse" style={{ gridTemplateRows: open ? '1fr' : '0fr', opacity: open ? 1 : 0 }}>
            <div>
              <ul className="cv-todo">
                {todos.map((t) => (
                  <li key={t.id} data-done={t.done}>
                    <input
                      type="checkbox"
                      checked={t.done}
                      onClick={(e) => e.stopPropagation()}
                      onDoubleClick={(e) => e.stopPropagation()}
                      onChange={() => onTodoChange(todos.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)))}
                    />
                    <span>{t.text}</span>
                  </li>
                ))}
                {todos.length === 0 && <li style={{ color: 'var(--text-faint)' }}>{tt("auto.38e9f08c")}</li>}
              </ul>
            </div>
          </div>
          <div style={{ marginTop: 8, fontSize: 11, color: 'var(--text-faint)' }}>{card.badge}</div>
        </>
      ) : (
        card.excerpt && <p className="cv-ex">{card.excerpt}</p>
      )}

      {card.tags.length > 0 && (
        <div className="cv-tags">
          {card.tags.slice(0, 4).map((t) => (
            <span key={t} className="cv-tag">#{t}</span>
          ))}
        </div>
      )}
    </div>
  )
}
