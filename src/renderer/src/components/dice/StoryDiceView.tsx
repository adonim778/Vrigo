import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { languageInfo } from '../../../../shared/i18n/languages'
import { richT } from '../../i18n/richText'
import { Check, Copy, Dices, Lightbulb, Lock, LockOpen, RefreshCw } from 'lucide-react'
import { useProjectStore } from '../../store/projectStore'
import { useI18nStore, tt } from '../../i18n/i18nStore'

type Kind = 'character' | 'place' | 'conflict' | 'tone'

const KINDS: Kind[] = ['character', 'place', 'conflict', 'tone']

const DATA_KEYS: Record<Kind, string[]> = {"character": ["auto.9f78f73d", "auto.8076e631", "auto.e94abbc0", "auto.ed408f5a", "auto.797bb2af", "auto.72aab34a", "auto.36bf65fb", "auto.644a1d7e", "auto.7a2907d6", "auto.4a51dce7", "auto.042cdd7f", "auto.b2941aa5", "auto.4a75a91d", "auto.3e2c2629", "auto.4ce6200e", "auto.fb6c0079"], "place": ["auto.1d424662", "auto.352c17d9", "auto.062153d5", "auto.cbabd138", "auto.7019b196", "auto.81628ee4", "auto.aa04b7a3", "auto.17c63c0b", "auto.4a8d2967", "auto.ccacbd1a", "auto.322fec2c", "auto.bfa8df65", "auto.42e613e8", "auto.5f623d2e", "auto.b60c62dd", "auto.c71a156a"], "conflict": ["auto.489a2a7f", "auto.4fac7db8", "auto.22fa7945", "auto.ca3a61c0", "auto.0dadefab", "auto.2510604c", "auto.df17810c", "auto.3226c29b", "auto.612407f5", "auto.3ed237c6", "auto.3df7810d", "auto.d17c6fcb", "auto.7f6dc8c9", "auto.f905077c", "auto.f70fe41a", "auto.ef26d004"], "tone": ["auto.059d1136", "auto.4261ae5b", "auto.0de8a8f8", "auto.08c2a050", "auto.cc61643a", "auto.d550a4b4", "auto.7cfd1f46", "auto.180ed42f", "auto.86f11b2f", "auto.7fbfffa1", "auto.1553bab4", "auto.5fcc94a1", "auto.d4d883e6", "auto.cf502463", "auto.d8a6269f", "auto.adc745f2"]}

const LABELS: Record<Kind, { tr: string; en: string }> = {
  character: { get tr() { return tt("auto.6cd0527a") }, get en() { return tt("auto.6cd0527a") } },
  place: { get tr() { return tt("auto.e671ca15") }, get en() { return tt("auto.e671ca15") } },
  conflict: { get tr() { return tt("auto.3d8adda1") }, get en() { return tt("auto.3d8adda1") } },
  tone: { get tr() { return tt("auto.3e3e2be5") }, get en() { return tt("auto.3e3e2be5") } }
}

type Roll = Record<Kind, number>

