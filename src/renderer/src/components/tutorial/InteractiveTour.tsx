import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, Sparkles, X } from 'lucide-react'
import { useTutorialStore } from '../../store/tutorialStore'
import { useProjectStore } from '../../store/projectStore'
import { useUiStore } from '../../store/uiStore'
import { useSettingsStore } from '../../store/settingsStore'
import { useI18nStore, tt } from '../../i18n/i18nStore'
import { groupForSection } from '../shell/navGroups'

type L = { tr: string; en: string }

interface TourStep {
  id: string
  /** Chapter label shown above the title in long tours. */
  part?: L
  title: L
  body: L
  /** CSS selector of the element to spotlight. No target = centred card. */
  target?: string
  /** What the reader is asked to do. The step advances on its own once it happens. */
  task?: { text: L; done: () => boolean; subscribe: 'project' | 'ui' }
  /** Runs when the step opens, e.g. to put the app in the right view. */
  enter?: () => void
}

const project = () => useProjectStore.getState()
const ui = () => useUiStore.getState()

const LIBRARY_STEPS: TourStep[] = [
  {
    id: 'welcome',
    title: { get tr() { return tt("auto.00831d80") }, get en() { return tt("auto.00831d80") } },
    body: {
      get tr() { return tt("auto.ab917cb8") }, get en() { return tt("auto.ab917cb8") }
    }
  },
  {
    id: 'new',
    target: '[data-tour="lib-new-book"]',
    title: { get tr() { return tt("auto.ee4a2873") }, get en() { return tt("auto.ee4a2873") } },
    body: {
      get tr() { return tt("auto.92e18ad8") }, get en() { return tt("auto.92e18ad8") }
    }
  },
  {
    id: 'rail',
    target: '[data-tour="lib-rail"]',
    title: { get tr() { return tt("auto.72dddcd6") }, get en() { return tt("auto.72dddcd6") } },
    body: {
      get tr() { return tt("auto.4a14028f") }, get en() { return tt("auto.4a14028f") }
    }
  },
  {
    id: 'settings',
    target: '[data-tour="lib-settings"]',
    title: { get tr() { return tt("auto.e26cb640") }, get en() { return tt("auto.e26cb640") } },
    body: {
      get tr() { return tt("auto.63db481f") }, get en() { return tt("auto.63db481f") }
    }
  },
  {
    id: 'finish',
    title: { get tr() { return tt("auto.4f4229c7") }, get en() { return tt("auto.4f4229c7") } },
    body: {
      get tr() { return tt("auto.e6bdda21") }, get en() { return tt("auto.e6bdda21") }
    }
  }
]

const P = {
  write: { get tr() { return tt("auto.2cd4f759") }, get en() { return tt("auto.2cd4f759") } },
  world: { get tr() { return tt("auto.acc5f451") }, get en() { return tt("auto.acc5f451") } },
  plan: { get tr() { return tt("auto.0fff1f16") }, get en() { return tt("auto.0fff1f16") } },
  track: { get tr() { return tt("auto.da7b0cd9") }, get en() { return tt("auto.da7b0cd9") } },
  ship: { get tr() { return tt("auto.f177e995") }, get en() { return tt("auto.f177e995") } }
}

