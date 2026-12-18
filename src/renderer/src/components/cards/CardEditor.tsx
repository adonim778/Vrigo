import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import { useProjectStore } from '../../store/projectStore'
import { useI18nStore, tt } from '../../i18n/i18nStore'
import type { Idea, IdeaStatus, Location, Note, NoteClue, NoteTodoItem, WorldEntity } from '../../types'
import { CARD_LABELS, CLUE_STATUS_LABEL, CLUE_TYPE_LABEL, IDEA_STATUS_LABEL, newId, type CardType } from '../../utils/cards'

const CSS = `
.ce-back { position:fixed; inset:0; z-index:1000; background:rgba(0,0,0,.55); backdrop-filter:blur(3px); display:flex; align-items:center; justify-content:center; padding:24px; }
.ce { --c:#888; width:min(620px,100%); max-height:90vh; display:flex; flex-direction:column; border-radius:14px; overflow:hidden; background:var(--bg-surface); border:1px solid color-mix(in srgb, var(--c) 40%, var(--border-subtle)); box-shadow:0 30px 60px -20px rgba(0,0,0,.7); }
.ce-top { display:flex; align-items:center; gap:10px; padding:14px 18px; border-bottom:1px solid var(--border-subtle); background:color-mix(in srgb, var(--c) 10%, var(--bg-surface)); }
.ce-type { display:inline-flex; align-items:center; gap:8px; font:600 12px var(--font-sans); color:color-mix(in srgb, var(--c) 75%, var(--text-main)); }
.ce-type i { width:10px; height:10px; border-radius:50%; background:var(--c); }
.ce-x { margin-left:auto; border:0; background:transparent; color:var(--text-muted); cursor:pointer; padding:6px; border-radius:7px; display:flex; }
.ce-x:hover { background:var(--bg-surface-hover); color:var(--text-main); }
.ce-body { overflow:auto; padding:18px; display:flex; flex-direction:column; gap:16px; }
.ce-title { width:100%; border:0; outline:0; background:transparent; color:var(--text-main); font:600 22px var(--font-serif); letter-spacing:-0.01em; padding:2px 0; }
.ce-title:focus-visible, .ce-tags input:focus-visible { box-shadow:none; }
.ce-field label { display:block; font:600 11.5px var(--font-sans); color:var(--text-muted); margin-bottom:6px; }
.ce-in, .ce-ta, .ce-sel { width:100%; border:1px solid var(--border-subtle); border-radius:9px; background:var(--bg-canvas); color:var(--text-main); font:400 13.5px var(--font-sans); padding:9px 11px; outline:0; }
.ce-ta { min-height:130px; resize:vertical; line-height:1.55; }
.ce-in:focus, .ce-ta:focus, .ce-sel:focus { border-color:var(--c); }
.ce-two { display:grid; grid-template-columns:1fr 1fr; gap:14px; }
.ce-tags { display:flex; flex-wrap:wrap; gap:6px; padding:6px; border:1px solid var(--border-subtle); border-radius:9px; background:var(--bg-canvas); }
.ce-tags input { flex:1; min-width:110px; border:0; outline:0; background:transparent; color:var(--text-main); font:400 13px var(--font-sans); padding:3px 5px; }
.ce-tag { display:inline-flex; align-items:center; gap:5px; padding:2px 8px; border-radius:999px; font:500 11.5px var(--font-sans); color:var(--text-main); background:color-mix(in srgb, var(--c) 20%, transparent); }
.ce-tag button { border:0; background:transparent; color:inherit; cursor:pointer; padding:0; display:flex; opacity:.7; }
.ce-todo { display:flex; flex-direction:column; gap:7px; }
.ce-todo-row { display:flex; align-items:center; gap:9px; }
.ce-todo-row input[type=checkbox] { accent-color:var(--c); width:16px; height:16px; cursor:pointer; flex-shrink:0; }
.ce-todo-row .ce-in { padding:7px 10px; }
.ce-todo-row button { border:0; background:transparent; color:var(--text-faint); cursor:pointer; display:flex; padding:5px; border-radius:6px; }
.ce-todo-row button:hover { color:var(--text-main); background:var(--bg-surface-hover); }
.ce-foot { display:flex; align-items:center; gap:10px; padding:13px 18px; border-top:1px solid var(--border-subtle); }
.ce-btn { height:34px; padding:0 15px; border-radius:9px; border:1px solid var(--border-subtle); background:transparent; color:var(--text-main); font:500 13px var(--font-sans); cursor:pointer; display:inline-flex; align-items:center; gap:7px; }
.ce-btn:hover { background:var(--bg-surface-hover); }
.ce-btn.primary { background:var(--accent); color:var(--accent-contrast); border-color:transparent; font-weight:600; }
.ce-btn.danger { color:#ef4444; }
.ce-btn:disabled { opacity:.5; cursor:not-allowed; }
`