const CSS = `
.sd { display: flex; flex-direction: column; height: 100%; min-height: 0; background: var(--bg-canvas); color: var(--text-main); overflow-y: auto; }
.sd-wrap { width: 100%; max-width: 1040px; margin: 0 auto; padding: 22px 28px 40px; display: flex; flex-direction: column; gap: 28px; }
.sd-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
.sd-title { margin: 0; font: 500 26px var(--font-display); letter-spacing: -0.02em; }
.sd-sub { margin: 4px 0 0; font: 400 13.5px var(--font-sans); color: var(--text-muted); max-width: 560px; }
.sd-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; height: 40px; padding: 0 18px; border-radius: 9px; border: 1px solid var(--border-strong); background: transparent; color: var(--text-main); font: 600 13.5px var(--font-sans); cursor: pointer; }
.sd-btn:hover { background: var(--bg-surface-hover); }
.sd-btn--primary { background: var(--accent); color: var(--accent-contrast); border-color: transparent; }
.sd-btn--primary:hover { background: var(--accent-hover); }
.sd-btn:focus-visible, .sd-icon:focus-visible, .sd-hist:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.sd-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(176px, 1fr)); gap: 12px; }
.sd-tile { display: flex; flex-direction: column; justify-content: space-between; gap: 22px; min-height: 158px; padding: 16px 16px 12px; border-radius: 14px; background: var(--bg-surface); border: 1px solid var(--border-subtle); }
.sd-tile[data-locked='true'] { border-color: var(--border-strong); background: var(--bg-surface-active); }
.sd-kind { font: 600 12.5px var(--font-sans); color: var(--text-muted); }
.sd-value { margin-top: 10px; font: 500 22px/1.2 var(--font-display); letter-spacing: -0.01em; overflow-wrap: anywhere; transition: color .15s ease; }
.sd-value--roll { color: var(--text-faint); }
.sd-tools { display: flex; gap: 2px; margin: 0 -6px; }
.sd-icon { width: 30px; height: 30px; display: inline-flex; align-items: center; justify-content: center; border: 0; border-radius: 7px; background: transparent; color: var(--text-muted); cursor: pointer; }
.sd-icon:hover { background: var(--bg-surface-hover); color: var(--text-main); }
.sd-icon[aria-pressed='true'] { color: var(--text-main); }
.sd-seed { padding: 26px 28px; border-radius: 14px; border: 1px solid var(--border-subtle); background: var(--bg-surface); }
.sd-seed-label { font: 600 12.5px var(--font-sans); color: var(--text-muted); }
.sd-seed p { margin: 12px 0 0; font: 400 21px/1.5 var(--font-serif); letter-spacing: -0.005em; }
.sd-seed b { font-weight: 500; border-bottom: 1px solid var(--border-strong); }
.sd-seed-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 18px; }
.sd-hist-wrap { display: flex; flex-direction: column; gap: 10px; }
.sd-hist-list { display: flex; flex-direction: column; gap: 4px; }
.sd-hist { display: flex; gap: 10px; align-items: baseline; padding: 8px 10px; border: 0; border-radius: 8px; background: transparent; color: var(--text-muted); font: 400 13px/1.4 var(--font-sans); text-align: left; cursor: pointer; }
.sd-hist:hover { background: var(--bg-surface-hover); color: var(--text-main); }
.sd-toast { position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%); z-index: 80; padding: 10px 16px; border-radius: 10px; background: var(--bg-surface); border: 1px solid var(--border-strong); box-shadow: 0 16px 40px -12px rgba(0,0,0,.55); font: 500 13px var(--font-sans); }
@media (max-width: 720px) { .sd-wrap { padding: 16px; } }
`

const rand = (n: number) => Math.floor(Math.random() * n)