const BOOK_STEPS: TourStep[] = [
  {
    id: 'welcome',
    title: { get tr() { return tt("auto.c3a36ff1") }, get en() { return tt("auto.c3a36ff1") } },
    body: {
      get tr() { return tt("auto.9e826079") }, get en() { return tt("auto.9e826079") }
    },
    enter: () => project().setActiveSection('manuscript')
  },

  // ───── 1 · Writing
  {
    id: 'tree',
    part: P.write,
    target: '[data-tour="sidebar-manuscript"]',
    title: { get tr() { return tt("auto.ec2ae50e") }, get en() { return tt("auto.ec2ae50e") } },
    body: {
      get tr() { return tt("auto.d905016a") }, get en() { return tt("auto.d905016a") }
    },
    enter: () => project().setActiveSection('manuscript')
  },
  {
    id: 'editor',
    part: P.write,
    target: '[data-tour="editor-container"]',
    title: { get tr() { return tt("auto.29e2ac12") }, get en() { return tt("auto.29e2ac12") } },
    body: {
      get tr() { return tt("auto.e8cee78a") }, get en() { return tt("auto.e8cee78a") }
    }
  },
  {
    id: 'toolbar-format',
    part: P.write,
    target: '[data-tour="editor-toolbar"]',
    title: { get tr() { return tt("auto.2ca90f9e") }, get en() { return tt("auto.2ca90f9e") } },
    body: {
      get tr() { return tt("auto.7c0f0960") }, get en() { return tt("auto.7c0f0960") }
    }
  },
  {
    id: 'toolbar-insert',
    part: P.write,
    target: '[data-tour="editor-toolbar"]',
    title: { get tr() { return tt("auto.8384e262") }, get en() { return tt("auto.8384e262") } },
    body: {
      get tr() { return tt("auto.7e2de627") }, get en() { return tt("auto.7e2de627") }
    }
  },
  {
    id: 'view-modes',
    part: P.write,
    target: '[data-tour="editor-toolbar"]',
    title: { get tr() { return tt("auto.509d5ab6") }, get en() { return tt("auto.509d5ab6") } },
    body: {
      get tr() { return tt("auto.f486f7c5") }, get en() { return tt("auto.f486f7c5") },
    }
  },
  {
    id: 'scene-panel',
    part: P.write,
    target: '[data-tour="btn-context-panel"]',
    title: { get tr() { return tt("auto.1bf0ccf9") }, get en() { return tt("auto.1bf0ccf9") } },
    body: {
      get tr() { return tt("auto.6411e248") }, get en() { return tt("auto.6411e248") }
    },
    task: {
      text: { get tr() { return tt("auto.6e48ceed") }, get en() { return tt("auto.6e48ceed") } },
      done: () => ui().isContextPanelOpen,
      subscribe: 'ui'
    }
  },
  {
    id: 'search',
    part: P.write,
    title: { get tr() { return tt("auto.cdc9fea8") }, get en() { return tt("auto.cdc9fea8") } },
    body: {
      get tr() { return tt("auto.2d020244") }, get en() { return tt("auto.2d020244") }
    },
    enter: () => {
      if (ui().isContextPanelOpen) ui().toggleContextPanel()
    }
  },

  // ───── 2 · Story world
  {
    id: 'story',
    part: P.world,
    target: '[data-tour="nav-characters"]',
    title: { get tr() { return tt("auto.7dd3ef95") }, get en() { return tt("auto.7dd3ef95") } },
    body: {
      get tr() { return tt("auto.b4bfeaac") }, get en() { return tt("auto.b4bfeaac") }
    },
    task: {
      text: { get tr() { return tt("auto.642651fc") }, get en() { return tt("auto.642651fc") } },
      done: () => groupForSection(project().activeSection)?.id === 'characters',
      subscribe: 'project'
    }
  },
  {
    id: 'characters',
    part: P.world,
    title: { get tr() { return tt("auto.afb73f01") }, get en() { return tt("auto.afb73f01") } },
    body: {
      get tr() { return tt("auto.f867bf26") }, get en() { return tt("auto.f867bf26") }
    },
    enter: () => project().setActiveSection('characters')
  },
  {
    id: 'hub',
    part: P.world,
    target: '.hub-tabs',
    title: { get tr() { return tt("auto.d20d552e") }, get en() { return tt("auto.d20d552e") } },
    body: {
      get tr() { return tt("auto.12ed197d") }, get en() { return tt("auto.12ed197d") }
    },
    enter: () => {
      if (groupForSection(project().activeSection)?.id !== 'characters') project().setActiveSection('characters')
    }
  },
  {
    id: 'web',
    part: P.world,
    title: { get tr() { return tt("auto.516d3c00") }, get en() { return tt("auto.516d3c00") } },
    body: {
      get tr() { return tt("auto.477adabc") }, get en() { return tt("auto.477adabc") }
    },
    enter: () => project().setActiveSection('relationships')
  },
  {
    id: 'names-dice',
    part: P.world,
    title: { get tr() { return tt("auto.1bda309a") }, get en() { return tt("auto.1bda309a") } },
    body: {
      get tr() { return tt("auto.a1946ef9") }, get en() { return tt("auto.a1946ef9") }
    },
    enter: () => project().setActiveSection('wheels')
  },
  {
    id: 'cards',
    part: P.world,
    target: '[data-tour="nav-cards"]',
    title: { get tr() { return tt("auto.a3923188") }, get en() { return tt("auto.a3923188") } },
    body: {
      get tr() { return tt("auto.8b3aa16e") }, get en() { return tt("auto.8b3aa16e") }
    },
    enter: () => project().setActiveSection('cards')
  },
  {
    id: 'timeline',
    part: P.world,
    target: '[data-tour="nav-timeline"]',
    title: { get tr() { return tt("auto.17ebdb21") }, get en() { return tt("auto.17ebdb21") } },
    body: {
      get tr() { return tt("auto.a99a131c") }, get en() { return tt("auto.a99a131c") }
    },
    enter: () => project().setActiveSection('timeline')
  },

  // ───── 3 · Planning
  {
    id: 'views',
    part: P.plan,
    target: '[data-tour="view-switcher"]',
    title: { get tr() { return tt("auto.a915ab50") }, get en() { return tt("auto.a915ab50") } },
    body: {
      get tr() { return tt("auto.f86f3438") }, get en() { return tt("auto.f86f3438") }
    },
    enter: () => project().setActiveSection('manuscript')
  },
  {
    id: 'storyboard',
    part: P.plan,
    title: { get tr() { return tt("auto.6d40ad7c") }, get en() { return tt("auto.6d40ad7c") } },
    body: {
      get tr() { return tt("auto.639a2803") }, get en() { return tt("auto.639a2803") }
    },
    enter: () => project().setActiveSection('storyboard')
  },

  // ───── 4 · Tracking and safety
  {
    id: 'insights-intro',
    part: P.track,
    target: '[data-tour="nav-insights"]',
    title: { get tr() { return tt("auto.a4d79c91") }, get en() { return tt("auto.a4d79c91") } },
    body: {
      get tr() { return tt("auto.f823e887") }, get en() { return tt("auto.f823e887") }
    },
    task: {
      text: { get tr() { return tt("auto.aad1fa05") }, get en() { return tt("auto.aad1fa05") } },
      done: () => project().activeSection === 'insights',
      subscribe: 'project'
    }
  },
  {
    id: 'insights-tabs',
    part: P.track,
    title: { get tr() { return tt("auto.a5d55f70") }, get en() { return tt("auto.a5d55f70") } },
    body: {
      get tr() { return tt("auto.839fdf66") }, get en() { return tt("auto.839fdf66") }
    },
    enter: () => project().setActiveSection('insights')
  },
  {
    id: 'history',
    part: P.track,
    target: '[data-tour="nav-history"]',
    title: { get tr() { return tt("auto.20bf388e") }, get en() { return tt("auto.20bf388e") } },
    body: {
      get tr() { return tt("auto.4304616f") }, get en() { return tt("auto.4304616f") }
    },
    enter: () => project().setActiveSection('snapshots')
  },
  {
    id: 'ai',
    part: P.track,
    target: '[data-tour="nav-ai"]',
    title: { get tr() { return tt("auto.ef2605f2") }, get en() { return tt("auto.ef2605f2") } },
    body: {
      get tr() { return tt("auto.848620c5") }, get en() { return tt("auto.848620c5") }
    },
    task: {
      text: { get tr() { return tt("auto.32536c9b") }, get en() { return tt("auto.32536c9b") } },
      done: () => ui().isAiPanelOpen || useSettingsStore.getState().settings?.ai?.enabled === false,
      subscribe: 'ui'
    },
    enter: () => project().setActiveSection('manuscript')
  },

  // ───── 5 · Getting it out
  {
    id: 'export',
    part: P.ship,
    title: { get tr() { return tt("auto.3c61376a") }, get en() { return tt("auto.3c61376a") } },
    body: {
      get tr() { return tt("auto.c89934ae") }, get en() { return tt("auto.c89934ae") }
    },
    enter: () => project().setActiveSection('export')
  },
  {
    id: 'theme',
    part: P.ship,
    target: '[data-tour="btn-theme"]',
    title: { get tr() { return tt("auto.ae7122db") }, get en() { return tt("auto.ae7122db") } },
    body: {
      get tr() { return tt("auto.b8d77053") }, get en() { return tt("auto.b8d77053") }
    },
    enter: () => project().setActiveSection('manuscript')
  },
  {
    id: 'palette',
    part: P.ship,
    title: { get tr() { return tt("auto.6a5332f3") }, get en() { return tt("auto.6a5332f3") } },
    body: {
      get tr() { return tt("auto.277d7311") }, get en() { return tt("auto.277d7311") }
    },
    task: {
      text: { get tr() { return tt("auto.9e3f613d") }, get en() { return tt("auto.9e3f613d") } },
      done: () => ui().isCommandPaletteOpen,
      subscribe: 'ui'
    }
  },
  {
    id: 'shortcuts',
    part: P.ship,
    title: { get tr() { return tt("auto.9987ac54") }, get en() { return tt("auto.9987ac54") } },
    body: {
      get tr() { return tt("auto.29df6463") }, get en() { return tt("auto.29df6463") }
    },
    enter: () => {
      if (ui().isCommandPaletteOpen) ui().closeCommandPalette()
    }
  },
  {
    id: 'finish',
    title: { get tr() { return tt("auto.b90d5695") }, get en() { return tt("auto.b90d5695") } },
    body: {
      get tr() { return tt("auto.fb68b444") }, get en() { return tt("auto.fb68b444") }
    },
    enter: () => project().setActiveSection('manuscript')
  }
]

