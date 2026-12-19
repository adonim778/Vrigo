import React, { useState, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Editor } from '@tiptap/react'
import { useProjectStore } from '../../store/projectStore'
import { SCREENPLAY_ORDER } from './extensions/Screenplay'
import {
  Film,
  Heading,
  Undo,
  Redo,
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Highlighter,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  Quote,
  List,
  ListOrdered,
  Link2,
  Sparkles,
  Minus,
  Maximize2,
  Minimize2,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  ChevronDown,
  MessageSquareQuote,
  BookOpen,
  Volume2,
  VolumeX,
  Eye,
  Check,
  Plus,
  Pilcrow,
  SlidersHorizontal,
  RemoveFormatting,
  CaseSensitive,
  Code2,
  CalendarClock,
  WrapText,
  StickyNote,
  Headphones,
  PanelTop
} from 'lucide-react'
import { useUiStore } from '../../store/uiStore'
import { placeMenu } from './placeMenu'
import { useTranslation } from '../../i18n/i18nStore'
import { MiniAiFixButton } from './MiniAiFixButton'
import { useAiEnabled } from '../../hooks/useAiEnabled'
import { transformSelectionToDialogue } from './dialogueUtils'
import { transformSelectionCase, insertSymbol, formatNow } from './textTransformUtils'
import { speak, stopSpeaking } from '../../utils/insights'

interface EditorToolbarProps {
  /** Buttons stacked in a column; menus then open to the side. */
  vertical?: boolean
  editor: Editor | null
}

interface MenuEntry {
  id: string
  label?: string
  icon?: React.ReactNode
  active?: boolean
  shortcut?: string
  /** Menüyü açık tutar (ör. aç/kapa anahtarları) */
  keepOpen?: boolean
  onSelect?: () => void
  /** true ise satır bir bölüm başlığıdır */
  heading?: boolean
}

interface ToolbarMenuProps {
  label: string
  icon: React.ReactNode
  active?: boolean
  entries: MenuEntry[]
  buttonStyle: React.CSSProperties
  /** Open beside the button: the toolbar is standing upright. */
  side?: boolean
}

/**
 * Etiketli açılır menü. Araç çubuğu kaydırıldığı için liste `position: fixed` ile
 * pencereye göre yerleştirilir: altta yer yoksa yukarı, dik çubukta yana açılır.
 */
const ToolbarMenu: React.FC<ToolbarMenuProps> = ({ label, icon, active, entries, buttonStyle, side = false }) => {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<React.CSSProperties>({})
  const btnRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (panelRef.current?.contains(target) || btnRef.current?.contains(target)) return
      setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        btnRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const toggle = () => {
    if (!open && btnRef.current) {
      setPos(placeMenu(btnRef.current.getBoundingClientRect(), 248, side))
    }
    setOpen(!open)
  }

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        title={label}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggle}
        style={{ ...buttonStyle, width: 'auto', padding: '0 6px', gap: '2px', ...(active ? { color: 'var(--accent)' } : null) }}
      >
        {icon}
        <ChevronDown size={10} aria-hidden="true" />
      </button>
      {open && createPortal(
        <div
          ref={panelRef}
          role="menu"
          aria-label={label}
          style={{
            position: 'fixed',
            ...pos,
            width: 248,
            overflowY: 'auto',
            padding: '6px',
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '10px',
            boxShadow: '0 12px 32px -8px rgba(0, 0, 0, 0.45), 0 2px 6px rgba(0, 0, 0, 0.2)',
            zIndex: 200
          }}
        >
          {entries.map((entry) =>
            entry.heading ? (
              <div
                key={entry.id}
                role="presentation"
                style={{
                  padding: '8px 10px 4px',
                  fontSize: '11px',
                  fontWeight: 600,
                  color: 'var(--text-faint)'
                }}
              >
                {entry.label}
              </div>
            ) : (
              <button
                key={entry.id}
                type="button"
                role="menuitemcheckbox"
                aria-checked={!!entry.active}
                className="toolbar-menu-item"
                onClick={() => {
                  entry.onSelect?.()
                  if (!entry.keepOpen) setOpen(false)
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  width: '100%',
                  padding: '7px 10px',
                  border: 'none',
                  borderRadius: '6px',
                  backgroundColor: entry.active ? 'var(--bg-surface-active)' : 'transparent',
                  color: entry.active ? 'var(--accent-text, var(--accent))' : 'var(--text-main)',
                  fontSize: '13px',
                  textAlign: 'left',
                  cursor: 'pointer'
                }}
              >
                <span style={{ display: 'flex', width: '16px', justifyContent: 'center', flexShrink: 0 }}>{entry.icon}</span>
                <span style={{ flex: 1 }}>{entry.label}</span>
                {entry.shortcut && (
                  <span style={{ fontSize: '11px', color: 'var(--text-faint)' }}>{entry.shortcut}</span>
                )}
                {entry.active && <Check size={13} aria-hidden="true" />}
              </button>
            )
          )}
        </div>,
        document.body
      )}
    </>
  )
}

