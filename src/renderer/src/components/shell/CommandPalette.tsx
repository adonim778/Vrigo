import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Search,
  PenLine,
  LayoutGrid,
  Download,
  Clock,
  Users,
  Share2,
  StickyNote,
  Sparkles,
  History,
  Activity,
  Maximize2,
  Eye,
  Bot,
  Settings as SettingsIcon,
  Library,
  CornerDownLeft
} from 'lucide-react'
import { useProjectStore } from '../../store/projectStore'
import { useUiStore } from '../../store/uiStore'
import { useSettingsStore } from '../../store/settingsStore'
import { useTranslation } from '../../i18n/i18nStore'

interface Command {
  id: string
  label: string
  group: 'navigate' | 'actions'
  icon: React.ReactNode
  shortcut?: string
  run: () => void
}

/** Türkçe karakterleri ve büyük/küçük harf farkını yok sayan arama anahtarı */
const normalize = (s: string): string =>
  s
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')

/**
 * Ctrl+K komut paleti: bölümler arasında geçiş ve sık kullanılan eylemler.
 * Kısayolları hatırlamak yerine yazarak bulma imkânı sağlar.
 */
export const CommandPalette: React.FC = () => {
  const { t } = useTranslation()
  const isOpen = useUiStore((s) => s.isCommandPaletteOpen)
  const close = useUiStore((s) => s.closeCommandPalette)
  const setActiveSection = useProjectStore((s) => s.setActiveSection)
  const closeProject = useProjectStore((s) => s.closeProject)

  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)

  const commands: Command[] = useMemo(() => {
    const go = (section: Parameters<typeof setActiveSection>[0]) => () => setActiveSection(section)
    const ui = useUiStore.getState
    return [
      { id: 'manuscript', group: 'navigate', label: t('header.editor'), icon: <PenLine size={15} />, run: go('manuscript') },
      { id: 'storyboard', group: 'navigate', label: t('nav.storyboard'), icon: <LayoutGrid size={15} />, run: go('storyboard') },
      { id: 'export', group: 'navigate', label: t('nav.export'), icon: <Download size={15} />, run: go('export') },
      { id: 'timeline', group: 'navigate', label: t('nav.timeline'), icon: <Clock size={15} />, run: go('timeline') },
      { id: 'characters', group: 'navigate', label: t('nav.characters'), icon: <Users size={15} />, run: go('characters') },
      { id: 'relationships', group: 'navigate', label: t('nav.relationships'), icon: <Share2 size={15} />, run: go('relationships') },
      { id: 'cards', group: 'navigate', label: t('nav.groupCards'), icon: <StickyNote size={15} />, run: go('cards') },
      { id: 'wheels', group: 'navigate', label: t('nav.tabWheels', 'Hikâye zarı'), icon: <Sparkles size={15} />, run: go('wheels') },
      { id: 'names', group: 'navigate', label: t('nav.names'), icon: <Sparkles size={15} />, run: go('names') },
      { id: 'insights', group: 'navigate', label: t('nav.groupInsights'), icon: <Activity size={15} />, run: go('insights') },
      { id: 'snapshots', group: 'navigate', label: t('nav.history'), icon: <History size={15} />, run: go('snapshots') },
      { id: 'search', group: 'actions', label: t('palette.search'), icon: <Search size={15} />, shortcut: 'Ctrl+Shift+F', run: () => ui().openSearch() },
      { id: 'focus', group: 'actions', label: t('toolbar.focusMode'), icon: <Maximize2 size={15} />, shortcut: 'F11', run: () => ui().toggleFocusMode() },
      { id: 'spotlight', group: 'actions', label: t('toolbar.spotlight'), icon: <Eye size={15} />, run: () => ui().toggleParagraphFocusMode() },
      ...(useSettingsStore.getState().settings?.ai?.enabled === false ? [] : [{ id: 'ai', group: 'actions' as const, label: t('nav.aiAssistant'), icon: <Bot size={15} />, shortcut: 'Ctrl+J', run: () => ui().toggleAiPanel() }]),
      { id: 'settings', group: 'actions', label: t('nav.settings'), icon: <SettingsIcon size={15} />, run: () => useSettingsStore.getState().openSettings('general') },
      { id: 'library', group: 'actions', label: t('palette.library'), icon: <Library size={15} />, run: () => closeProject() }
    ]
  }, [t, setActiveSection, closeProject])

  const filtered = useMemo(() => {
    const q = normalize(query.trim())
    if (!q) return commands
    return commands.filter((c) => normalize(c.label).includes(q))
  }, [commands, query])

  useEffect(() => {
    if (isOpen) {
      returnFocusRef.current = document.activeElement as HTMLElement | null
      setQuery('')
      setIndex(0)
      setTimeout(() => inputRef.current?.focus(), 0)
    } else if (returnFocusRef.current) {
      returnFocusRef.current.focus?.()
      returnFocusRef.current = null
    }
  }, [isOpen])

  useEffect(() => setIndex(0), [query])

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [index])

  if (!isOpen) return null

  const runCommand = (cmd: Command | undefined) => {
    if (!cmd) return
    close()
    // Palet kapandıktan sonra çalıştır ki odak yeni görünüme geçebilsin
    setTimeout(cmd.run, 0)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      close()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setIndex((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      runCommand(filtered[index])
    }
  }

  let lastGroup = ''

  return (
    <div
      className="vg-palette-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="vg-palette" role="dialog" aria-modal="true" aria-label={t('palette.title')} onKeyDown={onKeyDown}>
        <div className="vg-palette-input-row">
          <Search size={16} aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('palette.placeholder')}
            role="combobox"
            aria-expanded="true"
            aria-controls="vg-palette-list"
            aria-activedescendant={filtered[index] ? `vg-cmd-${filtered[index].id}` : undefined}
            aria-label={t('palette.title')}
            spellCheck={false}
            autoComplete="off"
          />
          <kbd>Esc</kbd>
        </div>
        <div id="vg-palette-list" ref={listRef} className="vg-palette-list" role="listbox">
          {filtered.length === 0 && <div className="vg-palette-empty">{t('palette.empty')}</div>}
          {filtered.map((cmd, i) => {
            const showGroup = cmd.group !== lastGroup
            lastGroup = cmd.group
            return (
              <React.Fragment key={cmd.id}>
                {showGroup && (
                  <div className="vg-palette-group" role="presentation">
                    {cmd.group === 'navigate' ? t('palette.groupNavigate') : t('palette.groupActions')}
                  </div>
                )}
                <div
                  id={`vg-cmd-${cmd.id}`}
                  role="option"
                  aria-selected={i === index}
                  className={`vg-palette-item${i === index ? ' is-active' : ''}`}
                  onMouseMove={() => setIndex(i)}
                  onClick={() => runCommand(cmd)}
                >
                  <span className="vg-palette-icon" aria-hidden="true">
                    {cmd.icon}
                  </span>
                  <span className="vg-palette-label">{cmd.label}</span>
                  {cmd.shortcut && <kbd>{cmd.shortcut}</kbd>}
                  {i === index && !cmd.shortcut && <CornerDownLeft size={13} aria-hidden="true" />}
                </div>
              </React.Fragment>
            )
          })}
        </div>
      </div>
    </div>
  )
}
