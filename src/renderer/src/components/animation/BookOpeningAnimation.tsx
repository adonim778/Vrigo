import React, { useCallback, useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { tt } from '../../i18n/i18nStore'
import { NewlyCreatedProjectOpeningInfo } from '../../store/uiStore'
import { useSettingsStore } from '../../store/settingsStore'
import { BookCover, LEATHER_PALETTES } from '../library/BookCover'

interface BookOpeningAnimationProps {
  info: NewlyCreatedProjectOpeningInfo
  onComplete: () => void
}

/** Total run time. Every CSS delay below fits inside it. */
const DURATION_MS = 3200

const CSS = `
.bo-root { position: fixed; inset: 0; z-index: 400; display: flex; align-items: center; justify-content: center;
  background: var(--bg-canvas); animation: boRoot ${DURATION_MS}ms linear both; }
.bo-stage { perspective: 1600px; }
.bo-book { position: relative; width: 240px; height: 360px; transform-style: preserve-3d;
  animation: boBook ${DURATION_MS}ms cubic-bezier(.4,0,.2,1) both; }
.bo-page { position: absolute; inset: 0; border-radius: 2px 5px 5px 2px; background: #f1ece0; color: #1c1b19;
  display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 0 34px; gap: 14px;
  box-shadow: inset 8px 0 14px -8px rgba(0,0,0,.28); }
.bo-page-title { font: 500 25px/1.15 var(--font-display); letter-spacing: -0.01em; opacity: 0; animation: boText 700ms ease-out 1500ms both; overflow-wrap: anywhere; }
.bo-page-rule { width: 36px; height: 1px; background: #1c1b19; opacity: 0; animation: boRule 500ms ease-out 1700ms both; }
.bo-page-author { font: italic 400 14px var(--font-serif); opacity: 0; animation: boText 700ms ease-out 1800ms both; color: #55514a; }
.bo-cover { position: absolute; inset: 0; transform-origin: left center; transform-style: preserve-3d;
  animation: boCover 1100ms cubic-bezier(.65,0,.25,1) 750ms both; }
.bo-face { position: absolute; inset: 0; backface-visibility: hidden; -webkit-backface-visibility: hidden; border-radius: 2px 5px 5px 2px; overflow: hidden; }
.bo-face--back { transform: rotateY(180deg); background: var(--bg-surface-active); }
.bo-shadow { position: absolute; left: 6%; right: 6%; bottom: -34px; height: 26px; border-radius: 50%;
  background: radial-gradient(ellipse at center, rgba(0,0,0,.5), transparent 70%); filter: blur(6px); animation: boShadow ${DURATION_MS}ms ease both; }
.bo-controls { position: absolute; left: 0; right: 0; bottom: 28px; display: flex; justify-content: center; gap: 10px; opacity: 0; animation: boFade 400ms ease-out 500ms both; }
.bo-btn { display: inline-flex; align-items: center; gap: 8px; height: 34px; padding: 0 14px; border-radius: 999px;
  border: 1px solid var(--border-strong); background: var(--bg-surface); color: var(--text-muted); font: 500 12.5px var(--font-sans); cursor: pointer; }
.bo-btn:hover { color: var(--text-main); background: var(--bg-surface-hover); }
.bo-btn:focus-visible { outline: none; box-shadow: var(--focus-ring); }
@keyframes boRoot { 0%,88% { opacity: 1 } 100% { opacity: 0 } }
@keyframes boBook {
  0% { opacity: 0; transform: translateY(26px) rotateX(8deg) rotateY(-24deg) scale(.92); }
  22% { opacity: 1; transform: translateY(0) rotateX(0) rotateY(-14deg) scale(1); }
  52% { transform: translateX(120px) rotateY(0) scale(1); }
  84% { transform: translateX(120px) rotateY(0) scale(1); }
  100% { transform: translateX(120px) rotateY(0) scale(1.35); }
}
@keyframes boCover { from { transform: rotateY(0); } to { transform: rotateY(-172deg); } }
@keyframes boText { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
@keyframes boRule { from { opacity: 0; transform: scaleX(0); } to { opacity: .6; transform: scaleX(1); } }
@keyframes boFade { from { opacity: 0 } to { opacity: 1 } }
@keyframes boShadow { 0% { opacity: 0 } 25% { opacity: 1 } 100% { opacity: .6 } }
@media (max-width: 560px) { .bo-book { transform-origin: center; } }
`

export const BookOpeningAnimation: React.FC<BookOpeningAnimationProps> = ({ info, onComplete }) => {
  const animationsEnabled = useSettingsStore((s) => s.settings?.animationsEnabled)
  const setAnimationsEnabled = useSettingsStore((s) => s.setAnimationsEnabled)
  const completedRef = useRef(false)
  const key = info.cover?.color || 'noir'
  const backColor = key.startsWith('#') ? key : LEATHER_PALETTES[key]?.base || '#1c1b19'
  const skipRef = useRef<HTMLButtonElement>(null)

  const finish = useCallback(() => {
    if (completedRef.current) return
    completedRef.current = true
    onComplete()
  }, [onComplete])

  useEffect(() => {
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (animationsEnabled === false || prefersReduced) {
      finish()
      return
    }
    skipRef.current?.focus()
    const timer = window.setTimeout(finish, DURATION_MS)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        finish()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('keydown', onKey)
    }
    // run once per opening
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (completedRef.current) return null

  const disableForever = () => {
    void setAnimationsEnabled(false)
    finish()
  }

  return (
    <div className="bo-root" role="dialog" aria-modal="true" aria-label={tt("auto.18547c96")}>
      <style>{CSS}</style>

      <div className="bo-stage">
        <div className="bo-book" aria-hidden="true">
          <div className="bo-page">
            <div className="bo-page-title">{info.title}</div>
            <div className="bo-page-rule" />
            {info.author && <div className="bo-page-author">{info.author}</div>}
          </div>
          <div className="bo-cover">
            <div className="bo-face">
              <BookCover title={info.title} author={info.author} cover={info.cover} id={info.id} width="240px" height="360px" />
            </div>
            <div className="bo-face bo-face--back" style={{ background: backColor }} />
          </div>
          <div className="bo-shadow" />
        </div>
      </div>

      <div className="bo-controls">
        <button ref={skipRef} type="button" className="bo-btn" onClick={finish}>
          <X size={14} />
          {tt("auto.04330862")}
        </button>
        <button type="button" className="bo-btn" onClick={disableForever}>
          {tt("auto.d55d8748")}
        </button>
      </div>
    </div>
  )
}