const CSS = `
.tr-spot { position: fixed; z-index: 500; border-radius: 12px; pointer-events: none;
  box-shadow: 0 0 0 1.5px var(--text-main), 0 0 0 5px rgba(255,255,255,.07), 0 0 0 9999px rgba(8, 7, 6, .62);
  transition: left .3s cubic-bezier(.16,1,.3,1), top .3s cubic-bezier(.16,1,.3,1), width .3s cubic-bezier(.16,1,.3,1), height .3s cubic-bezier(.16,1,.3,1); }
.tr-dim { position: fixed; inset: 0; z-index: 499; background: rgba(8,7,6,.62); backdrop-filter: blur(2px); pointer-events: auto; animation: trFade .2s ease both; }
.tr-card { position: fixed; z-index: 501; width: min(372px, calc(100vw - 24px)); padding: 22px 22px 16px;
  background: var(--bg-surface); border: 1px solid var(--border-strong); border-radius: 14px;
  box-shadow: 0 28px 70px -18px rgba(0,0,0,.65); color: var(--text-main); animation: trIn .26s cubic-bezier(.16,1,.3,1) both; }
.tr-card--center { width: min(440px, calc(100vw - 24px)); padding: 30px 30px 20px; }
.tr-card--center h2 { font-size: 28px; }
.tr-mark { display: grid; place-items: center; width: 34px; height: 34px; margin-bottom: 16px; border-radius: 9px;
  border: 1px solid var(--border-strong); background: var(--bg-card); color: var(--text-main); }
.tr-card h2 { margin: 0; padding-right: 26px; font: 600 22px/1.18 var(--font-display); letter-spacing: -0.015em; }
.tr-card p { margin: 10px 0 0; font: 400 13.5px/1.6 var(--font-sans); color: var(--text-muted); }
.tr-task { display: flex; align-items: center; gap: 10px; margin-top: 16px; padding: 10px 12px; border-radius: 9px;
  background: var(--bg-canvas); border: 1px solid var(--border-strong); font: 600 12.5px var(--font-sans); color: var(--text-main); }
.tr-task-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--text-main); flex-shrink: 0; animation: trPulse 1.4s ease-in-out infinite; }
.tr-task--done { border-color: var(--severity-low); }
.tr-task--done .tr-task-dot { animation: none; background: var(--severity-low); }
.tr-task--done svg { color: var(--severity-low); }
.tr-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 20px; }
.tr-dots { display: flex; align-items: center; gap: 5px; min-width: 0; }
.tr-dots i { width: 5px; height: 5px; border-radius: 50%; background: var(--border-strong); transition: width .2s ease, background-color .2s ease; }
.tr-dots i[data-on='true'] { background: var(--text-main); }
.tr-dots i[data-cur='true'] { width: 16px; border-radius: 3px; }
.tr-btn { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 13px; border-radius: 8px; font: 600 12.5px var(--font-sans);
  border: 1px solid var(--border-strong); background: transparent; color: var(--text-main); cursor: pointer;
  transition: background-color .15s ease, border-color .15s ease; }
.tr-btn:hover { background: var(--bg-surface-hover); }
.tr-btn:focus-visible, .tr-x:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.tr-btn--primary { background: var(--accent); color: var(--accent-contrast); border-color: transparent; }
.tr-btn--primary:hover { background: var(--accent-hover); }
.tr-x { position: absolute; top: 12px; right: 12px; width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center;
  border: 0; border-radius: 7px; background: transparent; color: var(--text-muted); cursor: pointer; }
.tr-x:hover { background: var(--bg-surface-hover); color: var(--text-main); }
.tr-part { margin-bottom: 8px; font: 600 11.5px var(--font-sans); color: var(--text-faint); }
.tr-bar { display: block; width: 88px; height: 4px; border-radius: 2px; background: var(--border-strong); overflow: hidden; }
.tr-bar i { display: block; height: 100%; border-radius: 2px; background: var(--text-main); transition: width .3s cubic-bezier(.16,1,.3,1); }
.tr-count { font: 500 11.5px var(--font-sans); color: var(--text-faint); white-space: nowrap; }
.tr-hint { margin-top: 12px; font: 400 11px var(--font-sans); color: var(--text-faint); }
.tr-hint kbd { font: inherit; padding: 0 4px; border-radius: 3px; border: 1px solid var(--border-strong); color: var(--text-muted); }
@keyframes trIn { from { opacity: 0; transform: translateY(8px) scale(.99) } to { opacity: 1; transform: none } }
@keyframes trFade { from { opacity: 0 } to { opacity: 1 } }
@keyframes trPulse { 0%,100% { opacity: .35 } 50% { opacity: 1 } }
@media (prefers-reduced-motion: reduce) { .tr-card, .tr-dim { animation: none; } .tr-spot { transition: none; } .tr-task-dot { animation: none; } }
`

