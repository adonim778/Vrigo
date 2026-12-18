import React, { useEffect, useMemo, useState } from 'react'
import { useProjectStore } from '../../store/projectStore'
import { CountUp } from '../common/CountUp'
import { useIndexDirection } from '../../hooks/useDirection'
import { useI18nStore, tt } from '../../i18n/i18nStore'
import {
  analyseText,
  countWords,
  dayKey,
  findConsistencyIssues,
  findMarkers,
  mentionCount,
  orderedChapters,
  orderedScenes,
  readLog,
  streaks,
  totalWords
} from '../../utils/insights'

type Tab = 'goal' | 'stats' | 'consistency' | 'cast' | 'markers'

const CSS = `
.in { flex:1; min-height:0; display:flex; flex-direction:column; background:var(--bg-canvas); color:var(--text-main); }
.in-head { padding:28px 40px 0; }
.in-title { font-family:var(--font-serif); font-size:28px; font-weight:600; letter-spacing:-0.015em; margin:0; }
.in-sub { margin:6px 0 0; font-size:13.5px; color:var(--text-muted); max-width:620px; line-height:1.55; }
.in-tabs { display:flex; gap:2px; padding:0 34px; margin-top:18px; border-bottom:1px solid var(--border-subtle); overflow-x:auto; }
.in-tab { position:relative; height:40px; padding:0 13px; border:0; background:none; color:var(--text-muted); font:500 13px var(--font-sans); cursor:pointer; white-space:nowrap; }
.in-tab:hover { color:var(--text-main); }
.in-tab[aria-selected="true"] { color:var(--text-main); }
.in-tab::after { content:''; position:absolute; left:10px; right:10px; bottom:-1px; height:2px; background:var(--text-main); border-radius:2px; transform:scaleX(0); transition:transform .25s cubic-bezier(.16,1,.3,1); }
.in-tab[aria-selected="true"]::after { transform:scaleX(1); }
.in-body { flex:1; min-height:0; overflow:auto; padding:28px 40px 56px; }
.in-pane { max-width:900px; margin:0 auto; animation: in-rise .4s cubic-bezier(.16,1,.3,1); }
@keyframes in-rise { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:none; } }
.in-h { font-family:var(--font-serif); font-size:18px; font-weight:600; margin:34px 0 4px; }
.in-h:first-child { margin-top:0; }
.in-note { font-size:12.5px; color:var(--text-faint); margin:0 0 14px; line-height:1.5; }
.in-row { display:flex; gap:28px; flex-wrap:wrap; align-items:center; }
.in-stat b { display:block; font-family:var(--font-serif); font-size:30px; font-weight:600; letter-spacing:-0.02em; line-height:1.1; }
.in-stat span { font-size:12px; color:var(--text-muted); }
.in-ring { transform:rotate(-90deg); }
.in-ring circle { fill:none; stroke-width:9; }
.in-ring .t { stroke:var(--bg-surface-active); }
.in-ring .v { stroke:var(--accent); stroke-linecap:round; transition:stroke-dashoffset .8s cubic-bezier(.16,1,.3,1); }
.in-field { display:inline-flex; align-items:center; gap:8px; font-size:12.5px; color:var(--text-muted); }
.in-field input, .in-select { height:32px; padding:0 10px; border-radius:8px; border:1px solid var(--border-subtle); background:var(--bg-surface); color:var(--text-main); font:500 13px var(--font-sans); outline:none; }
.in-field input { width:90px; text-align:right; }
.in-field input:focus-visible, .in-select:focus-visible { border-color:var(--accent); }
.in-heat { display:grid; grid-auto-flow:column; grid-template-rows:repeat(7, 13px); grid-auto-columns:13px; gap:4px; overflow-x:auto; padding-bottom:4px; }
.in-cell { width:13px; height:13px; border-radius:3px; background:var(--bg-surface-active); }
.in-cell[data-l="1"] { background:rgba(var(--accent-rgb),.28); }
.in-cell[data-l="2"] { background:rgba(var(--accent-rgb),.5); }
.in-cell[data-l="3"] { background:rgba(var(--accent-rgb),.75); }
.in-cell[data-l="4"] { background:var(--accent); }
.in-bars { display:flex; align-items:flex-end; gap:8px; height:90px; }
.in-bar { flex:1; display:flex; flex-direction:column; align-items:center; justify-content:flex-end; gap:5px; height:100%; font-size:11px; color:var(--text-faint); }
.in-bar i { display:block; width:100%; min-height:3px; border-radius:4px 4px 0 0; background:var(--accent); opacity:.85; transition:height .6s cubic-bezier(.16,1,.3,1); }
.in-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:22px 28px; }
.in-chips { display:flex; flex-wrap:wrap; gap:7px; }
.in-chip { display:inline-flex; align-items:baseline; gap:6px; padding:4px 10px; border-radius:999px; border:1px solid var(--border-subtle); font-size:12.5px; }
.in-chip small { color:var(--text-faint); font-size:11px; }
.in-list { border:1px solid var(--border-subtle); border-radius:10px; overflow:hidden; }
.in-item { display:flex; gap:14px; align-items:flex-start; width:100%; padding:12px 16px; border:0; border-bottom:1px solid var(--border-subtle); background:transparent; color:inherit; text-align:left; cursor:pointer; font:inherit; }
.in-item:last-child { border-bottom:0; }
.in-item:hover { background:var(--bg-surface-hover); }
.in-item .k { flex-shrink:0; width:96px; font-size:11.5px; color:var(--text-faint); padding-top:2px; }
.in-item p { margin:0; font-size:13.5px; line-height:1.55; }
.in-item em { font-style:normal; color:var(--text-muted); font-size:12px; display:block; margin-top:3px; }
.in-mark { background:rgba(var(--accent-rgb),.22); border-radius:3px; padding:0 2px; }
.in-ok { padding:26px; border:1px dashed var(--border-strong); border-radius:10px; text-align:center; color:var(--text-muted); font-size:13.5px; }
.in-matrix { border-collapse:separate; border-spacing:0; font-size:12px; }
.in-matrix th, .in-matrix td { padding:0; }
.in-matrix .who { position:sticky; left:0; z-index:1; background:var(--bg-canvas); padding:4px 14px 4px 0; text-align:left; white-space:nowrap; font-weight:500; max-width:170px; overflow:hidden; text-overflow:ellipsis; }
.in-matrix .ch { padding:0 4px 6px; text-align:left; color:var(--text-faint); font-weight:500; white-space:nowrap; font-size:11px; border-left:1px solid var(--border-subtle); }
.in-dot { display:block; width:18px; height:18px; margin:2px; border-radius:5px; border:0; background:var(--bg-surface-active); cursor:pointer; padding:0; }
.in-dot[data-l="1"] { background:rgba(var(--accent-rgb),.35); }
.in-dot[data-l="2"] { background:rgba(var(--accent-rgb),.65); }
.in-dot[data-l="3"] { background:var(--accent); }
.in-dot:hover { outline:2px solid var(--text-faint); }
.in-seg { display:inline-flex; padding:3px; gap:2px; border:1px solid var(--border-subtle); border-radius:9px; }
.in-seg button { height:26px; padding:0 12px; border:0; border-radius:6px; background:transparent; color:var(--text-muted); font:500 12.5px var(--font-sans); cursor:pointer; }
.in-seg button[aria-pressed="true"] { background:var(--bg-surface-active); color:var(--text-main); }
@media (max-width:760px) { .in-head, .in-body { padding-left:18px; padding-right:18px; } }
`

