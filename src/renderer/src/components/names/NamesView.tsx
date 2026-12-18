import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, Copy, Dices, Pin, PinOff, RefreshCw, UserPlus, X } from 'lucide-react'
import { useProjectStore } from '../../store/projectStore'
import { useI18nStore, tt } from '../../i18n/i18nStore'
import { languageInfo } from '../../../../shared/i18n/languages'
import { getFilteredNames, SURNAMES, NameGender } from '../../../../shared/wheels/turkishNames'
import { normalizeTurkish } from '../../../../shared/wheels/customLists'
import { NameDatabaseView } from '../wheels/NameDatabaseView'
import { CustomListsManager } from '../wheels/CustomListsManager'
import { CharacterCardGenerator } from '../story/CharacterCardGenerator'
import { CharacterModal } from '../story/CharacterModal'

type Tab = 'generate' | 'card' | 'lists' | 'database'
type Gender = 'all' | NameGender
type Source = 'all' | 'builtin' | 'custom'
type Mode = 'full' | 'first' | 'last'

interface Pooled {
  id: string
  text: string
  source: string
}

interface Result {
  key: string
  first: Pooled | null
  last: Pooled | null
}

const COUNTS = [4, 8, 12]
const SLOT_MS = 380

const CSS = `
.nm { display: flex; flex-direction: column; height: 100%; min-height: 0; background: var(--bg-canvas); color: var(--text-main); }
.nm-head { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 18px 28px 0; flex-wrap: wrap; }
.nm-title { margin: 0; font: 500 26px var(--font-display); letter-spacing: -0.02em; }
.nm-sub { margin: 4px 0 0; font: 400 13.5px var(--font-sans); color: var(--text-muted); }
.nm-seg { display: inline-flex; padding: 3px; gap: 2px; border-radius: 9px; background: var(--bg-surface); border: 1px solid var(--border-subtle); }
.nm-seg button { height: 28px; padding: 0 12px; border: 0; border-radius: 6px; background: transparent; color: var(--text-muted); font: 500 13px var(--font-sans); cursor: pointer; white-space: nowrap; }
.nm-seg button:hover { color: var(--text-main); }
.nm-seg button[aria-checked='true'], .nm-seg button[aria-selected='true'] { background: var(--bg-surface-active); color: var(--text-main); }
.nm-seg button:focus-visible, .nm-chip:focus-visible, .nm-btn:focus-visible, .nm-icon:focus-visible, .nm-card:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.nm-body { flex: 1; min-height: 0; overflow-y: auto; padding: 22px 28px 28px; }
.nm-gen { display: grid; grid-template-columns: 270px minmax(0, 1fr); gap: 32px; align-items: start; max-width: 1180px; margin: 0 auto; }
.nm-side { display: flex; flex-direction: column; gap: 22px; position: sticky; top: 0; }
.nm-label { display: block; margin-bottom: 9px; font: 600 12.5px var(--font-sans); color: var(--text-muted); }
.nm-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.nm-chip { height: 28px; padding: 0 11px; border-radius: 999px; border: 1px solid var(--border-subtle); background: transparent; color: var(--text-muted); font: 500 12.5px var(--font-sans); cursor: pointer; }
.nm-chip:hover { color: var(--text-main); border-color: var(--border-strong); }
.nm-chip[aria-pressed='true'], .nm-chip[aria-checked='true'] { background: var(--bg-surface-active); color: var(--text-main); border-color: var(--border-strong); }
.nm-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; height: 40px; padding: 0 18px; border-radius: 9px; border: 1px solid var(--border-strong); background: transparent; color: var(--text-main); font: 600 13.5px var(--font-sans); cursor: pointer; }
.nm-btn:hover { background: var(--bg-surface-hover); }
.nm-btn--primary { background: var(--accent); color: var(--accent-contrast); border-color: transparent; }
.nm-btn--primary:hover { background: var(--accent-hover); }
.nm-btn[disabled] { opacity: .5; cursor: not-allowed; }
.nm-hint { font: 400 12px/1.5 var(--font-sans); color: var(--text-faint); margin: 0; }
.nm-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 12px; }
.nm-card { position: relative; display: flex; flex-direction: column; justify-content: space-between; gap: 14px; min-height: 112px; padding: 16px; text-align: left;
  border: 1px solid var(--border-subtle); border-radius: 12px; background: var(--bg-surface); color: var(--text-main); animation: nmIn .32s cubic-bezier(.16,1,.3,1) both; }
.nm-card[data-pinned='true'] { border-color: var(--border-strong); background: var(--bg-surface-active); }
.nm-name { font: 500 22px/1.15 var(--font-display); letter-spacing: -0.01em; overflow-wrap: anywhere; }
.nm-name--slot { color: var(--text-faint); }
.nm-src { font: 500 11.5px var(--font-sans); color: var(--text-faint); }
.nm-actions { display: flex; gap: 2px; margin: 0 -6px -6px; }
.nm-icon { width: 30px; height: 30px; display: inline-flex; align-items: center; justify-content: center; border: 0; border-radius: 7px; background: transparent; color: var(--text-muted); cursor: pointer; }
.nm-icon:hover { background: var(--bg-surface-hover); color: var(--text-main); }
.nm-icon[aria-pressed='true'] { color: var(--text-main); }
.nm-tray { margin-top: 24px; padding: 14px 16px; border: 1px solid var(--border-subtle); border-radius: 12px; background: var(--bg-surface); }
.nm-tray-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; font: 600 13px var(--font-sans); }
.nm-pin { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 6px 0 11px; margin: 0 6px 6px 0; border-radius: 999px; background: var(--bg-surface-active); font: 500 13px var(--font-sans); }
.nm-pin button { width: 20px; height: 20px; border: 0; border-radius: 50%; background: transparent; color: var(--text-muted); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
.nm-pin button:hover { color: var(--text-main); background: var(--bg-surface-hover); }
.nm-empty { padding: 56px 20px; text-align: center; color: var(--text-muted); font: 400 14px/1.6 var(--font-sans); border: 1px dashed var(--border-strong); border-radius: 12px; }
.nm-toast { position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%); z-index: 80; padding: 10px 16px; border-radius: 10px; background: var(--bg-surface); border: 1px solid var(--border-strong); box-shadow: 0 16px 40px -12px rgba(0,0,0,.55); font: 500 13px var(--font-sans); }
@keyframes nmIn { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }
@media (max-width: 860px) { .nm-gen { grid-template-columns: 1fr; gap: 22px; } .nm-side { position: static; } .nm-head, .nm-body { padding-left: 16px; padding-right: 16px; } }
@media (prefers-reduced-motion: reduce) { .nm-card { animation: none; } }
`