export const StoryDiceView: React.FC = () => {
  const isTr = useI18nStore((s) => s.language) === 'tr'
  const lang = isTr ? 'tr' : 'en'
  const pools = Object.fromEntries(KINDS.map((k) => [k, DATA_KEYS[k].map((key) => tt(key))])) as Record<Kind, string[]>
  const saveIdea = useProjectStore((s) => s.saveIdea)
  const projectId = useProjectStore((s) => s.project?.metadata.id)

  const [roll, setRoll] = useState<Roll>(() => ({ character: rand(16), place: rand(16), conflict: rand(16), tone: rand(16) }))
  const [locked, setLocked] = useState<Record<Kind, boolean>>({ character: false, place: false, conflict: false, tone: false })
  const [rolling, setRolling] = useState<Record<Kind, boolean>>({ character: false, place: false, conflict: false, tone: false })
  const [shown, setShown] = useState<Roll>(roll)
  const [history, setHistory] = useState<Roll[]>([])
  const [copied, setCopied] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const timers = useRef<number[]>([])

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])

  const say = (m: string) => {
    setToast(m)
    timers.current.push(window.setTimeout(() => setToast(null), 2200))
  }

  // Cycle the visible text for a moment, then settle on the real result: a die rolling, without the 3D.
  const spin = useCallback(
    (kind: Kind, final: number, delay: number) => {
      setRolling((r) => ({ ...r, [kind]: true }))
      const cycle = window.setInterval(() => setShown((s) => ({ ...s, [kind]: rand(pools[kind].length) })), 70)
      timers.current.push(
        window.setTimeout(() => {
          window.clearInterval(cycle)
          setShown((s) => ({ ...s, [kind]: final }))
          setRolling((r) => ({ ...r, [kind]: false }))
        }, 420 + delay)
      )
    },
    [pools]
  )

  const rollKinds = useCallback(
    (kinds: Kind[]) => {
      setHistory((h) => [roll, ...h].slice(0, 6))
      const next = { ...roll }
      kinds.forEach((k, i) => {
        // Avoid showing the same card twice in a row.
        let n = rand(pools[k].length)
        if (n === roll[k]) n = (n + 1) % pools[k].length
        next[k] = n
        spin(k, n, i * 110)
      })
      setRoll(next)
    },
    [roll, pools, spin]
  )

  const rollAll = useCallback(() => {
    const free = KINDS.filter((k) => !locked[k])
    if (free.length) rollKinds(free)
  }, [locked, rollKinds])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target as HTMLElement).closest('input, textarea, select, button, [contenteditable="true"]')) {
        e.preventDefault()
        rollAll()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [rollAll])

  const text = (k: Kind, idx = roll[k]) => pools[k][idx]
  // Mid-sentence pieces start in lower case; the data is written as stand-alone cards.
  const lc = (v: string) => v.charAt(0).toLocaleLowerCase(languageInfo(useI18nStore.getState().language).locale) + v.slice(1)
  const sentence = useMemo(
    () => ({ a: text('character'), b: lc(text('place')), c: lc(text('conflict')), d: lc(text('tone')) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [roll, isTr]
  )
  const plain = tt("auto.5ccc9d6d", undefined, { p0: sentence.a, p1: sentence.b, p2: sentence.c, p3: sentence.d })

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(plain)
      setCopied(true)
      timers.current.push(window.setTimeout(() => setCopied(false), 1500))
    } catch {
      say(tt("auto.1fd40ba0"))
    }
  }

  const save = async () => {
    const now = new Date().toISOString()
    await saveIdea({
      id: `idea_${Date.now()}`,
      projectId: projectId || 'default',
      title: tt("auto.dcc3764a", undefined, { p0: sentence.a }),
      content: plain,
      status: 'inbox',
      tags: [tt("auto.7a5a8542"), tt("auto.64151315")],
      relatedSceneIds: [],
      relatedCharacterIds: [],
      createdAt: now,
      updatedAt: now
    })
    say(tt("auto.da1fec6c"))
  }

  const anyFree = KINDS.some((k) => !locked[k])

  return (
    <div className="sd" data-testid="story-dice">
      <style>{CSS}</style>
      <div className="sd-wrap">
        <div className="sd-head">
          <div>
            <h1 className="sd-title">{tt("auto.f2a61f78")}</h1>
            <p className="sd-sub">
              {tt("auto.7e8aa129")}
            </p>
          </div>
          <button type="button" className="sd-btn sd-btn--primary" onClick={rollAll} disabled={!anyFree}>
            <Dices size={17} />
            {tt("auto.ea1a8a5c")}
          </button>
        </div>

        <div className="sd-grid">
          {KINDS.map((k) => (
            <div key={k} className="sd-tile" data-locked={locked[k]}>
              <div>
                <span className="sd-kind">{LABELS[k][lang]}</span>
                <div className={`sd-value ${rolling[k] ? 'sd-value--roll' : ''}`} aria-live="polite">
                  {pools[k][rolling[k] ? shown[k] : roll[k]]}
                </div>
              </div>
              <div className="sd-tools">
                <button type="button" className="sd-icon" aria-pressed={locked[k]} title={locked[k] ? (tt("auto.e44366b1")) : tt("auto.b980e2a4")} aria-label={locked[k] ? (tt("auto.e44366b1")) : tt("auto.b980e2a4")} onClick={() => setLocked((l) => ({ ...l, [k]: !l[k] }))}>
                  {locked[k] ? <Lock size={15} /> : <LockOpen size={15} />}
                </button>
                <button type="button" className="sd-icon" disabled={locked[k]} title={tt("auto.92af1042")} aria-label={tt("auto.92af1042")} onClick={() => rollKinds([k])}>
                  <RefreshCw size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>

        <section className="sd-seed" aria-label={tt("auto.a60786fa")}>
          <span className="sd-seed-label">{tt("auto.66e4c822")}</span>
          <p>
            {richT("auto.4f63dc5e", { a: sentence.a, b: sentence.b, c: sentence.c, d: sentence.d })}
          </p>
          <div className="sd-seed-actions">
            <button type="button" className="sd-btn" onClick={copy}>
              {copied ? <Check size={15} /> : <Copy size={15} />}
              {tt("auto.15bb6a76")}
            </button>
            {projectId && (
              <button type="button" className="sd-btn" onClick={save}>
                <Lightbulb size={15} />
                {tt("auto.983852d2")}
              </button>
            )}
          </div>
        </section>

        {history.length > 0 && (
          <div className="sd-hist-wrap">
            <span className="sd-kind">{tt("auto.aa0aaf91")}</span>
            <div className="sd-hist-list">
              {history.map((h, i) => (
                <button
                  key={i}
                  type="button"
                  className="sd-hist"
                  onClick={() => {
                    setRoll(h)
                    setShown(h)
                  }}
                >
                  {pools.character[h.character]} · {pools.place[h.place]} · {pools.conflict[h.conflict]}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {toast && (
        <div className="sd-toast" role="status">
          {toast}
        </div>
      )}
    </div>
  )
}
