import React, { useState, useMemo } from 'react'
import {
  Search,
  Trash2,
  RotateCcw,
  Plus,
  Copy,
  Check,
  UserPlus,
  CheckSquare,
  Square,
  AlertTriangle,
  Layers,
  X
} from 'lucide-react'
import {
  FEMALE_NAMES,
  MALE_NAMES,
  UNISEX_NAMES,
  SURNAMES
} from '../../../../shared/wheels/turkishNames'
import { CustomNameList, normalizeTurkish } from '../../../../shared/wheels/customLists'
import { ConfirmModal } from '../common/ConfirmModal'
import { useTranslation, tt } from '../../i18n/i18nStore'

export interface DatabaseRecord {
  id: string
  name: string
  type: 'name' | 'surname'
  gender?: 'female' | 'male' | 'unisex' | 'unspecified'
  sourceType: 'builtin' | 'custom'
  sourceTitle: string
  customListId?: string
  isDeleted?: boolean
}

interface NameDatabaseViewProps {
  customNameLists: CustomNameList[]
  deletedBuiltinIds: string[]
  onDeleteBuiltin: (id: string) => Promise<boolean>
  onRestoreBuiltin: (id: string) => Promise<boolean>
  onRestoreAllBuiltin: () => Promise<boolean>
  onDeleteCustomItem: (listId: string, itemName: string) => Promise<boolean>
  onAddSingleCustomName: (
    title: string,
    name: string,
    type: 'name' | 'surname',
    gender?: 'female' | 'male' | 'unisex' | 'unspecified'
  ) => Promise<boolean>
  onUseAsCharacter: (fullName: string) => void
  onToast: (msg: string) => void
}

const ITEMS_PER_PAGE = 50