interface Props {
  draft: { type: CardType; id?: string }
  color: string
  onClose: () => void
}

interface Form {
  title: string
  content: string
  tags: string[]
  // idea
  status: IdeaStatus
  // place / world
  kindText: string
  extraA: string
  extraB: string
  extraC: string
  // to-do
  todos: NoteTodoItem[]
  // clue
  clue: NoteClue
}

const emptyClue = (): NoteClue => ({ type: 'object', status: 'planted', plantedSceneId: null, resolvedSceneId: null })

export const CardEditor: React.FC<Props> = ({ draft, color, onClose }) => {
  const isTr = useI18nStore((s) => s.language) === 'tr'
  const lang = isTr ? 'tr' : 'en'
  const project = useProjectStore((s) => s.project)
  const saveNote = useProjectStore((s) => s.saveNote)
  const deleteNote = useProjectStore((s) => s.deleteNote)
  const saveIdea = useProjectStore((s) => s.saveIdea)
  const deleteIdea = useProjectStore((s) => s.deleteIdea)
  const saveLocation = useProjectStore((s) => s.saveLocation)
  const deleteLocation = useProjectStore((s) => s.deleteLocation)
  const saveWorldEntity = useProjectStore((s) => s.saveWorldEntity)
  const deleteWorldEntity = useProjectStore((s) => s.deleteWorldEntity)

  const { type } = draft
  const existing = useMemo(() => {
    if (!project || !draft.id) return null
    if (type === 'idea') return (project.ideas || []).find((i) => i.id === draft.id) || null
    if (type === 'place') return (project.locations || []).find((l) => l.id === draft.id) || null
    if (type === 'world') return (project.worldEntities || []).find((w) => w.id === draft.id) || null
    return (project.notes || []).find((n) => n.id === draft.id) || null
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.id, type])

  const [form, setForm] = useState<Form>(() => {
    const base: Form = { title: '', content: '', tags: [], status: 'inbox', kindText: '', extraA: '', extraB: '', extraC: '', todos: [], clue: emptyClue() }
    if (!existing) return type === 'todo' ? { ...base, todos: [{ id: newId('td'), text: '', done: false }] } : base
    if (type === 'idea') {
      const i = existing as Idea
      return { ...base, title: i.title, content: i.content, tags: i.tags || [], status: i.status }
    }
    if (type === 'place') {
      const l = existing as Location
      return { ...base, title: l.name, content: l.description || '', tags: l.tags || [], kindText: l.type || '', extraA: l.atmosphere || '', extraB: l.importantObjects || '', extraC: l.residents || '' }
    }
    if (type === 'world') {
      const w = existing as WorldEntity
      return { ...base, title: w.name, content: w.content || '', tags: w.tags || [], kindText: w.category || '', extraA: w.description || '' }
    }
    const n = existing as Note
    return { ...base, title: n.title, content: n.content || '', tags: n.tags || [], todos: n.todos || [], clue: n.clue || emptyClue() }
  })
  const [tagInput, setTagInput] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const titleRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    titleRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const scenes = useMemo(() => {
    if (!project) return []
    return [...project.chapters]
      .sort((a, b) => a.order - b.order)
      .flatMap((c) => [...(project.scenes[c.id] || [])].sort((a, b) => a.order - b.order).map((s) => ({ id: s.id, label: `${c.title} · ${s.title}` })))
  }, [project])

  if (!project) return null
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }))

  const addTag = () => {
    const t = tagInput.trim().replace(/^#/, '')
    if (t && !form.tags.includes(t)) set('tags', [...form.tags, t])
    setTagInput('')
  }

  const save = async () => {
    setSaving(true)
    const now = new Date().toISOString()
    const pid = project.metadata.id
    try {
      if (type === 'idea') {
        const base = (existing as Idea | null) || ({ id: newId('idea'), projectId: pid, relatedSceneIds: [], relatedCharacterIds: [], createdAt: now } as unknown as Idea)
        await saveIdea({ ...base, title: form.title.trim() || (tt("auto.c303b71b")), content: form.content, status: form.status, tags: form.tags, updatedAt: now })
      } else if (type === 'place') {
        const base = (existing as Location | null) || ({ id: newId('loc'), projectId: pid, createdAt: now } as Location)
        await saveLocation({ ...base, name: form.title.trim() || (tt("auto.8fb036db")), description: form.content, type: form.kindText, atmosphere: form.extraA, importantObjects: form.extraB, residents: form.extraC, tags: form.tags, updatedAt: now })
      } else if (type === 'world') {
        const base = (existing as WorldEntity | null) || ({ id: newId('world'), projectId: pid, relatedEntityIds: [], createdAt: now } as unknown as WorldEntity)
        await saveWorldEntity({ ...base, name: form.title.trim() || (tt("auto.7bdc7cf4")), category: form.kindText, description: form.extraA, content: form.content, tags: form.tags, updatedAt: now })
      } else {
        const base = (existing as Note | null) || ({ id: newId('note'), projectId: pid, createdAt: now } as Note)
        const next: Note = {
          ...base,
          title: form.title.trim() || (tt("auto.f448dddc")),
          content: type === 'todo' ? '' : form.content,
          kind: type === 'todo' ? 'todo' : type === 'clue' ? 'clue' : 'note',
          tags: form.tags,
          updatedAt: now
        }
        if (type === 'todo') next.todos = form.todos.filter((t) => t.text.trim())
        if (type === 'clue') next.clue = form.clue
        await saveNote(next)
      }
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!existing) return
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    if (type === 'idea') await deleteIdea(existing.id)
    else if (type === 'place') await deleteLocation(existing.id)
    else if (type === 'world') await deleteWorldEntity(existing.id)
    else await deleteNote(existing.id)
    onClose()
  }


  return (
    <div className="ce-back" role="dialog" aria-modal="true" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <style>{CSS}</style>
      <div className="ce" style={{ ['--c' as any]: color }}>
        <div className="ce-top">
          <span className="ce-type"><i />{CARD_LABELS[type][lang]}</span>
          <button type="button" className="ce-x" onClick={onClose} aria-label={tt("auto.05a86eba")}><X size={17} /></button>
        </div>
        <div className="ce-body">
          <input ref={titleRef} className="ce-title" value={form.title} onChange={(e) => set('title', e.target.value)} placeholder={tt("auto.5efb4da6")} />

          {type === 'todo' && (
            <div className="ce-field">
              <label>{tt("auto.978f7442")}</label>
              <div className="ce-todo">
                {form.todos.map((t) => (
                  <div className="ce-todo-row" key={t.id}>
                    <input type="checkbox" checked={t.done} onChange={() => set('todos', form.todos.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)))} />
                    <input
                      className="ce-in"
                      value={t.text}
                      placeholder={tt("auto.df0b8a89")}
                      onChange={(e) => set('todos', form.todos.map((x) => (x.id === t.id ? { ...x, text: e.target.value } : x)))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          set('todos', [...form.todos, { id: newId('td'), text: '', done: false }])
                        }
                      }}
                    />
                    <button type="button" onClick={() => set('todos', form.todos.filter((x) => x.id !== t.id))} aria-label={tt("auto.fa8bbb7a")}><X size={14} /></button>
                  </div>
                ))}
                <button type="button" className="ce-btn" style={{ alignSelf: 'flex-start' }} onClick={() => set('todos', [...form.todos, { id: newId('td'), text: '', done: false }])}>
                  <Plus size={14} />{tt("auto.eb9b66ea")}
                </button>
              </div>
            </div>
          )}

          {type === 'idea' && (
            <div className="ce-field">
              <label>{tt("auto.4c3a4696")}</label>
              <select className="ce-sel" value={form.status} onChange={(e) => set('status', e.target.value as IdeaStatus)}>
                {(Object.keys(IDEA_STATUS_LABEL) as IdeaStatus[]).map((s) => (
                  <option key={s} value={s}>{IDEA_STATUS_LABEL[s][lang]}</option>
                ))}
              </select>
            </div>
          )}

          {type === 'clue' && (
            <>
              <div className="ce-two">
                <div className="ce-field">
                  <label>{tt("auto.478981ea")}</label>
                  <select className="ce-sel" value={form.clue.type} onChange={(e) => set('clue', { ...form.clue, type: e.target.value as NoteClue['type'] })}>
                    {(Object.keys(CLUE_TYPE_LABEL) as NoteClue['type'][]).map((k) => (
                      <option key={k} value={k}>{CLUE_TYPE_LABEL[k][lang]}</option>
                    ))}
                  </select>
                </div>
                <div className="ce-field">
                  <label>{tt("auto.4c3a4696")}</label>
                  <select className="ce-sel" value={form.clue.status} onChange={(e) => set('clue', { ...form.clue, status: e.target.value as NoteClue['status'] })}>
                    {(Object.keys(CLUE_STATUS_LABEL) as NoteClue['status'][]).map((k) => (
                      <option key={k} value={k}>{CLUE_STATUS_LABEL[k][lang]}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="ce-two">
                <div className="ce-field">
                  <label>{tt("auto.3c5e65d3")}</label>
                  <select className="ce-sel" value={form.clue.plantedSceneId || ''} onChange={(e) => set('clue', { ...form.clue, plantedSceneId: e.target.value || null })}>
                    <option value="">—</option>
                    {scenes.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select>
                </div>
                <div className="ce-field">
                  <label>{tt("auto.4c618b29")}</label>
                  <select className="ce-sel" value={form.clue.resolvedSceneId || ''} onChange={(e) => set('clue', { ...form.clue, resolvedSceneId: e.target.value || null })}>
                    <option value="">—</option>
                    {scenes.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select>
                </div>
              </div>
            </>
          )}

          {type === 'place' && (
            <div className="ce-two">
              <div className="ce-field"><label>{tt("auto.da39e651")}</label><input className="ce-in" value={form.kindText} onChange={(e) => set('kindText', e.target.value)} placeholder={tt("auto.3916f328")} /></div>
              <div className="ce-field"><label>{tt("auto.ee0ff714")}</label><input className="ce-in" value={form.extraA} onChange={(e) => set('extraA', e.target.value)} /></div>
            </div>
          )}

          {type === 'world' && (
            <>
              <div className="ce-field"><label>{tt("auto.74f9e9e9")}</label><input className="ce-in" value={form.kindText} onChange={(e) => set('kindText', e.target.value)} placeholder={tt("auto.c0528df9")} /></div>
              <div className="ce-field"><label>{tt("auto.8f76b131")}</label><input className="ce-in" value={form.extraA} onChange={(e) => set('extraA', e.target.value)} /></div>
            </>
          )}

          {type !== 'todo' && (
            <div className="ce-field">
              <label>{type === 'place' ? tt("auto.fb713e89") : type === 'world' ? tt("auto.65fcfe26") : tt("auto.c6fa3e35")}</label>
              <textarea className="ce-ta" value={form.content} onChange={(e) => set('content', e.target.value)} />
            </div>
          )}

          {type === 'place' && (
            <div className="ce-two">
              <div className="ce-field"><label>{tt("auto.d15924c4")}</label><textarea className="ce-ta" style={{ minHeight: 70 }} value={form.extraB} onChange={(e) => set('extraB', e.target.value)} /></div>
              <div className="ce-field"><label>{tt("auto.5c760cbd")}</label><textarea className="ce-ta" style={{ minHeight: 70 }} value={form.extraC} onChange={(e) => set('extraC', e.target.value)} /></div>
            </div>
          )}

          <div className="ce-field">
            <label>{tt("auto.1001604e")}</label>
            <div className="ce-tags">
              {form.tags.map((t) => (
                <span key={t} className="ce-tag">#{t}<button type="button" onClick={() => set('tags', form.tags.filter((x) => x !== t))} aria-label={t}><X size={11} /></button></span>
              ))}
              <input
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault()
                    addTag()
                  }
                }}
                onBlur={addTag}
                placeholder={tt("auto.74de51da")}
              />
            </div>
          </div>
        </div>
        <div className="ce-foot">
          {existing && (
            <button type="button" className="ce-btn danger" onClick={remove}>
              <Trash2 size={14} />
              {confirmDelete ? tt("auto.4297ead4") : tt("auto.e55f244f")}
            </button>
          )}
          <div style={{ flex: 1 }} />
          <button type="button" className="ce-btn" onClick={onClose}>{tt("auto.9dc74649")}</button>
          <button type="button" className="ce-btn primary" onClick={save} disabled={saving}>{tt("auto.b0ad98dc")}</button>
        </div>
      </div>
    </div>
  )
}