const GOAL_KEY = 'vrigo_daily_goal'

export const InsightsView: React.FC = () => {
  const isTr = useI18nStore((s) => s.language) === 'tr'
  const project = useProjectStore((s) => s.project)
  const selectScene = useProjectStore((s) => s.selectScene)
  const setActiveSection = useProjectStore((s) => s.setActiveSection)
  const [tab, setTab] = useState<Tab>('goal')
  const dir = useIndexDirection(['goal', 'stats', 'consistency', 'cast', 'markers'].indexOf(tab))

  if (!project) return null

  const openScene = (chapterId: string, sceneId: string) => {
    selectScene(chapterId, sceneId)
    setActiveSection('manuscript')
  }

  const tabs: Array<[Tab, string]> = [
    ['goal', tt("auto.2d6037d0")],
    ['stats', tt("auto.e897cfbf")],
    ['consistency', tt("auto.3ee691af")],
    ['cast', tt("auto.09cebd66")],
    ['markers', tt("auto.31918eab")]
  ]

  return (
    <div className="in">
      <style>{CSS}</style>
      <div className="in-head">
        <h1 className="in-title">{tt("auto.a4d79c91")}</h1>
        <p className="in-sub">
          {tt("auto.ff64e77c")}
        </p>
      </div>
      <div className="in-tabs" role="tablist">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" className="in-tab" aria-selected={tab === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="in-body">
        <div className="in-pane" key={tab} data-dir={dir}>
          {tab === 'goal' && <GoalTab isTr={isTr} projectId={project.metadata.id} words={totalWords(project)} />}
          {tab === 'stats' && <StatsTab isTr={isTr} />}
          {tab === 'consistency' && <ConsistencyTab isTr={isTr} onOpen={openScene} />}
          {tab === 'cast' && <CastTab isTr={isTr} onOpen={openScene} />}
          {tab === 'markers' && <MarkersTab isTr={isTr} onOpen={openScene} />}
        </div>
      </div>
    </div>
  )
}