const MARGIN = 12

export const InteractiveTour: React.FC = () => {
  const { isOpen, closeTutorial, currentStep, setStep } = useTutorialStore()
  const language = useI18nStore((s) => s.language)
  const isTr = language === 'tr'
  const hasProject = useProjectStore((s) => Boolean(s.project))

  const steps = hasProject ? BOOK_STEPS : LIBRARY_STEPS
  const index = Math.min(currentStep, steps.length - 1)
  const step = steps[index]
  const isFirst = index === 0
  const isLast = index === steps.length - 1

  const [rect, setRect] = useState<DOMRect | null>(null)
  const [taskDone, setTaskDone] = useState(false)
  const cardRef = useRef<HTMLDivElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)
  const [cardPos, setCardPos] = useState<{ left: number; top: number } | null>(null)

  const pick = useCallback((v: L) => (v.tr), [isTr])

  const finish = useCallback(() => {
    if (useUiStore.getState().isCommandPaletteOpen) useUiStore.getState().closeCommandPalette()
    closeTutorial()
  }, [closeTutorial])

  const go = useCallback(
    (delta: number) => {
      const next = index + delta
      if (next < 0) return
      if (next >= steps.length) return finish()
      setStep(next)
    },
    [index, steps.length, setStep, finish]
  )

  // Run the step's setup, and reset the task state.
  useEffect(() => {
    if (!isOpen) return
    setTaskDone(false)
    step.enter?.()
  }, [isOpen, step])

  // Watch for the task being completed and move on.
  useEffect(() => {
    if (!isOpen || !step.task) return
    const task = step.task
    let advanced = false
    const check = () => {
      if (advanced || !task.done()) return
      advanced = true
      setTaskDone(true)
      window.setTimeout(() => go(1), 650)
    }
    const unsub = task.subscribe === 'project' ? useProjectStore.subscribe(check) : useUiStore.subscribe(check)
    check()
    return unsub
  }, [isOpen, step, go])

  // Locate the target and keep the frame glued to it. The element may still be mounting, animating
  // (sidebar, panels) or scrolling, so the rect is re-measured every frame instead of once.
  useLayoutEffect(() => {
    if (!isOpen) return
    if (!step.target) {
      setRect(null)
      return
    }
    let cancelled = false
    let raf = 0
    let missingSince = 0
    let scrolled = false
    const selector = step.target

    const measure = () => {
      if (cancelled) return
      const el = document.querySelector(selector) as HTMLElement | null
      const r = el?.getBoundingClientRect()
      if (el && r && r.width > 0 && r.height > 0) {
        missingSince = 0
        if (!scrolled) {
          scrolled = true
          el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
        }
        setRect((prev) =>
          prev && Math.abs(prev.left - r.left) < 0.5 && Math.abs(prev.top - r.top) < 0.5 &&
          Math.abs(prev.width - r.width) < 0.5 && Math.abs(prev.height - r.height) < 0.5
            ? prev
            : r
        )
      } else {
        if (!missingSince) missingSince = performance.now()
        // Give the view up to ~2s to appear, then fall back to a centred card.
        if (performance.now() - missingSince > 2000) setRect(null)
      }
      raf = requestAnimationFrame(measure)
    }
    raf = requestAnimationFrame(measure)
    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
    }
  }, [isOpen, step, hasProject])

  // Place the card next to the target, or in the middle when there is none.
  useLayoutEffect(() => {
    if (!isOpen) return
    const card = cardRef.current
    const w = card?.offsetWidth || 380
    const h = card?.offsetHeight || 220
    const vw = window.innerWidth
    const vh = window.innerHeight
    if (!rect) {
      setCardPos({ left: Math.round((vw - w) / 2), top: Math.round((vh - h) / 2) })
      return
    }
    const room = { right: vw - rect.right, left: rect.left, bottom: vh - rect.bottom, top: rect.top }
    let left = rect.left
    let top = rect.bottom + MARGIN
    if (room.right >= w + MARGIN * 2) {
      left = rect.right + MARGIN
      top = rect.top
    } else if (room.bottom >= h + MARGIN * 2) {
      left = rect.left
      top = rect.bottom + MARGIN
    } else if (room.top >= h + MARGIN * 2) {
      left = rect.left
      top = rect.top - h - MARGIN
    } else if (room.left >= w + MARGIN * 2) {
      left = rect.left - w - MARGIN
      top = rect.top
    } else {
      left = (vw - w) / 2
      top = vh - h - MARGIN * 2
    }
    setCardPos({
      left: Math.round(Math.max(MARGIN, Math.min(left, vw - w - MARGIN))),
      top: Math.round(Math.max(MARGIN, Math.min(top, vh - h - MARGIN)))
    })
  }, [isOpen, rect, step, taskDone, isTr])

  // Keyboard: Esc leaves, arrows move.
  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        finish()
      } else if (e.key === 'ArrowRight' && !(e.target as HTMLElement)?.closest?.('input, textarea, [contenteditable="true"]')) {
        go(1)
      } else if (e.key === 'ArrowLeft' && !(e.target as HTMLElement)?.closest?.('input, textarea, [contenteditable="true"]')) {
        go(-1)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [isOpen, go, finish])

  useEffect(() => {
    if (isOpen && !step.task) nextRef.current?.focus({ preventScroll: true })
  }, [isOpen, step])


  if (!isOpen) return null

  const pad = 6
  // Keep the frame inside the window, even for targets that are larger than the viewport.
  const spot = rect
    ? (() => {
        const left = Math.max(4, rect.left - pad)
        const top = Math.max(4, rect.top - pad)
        const right = Math.min(window.innerWidth - 4, rect.right + pad)
        const bottom = Math.min(window.innerHeight - 4, rect.bottom + pad)
        return { left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) }
      })()
    : null
  const centered = !rect
  return (
    <>
      <style>{CSS}</style>
      {spot ? (
        <div className="tr-spot" aria-hidden="true" style={spot} />
      ) : (
        <div className="tr-dim" aria-hidden="true" onClick={(e) => e.stopPropagation()} />
      )}

      <div
        ref={cardRef}
        className={`tr-card${centered ? ' tr-card--center' : ''}`}
        role="dialog"
        aria-modal="false"
        aria-labelledby="tr-title"
        style={{ left: cardPos?.left ?? -9999, top: cardPos?.top ?? -9999 }}
      >
        <button type="button" className="tr-x" onClick={finish} aria-label={tt("auto.e95d1bfb")}>
          <X size={16} />
        </button>

        {centered && (
          <span className="tr-mark" aria-hidden="true">
            <Sparkles size={16} />
          </span>
        )}
        {step.part && <div className="tr-part">{pick(step.part)}</div>}
        <h2 id="tr-title">{pick(step.title)}</h2>
        <p>{pick(step.body)}</p>

        {step.task && (
          <div className={`tr-task ${taskDone ? 'tr-task--done' : ''}`} role="status" aria-live="polite">
            {taskDone ? <Check size={14} /> : <span className="tr-task-dot" />}
            {taskDone ? (tt("auto.e32c4fee")) : pick(step.task.text)}
          </div>
        )}

        <div className="tr-row">
          <div
            className="tr-dots"
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={steps.length}
            aria-valuenow={index + 1}
            aria-label={`${index + 1} / ${steps.length}`}
          >
            {steps.length > 14 ? (
              <>
                <span className="tr-bar"><i style={{ width: `${((index + 1) / steps.length) * 100}%` }} /></span>
                <span className="tr-count">{index + 1} / {steps.length}</span>
              </>
            ) : (
              steps.map((st, i) => <i key={st.id} data-on={i <= index} data-cur={i === index} />)
            )}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {!isFirst && (
              <button type="button" className="tr-btn" onClick={() => go(-1)}>
                <ArrowLeft size={14} />
                {tt("auto.09223f7d")}
              </button>
            )}
            <button ref={nextRef} type="button" className={`tr-btn ${step.task && !taskDone ? '' : 'tr-btn--primary'}`} onClick={() => go(1)}>
              {isLast ? (tt("auto.b6995658")) : step.task && !taskDone ? (tt("auto.04330862")) : tt("auto.6622299c")}
              {!isLast && <ArrowRight size={14} />}
            </button>
          </div>
        </div>
        <div className="tr-hint">
          <kbd>Esc</kbd> {tt("auto.d3bbffc2")} · <kbd>←</kbd> <kbd>→</kbd> {tt("auto.dc10ce19")}
        </div>
      </div>
    </>
  )
}
