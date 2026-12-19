import { Component, ErrorInfo, ReactNode } from 'react'
import { useI18nStore } from '../../i18n/i18nStore'

interface ErrorBoundaryProps {
  children: ReactNode
  fallbackTitle?: string
  fallbackMessage?: string
  onReset?: () => void
}

interface ErrorBoundaryState {
  hasError: boolean
  error: Error | null
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    error: null
  }

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error }
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[Vrigo ErrorBoundary] Caught error:', error, errorInfo)
  }

  public handleReset = () => {
    this.setState({ hasError: false, error: null })
    this.props.onReset?.()
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          style={{
            padding: '24px',
            margin: '20px auto',
            maxWidth: '540px',
            backgroundColor: 'var(--bg-surface, #1f1714)',
            color: 'var(--text-main, #f7f3eb)',
            borderRadius: '10px',
            border: '1px solid var(--border-strong, #4a362f)',
            boxShadow: '0 16px 40px rgba(0, 0, 0, 0.5)',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            fontFamily: 'var(--font-sans, system-ui)',
            zIndex: 9999,
            position: 'relative'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '20px' }}>⚠️</span>
            <span style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-main, #fff)' }}>
              {this.props.fallbackTitle || useI18nStore.getState().t('ui.errorTitle')}
            </span>
          </div>

          <p style={{ fontSize: '13px', color: 'var(--text-muted, #a89f91)', margin: 0, lineHeight: 1.5 }}>
            {this.props.fallbackMessage ||
              useI18nStore.getState().t('ui.errorMessage')}
          </p>

          {this.state.error?.message && (
            <div
              style={{
                fontSize: '11.5px',
                fontFamily: 'monospace',
                padding: '10px 12px',
                backgroundColor: 'var(--bg-canvas, #150f0e)',
                borderRadius: '6px',
                border: '1px solid var(--border-subtle, #332420)',
                color: '#f87171',
                overflowX: 'auto',
                maxHeight: '100px'
              }}
            >
              {this.state.error.message}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
            <button
              type="button"
              onClick={this.handleReset}
              style={{
                padding: '8px 18px',
                borderRadius: '6px',
                backgroundColor: 'var(--accent, var(--accent))',
                color: 'var(--accent-contrast, #150f0e)',
                border: 'none',
                fontWeight: 650,
                fontSize: '13px',
                cursor: 'pointer',
                transition: 'filter 0.15s ease'
              }}
              onMouseEnter={(e) => (e.currentTarget.style.filter = 'brightness(1.1)')}
              onMouseLeave={(e) => (e.currentTarget.style.filter = 'none')}
            >
              {useI18nStore.getState().t('ui.errorContinue')}
            </button>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