/* ───────────── Goal & streak ───────────── */

const GoalTab: React.FC<{ isTr: boolean; projectId: string; words: number }> = ({ projectId, words }) => {
  const [goal, setGoal] = useState(() => {
    const n = parseInt(localStorage.getItem(GOAL_KEY) || '', 10)
    return Number.isFinite(n) && n > 0 ? n : 500
  })
  const [log, setLog] = useState(() => readLog(projectId))
  useEffect(() => {
    const id = window.setInterval(() => setLog(readLog(projectId)), 4000)
    return () => window.clearInterval(id)
  }, [projectId])

  const today = log.days[dayKey()] || 0
  const pct = Math.min(1, today / goal)
  const { current, best } = streaks(log.days)
  const R = 54
  const C = 2 * Math.PI * R

  const last7 = Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - (6 - i))
    return { d, v: log.days[dayKey(d)] || 0 }
  })
  const max7 = Math.max(goal, ...last7.map((x) => x.v), 1)
  const weekTotal = last7.reduce((a, x) => a + x.v, 0)

  // Heat map: 26 weeks ending this week, Monday first.
  const weeks = 26
  const end = new Date()
  const endDow = (end.getDay() + 6) % 7
  const start = new Date(end)
  start.setDate(end.getDate() - endDow - (weeks - 1) * 7)
  const cells: Array<{ key: string; v: number; future: boolean }> = []
  for (let i = 0; i < weeks * 7; i++) {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    cells.push({ key: dayKey(d), v: log.days[dayKey(d)] || 0, future: d > end })
  }
  const level = (v: number) => (v <= 0 ? 0 : v < goal * 0.25 ? 1 : v < goal * 0.6 ? 2 : v < goal ? 3 : 4)
  const activeDays = Object.values(log.days).filter((v) => v > 0).length
  const avg = activeDays ? Math.round(Object.values(log.days).reduce((a, b) => a + b, 0) / activeDays) : 0
  const dayNames = ["auto.e75933c7", "auto.f4cafbcb", "auto.e5876bf0", "auto.c865d599", "auto.18cb2310", "auto.23adbb30", "auto.1990b17a"].map((k) => tt(k))

  return (
    <>
      <div className="in-row" style={{ gap: 40 }}>
        <div style={{ position: 'relative', width: 128, height: 128 }}>
          <svg className="in-ring" width="128" height="128" viewBox="0 0 128 128" aria-hidden="true">
            <circle className="t" cx="64" cy="64" r={R} />
            <circle className="v" cx="64" cy="64" r={R} strokeDasharray={C} strokeDashoffset={C * (1 - pct)} />
          </svg>
          <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
            <b style={{ fontFamily: 'var(--font-serif)', fontSize: 26, fontWeight: 600 }}><CountUp value={today} /></b>
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>/ {goal.toLocaleString()}</span>
          </div>
        </div>
        <div className="in-stat"><b><CountUp value={current} /></b><span>{tt("auto.20656dfb")}</span></div>
        <div className="in-stat"><b><CountUp value={best} /></b><span>{tt("auto.5e542bde")}</span></div>
        <div className="in-stat"><b><CountUp value={avg} /></b><span>{tt("auto.74c61c04")}</span></div>
        <div className="in-stat"><b><CountUp value={words} /></b><span>{tt("auto.533b6ab0")}</span></div>
      </div>

      <div style={{ marginTop: 22 }}>
        <label className="in-field">
          {tt("auto.eff91f1e")}
          <input
            type="number"
            min={50}
            step={50}
            value={goal}
            onChange={(e) => {
              const n = Math.max(50, parseInt(e.target.value, 10) || 500)
              setGoal(n)
              try { localStorage.setItem(GOAL_KEY, String(n)) } catch { /* storage unavailable */ }
            }}
          />
          {tt("auto.e58a67ff")}
        </label>
      </div>

      <h2 className="in-h">{tt("auto.a7421eca")}</h2>
      <p className="in-note">{tt("auto.3eb6a0c9", undefined, { p0: weekTotal.toLocaleString() })}</p>
      <div className="in-bars">
        {last7.map(({ d, v }) => (
          <div className="in-bar" key={dayKey(d)} title={`${dayKey(d)}: ${v}`}>
            <i style={{ height: `${(v / max7) * 100}%`, opacity: v >= goal ? 1 : 0.55 }} />
            <span>{dayNames[(d.getDay() + 6) % 7]}</span>
          </div>
        ))}
      </div>

      <h2 className="in-h">{tt("auto.bc8c4a1d")}</h2>
      <p className="in-note">{tt("auto.32bd4892")}</p>
      <div className="in-heat" role="img" aria-label={tt("auto.f540c01d")}>
        {cells.map((c) => (
          <div key={c.key} className="in-cell" data-l={c.future ? 0 : level(c.v)} title={`${c.key}: ${c.v}`} style={c.future ? { opacity: 0 } : undefined} />
        ))}
      </div>
      <p className="in-note" style={{ marginTop: 14 }}>
        {tt("auto.edc28fb0")}
      </p>
    </>
  )
}

