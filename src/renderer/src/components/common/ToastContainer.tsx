import React from 'react'
import { useTranslation } from '../../i18n/i18nStore'
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from 'lucide-react'
import { useToastStore, ToastType } from '../../store/toastStore'

const TOAST_ICONS: Record<ToastType, React.ReactNode> = {
  success: <CheckCircle2 size={16} color="#10b981" />,
  warning: <AlertTriangle size={16} color="#f59e0b" />,
  error: <AlertCircle size={16} color="#ef4444" />,
  info: <Info size={16} color="var(--accent)" />
}

const TOAST_BORDER_COLORS: Record<ToastType, string> = {
  success: '#10b981',
  warning: '#f59e0b',
  error: '#ef4444',
  info: 'var(--accent)'
}

export const ToastContainer: React.FC = () => {
  const { t } = useTranslation()
  const toasts = useToastStore((s) => s.toasts)
  const dismissToast = useToastStore((s) => s.dismissToast)

  if (toasts.length === 0) return null

  return (
    <div
      style={{
        position: 'fixed',
        bottom: '24px',
        right: '24px',
        zIndex: 10000,
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        pointerEvents: 'none',
        maxWidth: '380px'
      }}
    >
      <style>{`
        @keyframes toastSlideIn {
          from {
            opacity: 0;
            transform: translateY(12px) scale(0.96);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
      `}</style>
      {toasts.map((toast) => (
        <div
          key={toast.id}
          style={{
            pointerEvents: 'auto',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '10px',
            padding: '10px 14px',
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
            borderLeft: `3px solid ${TOAST_BORDER_COLORS[toast.type]}`,
            borderRadius: '8px',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.16)',
            color: 'var(--text-main)',
            fontSize: '12.5px',
            lineHeight: 1.45,
            animation: 'toastSlideIn 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
            backdropFilter: 'blur(8px)',
            transition: 'all 0.15s ease'
          }}
        >
          <div style={{ flexShrink: 0, marginTop: '1px' }}>
            {TOAST_ICONS[toast.type]}
          </div>

          <div style={{ flex: 1, minWidth: 0 }}>
            {toast.title && (
              <div style={{ fontWeight: 600, fontSize: '12px', marginBottom: '2px', color: 'var(--text-main)' }}>
                {toast.title}
              </div>
            )}
            <div style={{ color: 'var(--text-muted)', fontSize: '12px' }}>
              {toast.message}
            </div>
          </div>

          <button
            onClick={() => dismissToast(toast.id)}
            title={t("common.close")}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-faint)',
              cursor: 'pointer',
              padding: '2px',
              borderRadius: '4px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.color = 'var(--text-main)'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.color = 'var(--text-faint)'
            }}
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  )
}
