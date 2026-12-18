import React, { useEffect, useState } from 'react'
import { useTranslation } from '../../i18n/i18nStore'
import { useSettingsStore } from '../../store/settingsStore'
import { AiModeChooser, useAiMode, type AiMode } from '../settings/AiModeChooser'

const DONE_KEY = 'vrigo_ai_choice_made'

/**
 * Asked once, on a fresh install only: an existing library means the writer has already
 * settled how they use the app.
 */
export const FirstRunAiChoice: React.FC = () => {
  const { t } = useTranslation()
  const { mode, choose, error } = useAiMode()
  const [show, setShow] = useState(false)
  const [picked, setPicked] = useState<AiMode>('off')

  useEffect(() => {
    if (localStorage.getItem(DONE_KEY)) return
    let alive = true
    window.vrigoApi
      ?.getSettings()
      .then((res) => {
        if (alive && res.success && res.data && (res.data.recentProjects || []).length === 0) setShow(true)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  if (!show) return null

  const finish = async () => {
    await choose(picked)
    if (picked === 'own') await useSettingsStore.getState().updateAi({ enabled: false })
    localStorage.setItem(DONE_KEY, 'true')
    setShow(false)
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="first-run-title"
      data-testid="first-run-ai"
      style={{ position: 'fixed', inset: 0, zIndex: 1200, display: 'grid', placeItems: 'center', padding: 24, background: 'var(--bg-canvas)', color: 'var(--text-main)', overflowY: 'auto' }}
    >
      <div style={{ width: 'min(520px, 100%)' }}>
        <h1 id="first-run-title" style={{ margin: '0 0 10px', fontFamily: 'var(--font-display)', fontSize: 34, fontWeight: 500, letterSpacing: '-0.02em', lineHeight: 1.12 }}>
          {t('firstRun.title')}
        </h1>
        <p style={{ margin: '0 0 28px', fontSize: 14, lineHeight: 1.6, color: 'var(--text-muted)' }}>{t('firstRun.body')}</p>
        <AiModeChooser mode={picked} onChoose={setPicked} error={error} />
        <button
          type="button"
          data-testid="first-run-continue"
          onClick={() => void finish()}
          style={{ marginTop: 28, height: 40, padding: '0 20px', borderRadius: 9, border: 0, background: 'var(--accent)', color: 'var(--accent-contrast)', font: '600 13.5px var(--font-sans)', cursor: 'pointer' }}
        >
          {t(mode === 'own' || picked === 'own' ? 'firstRun.continueOwn' : 'firstRun.continue')}
        </button>
      </div>
    </div>
  )
}
