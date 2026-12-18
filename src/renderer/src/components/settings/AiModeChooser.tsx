import React, { useCallback, useEffect, useState } from 'react'
import { useSettingsStore } from '../../store/settingsStore'
import { useTranslation } from '../../i18n/i18nStore'

/** How the writer uses AI: not at all, the built-in assistant, or their own AI app over MCP. */
export type AiMode = 'off' | 'inapp' | 'own'

const mcp = () => (window as any).vrigoApi?.mcp

export function useAiMode() {
  const aiEnabled = useSettingsStore((s) => s.settings?.ai?.enabled !== false)
  const [mcpEnabled, setMcpEnabled] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    mcp()
      ?.getStatus()
      .then((res: any) => {
        if (alive && res?.success) setMcpEnabled(res.data.enabled)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  const mode: AiMode = mcpEnabled ? 'own' : aiEnabled ? 'inapp' : 'off'

  const choose = useCallback(async (next: AiMode) => {
    setError(null)
    try {
      const wantMcp = next === 'own'
      if (mcp()) {
        const res = await mcp().setEnabled(wantMcp)
        if (!res?.success) throw new Error(res?.error || 'MCP')
        setMcpEnabled(res.data.enabled)
      }
      if (next !== 'own') await useSettingsStore.getState().updateAi({ enabled: next === 'inapp' })
    } catch (err: any) {
      setError(err?.message || String(err))
    }
  }, [])

  return { mode, choose, error }
}

const CSS = `
.aim { display: flex; flex-direction: column; }
.aim-q { margin: 0 0 8px; font-size: 13px; color: var(--text-muted); }
.aim-row { display: flex; gap: 14px; align-items: flex-start; padding: 16px 0; border-top: 1px solid var(--border-subtle); cursor: pointer; }
.aim-row:last-of-type { border-bottom: 1px solid var(--border-subtle); }
.aim-row input[type='radio'] { appearance: none; -webkit-appearance: none; margin: 1px 0 0; width: 18px; height: 18px; flex-shrink: 0; border-radius: 50%;
  border: 1.5px solid var(--border-strong); background: transparent; cursor: pointer; transition: border-color .15s ease, border-width .15s ease; }
.aim-row input[type='radio']:checked { border: 6px solid var(--text-main); }
.aim-row input[type='radio']:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.aim-row:hover input[type='radio']:not(:checked) { border-color: var(--text-muted); }
.aim-name { display: block; font-size: 14px; font-weight: 600; color: var(--text-main); }
.aim-desc { display: block; margin-top: 3px; font-size: 12.5px; line-height: 1.5; color: var(--text-muted); }
.aim-keep { display: flex; align-items: center; gap: 10px; margin-top: 16px; font-size: 13px; color: var(--text-main); cursor: pointer; }
.aim-error { margin-top: 10px; font-size: 12.5px; color: var(--text-main); }
`

export const AiModeChooser: React.FC<{
  mode: AiMode
  onChoose: (mode: AiMode) => void
  error?: string | null
  /** Settings offers to keep the built-in assistant on next to an external one; first run does not. */
  showKeepInApp?: boolean
}> = ({ mode, onChoose, error, showKeepInApp }) => {
  const { t } = useTranslation()
  const aiEnabled = useSettingsStore((s) => s.settings?.ai?.enabled !== false)
  const updateAi = useSettingsStore((s) => s.updateAi)
  const options: AiMode[] = ['off', 'inapp', 'own']
  return (
    <div className="aim">
      <style>{CSS}</style>
      <p className="aim-q">{t('aiMode.question')}</p>
      <div role="radiogroup" aria-label={t('aiMode.question')}>
        {options.map((id) => (
          <label key={id} className="aim-row">
            <input type="radio" name="vrigo-ai-mode" data-testid={`ai-mode-${id}`} checked={mode === id} onChange={() => onChoose(id)} />
            <span>
              <span className="aim-name">{t(`aiMode.${id}`)}</span>
              <span className="aim-desc">{t(`aiMode.${id}Desc`)}</span>
            </span>
          </label>
        ))}
      </div>
      {showKeepInApp && mode === 'own' && (
        <label className="aim-keep">
          <input type="checkbox" checked={aiEnabled} onChange={(e) => void updateAi({ enabled: e.target.checked })} />
          {t('aiMode.keepInApp')}
        </label>
      )}
      {error && (
        <div className="aim-error" role="alert">
          {t('aiMode.error')} ({error})
        </div>
      )}
    </div>
  )
}
