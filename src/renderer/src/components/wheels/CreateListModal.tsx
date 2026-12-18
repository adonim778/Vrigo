import React, { useState, useMemo } from 'react'
import {
  X,
  Plus,
  Upload,
  AlertTriangle,
  CheckCircle2,
  FileText
} from 'lucide-react'
import {
  CustomNameList,
  ListType,
  NameGender,
  parseNameListInput,
  validateCustomListJson
} from '../../../../shared/wheels/customLists'
import { useTranslation } from '../../i18n/i18nStore'

interface CreateListModalProps {
  isOpen: boolean
  onClose: () => void
  onSave: (list: CustomNameList) => Promise<boolean>
  initialList?: CustomNameList | null
  projectId: string
}

export const CreateListModal: React.FC<CreateListModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialList,
  projectId
}) => {
  const { t } = useTranslation()

  const [title, setTitle] = useState(initialList?.title || '')
  const [type, setType] = useState<ListType>(initialList?.type || 'name')
  const [gender, setGender] = useState<NameGender>(initialList?.gender || 'unspecified')
  const [rawText, setRawText] = useState(initialList?.items.join('\n') || '')
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Parse raw text dynamically
  const parseResult = useMemo(() => {
    return parseNameListInput(rawText)
  }, [rawText])

  if (!isOpen) return null

  const handleFileImport = async () => {
    try {
      const res = await window.vrigoApi.selectImportWheelFile()
      if (!res.success || !res.data) return

      const { content, ext } = res.data
      if (ext === 'json') {
        try {
          const parsed = JSON.parse(content)
          const validation = validateCustomListJson(parsed)
          if (!validation.valid || !validation.data) {
            setError(validation.error || 'Geçersiz JSON formatı.')
            return
          }
          if (validation.data.title) setTitle(validation.data.title)
          if (validation.data.type) setType(validation.data.type)
          if (validation.data.gender) setGender(validation.data.gender)
          if (validation.data.items) setRawText(validation.data.items.join('\n'))
          setError(null)
        } catch {
          setError('JSON dosyası okunamadı. Geçerli bir JSON dosyası seçiniz.')
        }
      } else {
        // Plain TXT
        setRawText(content)
        setError(null)
      }
    } catch (err: any) {
      setError(err.message || 'Dosya içe aktarılamadı.')
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) {
      setError(t('wheels.errorTitleRequired', 'Lütfen bir liste adı girin.'))
      return
    }

    if (parseResult.uniqueCleanItems.length === 0) {
      setError(t('wheels.errorNoItems', 'Listeye en az bir geçerli isim eklemelisiniz.'))
      return
    }

    setIsSaving(true)
    setError(null)

    const listData: CustomNameList = {
      id: initialList?.id || '',
      projectId,
      title: title.trim(),
      type,
      gender: type === 'name' ? gender : undefined,
      items: parseResult.uniqueCleanItems,
      createdAt: initialList?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }

    const ok = await onSave(listData)
    setIsSaving(false)
    if (ok) {
      onClose()
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.72)',
        backdropFilter: 'blur(3px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px'
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '680px',
          maxHeight: '90vh',
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '12px',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 16px 40px rgba(0,0,0,0.5)',
          overflow: 'hidden'
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 22px',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: 'var(--bg-card)'
          }}
        >
          <div>
            <h2
              style={{
                fontSize: '15px',
                fontWeight: 700,
                color: 'var(--text-main)',
                margin: 0,
                fontFamily: 'var(--font-serif)'
              }}
            >
              {initialList ? t('wheels.editList', 'Listeyi Düzenle') : t('wheels.createList', 'Yeni İsim Listesi Oluştur')}
            </h2>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '3px 0 0 0' }}>
              {t('wheels.createListSubtitle', 'AI çıktısı veya toplu metin yapıştırarak listenizi saniyeler içinde hazırlayın.')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close', 'Kapat')}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: '6px',
              borderRadius: '6px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Content Form */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
          <div
            style={{
              padding: '20px 22px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              flex: 1
            }}
          >
            {error && (
              <div
                style={{
                  padding: '10px 14px',
                  backgroundColor: 'rgba(239, 68, 68, 0.12)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  borderRadius: '6px',
                  color: '#f87171',
                  fontSize: '12.5px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
              >
                <AlertTriangle size={15} />
                <span>{error}</span>
              </div>
            )}

            {/* List Title */}
            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: '12px',
                  fontWeight: 600,
                  color: 'var(--text-main)',
                  marginBottom: '6px'
                }}
              >
                {t('wheels.listTitle', 'Liste Adı')} *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('wheels.listTitlePlaceholder', 'Örn: Karanlık Fantastik Erkek İsimleri')}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '6px',
                  color: 'var(--text-main)',
                  fontSize: '13px',
                  outline: 'none'
                }}
                autoFocus
              />
            </div>

            {/* Type & Gender Selection Row */}
            <div style={{ display: 'grid', gridTemplateColumns: type === 'name' ? '1fr 1fr' : '1fr', gap: '14px' }}>
              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '12px',
                    fontWeight: 600,
                    color: 'var(--text-main)',
                    marginBottom: '6px'
                  }}
                >
                  {t('wheels.listType', 'Liste Türü')}
                </label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as ListType)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    backgroundColor: 'var(--bg-canvas)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '6px',
                    color: 'var(--text-main)',
                    fontSize: '13px'
                  }}
                >
                  <option value="name">{t('wheels.typeFirstName', 'İsim (Ad)')}</option>
                  <option value="surname">{t('wheels.typeSurname', 'Soyisim')}</option>
                </select>
              </div>

              {type === 'name' && (
                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '12px',
                      fontWeight: 600,
                      color: 'var(--text-main)',
                      marginBottom: '6px'
                    }}
                  >
                    {t('wheels.genderCategory', 'Cinsiyet Kategorisi')}
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as NameGender)}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      backgroundColor: 'var(--bg-canvas)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '6px',
                      color: 'var(--text-main)',
                      fontSize: '13px'
                    }}
                  >
                    <option value="unspecified">{t('wheels.genderUnspecified', 'Belirtilmemiş / Genel')}</option>
                    <option value="female">{t('wheels.female', 'Kadın')}</option>
                    <option value="male">{t('wheels.male', 'Erkek')}</option>
                    <option value="unisex">{t('wheels.unisex', 'Unisex')}</option>
                  </select>
                </div>
              )}
            </div>

            {/* Paste Textarea */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                <label
                  style={{
                    fontSize: '12px',
                    fontWeight: 600,
                    color: 'var(--text-main)'
                  }}
                >
                  {t('wheels.pasteInputLabel', 'İsimleri Yapıştır (Satır satır, virgüllü veya AI listesi)')}
                </label>
                <button
                  type="button"
                  onClick={handleFileImport}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    fontSize: '11.5px',
                    color: 'var(--accent)',
                    backgroundColor: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '2px 4px'
                  }}
                >
                  <Upload size={13} />
                  <span>{t('wheels.importFromFile', 'Dosyadan İçe Aktar (.txt / .json)')}</span>
                </button>
              </div>
              <textarea
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={`Örnek:\n1. Arven\n2. Kael\n3. Taren\nveya: Arven, Kael, Taren, Lyra\n(Gemini veya ChatGPT'den aldığınız listeyi olduğu gibi yapıştırabilirsiniz)`}
                rows={7}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '6px',
                  color: 'var(--text-main)',
                  fontSize: '12.5px',
                  fontFamily: 'monospace',
                  lineHeight: '1.45',
                  resize: 'vertical',
                  outline: 'none'
                }}
              />
            </div>

            {/* Smart Preview Stats Bar */}
            <div
              style={{
                backgroundColor: 'var(--bg-card)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '8px',
                padding: '12px 16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <FileText size={15} color="var(--accent)" />
                  <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-main)' }}>
                    {t('wheels.previewTitle', 'Liste Önizlemesi')}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '11.5px' }}>
                  <span style={{ color: 'var(--text-muted)' }}>
                    {parseResult.totalFound} {t('wheels.totalItems', 'öğe')}
                  </span>
                  <span style={{ color: '#4ade80', fontWeight: 600 }}>
                    ✓ {parseResult.uniqueCount} {t('wheels.uniqueClean', 'benzersiz')}
                  </span>
                  {parseResult.duplicateCount > 0 && (
                    <span style={{ color: '#fbbf24' }}>
                      ⚠ {parseResult.duplicateCount} {t('wheels.duplicate', 'tekrar')}
                    </span>
                  )}
                </div>
              </div>

              {/* Sample parsed chips preview */}
              {parseResult.uniqueCleanItems.length > 0 ? (
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '6px',
                    maxHeight: '110px',
                    overflowY: 'auto',
                    padding: '4px 0'
                  }}
                >
                  {parseResult.uniqueCleanItems.slice(0, 30).map((name, i) => (
                    <span
                      key={i}
                      style={{
                        fontSize: '11px',
                        backgroundColor: 'var(--bg-canvas)',
                        color: 'var(--text-main)',
                        padding: '2px 8px',
                        borderRadius: '4px',
                        border: '1px solid var(--border-subtle)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      <CheckCircle2 size={10} color="#4ade80" />
                      {name}
                    </span>
                  ))}
                  {parseResult.uniqueCleanItems.length > 30 && (
                    <span
                      style={{
                        fontSize: '11px',
                        color: 'var(--text-faint)',
                        alignSelf: 'center',
                        padding: '2px 6px'
                      }}
                    >
                      +{parseResult.uniqueCleanItems.length - 30} {t('wheels.more', 'daha')}
                    </span>
                  )}
                </div>
              ) : (
                <div style={{ fontSize: '12px', color: 'var(--text-faint)', fontStyle: 'italic' }}>
                  {t('wheels.noItemsParsedYet', 'Henüz geçerli isim bulunamadı. Yukarıya isim listesi yapıştırın.')}
                </div>
              )}
            </div>
          </div>

          {/* Actions Footer */}
          <div
            style={{
              padding: '14px 22px',
              borderTop: '1px solid var(--border-subtle)',
              backgroundColor: 'var(--bg-card)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: '10px'
            }}
          >
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '7px 14px',
                borderRadius: '6px',
                backgroundColor: 'transparent',
                color: 'var(--text-muted)',
                border: '1px solid var(--border-subtle)',
                fontSize: '12.5px',
                fontWeight: 500,
                cursor: 'pointer'
              }}
            >
              {t('common.cancel', 'İptal')}
            </button>
            <button
              type="submit"
              disabled={isSaving || parseResult.uniqueCleanItems.length === 0}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 18px',
                borderRadius: '6px',
                backgroundColor: parseResult.uniqueCleanItems.length === 0 ? 'var(--bg-canvas)' : 'var(--accent)',
                color: parseResult.uniqueCleanItems.length === 0 ? 'var(--text-faint)' : '#fff',
                border: 'none',
                fontSize: '12.5px',
                fontWeight: 600,
                cursor: parseResult.uniqueCleanItems.length === 0 ? 'not-allowed' : 'pointer'
              }}
            >
              <Plus size={14} />
              <span>{isSaving ? t('common.saving', 'Kaydediliyor…') : t('wheels.saveList', 'Listeyi Kaydet')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
