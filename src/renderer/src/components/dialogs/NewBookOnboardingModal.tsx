import React from 'react'
import { X } from 'lucide-react'
import { useUiStore } from '../../store/uiStore'
import { useTutorialStore } from '../../store/tutorialStore'
import { tt } from '../../i18n/i18nStore'

const CSS = `
.ob-card { position: fixed; right: 20px; bottom: 20px; z-index: 300; width: min(340px, calc(100vw - 24px)); padding: 16px 16px 14px;
  background: var(--bg-surface); border: 1px solid var(--border-strong); border-radius: 14px; box-shadow: 0 24px 60px -16px rgba(0,0,0,.7);
  color: var(--text-main); animation: obIn .26s cubic-bezier(.16,1,.3,1); }
.ob-card h2 { margin: 0; font: 500 19px/1.25 var(--font-display); letter-spacing: -0.01em; padding-right: 28px; }
.ob-card p { margin: 6px 0 0; font: 400 13px/1.5 var(--font-sans); color: var(--text-muted); }
.ob-row { display: flex; gap: 8px; margin-top: 14px; }
.ob-btn { height: 32px; padding: 0 14px; border-radius: 8px; font: 600 12.5px var(--font-sans); cursor: pointer; border: 1px solid var(--border-strong); background: transparent; color: var(--text-main); }
.ob-btn:hover { background: var(--bg-surface-hover); }
.ob-btn--primary { background: var(--accent); color: var(--accent-contrast); border-color: transparent; }
.ob-btn--primary:hover { background: var(--accent-hover); }
.ob-btn:focus-visible, .ob-x:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.ob-x { position: absolute; top: 10px; right: 10px; width: 26px; height: 26px; display: inline-flex; align-items: center; justify-content: center; border: 0; border-radius: 7px; background: transparent; color: var(--text-muted); cursor: pointer; }
.ob-x:hover { background: var(--bg-surface-hover); color: var(--text-main); }
@keyframes obIn { from { opacity: 0; transform: translateY(10px) } to { opacity: 1; transform: none } }
@media (prefers-reduced-motion: reduce) { .ob-card { animation: none; } }
`

/** A small, non-blocking offer shown after a project is created. */
export const NewBookOnboardingModal: React.FC = () => {
  const { isOnboardingModalOpen, onboardingProjectId, closeOnboardingModal } = useUiStore()
  const { openTutorial } = useTutorialStore()

  if (!isOnboardingModalOpen || !onboardingProjectId) return null

  const remember = () => {
    try {
      localStorage.setItem('vrigo_onboarding_shown_' + onboardingProjectId, 'true')
    } catch {
      /* storage unavailable: the offer may show again, which is harmless */
    }
    closeOnboardingModal()
  }

  return (
    <div className="ob-card" role="dialog" aria-labelledby="ob-title">
      <style>{CSS}</style>
      <button type="button" className="ob-x" onClick={remember} aria-label={tt("auto.05a86eba")}>
        <X size={15} />
      </button>
      <h2 id="ob-title">{tt("auto.e64e5fa3")}</h2>
      <p>
        {tt("auto.6d72f3fb")}
      </p>
      <div className="ob-row">
        <button
          type="button"
          className="ob-btn ob-btn--primary"
          onClick={() => {
            remember()
            openTutorial(0)
          }}
        >
          {tt("auto.e67655d8")}
        </button>
        <button type="button" className="ob-btn" onClick={remember}>
          {tt("auto.ebd2086a")}
        </button>
      </div>
    </div>
  )
}
