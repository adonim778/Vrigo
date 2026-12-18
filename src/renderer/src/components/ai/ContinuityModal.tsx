import React, { useState } from 'react'
import { Modal } from '../common/Modal'
import { Button } from '../common/Button'
import { useTranslation } from '../../i18n/i18nStore'
import { useProjectStore } from '../../store/projectStore'
import { ContinuityReport, ContinuityIssue } from '../../types'
import { Clock, Users, MapPin, Sparkles, CheckCircle2, RefreshCw, Brain } from 'lucide-react'

interface ContinuityModalProps {
  isOpen: boolean
  onClose: () => void
}

export const ContinuityModal: React.FC<ContinuityModalProps> = ({ isOpen, onClose }) => {
  const { t } = useTranslation()
  const project = useProjectStore((s) => s.project)
  const [report, setReport] = useState<ContinuityReport | null>(null)
  const [isScanning, setIsScanning] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!isOpen || !project) return null

  const handleRunCheck = async () => {
    if (!project?.path) {
      setError('Proje konumu bulunamadı.')
      return
    }

    setIsScanning(true)
    setError(null)
    try {
      const api = (window as any).vrigoApi
      if (!api?.checkContinuity) {
        throw new Error('Kurgusal tutarlılık servisi aktif değil.')
      }
      const res = await api.checkContinuity(project.path)
      if (res.success && res.data) {
        setReport(res.data)
      } else {
        setError(res.error || 'Tutarlılık denetimi tamamlanamadı.')
      }
    } catch (err: any) {
      setError(err.message || 'Denetim sırasında bir hata oluştu.')
    } finally {
      setIsScanning(false)
    }
  }

  const getCategoryIcon = (category: ContinuityIssue['category']) => {
    switch (category) {
      case 'timeline':
        return <Clock size={16} color="var(--accent)" />
      case 'character':
        return <Users size={16} color="var(--accent)" />
      case 'location':
        return <MapPin size={16} color="var(--accent)" />
      case 'knowledge':
        return <Brain size={16} color="#8b5cf6" />
      default:
        return <Sparkles size={16} color="var(--accent)" />
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('ai.continuityTitle')}
      maxWidth="680px"
      footer={
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
          <Button variant="ghost" onClick={onClose} disabled={isScanning}>
            {t('common.close')}
          </Button>

          <Button
            variant="primary"
            onClick={handleRunCheck}
            disabled={isScanning}
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <RefreshCw size={14} className={isScanning ? 'animate-spin' : ''} />
            <span>{isScanning ? t('common.loading') : t('ai.continuityScanBtn', 'Kurgusal Tutarlılık Taramasını Başlat')}</span>
          </Button>
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <p style={{ fontSize: '13px', color: 'var(--text-muted)', lineHeight: '1.5', margin: 0 }}>
          {t('ai.continuityDescription', 'El Yazması, Hikâye Ansiklopedisi ve Zaman Çizelgesi arasındaki mantıksal çelişkileri, zaman sırası uyumsuzluklarını ve vefat etmiş karakter tutarsızlıklarını denetler.')}
        </p>

        {error && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: '6px',
              backgroundColor: 'var(--status-revision-bg)',
              color: 'var(--status-revision-text)',
              fontSize: '12.5px'
            }}
          >
            {error}
          </div>
        )}

        {!report && !isScanning && (
          <div
            style={{
              padding: '32px',
              textAlign: 'center',
              backgroundColor: 'var(--bg-canvas)',
              borderRadius: '8px',
              border: '1px dashed var(--border-subtle)',
              color: 'var(--text-muted)',
              fontSize: '13px'
            }}
          >
            {t('ai.continuityEmptyPrompt', 'Kitap evreninizdeki tutarlılığı denetlemek için aşağıdaki taramayı başlatın.')}
          </div>
        )}

        {report && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-main)' }}>
                {report.totalIssues === 0
                  ? t('ai.continuitySuccess', 'Tüm denetimler başarıyla geçti: Herhangi bir kurgusal çelişki tespit edilmedi.')
                  : t('ai.continuityIssuesFound', `${report.totalIssues} olası kurgusal tutarsızlık tespit edildi:`, { count: report.totalIssues })}
              </span>
              <span style={{ fontSize: '11px', color: 'var(--text-faint)' }}>
                {new Date(report.timestamp).toLocaleTimeString()}
              </span>
            </div>

            {report.totalIssues === 0 ? (
              <div
                style={{
                  padding: '24px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--status-complete-bg)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px'
                }}
              >
                <CheckCircle2 size={24} color="var(--status-complete-text)" />
                <div style={{ fontSize: '13px', color: 'var(--status-complete-text)' }}>
                  {t('ai.continuityHarmonized', 'El Yazması, Zaman Çizelgesi ve Hikâye Ansiklopedisi birbiriyle uyumlu.')}
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '360px', overflowY: 'auto' }}>
                {report.issues.map((iss) => (
                  <div
                    key={iss.id}
                    style={{
                      padding: '12px 14px',
                      borderRadius: '8px',
                      backgroundColor: 'var(--bg-canvas)',
                      border: '1px solid var(--border-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {getCategoryIcon(iss.category)}
                      <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>
                        {iss.title}
                      </span>
                      {iss.confidence && (
                        <span
                          style={{
                            marginLeft: 'auto',
                            fontSize: '10.5px',
                            padding: '2px 6px',
                            borderRadius: '4px',
                            backgroundColor: iss.confidence === 'high' ? 'rgba(239, 68, 68, 0.12)' : 'rgba(245, 158, 11, 0.12)',
                            color: iss.confidence === 'high' ? '#ef4444' : '#f59e0b',
                            fontWeight: 600
                          }}
                        >
                          {iss.confidence === 'high' ? t('ai.confidenceHigh', 'Yüksek Güven') : t('ai.confidenceMedium', 'Olası')}
                        </span>
                      )}
                    </div>

                    <div style={{ fontSize: '12px', color: 'var(--text-muted)', lineHeight: '1.5' }}>
                      {iss.description}
                    </div>

                    <div
                      style={{
                        fontSize: '11.5px',
                        fontStyle: 'italic',
                        color: 'var(--text-faint)',
                        backgroundColor: 'var(--bg-surface)',
                        padding: '6px 10px',
                        borderRadius: '4px',
                        marginTop: '2px'
                      }}
                    >
                      {t('ai.continuityEvidence', 'Kanıt:')} {iss.evidence}
                    </div>

                    {iss.referenceEvidence && (
                      <div
                        style={{
                          fontSize: '11.5px',
                          color: 'var(--text-muted)',
                          backgroundColor: 'var(--bg-surface)',
                          borderLeft: '3px solid var(--accent)',
                          padding: '6px 10px',
                          borderRadius: '0 4px 4px 0',
                          marginTop: '2px'
                        }}
                      >
                        <strong>{t('ai.referenceEvidence', 'Referans:')}</strong> {iss.referenceEvidence}
                      </div>
                    )}

                    {iss.suggestedFix && (
                      <div style={{ fontSize: '11.5px', color: 'var(--accent)', marginTop: '2px' }}>
                        {t('ai.continuitySuggestion', 'Öneri:')} {iss.suggestedFix}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}
