import React, { useState, useEffect } from 'react'
import { Modal } from '../common/Modal'
import { Button } from '../common/Button'
import { useTranslation } from '../../i18n/i18nStore'
import { useSettingsStore } from '../../store/settingsStore'
import { useProjectStore } from '../../store/projectStore'
import { AIAction, AIScope } from '../../types'
import {
  Sparkles,
  Check,
  AlertCircle,
  Settings as SettingsIcon
} from 'lucide-react'

interface AiAssistantModalProps {
  isOpen: boolean
  onClose: () => void
  selectedText?: string
  currentSceneText?: string
  onApplyText?: (replacement: string, mode: 'replace' | 'append') => void
}

export const AiAssistantModal: React.FC<AiAssistantModalProps> = ({
  isOpen,
  onClose,
  selectedText = '',
  currentSceneText = '',
  onApplyText
}) => {
  const { t } = useTranslation()
  const { openSettings } = useSettingsStore()
  const project = useProjectStore((s) => s.project)

  const [scope, setScope] = useState<AIScope>(selectedText.trim().length > 0 ? 'selection' : 'scene')
  const [action, setAction] = useState<AIAction>('improve')
  const [customPrompt, setCustomPrompt] = useState('')
  const [isGenerating, setIsGenerating] = useState(false)
  const [generatedText, setGeneratedText] = useState<string | null>(null)
  const [modelUsed, setModelUsed] = useState<string>('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [aiConfigured, setAiConfigured] = useState<boolean>(true)

  useEffect(() => {
    if (isOpen) {
      checkAiStatus()
      if (selectedText.trim().length > 0) {
        setScope('selection')
      } else {
        setScope('scene')
      }
      setGeneratedText(null)
      setErrorMessage(null)
    }
  }, [isOpen, selectedText])

  const checkAiStatus = async () => {
    try {
      const api = (window as any).vrigoApi
      if (api?.getAiStatus) {
        const res = await api.getAiStatus()
        if (res.success && res.data) {
          setAiConfigured(res.data.enabled && res.data.configured)
        } else {
          setAiConfigured(false)
        }
      }
    } catch {
      setAiConfigured(false)
    }
  }

  if (!isOpen) return null

  const getEffectiveContext = (): string => {
    if (scope === 'selection' && selectedText.trim().length > 0) {
      return selectedText.trim()
    }
    return currentSceneText.trim()
  }

  const handleGenerate = async () => {
    const contextText = getEffectiveContext()
    if (!contextText) {
      setErrorMessage(t('ai.noContextSelected'))
      return
    }

    setIsGenerating(true)
    setErrorMessage(null)
    setGeneratedText(null)

    try {
      const api = (window as any).vrigoApi
      const entityNames = project?.characters?.map((c) => c.name) || []

      const res = await api.executeAiAction({
        action,
        scope,
        contextText,
        prompt: customPrompt,
        entityNames
      })

      if (res.success && res.data) {
        setGeneratedText(res.data.text)
        setModelUsed(res.data.modelUsed)
      } else {
        setErrorMessage(res.error || 'Failed to generate response.')
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error occurred while contacting AI provider.')
    } finally {
      setIsGenerating(false)
    }
  }

  const handleApply = (mode: 'replace' | 'append') => {
    if (generatedText && onApplyText) {
      onApplyText(generatedText, mode)
    }
    onClose()
  }

  const actions: Array<{ id: AIAction; label: string }> = [
    { id: 'continue', label: t('ai.actionContinue') },
    { id: 'rewrite', label: t('ai.actionRewrite') },
    { id: 'improve', label: t('ai.actionImprove') },
    { id: 'shorten', label: t('ai.actionShorten') },
    { id: 'expand', label: t('ai.actionExpand') },
    { id: 'summarize', label: t('ai.actionSummarize') },
    { id: 'analyze', label: t('ai.actionAnalyze') }
  ]

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('ai.assistantTitle')}
      maxWidth="680px"
      footer={
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
          <Button variant="ghost" onClick={onClose} disabled={isGenerating}>
            {t('common.close')}
          </Button>

          {generatedText && onApplyText ? (
            <div style={{ display: 'flex', gap: '8px' }}>
              <Button variant="ghost" onClick={() => handleApply('append')}>
                <Check size={14} style={{ marginRight: '4px' }} />
                {t('ai.acceptAppend')}
              </Button>
              <Button variant="primary" onClick={() => handleApply('replace')}>
                <Check size={14} style={{ marginRight: '4px' }} />
                {t('ai.acceptReplace')}
              </Button>
            </div>
          ) : (
            <Button
              variant="primary"
              onClick={handleGenerate}
              disabled={isGenerating || !aiConfigured}
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <Sparkles size={15} />
              <span>{isGenerating ? t('common.loading') : t('ai.runAction')}</span>
            </Button>
          )}
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {/* Unconfigured Warning Banner */}
        {!aiConfigured && (
          <div
            style={{
              padding: '12px 14px',
              borderRadius: '8px',
              backgroundColor: 'var(--status-revision-bg)',
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <AlertCircle size={18} color="var(--status-revision-text)" style={{ flexShrink: 0 }} />
              <span style={{ fontSize: '12px', color: 'var(--status-revision-text)' }}>
                {t('ai.notConfigured')}
              </span>
            </div>
            <Button
              variant="secondary"
              onClick={() => {
                onClose()
                openSettings('ai')
              }}
              style={{ flexShrink: 0, fontSize: '11.5px', padding: '6px 10px', display: 'flex', alignItems: 'center', gap: '5px' }}
            >
              <SettingsIcon size={13} />
              <span>{t('ai.openSettings')}</span>
            </Button>
          </div>
        )}

        {/* Error message */}
        {errorMessage && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: '6px',
              backgroundColor: 'var(--status-revision-bg)',
              color: 'var(--status-revision-text)',
              fontSize: '12.5px'
            }}
          >
            {errorMessage}
          </div>
        )}

        {/* Scope Selection */}
        <div>
          <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, textTransform: 'none', letterSpacing: '0', color: 'var(--text-muted)', marginBottom: '6px' }}>
            {t('ai.scope')}
          </label>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setScope('selection')}
              disabled={!selectedText.trim()}
              style={{
                flex: 1,
                padding: '8px',
                borderRadius: '6px',
                fontSize: '12.5px',
                border: `1.5px solid ${scope === 'selection' ? 'var(--accent)' : 'var(--border-subtle)'}`,
                backgroundColor: scope === 'selection' ? 'var(--bg-surface-active)' : 'var(--bg-surface)',
                color: scope === 'selection' ? 'var(--accent)' : 'var(--text-main)',
                opacity: selectedText.trim() ? 1 : 0.45,
                cursor: selectedText.trim() ? 'pointer' : 'not-allowed'
              }}
            >
              {t('ai.scopeSelection')} {selectedText.trim() ? `(${selectedText.trim().split(/\s+/).length} ${t('common.words')})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setScope('scene')}
              style={{
                flex: 1,
                padding: '8px',
                borderRadius: '6px',
                fontSize: '12.5px',
                border: `1.5px solid ${scope === 'scene' ? 'var(--accent)' : 'var(--border-subtle)'}`,
                backgroundColor: scope === 'scene' ? 'var(--bg-surface-active)' : 'var(--bg-surface)',
                color: scope === 'scene' ? 'var(--accent)' : 'var(--text-main)',
                cursor: 'pointer'
              }}
            >
              {t('ai.scopeScene')} ({currentSceneText.trim().split(/\s+/).filter(Boolean).length} {t('common.words')})
            </button>
          </div>
        </div>

        {/* Action Grid */}
        <div>
          <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, textTransform: 'none', letterSpacing: '0', color: 'var(--text-muted)', marginBottom: '6px' }}>
            Action
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' }}>
            {actions.map((act) => {
              const isSelected = action === act.id
              return (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => setAction(act.id)}
                  style={{
                    padding: '8px 10px',
                    borderRadius: '6px',
                    fontSize: '12px',
                    border: `1px solid ${isSelected ? 'var(--accent)' : 'var(--border-subtle)'}`,
                    backgroundColor: isSelected ? 'var(--bg-surface-active)' : 'var(--bg-surface)',
                    color: isSelected ? 'var(--accent)' : 'var(--text-main)',
                    fontWeight: isSelected ? 600 : 400,
                    cursor: 'pointer',
                    textAlign: 'center'
                  }}
                >
                  {act.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Optional Custom Guidance */}
        <div>
          <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, textTransform: 'none', letterSpacing: '0', color: 'var(--text-muted)', marginBottom: '6px' }}>
            Additional Creative Direction (Optional)
          </label>
          <input
            type="text"
            value={customPrompt}
            onChange={(e) => setCustomPrompt(e.target.value)}
            placeholder="e.g. emphasize sensory smells and quiet tension"
            style={{
              width: '100%',
              padding: '8px 12px',
              borderRadius: '6px',
              border: '1px solid var(--border-subtle)',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-main)',
              fontSize: '12.5px'
            }}
          />
        </div>

        {/* Generated Preview & Diff */}
        {generatedText && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'none', letterSpacing: '0', color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Sparkles size={14} />
                <span>AI Proposal Preview</span>
              </div>
              {modelUsed && (
                <span style={{ fontSize: '11px', color: 'var(--text-faint)' }}>{modelUsed}</span>
              )}
            </div>
            <div
              style={{
                maxHeight: '220px',
                overflowY: 'auto',
                padding: '14px',
                borderRadius: '8px',
                backgroundColor: 'var(--bg-canvas)',
                border: '1.5px solid var(--accent)',
                fontSize: '13.5px',
                lineHeight: '1.65',
                color: 'var(--text-main)',
                whiteSpace: 'pre-wrap',
                fontFamily: 'var(--font-serif)'
              }}
            >
              {generatedText}
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
