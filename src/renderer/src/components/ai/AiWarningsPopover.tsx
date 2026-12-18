import React, { useState, useMemo } from 'react'
import { AIWarning } from '../../types'
import { useTranslation } from '../../i18n/i18nStore'
import {
  Bell,
  UserPlus,
  EyeOff,
  Sparkles,
  AlertTriangle,
  X,
  CheckCheck,
  Volume2,
  VolumeX,
  Compass,
  ShieldCheck,
  Settings as SettingsIcon
} from 'lucide-react'
import { CharacterExtractionModal } from './CharacterExtractionModal'
import { useAiChatStore } from '../../store/aiChatStore'
import { useUiStore } from '../../store/uiStore'
import { useSettingsStore } from '../../store/settingsStore'
import { showToast } from '../../store/toastStore'

interface AiWarningsPopoverProps {
  warnings: AIWarning[]
  onDismissWarning: (id: string) => void
  onDismissAllWarnings?: () => void
  currentSceneText: string
}

type TabType = 'all' | 'characters' | 'continuity'

export const AiWarningsPopover: React.FC<AiWarningsPopoverProps> = ({
  warnings,
  onDismissWarning,
  onDismissAllWarnings,
  currentSceneText
}) => {
  const { t } = useTranslation()
  const [isOpen, setIsOpen] = useState(false)
  const [activeTab, setActiveTab] = useState<TabType>('all')
  const [selectedWarning, setSelectedWarning] = useState<AIWarning | null>(null)

  const settings = useSettingsStore((s) => s.settings)
  const updateAi = useSettingsStore((s) => s.updateAi)
  const openSettings = useSettingsStore((s) => s.openSettings)

  const activeWarnings = useMemo(() => warnings.filter((w) => !w.dismissed), [warnings])
  const count = activeWarnings.length

  const characterWarnings = useMemo(
    () => activeWarnings.filter((w) => w.type === 'unregistered_character'),
    [activeWarnings]
  )

  const continuityWarnings = useMemo(
    () => activeWarnings.filter((w) => w.type !== 'unregistered_character'),
    [activeWarnings]
  )

  const displayedWarnings = useMemo(() => {
    if (activeTab === 'characters') return characterWarnings
    if (activeTab === 'continuity') return continuityWarnings
    return activeWarnings
  }, [activeTab, activeWarnings, characterWarnings, continuityWarnings])

  const unregisteredNames = useMemo(
    () =>
      Array.from(
        new Set(
          characterWarnings
            .map((w) => w.entityName)
            .filter((name): name is string => Boolean(name && name.trim()))
        )
      ),
    [characterWarnings]
  )

  const handleBatchFill = () => {
    const promptText =
      unregisteredNames.length > 0
        ? `Metinde tespit edilen şu aday karakterleri kurgu bağlamında analiz et ve karakter kartı önerileri hazırla: ${unregisteredNames.join(', ')}`
        : 'Metindeki aday karakterleri analiz et'

    useAiChatStore.getState().setPendingPrompt(promptText)
    useUiStore.getState().setAiPanelOpen(true)
    setIsOpen(false)
    showToast({
      type: 'info',
      title: 'AI Asistanı Başlatıldı',
      message: `${unregisteredNames.length} karakter kartı için analiz başlatılıyor.`
    })
  }

  const handleInspectContinuity = (w: AIWarning) => {
    const promptText = `Kurgusal tutarlılık uyarısı incelensin:\n\nUyarı: ${w.title}\nDetay: ${w.message}${
      w.evidence ? `\nMetin Kanıtı: "${w.evidence}"` : ''
    }\n\nLütfen bu sahnedeki tutarlılığı gözden geçir ve çözüm veya düzeltme önerisi sun.`

    useAiChatStore.getState().setPendingPrompt(promptText)
    useUiStore.getState().setAiPanelOpen(true)
    setIsOpen(false)
    showToast({
      type: 'info',
      title: 'Kurgusal Analiz',
      message: 'Tutarlılık analizi AI paneline aktarıldı.'
    })
  }

  const handleDismissOne = (id: string, title?: string) => {
    onDismissWarning(id)
    showToast({
      type: 'info',
      message: title ? `"${title}" uyarısı yoksayıldı.` : 'Uyarı yoksayıldı.'
    })
  }

  const handleDismissAll = () => {
    if (onDismissAllWarnings) {
      onDismissAllWarnings()
    } else {
      activeWarnings.forEach((w) => onDismissWarning(w.id))
    }
    showToast({
      type: 'success',
      message: 'Tüm bildirimler ve uyarılar temizlendi.'
    })
  }

  const isSoundEnabled = settings?.ai?.warningSound !== false

  const toggleSound = () => {
    updateAi({ warningSound: !isSoundEnabled })
    showToast({
      type: 'info',
      message: !isSoundEnabled ? 'Uyarı bildirim sesleri açıldı.' : 'Uyarı bildirim sesleri kapatıldı.'
    })
  }

  return (
    <div style={{ position: 'relative' }}>
      <style>{`
        @keyframes notifPulse {
          0% { transform: scale(0.95); opacity: 0.8; }
          50% { transform: scale(1.15); opacity: 1; }
          100% { transform: scale(0.95); opacity: 0.8; }
        }
        @keyframes notifSlideDown {
          from {
            opacity: 0;
            transform: translateY(-8px) scale(0.98);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
      `}</style>

      {/* Header Bell Trigger Button */}
      <button
        type="button"
        title={
          count > 0
            ? `${t('ai.warningsTitle', 'Bildirimler & Kurgu Radarı')} (${count} yeni uyarı)`
            : t('ai.warningsTitle', 'Bildirimler & Kurgu Radarı')
        }
        onClick={() => setIsOpen(!isOpen)}
        style={{
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '32px',
          height: '30px',
          borderRadius: '6px',
          backgroundColor: isOpen ? 'var(--bg-surface-active)' : 'var(--bg-canvas)',
          border: `1px solid ${isOpen ? 'var(--accent)' : 'var(--border-subtle)'}`,
          color: count > 0 ? 'var(--accent)' : 'var(--text-muted)',
          cursor: 'pointer',
          transition: 'all 0.15s ease'
        }}
        onMouseEnter={(e) => {
          if (!isOpen) {
            e.currentTarget.style.borderColor = 'var(--accent)'
            e.currentTarget.style.color = 'var(--accent)'
          }
        }}
        onMouseLeave={(e) => {
          if (!isOpen) {
            e.currentTarget.style.borderColor = 'var(--border-subtle)'
            e.currentTarget.style.color = count > 0 ? 'var(--accent)' : 'var(--text-muted)'
          }
        }}
      >
        <Bell size={15} />

        {count > 0 && (
          <span
            style={{
              position: 'absolute',
              top: '-3px',
              right: '-3px',
              minWidth: '17px',
              height: '17px',
              padding: '0 4px',
              borderRadius: '999px',
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-contrast)',
              fontSize: '10px',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 2px 6px rgba(0,0,0,0.25)',
              border: '2px solid var(--bg-surface)'
            }}
          >
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>

      {/* Modern Notification Center Panel */}
      {isOpen && (
        <>
          {/* Backdrop overlay */}
          <div
            onClick={() => setIsOpen(false)}
            style={{ position: 'fixed', inset: 0, zIndex: 120 }}
          />

          <div
            style={{
              position: 'absolute',
              right: 0,
              top: '40px',
              width: '420px',
              maxWidth: 'calc(100vw - 24px)',
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '12px',
              boxShadow: '0 16px 40px -8px rgba(0, 0, 0, 0.22), 0 4px 12px rgba(0,0,0,0.06)',
              zIndex: 125,
              animation: 'notifSlideDown 0.18s cubic-bezier(0.16, 1, 0.3, 1)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden'
            }}
          >
            {/* Header */}
            <div
              style={{
                padding: '14px 16px 10px 16px',
                borderBottom: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-canvas)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '7px',
                      backgroundColor: 'var(--accent-dim)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--accent)'
                    }}
                  >
                    <Compass size={16} />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--text-main)' }}>
                        Kurgu Radarı & Bildirimler
                      </span>
                      {count > 0 && (
                        <span
                          style={{
                            fontSize: '11px',
                            fontWeight: 600,
                            padding: '1px 6px',
                            borderRadius: '999px',
                            backgroundColor: 'var(--accent-dim)',
                            color: 'var(--accent)'
                          }}
                        >
                          {count}
                        </span>
                      )}
                    </div>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      Metin analizi, tutarlılık ve karakter tespiti
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  {count > 0 && (
                    <button
                      type="button"
                      onClick={handleDismissAll}
                      title="Tüm bildirimleri temizle"
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--text-muted)',
                        cursor: 'pointer',
                        padding: '4px 8px',
                        borderRadius: '5px',
                        fontSize: '11.5px',
                        fontWeight: 500,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        transition: 'all 0.15s ease'
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = 'var(--bg-surface-active)'
                        e.currentTarget.style.color = 'var(--text-main)'
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = 'transparent'
                        e.currentTarget.style.color = 'var(--text-muted)'
                      }}
                    >
                      <CheckCheck size={13} />
                      <span>Tümünü Temizle</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-muted)',
                      cursor: 'pointer',
                      padding: '4px',
                      borderRadius: '5px',
                      display: 'flex',
                      alignItems: 'center'
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-main)')}
                    onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-muted)')}
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              {/* Filter Tabs */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  paddingTop: '4px'
                }}
              >
                {[
                  { id: 'all', label: 'Tümü', badge: count },
                  { id: 'characters', label: 'Karakterler', badge: characterWarnings.length },
                  { id: 'continuity', label: 'Kurgusal Tutarlılık', badge: continuityWarnings.length }
                ].map((tab) => {
                  const isActive = activeTab === tab.id
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id as TabType)}
                      style={{
                        padding: '4px 10px',
                        borderRadius: '6px',
                        border: 'none',
                        fontSize: '11.5px',
                        fontWeight: isActive ? 600 : 500,
                        backgroundColor: isActive ? 'var(--bg-surface)' : 'transparent',
                        color: isActive ? 'var(--text-main)' : 'var(--text-muted)',
                        boxShadow: isActive ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '5px',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <span>{tab.label}</span>
                      {tab.badge > 0 && (
                        <span
                          style={{
                            fontSize: '10px',
                            fontWeight: 700,
                            padding: '0 4px',
                            borderRadius: '999px',
                            backgroundColor: isActive ? 'var(--accent)' : 'var(--border-subtle)',
                            color: isActive ? '#fff' : 'var(--text-muted)'
                          }}
                        >
                          {tab.badge}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Smart Batch Fill Banner (When candidate characters detected) */}
            {unregisteredNames.length > 0 && activeTab !== 'continuity' && (
              <div
                style={{
                  margin: '12px 14px 4px 14px',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  background: 'linear-gradient(135deg, rgba(181, 140, 34, 0.12) 0%, rgba(139, 92, 246, 0.12) 100%)',
                  border: '1px solid rgba(181, 140, 34, 0.28)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                  <Sparkles size={16} color="var(--accent)" style={{ flexShrink: 0 }} />
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-main)' }}>
                      {unregisteredNames.length} Aday Karakter Tespit Edildi
                    </span>
                    <span
                      style={{
                        fontSize: '11px',
                        color: 'var(--text-muted)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {unregisteredNames.join(', ')}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleBatchFill}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '6px',
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-contrast)',
                    border: 'none',
                    fontSize: '11.5px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    flexShrink: 0,
                    boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <Sparkles size={12} />
                  <span>AI ile Oluştur</span>
                </button>
              </div>
            )}

            {/* Notifications Content Area */}
            <div
              style={{
                padding: '12px 14px',
                maxHeight: '380px',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px'
              }}
            >
              {displayedWarnings.length === 0 ? (
                <div
                  style={{
                    padding: '36px 16px',
                    textAlign: 'center',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '10px',
                    color: 'var(--text-muted)'
                  }}
                >
                  <div
                    style={{
                      width: '46px',
                      height: '46px',
                      borderRadius: '50%',
                      backgroundColor: 'rgba(16, 185, 129, 0.1)',
                      border: '1px solid rgba(16, 185, 129, 0.25)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#10b981'
                    }}
                  >
                    <ShieldCheck size={24} />
                  </div>
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)', marginBottom: '3px' }}>
                      Kurgunuz Kusursuz
                    </div>
                    <div style={{ fontSize: '11.5px', lineHeight: 1.5, maxWidth: '280px', margin: '0 auto' }}>
                      {activeTab === 'characters'
                        ? 'Tüm karakterler kayıtlı; yeni tespit edilen aday bulunmuyor.'
                        : activeTab === 'continuity'
                        ? 'Sahnede kurgusal tutarsızlık veya çelişki tespit edilmedi.'
                        : 'Metninizde çözülmemiş uyarı veya kayıtsız karakter bulunmuyor.'}
                    </div>
                  </div>
                </div>
              ) : (
                displayedWarnings.map((w) => {
                  const isCharacter = w.type === 'unregistered_character'
                  const iconColor = isCharacter ? 'var(--accent)' : '#f59e0b'
                  const bgIcon = isCharacter ? 'var(--accent-dim)' : 'rgba(245, 158, 11, 0.12)'

                  return (
                    <div
                      key={w.id}
                      style={{
                        padding: '12px 14px',
                        borderRadius: '9px',
                        backgroundColor: 'var(--bg-canvas)',
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      {/* Item Top Metadata */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                          <div
                            style={{
                              width: '22px',
                              height: '22px',
                              borderRadius: '5px',
                              backgroundColor: bgIcon,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: iconColor
                            }}
                          >
                            {isCharacter ? <UserPlus size={13} /> : <AlertTriangle size={13} />}
                          </div>

                          <span
                            style={{
                              fontSize: '10.5px',
                              fontWeight: 600,
                              color: iconColor,
                              textTransform: 'none',
                              letterSpacing: '0'
                            }}
                          >
                            {isCharacter ? 'Karakter Radarı' : 'Tutarlılık'}
                          </span>

                          {w.sceneTitle && (
                            <span
                              style={{
                                fontSize: '10.5px',
                                color: 'var(--text-faint)',
                                backgroundColor: 'var(--bg-surface)',
                                padding: '1px 6px',
                                borderRadius: '4px',
                                border: '1px solid var(--border-subtle)'
                              }}
                            >
                              📍 {w.sceneTitle}
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDismissOne(w.id, w.title)}
                          title="Yoksay / Gizle"
                          style={{
                            background: 'none',
                            border: 'none',
                            color: 'var(--text-faint)',
                            cursor: 'pointer',
                            padding: '2px',
                            display: 'flex',
                            alignItems: 'center'
                          }}
                          onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-main)')}
                          onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-faint)')}
                        >
                          <EyeOff size={13} />
                        </button>
                      </div>

                      {/* Title & Message */}
                      <div>
                        <div style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-main)', marginBottom: '3px' }}>
                          {w.title}
                        </div>
                        <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: 0, lineHeight: 1.45 }}>
                          {w.message}
                        </p>
                      </div>

                      {/* Evidence Quote Callout */}
                      {w.evidence && (
                        <div
                          style={{
                            fontSize: '11.5px',
                            color: 'var(--text-muted)',
                            fontStyle: 'italic',
                            backgroundColor: 'var(--bg-surface)',
                            padding: '6px 10px',
                            borderRadius: '5px',
                            borderLeft: `3px solid ${iconColor}`,
                            lineHeight: 1.4
                          }}
                        >
                          &ldquo;{w.evidence}&rdquo;
                        </div>
                      )}

                      {/* Actions */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '2px' }}>
                        {isCharacter && w.entityName ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedWarning(w)
                              setIsOpen(false)
                            }}
                            style={{
                              flex: 1,
                              padding: '5px 10px',
                              borderRadius: '5px',
                              backgroundColor: 'var(--accent)',
                              color: 'var(--accent-contrast)',
                              border: 'none',
                              fontSize: '11.5px',
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '5px'
                            }}
                          >
                            <UserPlus size={13} />
                            <span>Karakter Kartı Oluştur</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleInspectContinuity(w)}
                            style={{
                              flex: 1,
                              padding: '5px 10px',
                              borderRadius: '5px',
                              backgroundColor: 'var(--accent)',
                              color: 'var(--accent-contrast)',
                              border: 'none',
                              fontSize: '11.5px',
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '5px'
                            }}
                          >
                            <Sparkles size={13} />
                            <span>AI ile İncele & Çöz</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleDismissOne(w.id, w.title)}
                          style={{
                            padding: '5px 10px',
                            borderRadius: '5px',
                            backgroundColor: 'transparent',
                            color: 'var(--text-muted)',
                            border: '1px solid var(--border-subtle)',
                            fontSize: '11.5px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.backgroundColor = 'var(--bg-surface-active)'
                            e.currentTarget.style.color = 'var(--text-main)'
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor = 'transparent'
                            e.currentTarget.style.color = 'var(--text-muted)'
                          }}
                        >
                          <EyeOff size={12} />
                          <span>Yoksay</span>
                        </button>
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            {/* Footer Bar */}
            <div
              style={{
                padding: '8px 14px',
                borderTop: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-canvas)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: '11px',
                color: 'var(--text-muted)'
              }}
            >
              <button
                type="button"
                onClick={toggleSound}
                title={isSoundEnabled ? 'Bildirim sesini kapat' : 'Bildirim sesini aç'}
                style={{
                  background: 'none',
                  border: 'none',
                  color: isSoundEnabled ? 'var(--text-muted)' : 'var(--text-faint)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '2px 4px',
                  borderRadius: '4px'
                }}
              >
                {isSoundEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
                <span>{isSoundEnabled ? 'Uyarı Sesi Açık' : 'Uyarı Sesi Kapalı'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsOpen(false)
                  openSettings('ai')
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '2px 4px',
                  borderRadius: '4px'
                }}
                onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-main)')}
                onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-muted)')}
              >
                <SettingsIcon size={12} />
                <span>Radar Ayarları</span>
              </button>
            </div>
          </div>
        </>
      )}

      {/* Extraction Modal */}
      {selectedWarning && (
        <CharacterExtractionModal
          isOpen={Boolean(selectedWarning)}
          onClose={() => setSelectedWarning(null)}
          characterName={selectedWarning.entityName || ''}
          sceneText={currentSceneText}
          onSaved={() => {
            if (selectedWarning) {
              onDismissWarning(selectedWarning.id)
            }
            setSelectedWarning(null)
          }}
        />
      )}
    </div>
  )
}