export const EditorToolbar: React.FC<EditorToolbarProps> = ({ editor, vertical = false }) => {
  const { isFocusMode, toggleFocusMode } = useUiStore()
  const { t, language } = useTranslation()
  const tr = language === 'tr'
  const aiOn = useAiEnabled()
  const isScreenplay = useProjectStore((st) => st.project?.metadata.projectType === 'screenplay')

  const [isHeadingMenuOpen, setIsHeadingMenuOpen] = useState(false)
  const headingMenuRef = useRef<HTMLDivElement>(null)
  const headingPanelRef = useRef<HTMLDivElement>(null)
  const [headingPos, setHeadingPos] = useState<React.CSSProperties>({})

  const isParagraphFocusMode = useUiStore((s) => s.isParagraphFocusMode)
  const toggleParagraphFocusMode = useUiStore((s) => s.toggleParagraphFocusMode)
  const isTypewriterSound = useUiStore((s) => s.isTypewriterSound)
  const toggleTypewriterSound = useUiStore((s) => s.toggleTypewriterSound)
  const toggleFacingPages = useUiStore((s) => s.toggleFacingPages)
  const toolbarMode = useUiStore((s) => s.toolbarMode)
  const setToolbarMode = useUiStore((s) => s.setToolbarMode)

  useEffect(() => {
    if (!isHeadingMenuOpen) return
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (headingMenuRef.current && !headingMenuRef.current.contains(target) && !headingPanelRef.current?.contains(target)) {
        setIsHeadingMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [isHeadingMenuOpen])

  if (!editor) return null

  const handleSetLink = () => {
    const previousUrl = editor.getAttributes('link').href
    const url = window.prompt(t('toolbar.linkPrompt'), previousUrl)

    if (url === null) return
    if (url === '') {
      editor.chain().focus().extendMarkRange('link').unsetLink().run()
      return
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run()
  }

  const buttonStyle = (isActive: boolean, disabled: boolean = false): React.CSSProperties => ({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '28px',
    height: '28px',
    borderRadius: '4px',
    color: isActive ? 'var(--accent)' : disabled ? 'var(--text-faint)' : 'var(--text-muted)',
    backgroundColor: isActive ? 'var(--bg-surface-active)' : 'transparent',
    cursor: disabled ? 'not-allowed' : 'pointer',
    transition: 'all 0.15s ease',
    opacity: disabled ? 0.4 : 1,
    border: 'none'
  })

  const dividerStyle: React.CSSProperties = {
    width: '1px',
    height: '16px',
    backgroundColor: 'var(--border-subtle)',
    margin: '0 3px',
    flexShrink: 0
  }

  const isH1 = editor.isActive('heading', { level: 1 })
  const isH2 = editor.isActive('heading', { level: 2 })
  const isH3 = editor.isActive('heading', { level: 3 })
  const isH4 = editor.isActive('heading', { level: 4 })
  const hasHeading = isH1 || isH2 || isH3 || isH4

  const paragraphEntries: MenuEntry[] = [
    { id: 'h-align', heading: true, label: t('toolbar.sectionAlign') },
    { id: 'left', label: t('toolbar.alignLeft'), icon: <AlignLeft size={14} />, active: editor.isActive({ textAlign: 'left' }), onSelect: () => editor.chain().focus().setTextAlign('left').run() },
    { id: 'center', label: t('toolbar.alignCenter'), icon: <AlignCenter size={14} />, active: editor.isActive({ textAlign: 'center' }), onSelect: () => editor.chain().focus().setTextAlign('center').run() },
    { id: 'right', label: t('toolbar.alignRight'), icon: <AlignRight size={14} />, active: editor.isActive({ textAlign: 'right' }), onSelect: () => editor.chain().focus().setTextAlign('right').run() },
    { id: 'justify', label: t('toolbar.alignJustify'), icon: <AlignJustify size={14} />, active: editor.isActive({ textAlign: 'justify' }), onSelect: () => editor.chain().focus().setTextAlign('justify').run() },
    { id: 'h-blocks', heading: true, label: t('toolbar.sectionBlocks') },
    { id: 'bullet', label: t('toolbar.bulletList'), icon: <List size={14} />, active: editor.isActive('bulletList'), onSelect: () => editor.chain().focus().toggleBulletList().run() },
    { id: 'ordered', label: t('toolbar.orderedList'), icon: <ListOrdered size={14} />, active: editor.isActive('orderedList'), onSelect: () => editor.chain().focus().toggleOrderedList().run() },
    { id: 'quote', label: t('toolbar.quote'), icon: <Quote size={14} />, active: editor.isActive('blockquote'), onSelect: () => editor.chain().focus().toggleBlockquote().run() },
    { id: 'dialogue', label: t('toolbar.dialogue'), icon: <MessageSquareQuote size={14} />, onSelect: () => transformSelectionToDialogue(editor) },
    { id: 'codeblock', label: tr ? 'Kod bloğu' : 'Code block', icon: <Code2 size={14} />, active: editor.isActive('codeBlock'), onSelect: () => editor.chain().focus().toggleCodeBlock().run() },
    { id: 'h-text', heading: true, label: tr ? 'Metin' : 'Text' },
    { id: 'case-upper', label: tr ? 'BÜYÜK HARF' : 'UPPERCASE', icon: <CaseSensitive size={14} />, onSelect: () => transformSelectionCase(editor, 'upper') },
    { id: 'case-lower', label: tr ? 'küçük harf' : 'lowercase', icon: <CaseSensitive size={14} />, onSelect: () => transformSelectionCase(editor, 'lower') },
    { id: 'case-title', label: tr ? 'Her Kelime Büyük' : 'Title Case', icon: <CaseSensitive size={14} />, onSelect: () => transformSelectionCase(editor, 'title') },
    { id: 'case-sentence', label: tr ? 'Cümle düzeni' : 'Sentence case', icon: <CaseSensitive size={14} />, onSelect: () => transformSelectionCase(editor, 'sentence') },
    { id: 'clear', label: tr ? 'Biçimi temizle' : 'Clear formatting', icon: <RemoveFormatting size={14} />, onSelect: () => editor.chain().focus().unsetAllMarks().clearNodes().run() }
  ]

  const insertEntries: MenuEntry[] = [
    { id: 'link', label: t('toolbar.link'), icon: <Link2 size={14} />, active: editor.isActive('link'), onSelect: handleSetLink },
    { id: 'hr', label: t('toolbar.hr'), icon: <Minus size={14} />, onSelect: () => editor.chain().focus().setHorizontalRule().run() },
    { id: 'scene-break', label: t('toolbar.sceneBreak'), icon: <Sparkles size={14} />, shortcut: 'Ctrl+Shift+↵', onSelect: () => editor.chain().focus().insertSceneBreak().run() },
    { id: 'hard-break', label: tr ? 'Satır sonu' : 'Line break', icon: <WrapText size={14} />, shortcut: 'Shift+↵', onSelect: () => editor.chain().focus().setHardBreak().run() },
    { id: 'date', label: tr ? 'Tarih ve saat' : 'Date and time', icon: <CalendarClock size={14} />, onSelect: () => insertSymbol(editor, formatNow(language)) },
    { id: 'marker', label: tr ? 'Taslak işareti  [[ ]]' : 'Draft marker  [[ ]]', icon: <StickyNote size={14} />, onSelect: () => { editor.chain().focus().insertContent('[[]]').run(); const p = editor.state.selection.from; editor.commands.setTextSelection(p - 2) } },
    { id: 'h-sym', heading: true, label: tr ? 'Semboller' : 'Symbols' },
    { id: 'sym-dash', label: tr ? 'Diyalog tiresi  —' : 'Em dash  —', onSelect: () => insertSymbol(editor, '— ') },
    { id: 'sym-ell', label: tr ? 'Üç nokta  …' : 'Ellipsis  …', onSelect: () => insertSymbol(editor, '…') },
    { id: 'sym-quote', label: tr ? 'Tırnak  “ ”' : 'Quotes  “ ”', onSelect: () => insertSymbol(editor, '“”') },
    { id: 'sym-guil', label: tr ? 'Köşeli tırnak  « »' : 'Guillemets  « »', onSelect: () => insertSymbol(editor, '«»') }
  ]

  const viewEntries: MenuEntry[] = [
    { id: 'h-aids', heading: true, label: t('toolbar.sectionAids') },
    { id: 'spotlight', label: t('toolbar.spotlight'), icon: <Eye size={14} />, active: isParagraphFocusMode, keepOpen: true, onSelect: toggleParagraphFocusMode },
    { id: 'sound', label: t('toolbar.typewriterSound'), icon: isTypewriterSound ? <Volume2 size={14} /> : <VolumeX size={14} />, active: isTypewriterSound, keepOpen: true, onSelect: toggleTypewriterSound },
    { id: 'read', label: tr ? 'Sesli oku (seçim ya da sahne)' : 'Read aloud (selection or scene)', icon: <Headphones size={14} />, onSelect: () => { const { from, to, empty } = editor.state.selection; const text = empty ? editor.getText() : editor.state.doc.textBetween(from, to, ' '); speak(text, tr ? 'tr-TR' : 'en-US') } },
    { id: 'read-stop', label: tr ? 'Okumayı durdur' : 'Stop reading', icon: <VolumeX size={14} />, onSelect: () => stopSpeaking() },
    { id: 'float', label: tr ? 'Araç çubuğu süzülsün' : 'Floating toolbar', icon: <PanelTop size={14} />, active: toolbarMode === 'floating', onSelect: () => setToolbarMode(toolbarMode === 'floating' ? 'docked' : 'floating') },
    { id: 'facing', label: t('toolbar.facingPages'), icon: <BookOpen size={14} />, onSelect: toggleFacingPages }
  ]

  return (
    <div
      className="editor-toolbar-container"
      data-vertical={vertical}
      data-tour="editor-toolbar"
      role="toolbar"
      aria-label="Editor"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '2px',
        padding: '3px 6px',
        borderRadius: '6px',
        backgroundColor: 'transparent',
        userSelect: 'none',
        maxWidth: '100%',
        overflowX: 'auto',
        scrollbarWidth: 'none',
        flexShrink: 1
      }}
    >
      <style>{`
        .editor-toolbar-container[data-vertical='true'] { flex-direction: column !important; overflow-x: hidden !important; overflow-y: auto !important; min-height: 0; max-width: none !important; }
        .editor-toolbar-container[data-vertical='true'] > div { flex-direction: column; }
        .editor-toolbar-container[data-vertical='true'] > div[data-divider] { width: 16px !important; height: 1px !important; margin: 3px 0 !important; }
        .editor-toolbar-container[data-vertical='true'] > * { flex-shrink: 0; }
        .editor-toolbar-container[data-vertical='true'] .mini-ai-label { display: none; }
        .editor-toolbar-container::-webkit-scrollbar { display: none; }
        .editor-toolbar-container button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
        .toolbar-menu-item:hover { background-color: var(--bg-surface-active) !important; }
        @media (max-width: 900px) {
          .toolbar-strike-btn { display: none !important; }
          .editor-toolbar-container { gap: 1px !important; padding: 2px 4px !important; }
        }
        @media (max-width: 780px) {
          .toolbar-heading-label { display: none !important; }
        }
      `}</style>
      {/* 1. History Group */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1px' }}>
        <button
          type="button"
          title={`${t('toolbar.undo')} (Ctrl+Z)`}
          aria-label={t('toolbar.undo')}
          onClick={() => editor.chain().focus().undo().run()}
          disabled={!editor.can().undo()}
          style={buttonStyle(false, !editor.can().undo())}
        >
          <Undo size={14} />
        </button>
        <button
          type="button"
          title={`${t('toolbar.redo')} (Ctrl+Shift+Z)`}
          aria-label={t('toolbar.redo')}
          onClick={() => editor.chain().focus().redo().run()}
          disabled={!editor.can().redo()}
          style={buttonStyle(false, !editor.can().redo())}
        >
          <Redo size={14} />
        </button>
      </div>

      <div data-divider style={dividerStyle} />

      {/* 2. Headings Dropdown Group */}
      <div style={{ position: 'relative' }} ref={headingMenuRef}>
        <button
          type="button"
          onClick={(e) => {
            if (!isHeadingMenuOpen) {
              // The toolbar scrolls sideways, which would clip an absolutely placed list; place it against the window instead.
              setHeadingPos(placeMenu((e.currentTarget as HTMLElement).getBoundingClientRect(), 170, vertical))
            }
            setIsHeadingMenuOpen(!isHeadingMenuOpen)
          }}
          title={t('toolbar.headingsMenu')}
          aria-haspopup="menu"
          aria-expanded={isHeadingMenuOpen}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '3px',
            padding: '0 6px',
            height: '28px',
            borderRadius: '4px',
            fontSize: '11.5px',
            fontWeight: hasHeading ? 600 : 500,
            color: hasHeading ? 'var(--accent)' : 'var(--text-muted)',
            backgroundColor: hasHeading || isHeadingMenuOpen ? 'var(--bg-surface-active)' : 'transparent',
            border: 'none',
            cursor: 'pointer',
            transition: 'all 0.15s ease'
          }}
        >
          {vertical ? (
            <Heading size={14} />
          ) : (
            <span className="toolbar-heading-label">
              {isH1 ? 'H1' : isH2 ? 'H2' : isH3 ? 'H3' : isH4 ? 'H4' : t('toolbar.headingLabel')}
            </span>
          )}
          <ChevronDown size={11} />
        </button>

        {isHeadingMenuOpen && createPortal(
          <div
            ref={headingPanelRef}
            role="menu"
            style={{
              position: 'fixed',
              ...headingPos,
              overflowY: 'auto',
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '6px',
              boxShadow: '0 4px 16px rgba(0,0,0,0.25)',
              display: 'flex',
              flexDirection: 'column',
              minWidth: '165px',
              padding: '4px',
              zIndex: 50
            }}
          >
            <button
              type="button"
              onClick={() => {
                editor.chain().focus().setParagraph().run()
                setIsHeadingMenuOpen(false)
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 10px',
                borderRadius: '4px',
                fontSize: '12px',
                color: !hasHeading ? 'var(--accent)' : 'var(--text-main)',
                backgroundColor: !hasHeading ? 'var(--bg-canvas)' : 'transparent',
                border: 'none',
                textAlign: 'left',
                cursor: 'pointer'
              }}
            >
              <span>{t('editor.normalText', 'Normal Metin')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                editor.chain().focus().toggleHeading({ level: 1 }).run()
                setIsHeadingMenuOpen(false)
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 10px',
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: 700,
                color: isH1 ? 'var(--accent)' : 'var(--text-main)',
                backgroundColor: isH1 ? 'var(--bg-canvas)' : 'transparent',
                border: 'none',
                textAlign: 'left',
                cursor: 'pointer'
              }}
            >
              <Heading1 size={13} />
              <span>{t('toolbar.heading1')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                editor.chain().focus().toggleHeading({ level: 2 }).run()
                setIsHeadingMenuOpen(false)
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 10px',
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: 600,
                color: isH2 ? 'var(--accent)' : 'var(--text-main)',
                backgroundColor: isH2 ? 'var(--bg-canvas)' : 'transparent',
                border: 'none',
                textAlign: 'left',
                cursor: 'pointer'
              }}
            >
              <Heading2 size={13} />
              <span>{t('toolbar.heading2')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                editor.chain().focus().toggleHeading({ level: 3 }).run()
                setIsHeadingMenuOpen(false)
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 10px',
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: 600,
                color: isH3 ? 'var(--accent)' : 'var(--text-main)',
                backgroundColor: isH3 ? 'var(--bg-canvas)' : 'transparent',
                border: 'none',
                textAlign: 'left',
                cursor: 'pointer'
              }}
            >
              <Heading3 size={13} />
              <span>{t('toolbar.heading3')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                editor.chain().focus().toggleHeading({ level: 4 }).run()
                setIsHeadingMenuOpen(false)
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 10px',
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: 600,
                color: isH4 ? 'var(--accent)' : 'var(--text-main)',
                backgroundColor: isH4 ? 'var(--bg-canvas)' : 'transparent',
                border: 'none',
                textAlign: 'left',
                cursor: 'pointer'
              }}
            >
              <Heading4 size={13} />
              <span>{t('toolbar.heading4')}</span>
            </button>
          </div>,
          document.body
        )}
      </div>

      <div data-divider style={dividerStyle} />

      {/* 3. Text marks */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1px' }}>
        <button
          type="button"
          title={`${t('toolbar.bold')} (Ctrl+B)`}
          aria-label={t('toolbar.bold')}
          aria-pressed={editor.isActive('bold')}
          onClick={() => editor.chain().focus().toggleBold().run()}
          style={buttonStyle(editor.isActive('bold'))}
        >
          <Bold size={14} />
        </button>
        <button
          type="button"
          title={`${t('toolbar.italic')} (Ctrl+I)`}
          aria-label={t('toolbar.italic')}
          aria-pressed={editor.isActive('italic')}
          onClick={() => editor.chain().focus().toggleItalic().run()}
          style={buttonStyle(editor.isActive('italic'))}
        >
          <Italic size={14} />
        </button>
        <button
          type="button"
          title={`${t('toolbar.underline')} (Ctrl+U)`}
          aria-label={t('toolbar.underline')}
          aria-pressed={editor.isActive('underline')}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
          style={buttonStyle(editor.isActive('underline'))}
        >
          <UnderlineIcon size={14} />
        </button>
        <button
          type="button"
          className="toolbar-strike-btn"
          title={t('toolbar.strike')}
          aria-label={t('toolbar.strike')}
          aria-pressed={editor.isActive('strike')}
          onClick={() => editor.chain().focus().toggleStrike().run()}
          style={buttonStyle(editor.isActive('strike'))}
        >
          <Strikethrough size={14} />
        </button>
        <button
          type="button"
          title={t('toolbar.highlight')}
          aria-label={t('toolbar.highlight')}
          aria-pressed={editor.isActive('textHighlight')}
          onClick={() => (editor.chain().focus() as any).toggleHighlight().run()}
          style={buttonStyle(editor.isActive('textHighlight'))}
        >
          <Highlighter size={14} />
        </button>
      </div>

      <div data-divider style={dividerStyle} />

      {isScreenplay && (
        <>
          <ToolbarMenu
        side={vertical}
            label={t('sp.element', 'Öğe')}
            icon={<Film size={14} />}
            active
            entries={SCREENPLAY_ORDER.map((el, i) => ({
              id: el,
              label: t(`sp.${el}`, el),
              active: editor.getAttributes('paragraph').sp === el || (!editor.getAttributes('paragraph').sp && el === 'action'),
              shortcut: `Ctrl+${i + 1}`,
              onSelect: () => (editor.chain().focus() as any).setScreenplayElement(el).run()
            }))}
            buttonStyle={buttonStyle(false)}
          />
          <div data-divider style={dividerStyle} />
        </>
      )}

      {/* 4. Labeled menus: paragraph tools & inserts */}
      <ToolbarMenu
        side={vertical}
        label={t('toolbar.paragraph')}
        icon={<Pilcrow size={14} />}
        active={
          editor.isActive('bulletList') ||
          editor.isActive('orderedList') ||
          editor.isActive('blockquote') ||
          editor.isActive({ textAlign: 'center' }) ||
          editor.isActive({ textAlign: 'right' }) ||
          editor.isActive({ textAlign: 'justify' })
        }
        entries={paragraphEntries}
        buttonStyle={buttonStyle(false)}
      />
      <ToolbarMenu
        side={vertical}
        label={t('toolbar.insert')}
        icon={<Plus size={14} />}
        active={editor.isActive('link')}
        entries={insertEntries}
        buttonStyle={buttonStyle(false)}
      />

      <div data-divider style={dividerStyle} />

      {/* 5. Mini AI Quick Fix */}
      {aiOn && <MiniAiFixButton editor={editor} />}

      {/* 6. View & writing aids */}
      <ToolbarMenu
        side={vertical}
        label={t('toolbar.view')}
        icon={<SlidersHorizontal size={14} />}
        active={isParagraphFocusMode || isTypewriterSound || toolbarMode === 'floating'}
        entries={viewEntries}
        buttonStyle={buttonStyle(false)}
      />

      <div data-divider style={dividerStyle} />

      {/* 7. Focus Mode toggle */}
      <button
        type="button"
        title={`${isFocusMode ? t('toolbar.exitFocusMode') : t('toolbar.focusMode')} (F11)`}
        aria-label={isFocusMode ? t('toolbar.exitFocusMode') : t('toolbar.focusMode')}
        aria-pressed={isFocusMode}
        onClick={toggleFocusMode}
        style={buttonStyle(isFocusMode)}
      >
        {isFocusMode ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
      </button>
    </div>
  )
}
