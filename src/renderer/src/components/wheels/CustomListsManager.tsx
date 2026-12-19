import React, { useState } from 'react'
import {
  Plus,
  Edit2,
  Trash2,
  Download,
  Upload,
  Sparkles,
  FileText
} from 'lucide-react'
import {
  CustomNameList,
  exportListToTxt,
  exportListToJson,
  validateCustomListJson
} from '../../../../shared/wheels/customLists'
import { CreateListModal } from './CreateListModal'
import { ConfirmModal } from '../common/ConfirmModal'
import { useTranslation, tt } from '../../i18n/i18nStore'

interface CustomListsManagerProps {
  lists: CustomNameList[]
  projectId: string
  onSaveList: (list: CustomNameList) => Promise<boolean>
  onDeleteList: (listId: string) => Promise<boolean>
  onToast: (msg: string) => void
}

export const CustomListsManager: React.FC<CustomListsManagerProps> = ({
  lists,
  projectId,
  onSaveList,
  onDeleteList,
  onToast
}) => {
  const { t } = useTranslation()

  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [editingList, setEditingList] = useState<CustomNameList | null>(null)
  const [deletingListId, setDeletingListId] = useState<string | null>(null)
  const [listToDelete, setListToDelete] = useState<CustomNameList | null>(null)

  const handleEdit = (list: CustomNameList) => {
    setEditingList(list)
    setIsCreateOpen(true)
  }

  const handleCloseModal = () => {
    setIsCreateOpen(false)
    setEditingList(null)
  }

  const handleDelete = (list: CustomNameList) => {
    setListToDelete(list)
  }

  const handleConfirmDelete = async () => {
    if (!listToDelete) return
    const list = listToDelete
    setDeletingListId(list.id)
    const success = await onDeleteList(list.id)
    setDeletingListId(null)
    setListToDelete(null)
    if (success) {
      onToast(t('wheels.listDeletedToast', 'Liste başarıyla silindi.'))
    }
  }

  const handleExportTxt = async (list: CustomNameList) => {
    try {
      const content = exportListToTxt(list)
      const res = await window.vrigoApi.exportWheelFile(list.title, content, 'txt')
      if (res.success && res.data) {
        onToast(t('wheels.exportedToast', 'Liste TXT olarak dışa aktarıldı.'))
      }
    } catch {
      onToast(t('common.error', 'Dışa aktarma başarısız.'))
    }
  }

  const handleExportJson = async (list: CustomNameList) => {
    try {
      const content = exportListToJson(list)
      const res = await window.vrigoApi.exportWheelFile(list.title, content, 'json')
      if (res.success && res.data) {
        onToast(t('wheels.exportedToast', 'Liste JSON olarak dışa aktarıldı.'))
      }
    } catch {
      onToast(t('common.error', 'Dışa aktarma başarısız.'))
    }
  }

  const handleImportFile = async () => {
    try {
      const res = await window.vrigoApi.selectImportWheelFile()
      if (!res.success || !res.data) return

      const { filePath, content, ext } = res.data
      let listTitle = filePath.split(/[\\/]/).pop()?.replace(/\.[^/.]+$/, '') || tt('nameUi.importedList')
      let items: string[] = []
      let type: 'name' | 'surname' = 'name'
      let gender: any = 'unspecified'

      if (ext === 'json') {
        try {
          const parsed = JSON.parse(content)
          const validation = validateCustomListJson(parsed)
          if (!validation.valid || !validation.data) {
            onToast(validation.error || tt('nameUi.badJson'))
            return
          }
          if (validation.data.title) listTitle = validation.data.title
          if (validation.data.type) type = validation.data.type
          if (validation.data.gender) gender = validation.data.gender
          if (validation.data.items) items = validation.data.items
        } catch {
          onToast(tt('nameUi.unreadableJson'))
          return
        }
      } else {
        // Plain TXT: split lines
        items = content
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter((l) => l.length > 0)
      }

      if (items.length === 0) {
        onToast(tt('nameUi.noNames'))
        return
      }

      const newList: CustomNameList = {
        id: '',
        projectId,
        title: listTitle,
        type,
        gender,
        items,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }

      const ok = await onSaveList(newList)
      if (ok) {
        onToast(t('wheels.importedToast', `"${listTitle}" (${items.length} isim) başarıyla içe aktarıldı.`))
      }
    } catch {
      onToast(t('common.error', 'İçe aktarma hatası.'))
    }
  }

  const getGenderBadge = (list: CustomNameList) => {
    if (list.type === 'surname') return null
    switch (list.gender) {
      case 'female':
        return <span style={{ fontSize: '11px', color: '#f472b6', backgroundColor: 'rgba(244, 114, 182, 0.12)', padding: '2px 8px', borderRadius: '4px' }}>{tt('nameUi.female')}</span>
      case 'male':
        return <span style={{ fontSize: '11px', color: '#60a5fa', backgroundColor: 'rgba(96, 165, 250, 0.12)', padding: '2px 8px', borderRadius: '4px' }}>{tt('nameUi.male')}</span>
      case 'unisex':
        return <span style={{ fontSize: '11px', color: '#a78bfa', backgroundColor: 'rgba(167, 139, 250, 0.12)', padding: '2px 8px', borderRadius: '4px' }}>{tt('nameUi.unisex')}</span>
      default:
        return <span style={{ fontSize: '11px', color: 'var(--text-muted)', backgroundColor: 'var(--bg-canvas)', padding: '2px 8px', borderRadius: '4px' }}>{tt('nameUi.general')}</span>
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Top Action Toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '10px',
          padding: '14px 20px',
          flexWrap: 'wrap',
          gap: '12px'
        }}
      >
        <div>
          <h3
            style={{
              fontSize: '14px',
              fontWeight: 600,
              color: 'var(--text-main)',
              margin: 0
            }}
          >
            {t('wheels.myListsHeader', 'Özel İsim Listelerim')} ({lists.length})
          </h3>
          <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
            {t('wheels.myListsHeaderDesc', 'Kendi yarattığınız veya AI ile türettiğiniz isim listelerini buradan yönetin.')}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            onClick={handleImportFile}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 13px',
              borderRadius: '6px',
              backgroundColor: 'var(--bg-card)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-main)',
              fontSize: '12.5px',
              fontWeight: 500,
              cursor: 'pointer'
            }}
          >
            <Upload size={14} />
            <span>{t('wheels.importFile', 'Dosyadan İçe Aktar')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingList(null)
              setIsCreateOpen(true)
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 15px',
              borderRadius: '6px',
              backgroundColor: 'var(--accent)',
              border: 'none',
              color: 'var(--accent-contrast)',
              fontSize: '12.5px',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            <Plus size={15} />
            <span>{t('wheels.newListBtn', '+ Yeni Liste')}</span>
          </button>
        </div>
      </div>

      {/* Empty State */}
      {lists.length === 0 ? (
        <div
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px dashed var(--border-subtle)',
            borderRadius: '12px',
            padding: '48px 24px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '12px'
          }}
        >
          <div
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '50%',
              backgroundColor: 'var(--bg-card)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent)',
              border: '1px solid var(--border-subtle)'
            }}
          >
            <Sparkles size={22} />
          </div>
          <h4
            style={{
              fontSize: '15px',
              fontWeight: 600,
              color: 'var(--text-main)',
              margin: 0,
              fontFamily: 'var(--font-serif)'
            }}
          >
            {t('wheels.noCustomListsTitle', 'Henüz Özel İsim Listeniz Yok')}
          </h4>
          <p
            style={{
              fontSize: '13px',
              color: 'var(--text-muted)',
              maxWidth: '460px',
              margin: 0,
              lineHeight: '1.5'
            }}
          >
            {t(
              'wheels.noCustomListsDesc',
              'Gemini, ChatGPT veya kendi notlarınızdan aldığınız 100-500+ isimlik listeleri doğrudan yapıştırarak romanınıza özel çarklar oluşturabilirsiniz.'
            )}
          </p>
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            style={{
              marginTop: '8px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 18px',
              borderRadius: '6px',
              backgroundColor: 'var(--accent)',
              border: 'none',
              color: 'var(--accent-contrast)',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            <Plus size={15} />
            <span>{t('wheels.createFirstList', 'İlk Listenizi Oluşturun')}</span>
          </button>
        </div>
      ) : (
        /* Lists Grid */
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '14px' }}>
          {lists.map((list) => {
            const isDeleting = deletingListId === list.id

            return (
              <div
                key={list.id}
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '10px',
                  padding: '16px 18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                  transition: 'border-color 0.15s ease',
                  opacity: isDeleting ? 0.5 : 1
                }}
              >
                {/* List Card Header */}
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px' }}>
                  <div>
                    <h4
                      style={{
                        fontSize: '14px',
                        fontWeight: 600,
                        color: 'var(--text-main)',
                        margin: 0,
                        fontFamily: 'var(--font-serif)'
                      }}
                    >
                      {list.title}
                    </h4>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '6px', flexWrap: 'wrap' }}>
                      <span
                        style={{
                          fontSize: '11px',
                          color: 'var(--text-muted)',
                          backgroundColor: 'var(--bg-canvas)',
                          padding: '2px 8px',
                          borderRadius: '4px',
                          border: '1px solid var(--border-subtle)'
                        }}
                      >
                        {list.type === 'name' ? tt('nameUi.firstName') : tt('nameUi.surname')}
                      </span>
                      {getGenderBadge(list)}
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        {list.items.length} {t('wheels.itemCount', 'isim')}
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
                    <button
                      type="button"
                      onClick={() => handleEdit(list)}
                      title={t('wheels.edit', 'Düzenle')}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--text-muted)',
                        padding: '6px',
                        borderRadius: '4px',
                        cursor: 'pointer'
                      }}
                    >
                      <Edit2 size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(list)}
                      disabled={isDeleting}
                      title={t('wheels.delete', 'Sil')}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--text-muted)',
                        padding: '6px',
                        borderRadius: '4px',
                        cursor: 'pointer'
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {/* Sample items preview chips */}
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '4px',
                    maxHeight: '52px',
                    overflow: 'hidden'
                  }}
                >
                  {list.items.slice(0, 6).map((item, idx) => (
                    <span
                      key={idx}
                      style={{
                        fontSize: '11px',
                        backgroundColor: 'var(--bg-card)',
                        color: 'var(--text-muted)',
                        padding: '2px 6px',
                        borderRadius: '3px',
                        border: '1px solid var(--border-subtle)'
                      }}
                    >
                      {item}
                    </span>
                  ))}
                  {list.items.length > 6 && (
                    <span
                      style={{
                        fontSize: '10.5px',
                        color: 'var(--text-faint)',
                        alignSelf: 'center',
                        padding: '2px 4px'
                      }}
                    >
                      +{list.items.length - 6} {t('wheels.more', 'daha')}
                    </span>
                  )}
                </div>

                {/* Export Footer */}
                <div
                  style={{
                    paddingTop: '8px',
                    borderTop: '1px solid var(--border-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                    gap: '8px'
                  }}
                >
                  <button
                    type="button"
                    onClick={() => handleExportTxt(list)}
                    style={{
                      fontSize: '11px',
                      color: 'var(--text-muted)',
                      backgroundColor: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '3px 6px'
                    }}
                  >
                    <FileText size={12} />
                    <span>TXT</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportJson(list)}
                    style={{
                      fontSize: '11px',
                      color: 'var(--text-muted)',
                      backgroundColor: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '3px 6px'
                    }}
                  >
                    <Download size={12} />
                    <span>JSON</span>
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Modal for Create/Edit */}
      {isCreateOpen && (
        <CreateListModal
          isOpen={isCreateOpen}
          onClose={handleCloseModal}
          onSave={onSaveList}
          initialList={editingList}
          projectId={projectId}
        />
      )}

      {/* Delete Confirmation Modal */}
      {listToDelete && (
        <ConfirmModal
          isOpen={Boolean(listToDelete)}
          title={t('common.delete', 'Listeyi Sil')}
          message={t('wheels.deleteListConfirm', `"${listToDelete.title}" listesini silmek istediğinizden emin misiniz?`)}
          confirmLabel={t('common.delete', 'Sil')}
          variant="danger"
          isProcessing={Boolean(deletingListId)}
          onConfirm={handleConfirmDelete}
          onCancel={() => setListToDelete(null)}
        />
      )}
    </div>
  )
}