/* ───────────── Statistics ───────────── */

const StatsTab: React.FC<{ isTr: boolean }> = () => {
  const project = useProjectStore((s) => s.project)!
  const [scope, setScope] = useState('all')
  const chapters = orderedChapters(project)

  const text = useMemo(() => {
    if (scope === 'all') return chapters.flatMap((c) => orderedScenes(project, c.id)).map((s) => s.body || '').join('\n\n')
    return orderedScenes(project, scope).map((s) => s.body || '').join('\n\n')
  }, [project, scope, chapters])

  const stats = useMemo(() => analyseText(text, (project.characters || []).flatMap((c) => [c.name, ...(c.aliases || [])])), [text, project.characters])
  const perChapter = chapters.map((c) => ({ c, w: orderedScenes(project, c.id).reduce((a, s) => a + countWords(s.body || ''), 0) }))
  const maxW = Math.max(1, ...perChapter.map((x) => x.w))

  return (
    <>
      <select className="in-select" value={scope} onChange={(e) => setScope(e.target.value)} aria-label={tt("auto.bad156d9")}>
        <option value="all">{tt("auto.79759d31")}</option>
        {chapters.map((c) => (
          <option key={c.id} value={c.id}>{c.title}</option>
        ))}
      </select>

      <div className="in-grid" style={{ marginTop: 26 }}>
        <div className="in-stat"><b><CountUp value={stats.words} /></b><span>{tt("auto.e58a67ff")}</span></div>
        <div className="in-stat"><b>~{stats.readingMinutes}</b><span>{tt("auto.a81bd1f4")}</span></div>
        <div className="in-stat"><b><CountUp value={stats.sentences} /></b><span>{tt("auto.6206e5c5")}</span></div>
        <div className="in-stat"><b>{stats.avgSentence.toFixed(1)}</b><span>{tt("auto.5c6c85ca")}</span></div>
        <div className="in-stat"><b>{Math.round(stats.dialogueRatio * 100)}%</b><span>{tt("auto.dd893905")}</span></div>
        <div className="in-stat"><b>{stats.longSentences}</b><span>{tt("auto.60379e43")}</span></div>
      </div>

      <h2 className="in-h">{tt("auto.74adf0d6")}</h2>
      <p className="in-note">{tt("auto.83fa9072")}</p>
      <div className="in-chips">
        {stats.topWords.length === 0 && <span className="in-note">{tt("auto.21756758")}</span>}
        {stats.topWords.map((w) => (
          <span key={w.word} className="in-chip">{w.word}<small>×{w.count}</small></span>
        ))}
      </div>

      {stats.topStarters.length > 0 && (
        <>
          <h2 className="in-h">{tt("auto.f7f7befb")}</h2>
          <p className="in-note">{tt("auto.61d64123")}</p>
          <div className="in-chips">
            {stats.topStarters.map((w) => (
              <span key={w.word} className="in-chip">{w.word}<small>×{w.count}</small></span>
            ))}
          </div>
        </>
      )}

      <h2 className="in-h">{tt("auto.abc9c6e5")}</h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
        {perChapter.map(({ c, w }) => (
          <div key={c.id} style={{ display: 'grid', gridTemplateColumns: '170px 1fr 70px', gap: 12, alignItems: 'center', fontSize: 12.5 }}>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-muted)' }}>{c.title}</span>
            <div style={{ height: 8, borderRadius: 4, background: 'var(--bg-surface-active)', overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${(w / maxW) * 100}%`, background: 'var(--accent)', borderRadius: 4, transition: 'width .6s cubic-bezier(.16,1,.3,1)' }} />
            </div>
            <span style={{ textAlign: 'right', color: 'var(--text-faint)' }}>{w.toLocaleString()}</span>
          </div>
        ))}
      </div>
    </>
  )
}

/* ───────────── Consistency ───────────── */

const ConsistencyTab: React.FC<{ isTr: boolean; onOpen: (c: string, s: string) => void }> = ({ onOpen }) => {
  const project = useProjectStore((s) => s.project)!
  const issues = useMemo(() => findConsistencyIssues(project), [project])
  const unused = useMemo(() => {
    const all = orderedChapters(project).flatMap((c) => orderedScenes(project, c.id)).map((s) => s.body || '').join('\n')
    return (project.characters || []).filter((c) => mentionCount(all, c) === 0)
  }, [project])
  const kindLabel = (k: string) => (k === 'eye' ? (tt("auto.bae0359c")) : k === 'hair' ? (tt("auto.068add1f")) : tt("auto.6ad63872"))

  return (
    <>
      <h2 className="in-h">{tt("auto.d57b6fc3")}</h2>
      <p className="in-note">
        {tt("auto.2a4944ef")}
      </p>
      {issues.length === 0 ? (
        <div className="in-ok">{tt("auto.0ecd0398")}</div>
      ) : (
        <div className="in-list">
          {issues.map((i) => (
            <button key={i.id} type="button" className="in-item" onClick={() => onOpen(i.chapterId, i.sceneId)}>
              <span className="k">{kindLabel(i.kind)}</span>
              <span>
                <p>{i.sentence}</p>
                <em>
                  {i.characterName}: {tt("auto.1a226195")} “{i.expected}”, {tt("auto.dea99d54")} “{i.found}” · {i.sceneTitle}
                </em>
              </span>
            </button>
          ))}
        </div>
      )}

      <h2 className="in-h">{tt("auto.97bf9181")}</h2>
      <p className="in-note">{tt("auto.87e4da89")}</p>
      {unused.length === 0 ? (
        <div className="in-ok">{tt("auto.c950dfa6")}</div>
      ) : (
        <div className="in-chips">{unused.map((c) => <span key={c.id} className="in-chip">{c.name}</span>)}</div>
      )}
    </>
  )
}

/* ───────────── Cast map ───────────── */

const CastTab: React.FC<{ isTr: boolean; onOpen: (c: string, s: string) => void }> = ({ onOpen }) => {
  const project = useProjectStore((s) => s.project)!
  const chars = project.characters || []
  const columns = useMemo(
    () => orderedChapters(project).flatMap((c) => orderedScenes(project, c.id).map((s, i) => ({ chapter: c, scene: s, first: i === 0 }))),
    [project]
  )
  const matrix = useMemo(
    () =>
      chars.map((c) =>
        columns.map(({ scene }) => {
          const n = mentionCount(scene.body || '', c) + (scene.povCharacterId === c.id ? 3 : 0) + ((scene.characterIds || []).includes(c.id) ? 1 : 0)
          return n === 0 ? 0 : n < 3 ? 1 : n < 8 ? 2 : 3
        })
      ),
    [chars, columns]
  )

  if (chars.length === 0 || columns.length === 0) {
    return <div className="in-ok">{tt("auto.2200aa6d")}</div>
  }

  return (
    <>
      <h2 className="in-h">{tt("auto.ef145179")}</h2>
      <p className="in-note">
        {tt("auto.616b792e")}
      </p>
      <div style={{ overflowX: 'auto', paddingBottom: 8 }}>
        <table className="in-matrix">
          <thead>
            <tr>
              <th className="who" />
              {columns.map(({ chapter, scene, first }) => (
                <th key={scene.id} className="ch" style={first ? undefined : { borderLeft: 0 }}>
                  {first ? <div style={{ width: 0, overflow: 'visible' }}>{chapter.title}</div> : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {chars.map((c, r) => (
              <tr key={c.id}>
                <th className="who" scope="row" title={c.name}>{c.name}</th>
                {columns.map(({ chapter, scene, first }, k) => (
                  <td key={scene.id} style={first ? { borderLeft: '1px solid var(--border-subtle)' } : undefined}>
                    <button
                      type="button"
                      className="in-dot"
                      data-l={matrix[r][k]}
                      title={`${c.name} · ${scene.title}`}
                      aria-label={`${c.name}, ${scene.title}`}
                      onClick={() => onOpen(chapter.id, scene.id)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

/* ───────────── Markers ───────────── */

const MarkersTab: React.FC<{ isTr: boolean; onOpen: (c: string, s: string) => void }> = ({ onOpen }) => {
  const project = useProjectStore((s) => s.project)!
  const markers = useMemo(() => findMarkers(project), [project])
  const [kind, setKind] = useState<'all' | 'note' | 'todo'>('all')
  const shown = markers.filter((m) => kind === 'all' || m.kind === kind)

  return (
    <>
      <h2 className="in-h">{tt("auto.8d995a73")}</h2>
      <p className="in-note">
        {tt("auto.007f0a79")}
      </p>
      <div className="in-seg" style={{ marginBottom: 16 }} role="group">
        {([['all', tt("auto.3065453b")], ['note', '[[ ]]'], ['todo', 'TODO']] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={kind === id} onClick={() => setKind(id)}>{label}</button>
        ))}
      </div>
      {shown.length === 0 ? (
        <div className="in-ok">{tt("auto.aac64708")}</div>
      ) : (
        <div className="in-list">
          {shown.map((m) => (
            <button key={m.id} type="button" className="in-item" onClick={() => onOpen(m.chapterId, m.sceneId)}>
              <span className="k">{m.kind === 'note' ? '[[ ]]' : 'TODO'}</span>
              <span>
                <p>{m.text}</p>
                <em>{m.chapterTitle} · {m.sceneTitle}</em>
              </span>
            </button>
          ))}
        </div>
      )}
    </>
  )
}
