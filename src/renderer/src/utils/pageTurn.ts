import { flushSync } from 'react-dom'
import { setSectionTransition } from '../store/projectStore'
import { sectionDirection } from '../hooks/useDirection'
import { useUiStore } from '../store/uiStore'

/**
 * Screen changes turn like a page. Falls back to an instant switch when the browser has no
 * View Transitions, when animations are off, or when the user asked for reduced motion.
 */
let clearTimer = 0
let generation = 0

export function installPageTurn() {
  setSectionTransition((from, to, commit) => {
    const root = document.documentElement
    const doc = document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } }
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!doc.startViewTransition || reduced || root.getAttribute('data-animations') === 'false') {
      commit()
      return
    }
    root.setAttribute('data-vt', sectionDirection(from, to) ?? 'right')
    root.setAttribute('data-vt-run', '')
    const mine = ++generation
    const t = doc.startViewTransition(() => {
      flushSync(commit)
    })
    // Keep the flag a little past the turn: the entrance animations of the new screen are muted by it,
    // and lifting it while they could still be mid-way would make them play again.
    if (clearTimer) window.clearTimeout(clearTimer)
    const clear = () => {
      // A newer turn may already be running (quick clicks skip the older one): it owns the flags now.
      if (mine !== generation) return
      root.removeAttribute('data-vt-run')
      if (clearTimer) window.clearTimeout(clearTimer)
      clearTimer = window.setTimeout(() => root.removeAttribute('data-vt'), 1500)
    }
    // A transition can be skipped or aborted (quick clicks, hidden window); none of that is an error for the user.
    const quiet = () => {}
    ;(t as unknown as { ready?: Promise<void>; updateCallbackDone?: Promise<void> }).ready?.catch(quiet)
    ;(t as unknown as { ready?: Promise<void>; updateCallbackDone?: Promise<void> }).updateCallbackDone?.catch(quiet)
    t.finished.then(clear, clear)
  })
}

/** Keeps <html data-motion / data-intensity> in step with the chosen pack, and remembers where the user last pressed. */
export function installMotion() {
  const root = document.documentElement
  const apply = () => {
    const { motionPack, motionIntensity, motionSpeed } = useUiStore.getState()
    root.setAttribute('data-motion', motionPack)
    root.setAttribute('data-intensity', motionIntensity)
    root.style.setProperty('--motion-speed', String(motionSpeed))
  }
  apply()
  useUiStore.subscribe(apply)
  window.addEventListener(
    'pointerdown',
    (e) => {
      root.style.setProperty('--vt-x', `${e.clientX}px`)
      root.style.setProperty('--vt-y', `${e.clientY}px`)
    },
    true
  )
}
