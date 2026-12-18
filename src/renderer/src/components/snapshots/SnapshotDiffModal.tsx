import React, { useMemo, useState } from 'react'
import { X } from 'lucide-react'
import { Snapshot } from '../../types'
import { useProjectStore } from '../../store/projectStore'
import { tt } from '../../i18n/i18nStore'
import { countWords, diffParagraphs, orderedChapters, orderedScenes } from '../../utils/insights'

interface Props {
  snapshot: Snapshot | null
  onClose: () => void
}

interface SceneChange {
  id: string
  chapterTitle: string
  title: string
  kind: 'added' | 'removed' | 'changed'
  before: string
  after: string
  delta: number
}

const CSS = `
.sd-back { position:fixed; inset:0; z-index:1000; background:rgba(0,0,0,.55); backdrop-filter:blur(3px); display:flex; align-items:center; justify-content:center; padding:24px; }
.sd-box { width:min(980px,100%); max-height:88vh; display:flex; flex-direction:column; background:var(--bg-surface); border:1px solid var(--border-subtle); border-radius:12px; overflow:hidden; box-shadow:0 30px 60px -20px rgba(0,0,0,.6); }
.sd-top { display:flex; align-items:center; justify-content:space-between; padding:16px 22px; border-bottom:1px solid var(--border-subtle); }
.sd-top h3 { margin:0; font-family:var(--font-serif); font-size:19px; font-weight:600; }
.sd-top p { margin:3px 0 0; font-size:12.5px; color:var(--text-muted); }
.sd-x { border:0; background:transparent; color:var(--text-muted); cursor:pointer; padding:6px; border-radius:7px; display:flex; }
.sd-x:hover { background:var(--bg-surface-hover); color:var(--text-main); }
.sd-body { overflow:auto; padding:8px 0 16px; }
.sd-row { width:100%; display:flex; align-items:center; gap:12px; padding:11px 22px; border:0; border-bottom:1px solid var(--border-subtle); background:transparent; color:inherit; font:inherit; text-align:left; cursor:pointer; }
.sd-row:hover { background:var(--bg-surface-hover); }
.sd-tag { flex-shrink:0; width:70px; font-size:11.5px; font-weight:600; }
.sd-tag[data-k="added"] { color:#34d399; } .sd-tag[data-k="removed"] { color:#f87171; } .sd-tag[data-k="changed"] { color:#fbbf24; }
.sd-delta { margin-left:auto; font-size:12px; color:var(--text-faint); font-variant-numeric:tabular-nums; }
.sd-diff { padding:6px 22px 18px 104px; display:flex; flex-direction:column; gap:6px; font-family:var(--font-serif); font-size:14px; line-height:1.6; }
.sd-diff p { margin:0; padding:5px 10px; border-radius:6px; border-left:3px solid transparent; }
.sd-diff p[data-t="add"] { background:rgba(52,211,153,.1); border-color:#34d399; }
.sd-diff p[data-t="del"] { background:rgba(248,113,113,.1); border-color:#f87171; text-decoration:line-through; text-decoration-color:rgba(248,113,113,.6); color:var(--text-muted); }
.sd-diff p[data-t="same"] { color:var(--text-faint); }
.sd-empty { padding:40px; text-align:center; color:var(--text-muted); font-size:13.5px; }
`

export const SnapshotDiffModal: React.FC<Props> = ({ snapshot, onClose }) => {
  const project = useProjectStore((s) => s.project)
  const [open, setOpen] = useState<string | null>(null)

  const changes = useMemo<SceneChange[]>(() => {
    if (!snapshot || !project) return []
    const old = new Map<string, { chapter: string; title: string; body: string }>()
    for (const ch of snapshot.chapters) {
      for (const s of snapshot.scenes[ch.id] || []) old.set(s.id, { chapter: ch.title, title: s.title, body: s.body || '' })
    }
    const out: SceneChange[] = []
    const seen = new Set<string>()
    for (const ch of orderedChapters(project)) {
      for (const s of orderedScenes(project, ch.id)) {
        seen.add(s.id)
        const prev = old.get(s.id)
        const after = s.body || ''
        if (!prev) out.push({ id: s.id, chapterTitle: ch.title, title: s.title, kind: 'added', before: '', after, delta: countWords(after) })
        else if (prev.body.trim() !== after.trim()) out.push({ id: s.id, chapterTitle: ch.title, title: s.title, kind: 'changed', before: prev.body, after, delta: countWords(after) - countWords(prev.body) })
      }
    }
    for (const [id, prev] of old) {
      if (!seen.has(id)) out.push({ id, chapterTitle: prev.chapter, title: prev.title, kind: 'removed', before: prev.body, after: '', delta: -countWords(prev.body) })
    }
    return out
  }, [snapshot, project])

  if (!snapshot) return null
  const label = (k: SceneChange['kind']) => (k === 'added' ? (tt("auto.7ba83a9f")) : k === 'removed' ? (tt("auto.160fb65c")) : tt("auto.1cdddfe7"))

  return (
    <div className="sd-back" role="dialog" aria-modal="true" onClick={onClose}>
      <style>{CSS}</style>
      <div className="sd-box" onClick={(e) => e.stopPropagation()}>
        <div className="sd-top">
          <div>
            <h3>{tt("auto.61b6e646")}</h3>
            <p>{snapshot.label} · {new Date(snapshot.createdAt).toLocaleString(tt("auto.27b977bb"))}</p>
          </div>
          <button type="button" className="sd-x" onClick={onClose} aria-label={tt("auto.05a86eba")}><X size={18} /></button>
        </div>
        <div className="sd-body">
          {changes.length === 0 && <div className="sd-empty">{tt("auto.f971d199")}</div>}
          {changes.map((c) => (
            <React.Fragment key={c.id}>
              <button type="button" className="sd-row" onClick={() => setOpen(open === c.id ? null : c.id)}>
                <span className="sd-tag" data-k={c.kind}>{label(c.kind)}</span>
                <span>{c.chapterTitle} · <b style={{ fontWeight: 600 }}>{c.title}</b></span>
                <span className="sd-delta">{c.delta > 0 ? '+' : ''}{c.delta} {tt("auto.e58a67ff")}</span>
              </button>
              {open === c.id && (
                <div className="sd-diff">
                  {diffParagraphs(c.before, c.after).map((d, i) => (
                    <p key={i} data-t={d.type}>{d.text}</p>
                  ))}
                </div>
              )}
            </React.Fragment>
          ))}
        </div>
      </div>
    </div>
  )
}