const pickFrom = <T,>(pool: T[]): T | null => (pool.length ? pool[Math.floor(Math.random() * pool.length)] : null)

export const NamesView: React.FC = () => {
  const project = useProjectStore((s) => s.project)
  const saveCharacter = useProjectStore((s) => s.saveCharacter)
  const customNameLists = useProjectStore((s) => s.customNameLists) || []
  const saveCustomNameList = useProjectStore((s) => s.saveCustomNameList)
  const deleteCustomNameList = useProjectStore((s) => s.deleteCustomNameList)
  const deletedBuiltin = useProjectStore((s) => s.deletedBuiltinWheelIds) || []
  const deleteBuiltinWheelItem = useProjectStore((s) => s.deleteBuiltinWheelItem)
  const restoreBuiltinWheelItem = useProjectStore((s) => s.restoreBuiltinWheelItem)
  const restoreAllBuiltinWheelItems = useProjectStore((s) => s.restoreAllBuiltinWheelItems)
  const deleteCustomListItem = useProjectStore((s) => s.deleteCustomListItem)
  const addSingleCustomName = useProjectStore((s) => s.addSingleCustomName)

  const [tab, setTab] = useState<Tab>('generate')
  const [gender, setGender] = useState<Gender>('all')
  const [source, setSource] = useState<Source>('all')
  const [mode, setMode] = useState<Mode>('full')
  const [count, setCount] = useState(8)
  const [listIds, setListIds] = useState<string[]>([])
  const [results, setResults] = useState<Result[]>([])
  const [spinning, setSpinning] = useState(false)
  const [pinned, setPinned] = useState<string[]>([])
  const [copied, setCopied] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [characterName, setCharacterName] = useState<string | null>(null)
  const toastTimer = useRef<number | null>(null)
  const spinTimer = useRef<number | null>(null)

  const say = useCallback((msg: string) => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    setToast(msg)
    toastTimer.current = window.setTimeout(() => setToast(null), 2200)
  }, [])

  useEffect(
    () => () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current)
      if (spinTimer.current) window.clearTimeout(spinTimer.current)
    },
    []
  )

  const nameLists = customNameLists.filter((l) => l.type === 'name')

  // Pools: built-in names and the author's own lists, de-duplicated the Turkish way (İ/I, ı/i).
  const firstPool = useMemo<Pooled[]>(() => {
    const out: Pooled[] = []
    const seen = new Set<string>()
    if (source !== 'custom') {
      for (const n of getFilteredNames(gender)) {
        if (deletedBuiltin.includes(n.id)) continue
        const k = normalizeTurkish(n.name)
        if (!seen.has(k)) {
          seen.add(k)
          out.push({ id: n.id, text: n.name, source: 'Vrigo' })
        }
      }
    }
    if (source !== 'builtin') {
      for (const l of customNameLists) {
        if (l.type !== 'name') continue
        if (listIds.length && !listIds.includes(l.id)) continue
        if (gender !== 'all' && l.gender && l.gender !== 'unspecified' && l.gender !== 'unisex' && l.gender !== gender) continue
        for (const raw of l.items) {
          const k = normalizeTurkish(raw)
          if (!seen.has(k)) {
            seen.add(k)
            out.push({ id: `${l.id}:${raw}`, text: raw, source: l.title })
          }
        }
      }
    }
    return out
  }, [gender, source, listIds, customNameLists, deletedBuiltin])

  const lastPool = useMemo<Pooled[]>(() => {
    const out: Pooled[] = []
    const seen = new Set<string>()
    if (source !== 'custom') {
      for (const s of SURNAMES) {
        if (deletedBuiltin.includes(s.id)) continue
        const k = normalizeTurkish(s.surname)
        if (!seen.has(k)) {
          seen.add(k)
          out.push({ id: s.id, text: s.surname, source: 'Vrigo' })
        }
      }
    }
    if (source !== 'builtin') {
      for (const l of customNameLists) {
        if (l.type !== 'surname') continue
        if (listIds.length && !listIds.includes(l.id)) continue
        for (const raw of l.items) {
          const k = normalizeTurkish(raw)
          if (!seen.has(k)) {
            seen.add(k)
            out.push({ id: `${l.id}:${raw}`, text: raw, source: l.title })
          }
        }
      }
    }
    return out
  }, [source, listIds, customNameLists, deletedBuiltin])

  const needFirst = mode !== 'last'
  const needLast = mode !== 'first'
  const canGenerate = (!needFirst || firstPool.length > 0) && (!needLast || lastPool.length > 0)

  const makeResult = useCallback(
    (): Result => ({
      key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      first: needFirst ? pickFrom(firstPool) : null,
      last: needLast ? pickFrom(lastPool) : null
    }),
    [firstPool, lastPool, needFirst, needLast]
  )

  const generate = useCallback(() => {
    if (!canGenerate || spinning) return
    const next = Array.from({ length: count }, makeResult)
    setSpinning(true)
    setResults(next)
    // A short "slot machine" pause so each roll feels like a roll; the reveal is staggered.
    if (spinTimer.current) window.clearTimeout(spinTimer.current)
    spinTimer.current = window.setTimeout(() => setSpinning(false), SLOT_MS + count * 40)
  }, [canGenerate, spinning, count, makeResult])

  // First visit: show something instead of an empty page.
  useEffect(() => {
    if (results.length === 0 && canGenerate) generate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canGenerate])

  useEffect(() => {
    if (tab !== 'generate') return
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (e.code === 'Space' && !el.closest('input, textarea, select, button, [contenteditable="true"]')) {
        e.preventDefault()
        generate()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [tab, generate])

  const fullName = (r: Result) => [r.first?.text, r.last?.text].filter(Boolean).join(' ')
  const sourceOf = (r: Result) => {
    const a = r.first?.source
    const b = r.last?.source
    return a && b && a !== b ? `${a} + ${b}` : a || b || ''
  }

  const rerollPart = (key: string, part: 'first' | 'last') =>
    setResults((list) =>
      list.map((r) => (r.key !== key ? r : { ...r, [part]: pickFrom(part === 'first' ? firstPool : lastPool) }))
    )

  const copy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(id)
      window.setTimeout(() => setCopied((c) => (c === id ? null : c)), 1400)
      say(tt("auto.9e1f3417", undefined, { p0: text }))
    } catch {
      say(tt("auto.1fd40ba0"))
    }
  }

  const togglePin = (name: string) => setPinned((p) => (p.includes(name) ? p.filter((n) => n !== name) : [...p, name]))

  const createAll = async () => {
    if (!project) return
    let made = 0
    for (const name of pinned) {
      const now = new Date().toISOString()
      const saved = await saveCharacter({
        id: crypto.randomUUID ? crypto.randomUUID() : `char_${Date.now()}_${made}`,
        projectId: project.metadata.id,
        name,
        role: 'Supporting',
        aliases: [],
        description: '',
        tags: [],
        age: '',
        height: '',
        weight: '',
        hairColor: '',
        eyeColor: '',
        skinColor: '',
        customFields: [],
        personalityTraits: [],
        lore: '',
        createdAt: now,
        updatedAt: now
      })
      if (saved) made++
    }
    setPinned([])
    say(tt("auto.3eba4beb", undefined, { p0: made }))
  }

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: 'generate', label: tt("auto.f9a443b1") },
    { id: 'card', label: tt("auto.93ab057c") },
    { id: 'lists', label: tt("auto.110d131f") },
    { id: 'database', label: tt("auto.740cc77e") }
  ]

  const toggleList = (id: string) => setListIds((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]))

  return (
    <div className="nm" data-testid="names-view">
      <style>{CSS}</style>

      <div className="nm-head">
        <div>
          <h1 className="nm-title">{tt("auto.999b6ae7")}</h1>
          <p className="nm-sub">
            {tt("auto.749b9a75")}
          </p>
        </div>
        <div className="nm-seg" role="tablist" aria-label={tt("auto.4665ca8a")}>
          {tabs.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="nm-body">
        {tab === 'generate' && (
          <div className="nm-gen">
            <div className="nm-side">
              <div>
                <span className="nm-label" id="nm-mode">{tt("auto.9ed8ec6d")}</span>
                <div className="nm-chips" role="radiogroup" aria-labelledby="nm-mode">
                  {([['full', tt("auto.9663d0dd")], ['first', tt("auto.1eec2e71")], ['last', tt("auto.40cef47b")]] as const).map(([id, label]) => (
                    <button key={id} type="button" role="radio" className="nm-chip" aria-checked={mode === id} onClick={() => setMode(id)}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {needFirst && (
                <div>
                  <span className="nm-label" id="nm-gender">{tt("auto.aad41c74")}</span>
                  <div className="nm-chips" role="radiogroup" aria-labelledby="nm-gender">
                    {([['all', tt("auto.59747626")], ['female', tt("auto.903643ee")], ['male', tt("auto.96f3c7ce")], ['unisex', tt("auto.0f9085f5")]] as const).map(([id, label]) => (
                      <button key={id} type="button" role="radio" className="nm-chip" aria-checked={gender === id} onClick={() => setGender(id as Gender)}>
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <span className="nm-label" id="nm-source">{tt("auto.507825bd")}</span>
                <div className="nm-chips" role="radiogroup" aria-labelledby="nm-source">
                  {([['all', tt("auto.59747626")], ['builtin', tt("auto.ac6f8e3a")], ['custom', tt("auto.110d131f")]] as const).map(([id, label]) => (
                    <button key={id} type="button" role="radio" className="nm-chip" aria-checked={source === id} onClick={() => setSource(id as Source)}>
                      {label}
                    </button>
                  ))}
                </div>
                {source !== 'builtin' && nameLists.length > 0 && (
                  <div className="nm-chips" style={{ marginTop: 10 }}>
                    {nameLists.map((l) => (
                      <button key={l.id} type="button" className="nm-chip" aria-pressed={listIds.includes(l.id)} onClick={() => toggleList(l.id)}>
                        {l.title}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <span className="nm-label" id="nm-count">{tt("auto.caf77c6e")}</span>
                <div className="nm-chips" role="radiogroup" aria-labelledby="nm-count">
                  {COUNTS.map((c) => (
                    <button key={c} type="button" role="radio" className="nm-chip" aria-checked={count === c} onClick={() => setCount(c)}>
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button type="button" className="nm-btn nm-btn--primary" onClick={generate} disabled={!canGenerate || spinning}>
                  <Dices size={17} />
                  {tt("auto.7277d904")}
                </button>
                <p className="nm-hint">
                  {tt("auto.dc069fac")}
                  {tt("auto.f7789948", undefined, { p0: firstPool.length.toLocaleString(languageInfo(useI18nStore.getState().language).locale), p1: lastPool.length.toLocaleString(languageInfo(useI18nStore.getState().language).locale) })}
                </p>
              </div>
            </div>

            <div>
              {!canGenerate ? (
                <div className="nm-empty">
                  {tt("auto.295f74c3")}
                </div>
              ) : (
                <div className="nm-grid" aria-live="polite">
                  {results.map((r, i) => {
                    const name = fullName(r)
                    const isPinned = pinned.includes(name)
                    return (
                      <div key={r.key} className="nm-card" data-pinned={isPinned} style={{ animationDelay: `${i * 40}ms` }}>
                        <div>
                          <div className={`nm-name ${spinning ? 'nm-name--slot' : ''}`}>{name}</div>
                          <div className="nm-src">{sourceOf(r)}</div>
                        </div>
                        <div className="nm-actions">
                          <button type="button" className="nm-icon" title={tt("auto.15bb6a76")} aria-label={tt("auto.15bb6a76")} onClick={() => copy(name, r.key)}>
                            {copied === r.key ? <Check size={15} /> : <Copy size={15} />}
                          </button>
                          <button type="button" className="nm-icon" aria-pressed={isPinned} title={tt("auto.fe64bda1")} aria-label={tt("auto.fe64bda1")} onClick={() => togglePin(name)}>
                            {isPinned ? <PinOff size={15} /> : <Pin size={15} />}
                          </button>
                          {project && (
                            <button type="button" className="nm-icon" title={tt("auto.22283cd4")} aria-label={tt("auto.22283cd4")} onClick={() => setCharacterName(name)}>
                              <UserPlus size={15} />
                            </button>
                          )}
                          {mode === 'full' && (
                            <>
                              <span style={{ flex: 1 }} />
                              <button type="button" className="nm-icon" title={tt("auto.bd60e8fd")} aria-label={tt("auto.bd60e8fd")} onClick={() => rerollPart(r.key, 'first')}>
                                <RefreshCw size={14} />
                              </button>
                              <button type="button" className="nm-icon" style={{ font: '600 11px var(--font-sans)' }} title={tt("auto.e0ed8eeb")} aria-label={tt("auto.e0ed8eeb")} onClick={() => rerollPart(r.key, 'last')}>
                                S
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              {pinned.length > 0 && (
                <div className="nm-tray">
                  <div className="nm-tray-head">
                    <span>{tt("auto.c45e847f", undefined, { p0: pinned.length })}</span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="nm-btn" style={{ height: 30, fontSize: 12.5 }} onClick={() => copy(pinned.join('\n'), 'tray')}>
                        <Copy size={14} />
                        {tt("auto.15bb6a76")}
                      </button>
                      {project && (
                        <button type="button" className="nm-btn nm-btn--primary" style={{ height: 30, fontSize: 12.5 }} onClick={createAll}>
                          <UserPlus size={14} />
                          {tt("auto.3ef43d96")}
                        </button>
                      )}
                    </div>
                  </div>
                  <div>
                    {pinned.map((n) => (
                      <span key={n} className="nm-pin">
                        {n}
                        <button type="button" aria-label={tt("auto.7381a1f8", undefined, { p0: n })} onClick={() => togglePin(n)}>
                          <X size={12} />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'card' && <CharacterCardGenerator />}

        {tab === 'lists' && (
          <CustomListsManager
            lists={customNameLists}
            projectId={project?.metadata?.id || ''}
            onSaveList={async (list) => {
              const res = await saveCustomNameList(list)
              if (res) say(tt("auto.0648619d"))
              return Boolean(res)
            }}
            onDeleteList={async (id) => {
              const ok = await deleteCustomNameList(id)
              if (ok) say(tt("auto.01d35178"))
              return ok
            }}
            onToast={say}
          />
        )}

        {tab === 'database' && (
          <NameDatabaseView
            customNameLists={customNameLists}
            deletedBuiltinIds={deletedBuiltin}
            onDeleteBuiltin={deleteBuiltinWheelItem}
            onRestoreBuiltin={restoreBuiltinWheelItem}
            onRestoreAllBuiltin={restoreAllBuiltinWheelItems}
            onDeleteCustomItem={deleteCustomListItem}
            onAddSingleCustomName={addSingleCustomName}
            onUseAsCharacter={(name) => setCharacterName(name)}
            onToast={say}
          />
        )}
      </div>

      {characterName !== null && (
        <CharacterModal
          isOpen
          initialName={characterName}
          onClose={() => setCharacterName(null)}
          onSave={async (character) => {
            const saved = await saveCharacter(character)
            if (saved) {
              setCharacterName(null)
              say(tt("auto.24c04cdf"))
            }
            return saved
          }}
        />
      )}

      {toast && (
        <div className="nm-toast" role="status">
          {toast}
        </div>
      )}
    </div>
  )
}
