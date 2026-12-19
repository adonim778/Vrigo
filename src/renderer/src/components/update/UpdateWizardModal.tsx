import React, { useState, useEffect } from 'react'
import { useTranslation, tt } from '../../i18n/i18nStore'
import {
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  FolderArchive,
  BookOpen,
  Users,
  GitFork,
  Settings,
  Sparkles,
  Lock
} from 'lucide-react'
import { ClientMigrationService } from '../../services/migrationService'
import { InstallationDetectionResult, SystemUpdateResult } from '../../types'

interface UpdateWizardModalProps {
  isOpen: boolean
  detectionData?: InstallationDetectionResult | null
  onClose: () => void
  onUpdateCompleted?: () => void
}

export const UpdateWizardModal: React.FC<UpdateWizardModalProps> = ({
  isOpen,
  detectionData: propDetection,
  onClose,
  onUpdateCompleted
}) => {
  const { t } = useTranslation()
  const [detection, setDetection] = useState<InstallationDetectionResult | null>(propDetection || null)
  const [status, setStatus] = useState<'idle' | 'updating' | 'success' | 'error'>('idle')
  const [activeStep, setActiveStep] = useState<number>(0)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [result, setResult] = useState<SystemUpdateResult | null>(null)

  useEffect(() => {
    if (propDetection) {
      setDetection(propDetection)
    } else if (isOpen) {
      ClientMigrationService.detectInstallation().then((res) => {
        if (res.success && res.data) {
          setDetection(res.data)
        }
      })
    }
  }, [isOpen, propDetection])

  if (!isOpen) return null

  const oldVer = detection?.installedVersion || '1.0.0'
  const newVer = detection?.currentVersion || '1.0.0'
  const projectsCount = detection?.detectedProjectsCount || 0

  const handleStartUpdate = async () => {
    setStatus('updating')
    setActiveStep(1) // Backup
    setErrorMsg(null)

    try {
      // Step 1: Backup animation interval
      await new Promise((r) => setTimeout(r, 600))
      setActiveStep(2) // Migration

      const updateRes = await ClientMigrationService.performUpdate()

      if (!updateRes.success || !updateRes.data?.success) {
        throw new Error(updateRes.error || updateRes.data?.error || t('ui.update.errGeneric'))
      }

      setActiveStep(3) // Verification
      await new Promise((r) => setTimeout(r, 500))

      setActiveStep(4) // Done
      setResult(updateRes.data)
      setStatus('success')
    } catch (err: any) {
      setStatus('error')
      setErrorMsg(err.message || t('ui.update.errUnexpected'))
    }
  }

  const handleFinish = () => {
    if (onUpdateCompleted) {
      onUpdateCompleted()
    }
    onClose()
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-xl rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-2xl overflow-hidden text-[var(--text-main)]">
        {/* Header Banner */}
        <div className="p-6 bg-gradient-to-r from-[var(--vrigo-brown)] to-[var(--vrigo-plum)] text-[var(--vrigo-text)] border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[var(--vrigo-gold)]/20 text-[var(--vrigo-gold)] border border-[var(--vrigo-gold)]/40">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold tracking-tight">{t('ui.update.title')}</h2>
              <p className="text-xs text-[var(--vrigo-text-muted)] mt-0.5">
                {t('ui.update.subtitle')}
              </p>
            </div>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-6">
          {status === 'idle' && (
            <>
              {/* Version Comparison Card */}
              <div className="p-4 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex items-center justify-between">
                <div>
                  <span className="text-xs uppercase font-semibold text-[var(--text-muted)] tracking-wider block">
                    {t('ui.update.current')}
                  </span>
                  <span className="text-lg font-bold text-[var(--text-main)]">v{oldVer}</span>
                </div>
                <ArrowRight className="w-5 h-5 text-[var(--accent)]" />
                <div className="text-right">
                  <span className="text-xs uppercase font-semibold text-[var(--text-muted)] tracking-wider block">
                    {t('ui.update.new')}
                  </span>
                  <span className="text-lg font-bold text-[var(--accent)]">v{newVer}</span>
                </div>
              </div>

              {/* Data Preservation Guarantees */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[var(--accent)]" />
                  {t('ui.update.protected')}
                </h3>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="flex items-center gap-2 p-2.5 rounded-lg bg-[var(--bg-canvas)]/60 border border-[var(--border-subtle)]">
                    <BookOpen className="w-4 h-4 text-[var(--accent)]" />
                    <span>{t('ui.update.books', { count: projectsCount })}</span>
                  </div>
                  <div className="flex items-center gap-2 p-2.5 rounded-lg bg-[var(--bg-canvas)]/60 border border-[var(--border-subtle)]">
                    <Sparkles className="w-4 h-4 text-[var(--accent)]" />
                    <span>{t('ui.update.covers')}</span>
                  </div>
                  <div className="flex items-center gap-2 p-2.5 rounded-lg bg-[var(--bg-canvas)]/60 border border-[var(--border-subtle)]">
                    <Users className="w-4 h-4 text-[var(--accent)]" />
                    <span>{t('ui.update.characters')}</span>
                  </div>
                  <div className="flex items-center gap-2 p-2.5 rounded-lg bg-[var(--bg-canvas)]/60 border border-[var(--border-subtle)]">
                    <GitFork className="w-4 h-4 text-[var(--accent)]" />
                    <span>{t('ui.update.graph')}</span>
                  </div>
                  <div className="col-span-2 flex items-center gap-2 p-2.5 rounded-lg bg-[var(--bg-canvas)]/60 border border-[var(--border-subtle)]">
                    <Settings className="w-4 h-4 text-[var(--accent)]" />
                    <span>{t('ui.update.settings')}</span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-medium rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] transition-colors"
                >
                  Daha Sonra
                </button>
                <button
                  type="button"
                  onClick={handleStartUpdate}
                  className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] shadow-md transition-all flex items-center gap-2"
                >
                  <RefreshCw className="w-4 h-4" />
                  {t('ui.update.start')}
                </button>
              </div>
            </>
          )}

          {status === 'updating' && (
            <div className="space-y-6 py-4">
              <div className="text-center">
                <RefreshCw className="w-10 h-10 text-[var(--accent)] animate-spin mx-auto mb-3" />
                <h3 className="text-base font-bold">{t('ui.update.running')}</h3>
                <p className="text-xs text-[var(--text-muted)] mt-1">
                  {t('ui.update.dontInterrupt')}
                </p>
              </div>

              {/* Progress Steps */}
              <div className="space-y-3">
                <div
                  className={`flex items-center gap-3 p-3 rounded-xl border text-xs transition-all ${
                    activeStep >= 1
                      ? 'bg-[var(--bg-canvas)] border-[var(--accent)]'
                      : 'border-[var(--border-subtle)] opacity-50'
                  }`}
                >
                  <FolderArchive className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <div className="flex-1">
                    <div className="font-semibold">{t('ui.update.step1')}</div>
                    <div className="text-[var(--text-muted)] text-[11px]">
                      {t('ui.update.step1d')}
                    </div>
                  </div>
                  {activeStep > 1 && <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />}
                </div>

                <div
                  className={`flex items-center gap-3 p-3 rounded-xl border text-xs transition-all ${
                    activeStep >= 2
                      ? 'bg-[var(--bg-canvas)] border-[var(--accent)]'
                      : 'border-[var(--border-subtle)] opacity-50'
                  }`}
                >
                  <GitFork className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <div className="flex-1">
                    <div className="font-semibold">{t('ui.update.step2')}</div>
                    <div className="text-[var(--text-muted)] text-[11px]">
                      {t('ui.update.step2d')}
                    </div>
                  </div>
                  {activeStep > 2 && <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />}
                </div>

                <div
                  className={`flex items-center gap-3 p-3 rounded-xl border text-xs transition-all ${
                    activeStep >= 3
                      ? 'bg-[var(--bg-canvas)] border-[var(--accent)]'
                      : 'border-[var(--border-subtle)] opacity-50'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <div className="flex-1">
                    <div className="font-semibold">{t('ui.update.step3')}</div>
                    <div className="text-[var(--text-muted)] text-[11px]">
                      {t('ui.update.step3d')}
                    </div>
                  </div>
                  {activeStep >= 4 && <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />}
                </div>
              </div>
            </div>
          )}

          {status === 'success' && (
            <div className="space-y-6 text-center py-4">
              <div className="w-14 h-14 rounded-full bg-green-500/10 border border-green-500/30 flex items-center justify-center mx-auto text-green-500">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-[var(--text-main)]">{t('ui.update.done')}</h3>
                <p className="text-xs text-[var(--text-muted)] mt-1.5 max-w-sm mx-auto">
                  {t('ui.update.doneDesc', { version: newVer })}
                </p>
              </div>

              {result && (
                <div className="p-3.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs text-left space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">{t('ui.update.updatedProjects')}</span>
                    <span className="font-semibold">{result.migratedProjects.length}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">{t('ui.update.backup')}</span>
                    <span className="font-mono text-[10px] truncate max-w-[240px]">{result.backupPath}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">{t('ui.update.integrity')}</span>
                    <span className="text-green-500 font-semibold">{t('ui.update.verified')}</span>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={handleFinish}
                className="w-full py-2.5 text-sm font-semibold rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] transition-all shadow-md"
              >
                {t('ui.update.begin')}
              </button>
            </div>
          )}

          {status === 'error' && (
            <div className="space-y-4 text-center py-4">
              <div className="w-12 h-12 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center mx-auto text-red-500">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-red-500">{t('ui.update.failed')}</h3>
                <p className="text-xs text-[var(--text-muted)] mt-1">{errorMsg}</p>
                <div className="mt-3 p-3 rounded-lg bg-green-500/10 border border-green-500/20 text-green-600 text-xs">
                  🛡️ {t('ui.update.rollback')}
                </div>
              </div>

              <div className="pt-2 flex justify-center gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)]"
                >
                  {tt('common.close')}
                </button>
                <button
                  type="button"
                  onClick={handleStartUpdate}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
                >
                  Tekrar Dene
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
