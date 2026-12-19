import React, { useState, useEffect } from 'react'
import { useProjectStore } from '../../store/projectStore'
import { Snapshot, SnapshotIndexItem, BackupItem } from '../../types'
import {
  History,
  Camera,
  RotateCcw,
  Trash2,
  Eye,
  AlertTriangle,
  Clock,
  ShieldCheck,
  FileText,
  Bookmark,
  Archive,
  CheckCircle2
} from 'lucide-react'
import { CreateSnapshotModal } from './CreateSnapshotModal'
import { SnapshotPreviewModal } from './SnapshotPreviewModal'
import { SnapshotDiffModal } from './SnapshotDiffModal'
import { useTranslation, tt } from '../../i18n/i18nStore'

export const SnapshotsView: React.FC = () => {
  const { t } = useTranslation()
  const project = useProjectStore((s) => s.project)
  const listSnapshots = useProjectStore((s) => s.listSnapshots)
  const createSnapshot = useProjectStore((s) => s.createSnapshot)
  const getSnapshot = useProjectStore((s) => s.getSnapshot)
  const restoreSnapshot = useProjectStore((s) => s.restoreSnapshot)
  const deleteSnapshot = useProjectStore((s) => s.deleteSnapshot)

  // Backup store actions
  const listBackups = useProjectStore((s) => s.listBackups)
  const createBackup = useProjectStore((s) => s.createBackup)
  const restoreBackup = useProjectStore((s) => s.restoreBackup)
  const deleteBackup = useProjectStore((s) => s.deleteBackup)

  const [activeTab, setActiveTab] = useState<'snapshots' | 'backups'>('snapshots')

  // Snapshots state
  const [snapshots, setSnapshots] = useState<SnapshotIndexItem[]>([])
  const [loading, setLoading] = useState(true)
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)

  // Backups state
  const [backups, setBackups] = useState<BackupItem[]>([])
  const [isCreatingBackup, setIsCreatingBackup] = useState(false)
  const [backupToRestore, setBackupToRestore] = useState<BackupItem | null>(null)
  const [backupToDelete, setBackupToDelete] = useState<BackupItem | null>(null)
  const [backupSuccessMsg, setBackupSuccessMsg] = useState<string | null>(null)

  // Snapshot Preview state
  const [previewSnapshot, setPreviewSnapshot] = useState<Snapshot | null>(null)
  const [previewIndexItem, setPreviewIndexItem] = useState<SnapshotIndexItem | null>(null)
  const [isPreviewOpen, setIsPreviewOpen] = useState(false)
  const [diffSnapshot, setDiffSnapshot] = useState<Snapshot | null>(null)

  // Snapshot Restore confirmation modal state
  const [snapshotToRestore, setSnapshotToRestore] = useState<SnapshotIndexItem | null>(null)
  const [isRestoring, setIsRestoring] = useState(false)

  // Snapshot Delete confirmation modal state
  const [snapshotToDelete, setSnapshotToDelete] = useState<SnapshotIndexItem | null>(null)

  const refreshList = async () => {
    setLoading(true)
    try {
      const [snapItems, backupItems] = await Promise.all([
        listSnapshots(),
        listBackups()
      ])
      setSnapshots(snapItems)
      setBackups(backupItems)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    refreshList()
  }, [project?.path])

  const handleCreateSnapshot = async (label: string) => {
    await createSnapshot(label || undefined, 'manual')
    await refreshList()
  }

  const handleCreateBackup = async () => {
    setIsCreatingBackup(true)
    setBackupSuccessMsg(null)
    try {
      const res = await createBackup('manual')
      if (res) {
        setBackupSuccessMsg(t('snapshotsView.backupCreatedSuccess', { filename: res.filename, size: (res.sizeBytes / 1024).toFixed(1) }))
        await refreshList()
      }
    } finally {
      setIsCreatingBackup(false)
    }
  }

  const handleConfirmRestoreBackup = async () => {
    if (!backupToRestore) return
    setIsRestoring(true)
    try {
      await restoreBackup(backupToRestore.id)
      setBackupToRestore(null)
      await refreshList()
    } finally {
      setIsRestoring(false)
    }
  }

  const handleConfirmDeleteBackup = async () => {
    if (!backupToDelete) return
    await deleteBackup(backupToDelete.id)
    setBackupToDelete(null)
    await refreshList()
  }

  const handleOpenPreview = async (item: SnapshotIndexItem) => {
    const fullSnap = await getSnapshot(item.id)
    if (fullSnap) {
      setPreviewSnapshot(fullSnap)
      setPreviewIndexItem(item)
      setIsPreviewOpen(true)
    }
  }

  const handleOpenDiff = async (item: SnapshotIndexItem) => {
    const fullSnap = await getSnapshot(item.id)
    if (fullSnap) setDiffSnapshot(fullSnap)
  }

  const handleConfirmRestore = async () => {
    if (!snapshotToRestore) return
    setIsRestoring(true)
    try {
      await restoreSnapshot(snapshotToRestore.id)
      setSnapshotToRestore(null)
      await refreshList()
    } finally {
      setIsRestoring(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!snapshotToDelete) return
    await deleteSnapshot(snapshotToDelete.id)
    setSnapshotToDelete(null)
    await refreshList()
  }

  const getTriggerBadge = (trigger: SnapshotIndexItem['trigger']) => {
    switch (trigger) {
      case 'manual':
        return { label: t('snapshotsView.triggerManual', 'Manuel'), color: 'var(--accent)', bg: 'var(--accent-dim)' }
      case 'auto_deletion':
        return { label: t('snapshotsView.triggerAutoDeletion', 'Silme Öncesi Güvenlik'), color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.12)' }
      case 'auto_restore_safety':
        return { label: t('snapshotsView.triggerAutoRestoreSafety', 'Geri Yükleme Öncesi Güvenlik'), color: '#8b5cf6', bg: 'rgba(139, 92, 246, 0.12)' }
      case 'auto_session':
        return { label: t('snapshotsView.triggerAutoSession', 'Yazı Oturumu'), color: '#10b981', bg: 'rgba(16, 185, 129, 0.12)' }
      case 'auto_structure':
        return { label: t('snapshotsView.triggerAutoStructure', 'Yapısal Değişiklik'), color: '#3b82f6', bg: 'rgba(59, 130, 246, 0.12)' }
      default:
        return { label: t('snapshotsView.triggerMilestone', 'Kilometre Taşı'), color: 'var(--text-muted)', bg: 'var(--bg-canvas)' }
    }
  }

  return (
    <div
      style={{
        flex: 1,
        height: '100%',
        backgroundColor: 'var(--bg-canvas)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      }}
    >
      {/* Top Header */}
      <div
        style={{
          padding: '24px 32px 18px 32px',
          borderBottom: '1px solid var(--border-subtle)',
          backgroundColor: 'var(--bg-surface)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <History size={20} color="var(--accent)" />
            <h1 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>
              {t('snapshotsView.title')}
            </h1>
          </div>
          <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', margin: 0 }}>
            {t('snapshotsView.subtitle')}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {activeTab === 'snapshots' ? (
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(true)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 16px',
                borderRadius: '6px',
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
                fontSize: '13px',
                fontWeight: 600,
                border: 'none',
                cursor: 'pointer',
                boxShadow: '0 2px 6px rgba(0,0,0,0.08)'
              }}
            >
              <Camera size={15} />
              <span>{t('snapshotsView.createSnapshot')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleCreateBackup}
              disabled={isCreatingBackup}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 16px',
                borderRadius: '6px',
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
                fontSize: '13px',
                fontWeight: 600,
                border: 'none',
                cursor: isCreatingBackup ? 'not-allowed' : 'pointer',
                opacity: isCreatingBackup ? 0.7 : 1,
                boxShadow: '0 2px 6px rgba(0,0,0,0.08)'
              }}
            >
              <Archive size={15} />
              <span>{isCreatingBackup ? t('snapshotsView.creatingBackup') : t('snapshotsView.createBackup')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div
        style={{
          display: 'flex',
          gap: '24px',
          padding: '0 32px',
          backgroundColor: 'var(--bg-surface)',
          borderBottom: '1px solid var(--border-subtle)'
        }}
      >
        <button
          type="button"
          onClick={() => setActiveTab('snapshots')}
          style={{
            padding: '12px 0',
            fontSize: '13px',
            fontWeight: activeTab === 'snapshots' ? 600 : 400,
            color: activeTab === 'snapshots' ? 'var(--accent)' : 'var(--text-muted)',
            borderBottom: activeTab === 'snapshots' ? '2px solid var(--accent)' : '2px solid transparent',
            background: 'none',
            borderTop: 'none',
            borderLeft: 'none',
            borderRight: 'none',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '6px'
          }}
        >
          <Camera size={14} />
          <span>{t('snapshotsView.tabSnapshots', { count: snapshots.length })}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('backups')}
          style={{
            padding: '12px 0',
            fontSize: '13px',
            fontWeight: activeTab === 'backups' ? 600 : 400,
            color: activeTab === 'backups' ? 'var(--accent)' : 'var(--text-muted)',
            borderBottom: activeTab === 'backups' ? '2px solid var(--accent)' : '2px solid transparent',
            background: 'none',
            borderTop: 'none',
            borderLeft: 'none',
            borderRight: 'none',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '6px'
          }}
        >
          <Archive size={14} />
          <span>{t('snapshotsView.tabBackups', { count: backups.length })}</span>
        </button>
      </div>

      {/* Main Content Area */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '24px 32px' }}>
        {backupSuccessMsg && (
          <div
            style={{
              maxWidth: '860px',
              margin: '0 auto 16px auto',
              backgroundColor: 'rgba(16, 185, 129, 0.1)',
              border: '1px solid rgba(16, 185, 129, 0.3)',
              borderRadius: '8px',
              padding: '12px 16px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              fontSize: '12.5px',
              color: '#10b981'
            }}
          >
            <CheckCircle2 size={16} />
            <span>{backupSuccessMsg}</span>
          </div>
        )}

        {loading ? (
          <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)', fontSize: '14px' }}>
            {t('snapshotsView.loading')}
          </div>
        ) : activeTab === 'snapshots' ? (
          /* SNAPSHOTS TAB */
          snapshots.length === 0 ? (
            <div
              style={{
                padding: '60px 20px',
                textAlign: 'center',
                backgroundColor: 'var(--bg-surface)',
                borderRadius: '10px',
                border: '1px dashed var(--border-subtle)',
                maxWidth: '560px',
                margin: '40px auto 0 auto'
              }}
            >
              <Camera size={36} color="var(--accent)" style={{ marginBottom: '14px' }} />
              <h3 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-main)', marginBottom: '8px' }}>
                {t('snapshotsView.noSnapshotsYet')}
              </h3>
              <p style={{ fontSize: '13px', color: 'var(--text-muted)', lineHeight: 1.5, marginBottom: '20px' }}>
                {t('snapshotsView.noSnapshotsDesc')}
              </p>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(true)}
                style={{
                  padding: '8px 16px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-contrast)',
                  fontSize: '13px',
                  fontWeight: 600,
                  border: 'none',
                  cursor: 'pointer'
                }}
              >
                {t('snapshotsView.takeFirstSnapshot')}
              </button>
            </div>
          ) : (
            <div style={{ maxWidth: '860px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  textTransform: 'none',
                  letterSpacing: '0',
                  color: 'var(--text-faint)',
                  marginBottom: '4px',
                  paddingLeft: '2px'
                }}
              >
                {t('snapshotsView.snapshotsHeader', { count: snapshots.length })}
              </div>

              {snapshots.map((snap) => {
                const badge = getTriggerBadge(snap.trigger)
                const dateStr = new Date(snap.createdAt).toLocaleString(tt("auto.27b977bb"), {
                  dateStyle: 'medium',
                  timeStyle: 'short'
                })

                return (
                  <div
                    key={snap.id}
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderRadius: '8px',
                      border: '1px solid var(--border-subtle)',
                      padding: '16px 20px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          marginTop: '2px',
                          width: '32px',
                          height: '32px',
                          borderRadius: '6px',
                          backgroundColor: 'var(--bg-canvas)',
                          border: '1px solid var(--border-subtle)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: 'var(--accent)',
                          flexShrink: 0
                        }}
                      >
                        <Bookmark size={16} />
                      </div>

                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                          <span
                            style={{
                              fontSize: '14.5px',
                              fontWeight: 600,
                              color: 'var(--text-main)'
                            }}
                          >
                            {snap.label || t('snapshotsView.triggerMilestone', 'Kilometre Taşı')}
                          </span>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              padding: '2px 8px',
                              borderRadius: '12px',
                              fontSize: '11px',
                              fontWeight: 600,
                              color: badge.color,
                              backgroundColor: badge.bg
                            }}
                          >
                            {badge.label}
                          </span>
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '16px',
                            fontSize: '12px',
                            color: 'var(--text-muted)',
                            marginTop: '6px',
                            flexWrap: 'wrap'
                          }}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <Clock size={12} />
                            {dateStr}
                          </span>
                          <span>•</span>
                          <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <FileText size={12} />
                            {snap.wordCount.toLocaleString()} {t('snapshotsView.words', 'kelime')}
                          </span>
                          <span>•</span>
                          <span>
                            {t('snapshotsView.chaptersCount', { count: snap.chapterCount })}, {t('snapshotsView.scenesCount', { count: snap.sceneCount })}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginLeft: '16px' }}>
                      <button
                        type="button"
                        onClick={() => handleOpenDiff(snap)}
                        title={tt("auto.61b6e646")}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '6px 12px',
                          borderRadius: '6px',
                          backgroundColor: 'var(--bg-canvas)',
                          color: 'var(--text-main)',
                          border: '1px solid var(--border-subtle)',
                          fontSize: '12.5px',
                          fontWeight: 500,
                          cursor: 'pointer'
                        }}
                      >
                        {t('snapshotsView.compare')}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenPreview(snap)}
                        title={t('snapshotsView.preview', 'Önizle')}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '6px 12px',
                          borderRadius: '6px',
                          backgroundColor: 'var(--bg-canvas)',
                          color: 'var(--text-main)',
                          border: '1px solid var(--border-subtle)',
                          fontSize: '12.5px',
                          fontWeight: 500,
                          cursor: 'pointer'
                        }}
                      >
                        <Eye size={13} />
                        <span>{t('snapshotsView.preview', 'Önizle')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSnapshotToRestore(snap)}
                        title={t('snapshotsView.restore', 'Geri Yükle')}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '6px 12px',
                          borderRadius: '6px',
                          backgroundColor: 'var(--accent-dim)',
                          color: 'var(--accent)',
                          border: '1px solid transparent',
                          fontSize: '12.5px',
                          fontWeight: 600,
                          cursor: 'pointer'
                        }}
                      >
                        <RotateCcw size={13} />
                        <span>{t('snapshotsView.restore', 'Geri Yükle')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSnapshotToDelete(snap)}
                        title={t('snapshotsView.delete', 'Sil')}
                        style={{
                          padding: '6px 8px',
                          borderRadius: '6px',
                          backgroundColor: 'transparent',
                          color: 'var(--text-faint)',
                          border: 'none',
                          cursor: 'pointer'
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )
        ) : (
          /* BACKUPS TAB */
          backups.length === 0 ? (
            <div
              style={{
                padding: '60px 20px',
                textAlign: 'center',
                backgroundColor: 'var(--bg-surface)',
                borderRadius: '10px',
                border: '1px dashed var(--border-subtle)',
                maxWidth: '560px',
                margin: '40px auto 0 auto'
              }}
            >
              <Archive size={36} color="var(--accent)" style={{ marginBottom: '14px' }} />
              <h3 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-main)', marginBottom: '8px' }}>
                {t('snapshotsView.noBackupsYet')}
              </h3>
              <p style={{ fontSize: '13px', color: 'var(--text-muted)', lineHeight: 1.5, marginBottom: '20px' }}>
                {t('snapshotsView.noBackupsDesc')}
              </p>
              <button
                type="button"
                onClick={handleCreateBackup}
                disabled={isCreatingBackup}
                style={{
                  padding: '8px 16px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-contrast)',
                  fontSize: '13px',
                  fontWeight: 600,
                  border: 'none',
                  cursor: isCreatingBackup ? 'not-allowed' : 'pointer'
                }}
              >
                {t('snapshotsView.createFirstBackup')}
              </button>
            </div>
          ) : (
            <div style={{ maxWidth: '860px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  textTransform: 'none',
                  letterSpacing: '0',
                  color: 'var(--text-faint)',
                  marginBottom: '4px',
                  paddingLeft: '2px'
                }}
              >
                {t('snapshotsView.backupsHeader', { count: backups.length })}
              </div>

              {backups.map((b) => {
                const dateStr = new Date(b.createdAt).toLocaleString(tt("auto.27b977bb"), {
                  dateStyle: 'medium',
                  timeStyle: 'short'
                })
                const sizeKb = (b.sizeBytes / 1024).toFixed(1)

                return (
                  <div
                    key={b.id}
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderRadius: '8px',
                      border: '1px solid var(--border-subtle)',
                      padding: '16px 20px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          marginTop: '2px',
                          width: '32px',
                          height: '32px',
                          borderRadius: '6px',
                          backgroundColor: 'var(--bg-canvas)',
                          border: '1px solid var(--border-subtle)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: 'var(--accent)',
                          flexShrink: 0
                        }}
                      >
                        <Archive size={16} />
                      </div>

                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                          <span
                            style={{
                              fontSize: '14px',
                              fontWeight: 600,
                              color: 'var(--text-main)'
                            }}
                            className="truncate"
                            title={b.filename}
                          >
                            {b.filename}
                          </span>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              padding: '2px 8px',
                              borderRadius: '12px',
                              fontSize: '11px',
                              fontWeight: 600,
                              color: 'var(--accent)',
                              backgroundColor: 'var(--accent-dim)'
                            }}
                          >
                            ZIP
                          </span>
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '16px',
                            fontSize: '12px',
                            color: 'var(--text-muted)',
                            marginTop: '6px',
                            flexWrap: 'wrap'
                          }}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <Clock size={12} />
                            {dateStr}
                          </span>
                          <span>•</span>
                          <span>{sizeKb} KB</span>
                          <span>•</span>
                          <span>{b.wordCount.toLocaleString()} {t('snapshotsView.words', 'kelime')}</span>
                          <span>•</span>
                          <span>{t('snapshotsView.chaptersCount', { count: b.chapterCount })}, {t('snapshotsView.scenesCount', { count: b.sceneCount })}</span>
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginLeft: '16px' }}>
                      <button
                        type="button"
                        onClick={() => setBackupToRestore(b)}
                        title={t('snapshotsView.restore', 'Geri Yükle')}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '6px 12px',
                          borderRadius: '6px',
                          backgroundColor: 'var(--accent-dim)',
                          color: 'var(--accent)',
                          border: '1px solid transparent',
                          fontSize: '12.5px',
                          fontWeight: 600,
                          cursor: 'pointer'
                        }}
                      >
                        <RotateCcw size={13} />
                        <span>{t('snapshotsView.restore', 'Geri Yükle')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setBackupToDelete(b)}
                        title={t('snapshotsView.delete', 'Sil')}
                        style={{
                          padding: '6px 8px',
                          borderRadius: '6px',
                          backgroundColor: 'transparent',
                          color: 'var(--text-faint)',
                          border: 'none',
                          cursor: 'pointer'
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )
        )}
      </div>

      {/* Modals */}
      <CreateSnapshotModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSave={handleCreateSnapshot}
      />

      <SnapshotDiffModal snapshot={diffSnapshot} onClose={() => setDiffSnapshot(null)} />

      <SnapshotPreviewModal
        snapshot={previewSnapshot}
        indexItem={previewIndexItem}
        isOpen={isPreviewOpen}
        onClose={() => {
          setIsPreviewOpen(false)
          setPreviewSnapshot(null)
          setPreviewIndexItem(null)
        }}
        onRestore={(id) => {
          const item = snapshots.find((s) => s.id === id)
          if (item) setSnapshotToRestore(item)
        }}
      />

      {/* Snapshot Restore Confirmation Dialog */}
      {snapshotToRestore && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.5)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 150,
            padding: '20px'
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '460px',
              backgroundColor: 'var(--bg-surface)',
              borderRadius: '10px',
              border: '1px solid var(--border-subtle)',
              padding: '24px',
              boxShadow: '0 16px 40px rgba(0,0,0,0.2)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--accent)', marginBottom: '14px' }}>
              <RotateCcw size={22} />
              <h3 style={{ fontSize: '16px', fontWeight: 700, margin: 0, color: 'var(--text-main)' }}>
                {t('snapshotsView.restoreSnapshotTitle')}
              </h3>
            </div>

            <p style={{ fontSize: '13.5px', color: 'var(--text-main)', lineHeight: 1.5, marginBottom: '12px' }}>
              {t('snapshotsView.restoreSnapshotPrompt')}
              <br />
              <strong>{snapshotToRestore.label || t('snapshotsView.triggerMilestone', 'Anlık Görüntü')}</strong> ({new Date(snapshotToRestore.createdAt).toLocaleString(tt("auto.27b977bb"))}).
            </p>

            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px',
                padding: '10px 12px',
                borderRadius: '6px',
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-subtle)',
                fontSize: '12px',
                color: 'var(--text-muted)',
                marginBottom: '20px'
              }}
            >
              <ShieldCheck size={16} color="var(--accent)" style={{ flexShrink: 0, marginTop: '2px' }} />
              <div>
                {t('snapshotsView.restoreSnapshotSafety')}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setSnapshotToRestore(null)}
                disabled={isRestoring}
                style={{
                  padding: '8px 14px',
                  borderRadius: '6px',
                  fontSize: '13px',
                  color: 'var(--text-muted)',
                  backgroundColor: 'transparent',
                  border: '1px solid var(--border-subtle)',
                  cursor: 'pointer'
                }}
              >
                {t('snapshotsView.cancel')}
              </button>
              <button
                type="button"
                onClick={handleConfirmRestore}
                disabled={isRestoring}
                style={{
                  padding: '8px 16px',
                  borderRadius: '6px',
                  fontSize: '13px',
                  fontWeight: 600,
                  color: 'var(--accent-contrast)',
                  backgroundColor: 'var(--accent)',
                  border: 'none',
                  cursor: isRestoring ? 'not-allowed' : 'pointer',
                  opacity: isRestoring ? 0.7 : 1
                }}
              >
                {isRestoring ? t('snapshotsView.restoring') : t('snapshotsView.restoreSnapshotConfirm')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Snapshot Delete Confirmation Dialog */}
      {snapshotToDelete && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.5)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 150,
            padding: '20px'
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '420px',
              backgroundColor: 'var(--bg-surface)',
              borderRadius: '10px',
              border: '1px solid var(--border-subtle)',
              padding: '24px',
              boxShadow: '0 16px 40px rgba(0,0,0,0.2)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#ef4444', marginBottom: '14px' }}>
              <AlertTriangle size={22} />
              <h3 style={{ fontSize: '16px', fontWeight: 700, margin: 0, color: 'var(--text-main)' }}>
                {t('snapshotsView.deleteSnapshotTitle')}
              </h3>
            </div>

            <p style={{ fontSize: '13px', color: 'var(--text-muted)', lineHeight: 1.5, marginBottom: '20px' }}>
              {t('snapshotsView.deleteSnapshotPrompt', { label: snapshotToDelete.label || t('snapshotsView.triggerMilestone', 'Anlık Görüntü') })}
            </p>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setSnapshotToDelete(null)}
                style={{
                  padding: '8px 14px',
                  borderRadius: '6px',
                  fontSize: '13px',
                  color: 'var(--text-muted)',
                  backgroundColor: 'transparent',
                  border: '1px solid var(--border-subtle)',
                  cursor: 'pointer'
                }}
              >
                {t('snapshotsView.cancel')}
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                style={{
                  padding: '8px 16px',
                  borderRadius: '6px',
                  fontSize: '13px',
                  fontWeight: 600,
                  color: '#fff',
                  backgroundColor: '#ef4444',
                  border: 'none',
                  cursor: 'pointer'
                }}
              >
                {t('snapshotsView.delete')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Backup Restore Confirmation Dialog */}
      {backupToRestore && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.5)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 150,
            padding: '20px'
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '480px',
              backgroundColor: 'var(--bg-surface)',
              borderRadius: '10px',
              border: '1px solid var(--border-subtle)',
              padding: '24px',
              boxShadow: '0 16px 40px rgba(0,0,0,0.2)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--accent)', marginBottom: '14px' }}>
              <RotateCcw size={22} />
              <h3 style={{ fontSize: '16px', fontWeight: 700, margin: 0, color: 'var(--text-main)' }}>
                {t('snapshotsView.restoreBackupTitle')}
              </h3>
            </div>

            <p style={{ fontSize: '13.5px', color: 'var(--text-main)', lineHeight: 1.5, marginBottom: '12px' }}>
              {t('snapshotsView.restoreBackupPrompt')}
              <br />
              <code style={{ fontSize: '12px', wordBreak: 'break-all', backgroundColor: 'var(--bg-canvas)', padding: '2px 4px', borderRadius: '4px' }}>
                {backupToRestore.filename}
              </code>
            </p>

            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px',
                padding: '10px 12px',
                borderRadius: '6px',
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-subtle)',
                fontSize: '12px',
                color: 'var(--text-muted)',
                marginBottom: '20px'
              }}
            >
              <ShieldCheck size={16} color="var(--accent)" style={{ flexShrink: 0, marginTop: '2px' }} />
              <div>
                {t('snapshotsView.restoreBackupSafety')}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setBackupToRestore(null)}
                disabled={isRestoring}
                style={{
                  padding: '8px 14px',
                  borderRadius: '6px',
                  fontSize: '13px',
                  color: 'var(--text-muted)',
                  backgroundColor: 'transparent',
                  border: '1px solid var(--border-subtle)',
                  cursor: 'pointer'
                }}
              >
                {t('snapshotsView.cancel')}
              </button>
              <button
                type="button"
                onClick={handleConfirmRestoreBackup}
                disabled={isRestoring}
                style={{
                  padding: '8px 16px',
                  borderRadius: '6px',
                  fontSize: '13px',
                  fontWeight: 600,
                  color: 'var(--accent-contrast)',
                  backgroundColor: 'var(--accent)',
                  border: 'none',
                  cursor: isRestoring ? 'not-allowed' : 'pointer',
                  opacity: isRestoring ? 0.7 : 1
                }}
              >
                {isRestoring ? t('snapshotsView.restoringProject') : t('snapshotsView.restoreBackupConfirm')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Backup Delete Confirmation Dialog */}
      {backupToDelete && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.5)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 150,
            padding: '20px'
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '420px',
              backgroundColor: 'var(--bg-surface)',
              borderRadius: '10px',
              border: '1px solid var(--border-subtle)',
              padding: '24px',
              boxShadow: '0 16px 40px rgba(0,0,0,0.2)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#ef4444', marginBottom: '14px' }}>
              <AlertTriangle size={22} />
              <h3 style={{ fontSize: '16px', fontWeight: 700, margin: 0, color: 'var(--text-main)' }}>
                {t('snapshotsView.deleteBackupTitle')}
              </h3>
            </div>

            <p style={{ fontSize: '13px', color: 'var(--text-muted)', lineHeight: 1.5, marginBottom: '20px' }}>
              {t('snapshotsView.deleteBackupPrompt', { filename: backupToDelete.filename })}
            </p>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setBackupToDelete(null)}
                style={{
                  padding: '8px 14px',
                  borderRadius: '6px',
                  fontSize: '13px',
                  color: 'var(--text-muted)',
                  backgroundColor: 'transparent',
                  border: '1px solid var(--border-subtle)',
                  cursor: 'pointer'
                }}
              >
                {t('snapshotsView.cancel')}
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteBackup}
                style={{
                  padding: '8px 16px',
                  borderRadius: '6px',
                  fontSize: '13px',
                  fontWeight: 600,
                  color: '#fff',
                  backgroundColor: '#ef4444',
                  border: 'none',
                  cursor: 'pointer'
                }}
              >
                {t('snapshotsView.deleteBackupConfirm')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