export const NameDatabaseView: React.FC<NameDatabaseViewProps> = ({
  customNameLists,
  deletedBuiltinIds,
  onDeleteBuiltin,
  onRestoreBuiltin,
  onRestoreAllBuiltin,
  onDeleteCustomItem,
  onAddSingleCustomName,
  onUseAsCharacter,
  onToast
}) => {
  const { t } = useTranslation()

  // Filters State
  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'female' | 'male' | 'unisex' | 'surname'>('all')
  const [sourceFilter, setSourceFilter] = useState<'all' | 'builtin' | 'custom'>('all')
  const [showDeletedOnly, setShowDeletedOnly] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)

  // Quick Add State
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false)
  const [newEntryName, setNewEntryName] = useState('')
  const [newEntryCategory, setNewEntryCategory] = useState<'female' | 'male' | 'unisex' | 'surname'>('female')
  const [isAdding, setIsAdding] = useState(false)

  // Selection for Bulk Actions
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([])
  const [copiedId, setCopiedId] = useState<string | null>(null)

  // Confirm Delete Dialog State
  const [confirmDeleteRecord, setConfirmDeleteRecord] = useState<DatabaseRecord | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [isConfirmRestoreAllOpen, setIsConfirmRestoreAllOpen] = useState(false)
  const [isConfirmBulkDeleteOpen, setIsConfirmBulkDeleteOpen] = useState(false)

  // 1. Compile Master Database Records
  const allRecords = useMemo(() => {
    const list: DatabaseRecord[] = []

    // Built-in Female Names
    for (const fn of FEMALE_NAMES) {
      list.push({
        id: fn.id,
        name: fn.name,
        type: 'name',
        gender: 'female',
        sourceType: 'builtin',
        sourceTitle: 'Vrigo Yerel',
        isDeleted: deletedBuiltinIds.includes(fn.id)
      })
    }

    // Built-in Male Names
    for (const mn of MALE_NAMES) {
      list.push({
        id: mn.id,
        name: mn.name,
        type: 'name',
        gender: 'male',
        sourceType: 'builtin',
        sourceTitle: 'Vrigo Yerel',
        isDeleted: deletedBuiltinIds.includes(mn.id)
      })
    }

    // Built-in Unisex Names
    for (const un of UNISEX_NAMES) {
      list.push({
        id: un.id,
        name: un.name,
        type: 'name',
        gender: 'unisex',
        sourceType: 'builtin',
        sourceTitle: 'Vrigo Yerel',
        isDeleted: deletedBuiltinIds.includes(un.id)
      })
    }

    // Built-in Surnames
    for (const sn of SURNAMES) {
      list.push({
        id: sn.id,
        name: sn.surname,
        type: 'surname',
        sourceType: 'builtin',
        sourceTitle: 'Vrigo Yerel',
        isDeleted: deletedBuiltinIds.includes(sn.id)
      })
    }

    // Custom Name Lists
    for (const cl of customNameLists) {
      for (let i = 0; i < cl.items.length; i++) {
        const item = cl.items[i]
        list.push({
          id: `${cl.id}_item_${i}`,
          name: item,
          type: cl.type,
          gender: cl.type === 'name' ? cl.gender || 'unspecified' : undefined,
          sourceType: 'custom',
          sourceTitle: cl.title,
          customListId: cl.id,
          isDeleted: false
        })
      }
    }

    return list
  }, [customNameLists, deletedBuiltinIds])

  // 2. Stats calculation
  const stats = useMemo(() => {
    let female = 0
    let male = 0
    let unisex = 0
    let surnames = 0
    let custom = 0
    let deleted = 0

    for (const r of allRecords) {
      if (r.isDeleted) {
        deleted++
        continue
      }
      if (r.sourceType === 'custom') {
        custom++
      }
      if (r.type === 'surname') {
        surnames++
      } else {
        if (r.gender === 'female') female++
        else if (r.gender === 'male') male++
        else if (r.gender === 'unisex') unisex++
      }
    }

    const totalActive = allRecords.length - deleted

    return { totalActive, female, male, unisex, surnames, custom, deleted }
  }, [allRecords])

  // 3. Filter Records
  const filteredRecords = useMemo(() => {
    const q = normalizeTurkish(searchQuery.trim())

    return allRecords.filter((rec) => {
      // Deleted filter
      if (showDeletedOnly) {
        if (!rec.isDeleted) return false
      } else {
        if (rec.isDeleted) return false
      }

      // Source filter
      if (sourceFilter !== 'all' && rec.sourceType !== sourceFilter) {
        return false
      }

      // Category filter
      if (categoryFilter === 'female') {
        if (rec.type !== 'name' || rec.gender !== 'female') return false
      } else if (categoryFilter === 'male') {
        if (rec.type !== 'name' || rec.gender !== 'male') return false
      } else if (categoryFilter === 'unisex') {
        if (rec.type !== 'name' || rec.gender !== 'unisex') return false
      } else if (categoryFilter === 'surname') {
        if (rec.type !== 'surname') return false
      }

      // Search query
      if (q) {
        const normName = normalizeTurkish(rec.name)
        const normSource = normalizeTurkish(rec.sourceTitle)
        if (!normName.includes(q) && !normSource.includes(q)) {
          return false
        }
      }

      return true
    })
  }, [allRecords, searchQuery, categoryFilter, sourceFilter, showDeletedOnly])

  // 4. Pagination
  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / ITEMS_PER_PAGE))
  const paginatedRecords = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE
    return filteredRecords.slice(start, start + ITEMS_PER_PAGE)
  }, [filteredRecords, currentPage])

  // Handlers
  const handleCopy = (id: string, name: string) => {
    navigator.clipboard.writeText(name)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 1500)
    onToast(t('wheels.copiedToast', `"${name}" panoya kopyalandı.`))
  }

  const handleDeleteItem = async (rec: DatabaseRecord) => {
    setIsDeleting(true)
    let success = false
    if (rec.sourceType === 'builtin') {
      success = await onDeleteBuiltin(rec.id)
    } else if (rec.customListId) {
      success = await onDeleteCustomItem(rec.customListId, rec.name)
    }
    setIsDeleting(false)
    setConfirmDeleteRecord(null)

    if (success) {
      onToast(t('wheels.itemDeletedToast', `"${rec.name}" veritabanından silindi.`))
      setSelectedItemIds((prev) => prev.filter((id) => id !== rec.id))
    }
  }

  const handleRestoreItem = async (rec: DatabaseRecord) => {
    if (rec.sourceType === 'builtin') {
      const success = await onRestoreBuiltin(rec.id)
      if (success) {
        onToast(t('wheels.itemRestoredToast', `"${rec.name}" geri yüklendi.`))
      }
    }
  }

  const handleRestoreAll = () => {
    setIsConfirmRestoreAllOpen(true)
  }

  const handleConfirmRestoreAll = async () => {
    setIsConfirmRestoreAllOpen(false)
    const success = await onRestoreAllBuiltin()
    if (success) {
      onToast(t('wheels.allRestoredToast', 'Tüm silinen kayıtlar başarıyla geri yüklendi.'))
      setShowDeletedOnly(false)
    }
  }

  const handleBulkDelete = () => {
    if (selectedItemIds.length === 0) return
    setIsConfirmBulkDeleteOpen(true)
  }

  const handleConfirmBulkDelete = async () => {
    setIsConfirmBulkDeleteOpen(false)
    const selectedRecords = allRecords.filter((r) => selectedItemIds.includes(r.id))
    let deletedCount = 0

    for (const rec of selectedRecords) {
      if (rec.sourceType === 'builtin') {
        const ok = await onDeleteBuiltin(rec.id)
        if (ok) deletedCount++
      } else if (rec.customListId) {
        const ok = await onDeleteCustomItem(rec.customListId, rec.name)
        if (ok) deletedCount++
      }
    }

    setSelectedItemIds([])
    onToast(t('wheels.bulkDeletedToast', `${deletedCount} kayıt başarıyla silindi.`))
  }

  const handleSelectAllOnPage = () => {
    const pageIds = paginatedRecords.map((r) => r.id)
    const allSelected = pageIds.every((id) => selectedItemIds.includes(id))
    if (allSelected) {
      setSelectedItemIds((prev) => prev.filter((id) => !pageIds.includes(id)))
    } else {
      setSelectedItemIds((prev) => Array.from(new Set([...prev, ...pageIds])))
    }
  }

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newEntryName.trim()) return

    setIsAdding(true)
    const type = newEntryCategory === 'surname' ? 'surname' : 'name'
    const gender = newEntryCategory === 'surname' ? undefined : newEntryCategory
    const listTitle = type === 'surname' ? tt('nameUi.mySurnames') : tt('nameUi.myNames')

    const ok = await onAddSingleCustomName(listTitle, newEntryName.trim(), type, gender)
    setIsAdding(false)

    if (ok) {
      onToast(t('wheels.quickAddToast', `"${newEntryName.trim()}" veritabanına eklendi.`))
      setNewEntryName('')
      setIsQuickAddOpen(false)
    }
  }

  const getCategoryBadge = (rec: DatabaseRecord) => {
    if (rec.type === 'surname') {
      return {
        label: t('wheels.surname', 'Soyisim'),
        bg: 'rgba(168, 85, 247, 0.12)',
        color: '#c084fc',
        border: 'rgba(168, 85, 247, 0.3)'
      }
    }
    if (rec.gender === 'female') {
      return {
        label: t('wheels.female', 'Kadın'),
        bg: 'rgba(244, 114, 182, 0.12)',
        color: '#f472b6',
        border: 'rgba(244, 114, 182, 0.3)'
      }
    }
    if (rec.gender === 'male') {
      return {
        label: t('wheels.male', 'Erkek'),
        bg: 'rgba(56, 189, 248, 0.12)',
        color: '#38bdf8',
        border: 'rgba(56, 189, 248, 0.3)'
      }
    }
    return {
      label: t('wheels.unisex', 'Unisex'),
      bg: 'rgba(234, 179, 8, 0.12)',
      color: '#facc15',
      border: 'rgba(234, 179, 8, 0.3)'
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Top Header Card with Stats & Quick Actions */}
      <div
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '10px',
          padding: '16px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: 'var(--text-main)' }}>
              {t('wheels.dbTitle', 'İsim ve Soyisim Veritabanı')}
            </h3>
            <p style={{ margin: '3px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
              {t('wheels.dbSubtitle', 'Çarklarda ve stüdyoda kullanılan tüm yerel ve özel kayıtları listeleyin, arayın ve yönetin.')}
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setIsQuickAddOpen(!isQuickAddOpen)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 12px',
                borderRadius: '6px',
                backgroundColor: isQuickAddOpen ? 'var(--bg-canvas)' : 'rgba(194, 155, 56, 0.15)',
                color: isQuickAddOpen ? 'var(--text-muted)' : 'var(--accent)',
                border: '1px solid rgba(194, 155, 56, 0.3)',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              <Plus size={14} />
              <span>{t('wheels.quickAddBtn', 'Hızlı İsim Ekle')}</span>
            </button>

            {stats.deleted > 0 && (
              <button
                type="button"
                onClick={() => {
                  setShowDeletedOnly(!showDeletedOnly)
                  setCurrentPage(1)
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 12px',
                  borderRadius: '6px',
                  backgroundColor: showDeletedOnly ? 'rgba(239, 68, 68, 0.15)' : 'var(--bg-card)',
                  color: showDeletedOnly ? '#ef4444' : 'var(--text-muted)',
                  border: showDeletedOnly ? '1px solid rgba(239, 68, 68, 0.4)' : '1px solid var(--border-subtle)',
                  fontSize: '12px',
                  fontWeight: 500,
                  cursor: 'pointer'
                }}
              >
                <Trash2 size={13} />
                <span>{showDeletedOnly ? t('wheels.showActiveOnly', 'Aktifleri Göster') : t('wheels.showDeletedCount', `Silinenler (${stats.deleted})`)}</span>
              </button>
            )}
          </div>
        </div>

        {/* Quick Add Form Tray */}
        {isQuickAddOpen && (
          <form
            onSubmit={handleQuickAdd}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '12px 14px',
              backgroundColor: 'var(--bg-canvas)',
              borderRadius: '8px',
              border: '1px dashed rgba(194, 155, 56, 0.4)',
              flexWrap: 'wrap'
            }}
          >
            <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-main)' }}>
              {t('wheels.addNewItemTitle', 'Yeni Kayıt:')}
            </span>

            <input
              type="text"
              value={newEntryName}
              onChange={(e) => setNewEntryName(e.target.value)}
              placeholder={t('wheels.enterNamePlaceholder', 'İsim veya soyisim yazın...')}
              autoFocus
              style={{
                flex: 1,
                minWidth: '180px',
                padding: '6px 10px',
                borderRadius: '6px',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-main)',
                fontSize: '12.5px',
                outline: 'none'
              }}
            />

            <select
              value={newEntryCategory}
              onChange={(e: any) => setNewEntryCategory(e.target.value)}
              style={{
                padding: '6px 10px',
                borderRadius: '6px',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-main)',
                fontSize: '12px',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="female">{t('wheels.femaleName', 'Kadın İsmi')}</option>
              <option value="male">{t('wheels.maleName', 'Erkek İsmi')}</option>
              <option value="unisex">{t('wheels.unisexName', 'Unisex İsim')}</option>
              <option value="surname">{t('wheels.surname', 'Soyisim')}</option>
            </select>

            <button
              type="submit"
              disabled={!newEntryName.trim() || isAdding}
              style={{
                padding: '6px 14px',
                borderRadius: '6px',
                border: 'none',
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
                fontSize: '12px',
                fontWeight: 600,
                cursor: !newEntryName.trim() || isAdding ? 'not-allowed' : 'pointer'
              }}
            >
              {isAdding ? t('common.saving', 'Ekleniyor...') : t('common.add', 'Ekle')}
            </button>

            <button
              type="button"
              onClick={() => setIsQuickAddOpen(false)}
              style={{
                padding: '6px 10px',
                borderRadius: '6px',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'transparent',
                color: 'var(--text-muted)',
                fontSize: '12px',
                cursor: 'pointer'
              }}
            >
              {t('common.cancel', 'Vazgeç')}
            </button>
          </form>
        )}

        {/* Stats breakdown pills */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', paddingTop: '6px', borderTop: '1px solid var(--border-subtle)' }}>
          <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{t('wheels.statsLabel', 'Havuz Özeti:')}</span>
          <span style={{ fontSize: '11px', padding: '2px 7px', borderRadius: '4px', backgroundColor: 'var(--bg-card)', color: 'var(--text-main)', border: '1px solid var(--border-subtle)' }}>
            <strong>{stats.totalActive}</strong> {t('wheels.totalActiveRecords', 'Toplam Aktif')}
          </span>
          <span style={{ fontSize: '11px', padding: '2px 7px', borderRadius: '4px', backgroundColor: 'rgba(244, 114, 182, 0.08)', color: '#f472b6', border: '1px solid rgba(244, 114, 182, 0.2)' }}>
            <strong>{stats.female}</strong> {t('wheels.female', 'Kadın')}
          </span>
          <span style={{ fontSize: '11px', padding: '2px 7px', borderRadius: '4px', backgroundColor: 'rgba(56, 189, 248, 0.08)', color: '#38bdf8', border: '1px solid rgba(56, 189, 248, 0.2)' }}>
            <strong>{stats.male}</strong> {t('wheels.male', 'Erkek')}
          </span>
          <span style={{ fontSize: '11px', padding: '2px 7px', borderRadius: '4px', backgroundColor: 'rgba(234, 179, 8, 0.08)', color: '#facc15', border: '1px solid rgba(234, 179, 8, 0.2)' }}>
            <strong>{stats.unisex}</strong> {t('wheels.unisex', 'Unisex')}
          </span>
          <span style={{ fontSize: '11px', padding: '2px 7px', borderRadius: '4px', backgroundColor: 'rgba(168, 85, 247, 0.08)', color: '#c084fc', border: '1px solid rgba(168, 85, 247, 0.2)' }}>
            <strong>{stats.surnames}</strong> {t('wheels.surnamesPool', 'Soyisim')}
          </span>
          {stats.custom > 0 && (
            <span style={{ fontSize: '11px', padding: '2px 7px', borderRadius: '4px', backgroundColor: 'rgba(194, 155, 56, 0.08)', color: 'var(--accent)', border: '1px solid rgba(194, 155, 56, 0.2)' }}>
              <strong>{stats.custom}</strong> {t('wheels.customNamesCount', 'Özel Liste')}
            </span>
          )}
          {stats.deleted > 0 && (
            <span style={{ fontSize: '11px', padding: '2px 7px', borderRadius: '4px', backgroundColor: 'rgba(239, 68, 68, 0.08)', color: '#ef4444', border: '1px solid rgba(239, 68, 68, 0.2)' }}>
              <strong>{stats.deleted}</strong> {t('wheels.deletedCount', 'Silinmiş')}
            </span>
          )}
        </div>
      </div>

      {/* Filter and Search Toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap'
        }}
      >
        {/* Search Bar */}
        <div style={{ position: 'relative', width: '260px', minWidth: '200px' }}>
          <Search
            size={14}
            style={{
              position: 'absolute',
              left: '10px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-muted)'
            }}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value)
              setCurrentPage(1)
            }}
            placeholder={t('wheels.searchDbPlaceholder', 'İsim veya soyisim ara...')}
            style={{
              width: '100%',
              padding: '6px 28px 6px 30px',
              borderRadius: '6px',
              border: '1px solid var(--border-subtle)',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-main)',
              fontSize: '12px',
              outline: 'none'
            }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('')
                setCurrentPage(1)
              }}
              style={{
                position: 'absolute',
                right: '8px',
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                padding: '2px'
              }}
            >
              <X size={13} />
            </button>
          )}
        </div>

        {/* Category Filter Chips */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            backgroundColor: 'var(--bg-surface)',
            padding: '3px',
            borderRadius: '6px',
            border: '1px solid var(--border-subtle)',
            gap: '2px'
          }}
        >
          {[
            { id: 'all', label: t('wheels.all', 'Tümü') },
            { id: 'female', label: t('wheels.female', 'Kadın') },
            { id: 'male', label: t('wheels.male', 'Erkek') },
            { id: 'unisex', label: t('wheels.unisex', 'Unisex') },
            { id: 'surname', label: t('wheels.surname', 'Soyisim') }
          ].map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setCategoryFilter(cat.id as any)
                setCurrentPage(1)
              }}
              style={{
                padding: '4px 10px',
                borderRadius: '4px',
                border: 'none',
                fontSize: '11.5px',
                fontWeight: categoryFilter === cat.id ? 600 : 500,
                backgroundColor: categoryFilter === cat.id ? 'var(--bg-card)' : 'transparent',
                color: categoryFilter === cat.id ? 'var(--text-main)' : 'var(--text-muted)',
                cursor: 'pointer'
              }}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Source Filter Chips */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            backgroundColor: 'var(--bg-surface)',
            padding: '3px',
            borderRadius: '6px',
            border: '1px solid var(--border-subtle)',
            gap: '2px'
          }}
        >
          {[
            { id: 'all', label: t('wheels.allSources', 'Tüm Kaynaklar') },
            { id: 'builtin', label: t('wheels.builtinOnly', 'Vrigo Yerel') },
            { id: 'custom', label: t('wheels.customOnly', 'Özel Listeler') }
          ].map((src) => (
            <button
              key={src.id}
              type="button"
              onClick={() => {
                setSourceFilter(src.id as any)
                setCurrentPage(1)
              }}
              style={{
                padding: '4px 10px',
                borderRadius: '4px',
                border: 'none',
                fontSize: '11.5px',
                fontWeight: sourceFilter === src.id ? 600 : 500,
                backgroundColor: sourceFilter === src.id ? 'var(--bg-card)' : 'transparent',
                color: sourceFilter === src.id ? 'var(--text-main)' : 'var(--text-muted)',
                cursor: 'pointer'
              }}
            >
              {src.label}
            </button>
          ))}
        </div>
      </div>

      {/* Bulk Action & Summary Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 12px',
          backgroundColor: 'var(--bg-card)',
          borderRadius: '6px',
          border: '1px solid var(--border-subtle)',
          fontSize: '12px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            onClick={handleSelectAllOnPage}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              background: 'none',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              fontSize: '12px',
              padding: 0
            }}
          >
            {paginatedRecords.length > 0 && paginatedRecords.every((r) => selectedItemIds.includes(r.id)) ? (
              <CheckSquare size={14} color="var(--accent)" />
            ) : (
              <Square size={14} />
            )}
            <span>{t('wheels.selectAllOnPage', 'Sayfayı Seç')}</span>
          </button>

          {selectedItemIds.length > 0 && (
            <span style={{ color: 'var(--accent)', fontWeight: 600 }}>
              {selectedItemIds.length} {t('wheels.selectedItems', 'kayıt seçildi')}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {selectedItemIds.length > 0 && !showDeletedOnly && (
            <button
              type="button"
              onClick={handleBulkDelete}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '4px 10px',
                borderRadius: '4px',
                border: '1px solid rgba(239, 68, 68, 0.4)',
                backgroundColor: 'rgba(239, 68, 68, 0.12)',
                color: '#ef4444',
                fontSize: '11.5px',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              <Trash2 size={13} />
              <span>{t('wheels.deleteSelectedBtn', `Seçilenleri Sil (${selectedItemIds.length})`)}</span>
            </button>
          )}

          {showDeletedOnly && stats.deleted > 0 && (
            <button
              type="button"
              onClick={handleRestoreAll}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '4px 10px',
                borderRadius: '4px',
                border: '1px solid rgba(16, 185, 129, 0.4)',
                backgroundColor: 'rgba(16, 185, 129, 0.12)',
                color: '#10b981',
                fontSize: '11.5px',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              <RotateCcw size={13} />
              <span>{t('wheels.restoreAllBtn', 'Tüm Silinenleri Geri Yükle')}</span>
            </button>
          )}

          <span style={{ color: 'var(--text-muted)' }}>
            {filteredRecords.length} {t('wheels.resultsFound', 'kayıt listeleniyor')}
          </span>
        </div>
      </div>

      {/* Main Records Table / Grid */}
      <div
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '8px',
          overflow: 'hidden'
        }}
      >
        {paginatedRecords.length === 0 ? (
          <div
            style={{
              padding: '48px 24px',
              textAlign: 'center',
              color: 'var(--text-muted)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <Layers size={28} color="var(--text-faint)" />
            <span style={{ fontSize: '13px', fontWeight: 500 }}>
              {showDeletedOnly
                ? t('wheels.noDeletedRecords', 'Silinmiş herhangi bir kayıt bulunmuyor.')
                : t('wheels.noMatchingRecords', 'Arama kriterlerine uygun isim veya soyisim bulunamadı.')}
            </span>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {paginatedRecords.map((rec, index) => {
              const isSelected = selectedItemIds.includes(rec.id)
              const badge = getCategoryBadge(rec)

              return (
                <div
                  key={rec.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 16px',
                    borderBottom: index === paginatedRecords.length - 1 ? 'none' : '1px solid var(--border-subtle)',
                    backgroundColor: isSelected ? 'rgba(194, 155, 56, 0.06)' : 'transparent',
                    transition: 'background-color 0.1s ease',
                    gap: '12px'
                  }}
                >
                  {/* Left: Checkbox + Name + Badges */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: 0 }}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedItemIds((prev) =>
                          prev.includes(rec.id) ? prev.filter((id) => id !== rec.id) : [...prev, rec.id]
                        )
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: isSelected ? 'var(--accent)' : 'var(--text-muted)',
                        cursor: 'pointer',
                        padding: 0,
                        display: 'flex',
                        alignItems: 'center'
                      }}
                    >
                      {isSelected ? <CheckSquare size={14} /> : <Square size={14} />}
                    </button>

                    {/* Name */}
                    <span
                      style={{
                        fontSize: '14px',
                        fontWeight: 600,
                        color: rec.isDeleted ? 'var(--text-faint)' : 'var(--text-main)',
                        textDecoration: rec.isDeleted ? 'line-through' : 'none',
                        fontFamily: 'var(--font-serif)',
                        minWidth: '120px'
                      }}
                    >
                      {rec.name}
                    </span>

                    {/* Category badge */}
                    <span
                      style={{
                        fontSize: '10.5px',
                        padding: '2px 7px',
                        borderRadius: '4px',
                        backgroundColor: badge.bg,
                        color: badge.color,
                        border: `1px solid ${badge.border}`,
                        fontWeight: 500
                      }}
                    >
                      {badge.label}
                    </span>

                    {/* Source attribution */}
                    <span
                      style={{
                        fontSize: '11px',
                        color: 'var(--text-faint)',
                        backgroundColor: 'var(--bg-canvas)',
                        padding: '1px 6px',
                        borderRadius: '4px',
                        border: '1px solid var(--border-subtle)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        maxWidth: '180px'
                      }}
                    >
                      {rec.sourceTitle}
                    </span>
                  </div>

                  {/* Right Actions */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {!rec.isDeleted ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onUseAsCharacter(rec.name)}
                          title={t('wheels.useAsCharacter', 'Karakter Olarak Kullan')}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '4px 8px',
                            borderRadius: '4px',
                            border: '1px solid var(--border-subtle)',
                            backgroundColor: 'var(--bg-card)',
                            color: 'var(--accent)',
                            fontSize: '11px',
                            fontWeight: 500,
                            cursor: 'pointer'
                          }}
                        >
                          <UserPlus size={12} />
                          <span>{t('wheels.characterShort', 'Karakter')}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleCopy(rec.id, rec.name)}
                          title={t('wheels.copy', 'Kopyala')}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            padding: '5px',
                            borderRadius: '4px',
                            border: '1px solid var(--border-subtle)',
                            backgroundColor: 'var(--bg-card)',
                            color: copiedId === rec.id ? '#10b981' : 'var(--text-muted)',
                            cursor: 'pointer'
                          }}
                        >
                          {copiedId === rec.id ? <Check size={13} /> : <Copy size={13} />}
                        </button>

                        <button
                          type="button"
                          onClick={() => setConfirmDeleteRecord(rec)}
                          title={t('wheels.deleteItem', 'Veritabanından Sil')}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            padding: '5px',
                            borderRadius: '4px',
                            border: '1px solid var(--border-subtle)',
                            backgroundColor: 'var(--bg-card)',
                            color: 'var(--text-muted)',
                            cursor: 'pointer',
                            transition: 'color 0.15s ease'
                          }}
                          onMouseEnter={(e) => (e.currentTarget.style.color = '#ef4444')}
                          onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-muted)')}
                        >
                          <Trash2 size={13} />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleRestoreItem(rec)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '4px 9px',
                          borderRadius: '4px',
                          border: '1px solid rgba(16, 185, 129, 0.4)',
                          backgroundColor: 'rgba(16, 185, 129, 0.12)',
                          color: '#10b981',
                          fontSize: '11.5px',
                          fontWeight: 500,
                          cursor: 'pointer'
                        }}
                      >
                        <RotateCcw size={12} />
                        <span>{t('wheels.restore', 'Geri Yükle')}</span>
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Pagination Footer */}
      {totalPages > 1 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            padding: '8px 0'
          }}
        >
          <button
            type="button"
            disabled={currentPage === 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            style={{
              padding: '4px 12px',
              borderRadius: '5px',
              border: '1px solid var(--border-subtle)',
              backgroundColor: 'var(--bg-surface)',
              color: currentPage === 1 ? 'var(--text-faint)' : 'var(--text-main)',
              fontSize: '12px',
              cursor: currentPage === 1 ? 'not-allowed' : 'pointer'
            }}
          >
            {t('common.previous', 'Önceki')}
          </button>

          <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            {currentPage} / {totalPages}
          </span>

          <button
            type="button"
            disabled={currentPage === totalPages}
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            style={{
              padding: '4px 12px',
              borderRadius: '5px',
              border: '1px solid var(--border-subtle)',
              backgroundColor: 'var(--bg-surface)',
              color: currentPage === totalPages ? 'var(--text-faint)' : 'var(--text-main)',
              fontSize: '12px',
              cursor: currentPage === totalPages ? 'not-allowed' : 'pointer'
            }}
          >
            {t('common.next', 'Sonraki')}
          </button>
        </div>
      )}

      {/* Confirm Delete Single Modal */}
      {confirmDeleteRecord && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.65)',
            backdropFilter: 'blur(2px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000
          }}
        >
          <div
            style={{
              width: '380px',
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '10px',
              padding: '20px',
              boxShadow: '0 12px 36px rgba(0, 0, 0, 0.4)',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#ef4444' }}>
              <AlertTriangle size={20} />
              <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 600 }}>
                {t('wheels.confirmDeleteTitle', 'Kaydı Sil')}
              </h4>
            </div>

            <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--text-muted)', lineHeight: 1.5 }}>
              <strong style={{ color: 'var(--text-main)' }}>"{confirmDeleteRecord.name}"</strong>{' '}
              {confirmDeleteRecord.sourceType === 'builtin'
                ? t('wheels.confirmDeleteBuiltinDesc', 'yerel veritabanından ve çark döndürme havuzlarından çıkarılacak. (İstediğiniz zaman geri yükleyebilirsiniz.)')
                : t('wheels.confirmDeleteCustomDesc', `"${confirmDeleteRecord.sourceTitle}" özel listesinden kalıcı olarak silinecek.`)}
            </p>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
              <button
                type="button"
                onClick={() => setConfirmDeleteRecord(null)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-subtle)',
                  backgroundColor: 'transparent',
                  color: 'var(--text-muted)',
                  fontSize: '12px',
                  cursor: 'pointer'
                }}
              >
                {t('common.cancel', 'Vazgeç')}
              </button>

              <button
                type="button"
                disabled={isDeleting}
                onClick={() => handleDeleteItem(confirmDeleteRecord)}
                style={{
                  padding: '6px 14px',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: '#ef4444',
                  color: '#fff',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: isDeleting ? 'not-allowed' : 'pointer'
                }}
              >
                {isDeleting ? t('common.deleting', 'Siliniyor...') : t('common.delete', 'Sil')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Restore All Confirmation Modal */}
      {isConfirmRestoreAllOpen && (
        <ConfirmModal
          isOpen={isConfirmRestoreAllOpen}
          title={t('wheels.restoreAllTitle', 'Tüm Kayıtları Geri Yükle')}
          message={t('wheels.restoreAllConfirm', 'Silinen tüm dahili isim ve soyisimleri geri yüklemek istediğinize emin misiniz?')}
          confirmLabel={t('common.confirm', 'Geri Yükle')}
          variant="primary"
          onConfirm={handleConfirmRestoreAll}
          onCancel={() => setIsConfirmRestoreAllOpen(false)}
        />
      )}

      {/* Bulk Delete Confirmation Modal */}
      {isConfirmBulkDeleteOpen && (
        <ConfirmModal
          isOpen={isConfirmBulkDeleteOpen}
          title={t('wheels.bulkDeleteTitle', 'Toplu Kayıt Sil')}
          message={t('wheels.bulkDeleteConfirm', `Seçilen ${selectedItemIds.length} kaydı silmek istediğinize emin misiniz?`)}
          confirmLabel={t('common.delete', 'Sil')}
          variant="danger"
          onConfirm={handleConfirmBulkDelete}
          onCancel={() => setIsConfirmBulkDeleteOpen(false)}
        />
      )}
    </div>
  )
}
