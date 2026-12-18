import React, { useState, useEffect, useRef, useCallback } from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import TextAlign from '@tiptap/extension-text-align'
import Link from '@tiptap/extension-link'
import Placeholder from '@tiptap/extension-placeholder'
import CharacterCount from '@tiptap/extension-character-count'
import { SceneBreak } from './extensions/SceneBreak'
import { Screenplay } from './extensions/Screenplay'
import { FontSize } from './extensions/FontSize'
import { TextHighlight } from './extensions/TextHighlight'
import { SearchHighlightExtension, SearchHighlightPluginKey } from './extensions/SearchHighlightExtension'
import { CharacterHighlightExtension } from './extensions/CharacterHighlightExtension'
import { CharacterHoverCard } from './CharacterHoverCard'
import { EditorContextMenu } from './EditorContextMenu'
import { EditorToolbar } from './EditorToolbar'
import { Scene, SceneStatus, Character, migratePlainTextToDoc, extractPlainTextFromDoc } from '../../types'
import { registerSaveFlushHandler } from '../../services/saveCoordinator'
import { useProjectStore } from '../../store/projectStore'
import { useUiStore } from '../../store/uiStore'
import { useSettingsStore } from '../../store/settingsStore'
import { useTranslation } from '../../i18n/i18nStore'
import { executeWritingMacro, matchShortcut } from '../../utils/macroManager'
import { formatSafeFontFamily } from '../../utils/fontUtils'
import { BookText, Clock, Check, X, Loader2 } from 'lucide-react'
import { playTypewriterSound } from '../../utils/typewriterAudio'
import { applySmartPunctuation } from './smartPunctuation'

interface NovelEditorProps {
  scene: Scene
}

type SaveState = 'saved' | 'saving' | 'unsaved' | 'error'

const STATUS_DOT: Record<string, string> = {
  draft: 'var(--status-draft-text, #9ca3af)',
  in_progress: 'var(--status-inprogress-text, #f59e0b)',
  complete: 'var(--status-complete-text, #10b981)',
  needs_revision: 'var(--status-revision-text, #ef4444)',
  final: 'var(--status-final-text, #8b5cf6)'
}

const StatusMenu: React.FC<{
  value: SceneStatus
  label: string
  options: Array<{ id: SceneStatus; label: string }>
  onChange: (next: SceneStatus) => void
}> = ({ value, label, options, onChange }) => {
  const [open, setOpen] = React.useState(false)
  const ref = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const current = options.find((o) => o.id === value) || options[0]
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${label}: ${current.label}`}
        title={`${label}: ${current.label}`}
        onClick={() => setOpen((o) => !o)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          height: '28px',
          padding: '0 8px',
          border: 'none',
          borderRadius: '6px',
          background: open ? 'var(--bg-surface-hover)' : 'transparent',
          color: 'var(--text-muted)',
          font: '500 12.5px var(--font-sans)',
          cursor: 'pointer'
        }}
      >
        <span style={{ width: 8, height: 8, borderRadius: '50%', background: STATUS_DOT[value] || STATUS_DOT.draft, flexShrink: 0 }} />
        <span className="editor-status-label">{current.label}</span>
      </button>
      {open && (
        <div
          role="menu"
          style={{
            position: 'absolute',
            right: 0,
            top: 'calc(100% + 6px)',
            zIndex: 60,
            minWidth: '184px',
            padding: '5px',
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-strong)',
            borderRadius: '10px',
            boxShadow: '0 16px 40px -12px rgba(0,0,0,.55)'
          }}
        >
          {options.map((o) => (
            <button
              key={o.id}
              type="button"
              role="menuitemradio"
              aria-checked={o.id === value}
              onClick={() => {
                onChange(o.id)
                setOpen(false)
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                width: '100%',
                height: '32px',
                padding: '0 8px',
                border: 'none',
                borderRadius: '6px',
                background: o.id === value ? 'var(--bg-surface-active)' : 'transparent',
                color: 'var(--text-main)',
                font: '500 13px var(--font-sans)',
                textAlign: 'left',
                cursor: 'pointer'
              }}
            >
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: STATUS_DOT[o.id], flexShrink: 0 }} />
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export const NovelEditor: React.FC<NovelEditorProps> = ({ scene }) => {
  const { t } = useTranslation()
  const settings = useSettingsStore((s) => s.settings)
  const updateScene = useProjectStore((s) => s.updateScene)
  const characters = useProjectStore((s) => s.project?.characters)
  const isFocusMode = useUiStore((s) => s.isFocusMode)
  const isParagraphFocusMode = useUiStore((s) => s.isParagraphFocusMode)
  const isSheetMode = useUiStore((s) => s.isSheetMode)
  const isTypewriterSound = useUiStore((s) => s.isTypewriterSound)
  const project = useProjectStore((s) => s.project)
  const projectTitle = project?.metadata.title
  const chapterTitle = useProjectStore((s) => s.project?.chapters.find((c) => c.id === scene.chapterId)?.title)
  const toggleFocusMode = useUiStore((s) => s.toggleFocusMode)
  const setFocusMode = useUiStore((s) => s.setFocusMode)
  const toolbarMode = useUiStore((s) => s.toolbarMode)
  const floating = toolbarMode === 'floating'
  // While typing the floating toolbar steps back; moving the mouse brings it home.
  const [typing, setTyping] = useState(false)
  const typingTimer = useRef<number>(0)
  const searchHighlightQuery = useUiStore((s) => s.searchHighlightQuery)
  const clearSearchHighlightQuery = useUiStore((s) => s.clearSearchHighlightQuery)
  const searchHighlightQueryRef = useRef(searchHighlightQuery)
  searchHighlightQueryRef.current = searchHighlightQuery

  const [title, setTitle] = useState(scene.title)
  const [synopsis, setSynopsis] = useState(scene.synopsis)
  const [status, setStatus] = useState<SceneStatus>(scene.status)
  const [saveState, setSaveState] = useState<SaveState>('saved')
  const [words, setWords] = useState(0)
  const [charactersCount, setCharactersCount] = useState(0)
  const [hoveredCharacter, setHoveredCharacter] = useState<{
    character: Character
    pos: { x: number; y: number }
  } | null>(null)
  const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null)

  const saveTimerRef = useRef<NodeJS.Timeout | null>(null)
  const hoverTimerRef = useRef<NodeJS.Timeout | null>(null)
  const latestContentRef = useRef<{ content: any; body: string } | null>(null)
  const currentSceneRef = useRef(scene)
  currentSceneRef.current = scene

  const prevSceneIdRef = useRef<string>(scene.id)

  const isScreenplay = useProjectStore((s) => s.project?.metadata.projectType === 'screenplay')
  const isScreenplayRef = useRef(isScreenplay)
  isScreenplayRef.current = isScreenplay
  // Courier is only needed for screenplays, so it is fetched on first use instead of at start-up.
  useEffect(() => {
    if (!isScreenplay) return
    void import('@fontsource/courier-prime/400.css')
    void import('@fontsource/courier-prime/400-italic.css')
    void import('@fontsource/courier-prime/700.css')
  }, [isScreenplay])
  const charactersRef = useRef(characters)
  charactersRef.current = characters

  const settingsRef = useRef(settings)
  settingsRef.current = settings

  const titleRef = useRef(title)
  titleRef.current = title

  const synopsisRef = useRef(synopsis)
  synopsisRef.current = synopsis

  const statusRef = useRef(status)
  statusRef.current = status

  const dirtyVersionRef = useRef(0)
  const savedVersionRef = useRef(0)
  const isSavingRef = useRef(false)

  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const isUserScrollingRef = useRef(false)
  const isUserScrolledAwayRef = useRef(false)
  const scrollTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const keepCaretVisibleRef = useRef<(isTyping?: boolean) => void>(() => {})
  const lastCaretCheckRef = useRef<number>(0)

  // Initialize Tiptap editor
  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({
          heading: { levels: [1, 2, 3, 4] },
          // Tiptap 3's starter kit already bundles these; they are configured separately below.
          link: false,
          underline: false
        }),
        Underline,
        TextHighlight,
        FontSize,
        TextAlign.configure({
          types: ['heading', 'paragraph'],
          alignments: ['left', 'center', 'right', 'justify'],
          defaultAlignment: 'left'
        }),
        Link.configure({
          openOnClick: false,
          HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' }
        }),
        Placeholder.configure({
          placeholder: t('editor.emptyScenePrompt', 'Hikayenizi buraya yazmaya başlayın...')
        }),
        CharacterCount,
        SceneBreak,
        Screenplay.configure({ isEnabled: () => isScreenplayRef.current }),
        SearchHighlightExtension.configure({
          getSearchQuery: () => searchHighlightQueryRef.current || ''
        }),
        CharacterHighlightExtension.configure({
          getCharacters: () => charactersRef.current || [],
          isEnabled: () => settingsRef.current?.ai?.characterHighlight !== false,
          onCharacterClick: (char, event) => {
            if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current)
            setHoveredCharacter({ character: char, pos: { x: event.clientX, y: event.clientY } })
          },
          onCharacterHover: (char, event) => {
            if (char && event) {
              if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current)
              setHoveredCharacter({ character: char, pos: { x: event.clientX, y: event.clientY } })
            } else {
              if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current)
              hoverTimerRef.current = setTimeout(() => {
                setHoveredCharacter(null)
              }, 300)
            }
          }
        })
      ],
      content: scene.content || migratePlainTextToDoc(scene.body || ''),
      editorProps: {
        attributes: {
          class: 'vrigo-editor'
        },
        handleKeyDown: () => false,
        handleTextInput: (view, from, to, text) =>
          settingsRef.current?.editorPreferences?.smartPunctuation === true &&
          !isScreenplayRef.current &&
          applySmartPunctuation(view, from, to, text),
        handleDOMEvents: {
          contextmenu: (view, event) => {
            if (!view.state.selection.empty) {
              event.preventDefault()
              setContextMenuPos({ x: event.clientX, y: event.clientY })
              return true
            }
            return false
          }
        }
      },
      onUpdate: ({ editor: ed }) => {
        dirtyVersionRef.current++
        setSaveState('unsaved')
        updateCounts(ed)
        scheduleAutosave()
        useUiStore.getState().saveCursorPosition(currentSceneRef.current.id, ed.state.selection.from)
        isUserScrolledAwayRef.current = false
        requestAnimationFrame(() => keepCaretVisibleRef.current(true))
        setTyping(true)
        window.clearTimeout(typingTimer.current)
        typingTimer.current = window.setTimeout(() => setTyping(false), 1600)
      },
      onSelectionUpdate: ({ editor: ed }) => {
        useUiStore.getState().saveCursorPosition(currentSceneRef.current.id, ed.state.selection.from)
      }
    },
    [scene.id]
  )


  const updateCounts = useCallback((ed: any) => {
    if (!ed) return
    const w = ed.storage.characterCount?.words() ?? 0
    const c = ed.storage.characterCount?.characters() ?? 0
    setWords(w)
    setCharactersCount(c)
  }, [])

  // Re-compute and re-render search highlights immediately when query changes
  useEffect(() => {
    if (editor && !editor.isDestroyed) {
      const { tr } = editor.state
      tr.setMeta(SearchHighlightPluginKey, { query: searchHighlightQuery })
      editor.view.dispatch(tr)
    }
  }, [searchHighlightQuery, editor])

  // Sync state on scene change & restore cursor ONLY when switching scenes
  useEffect(() => {
    setTitle(scene.title)
    setSynopsis(scene.synopsis)
    setStatus(scene.status)

    const isSceneSwitch = prevSceneIdRef.current !== scene.id
    prevSceneIdRef.current = scene.id

    if (isSceneSwitch) {
      dirtyVersionRef.current = 0
      savedVersionRef.current = 0
      setSaveState('saved')
      if (editor && !editor.isDestroyed) {
        const targetContent = scene.content || migratePlainTextToDoc(scene.body || '')
        editor.commands.setContent(targetContent, { emitUpdate: false })
        updateCounts(editor)

        // Restore saved cursor position if available for this new scene
        const savedPos = useUiStore.getState().getCursorPosition(scene.id)
        const docSize = editor.state.doc.content.size
        if (savedPos !== undefined && savedPos >= 0 && savedPos <= docSize) {
          editor.commands.setTextSelection(savedPos)
        } else if (settingsRef.current?.editorPreferences?.autoFocus !== false) {
          editor.commands.focus('end')
        }
      }
    }
  }, [scene.id, scene.title, scene.synopsis, scene.status, editor, updateCounts])

  // Settings > auto focus: the editor is recreated for each scene, so this runs on every scene opened.
  useEffect(() => {
    if (!editor || settingsRef.current?.editorPreferences?.autoFocus === false) return
    const id = window.setTimeout(() => {
      if (editor.isDestroyed) return
      const el = document.activeElement as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return
      const saved = useUiStore.getState().getCursorPosition(currentSceneRef.current.id)
      const fits = saved !== undefined && saved > 0 && saved <= editor.state.doc.content.size
      editor.commands.focus(fits ? saved : 'end', { scrollIntoView: false })
    }, 150)
    return () => window.clearTimeout(id)
  }, [editor])

  // Update counts when editor is ready & register global reference for AI actions
  useEffect(() => {
    if (editor) {
      updateCounts(editor)
      ;(window as any).__activeNovelEditor = editor
    }
    return () => {
      if ((window as any).__activeNovelEditor === editor) {
        ;(window as any).__activeNovelEditor = null
      }
    }
  }, [editor, updateCounts])
  // Caret tracking: ensures active typing remains in comfortable eye-level reading zone
  const keepCaretVisible = useCallback((isTyping = false) => {
    const container = scrollContainerRef.current
    if (!container || !editor || editor.isDestroyed) return

    // If user is currently scrolling manually or has scrolled away to read earlier text and is NOT actively typing, DO NOT jump!
    if (isUserScrollingRef.current) return
    if (isUserScrolledAwayRef.current && !isTyping) return

    const now = Date.now()
    if (isTyping && now - lastCaretCheckRef.current < 60) {
      return
    }
    lastCaretCheckRef.current = now

    try {
      const pos = editor.state.selection.from
      const coords = editor.view.coordsAtPos(pos)
      const containerRect = container.getBoundingClientRect()

      // Comfortable viewing zone: between 60px from top and 180px from bottom
      const comfortableBottom = containerRect.bottom - 180
      const comfortableTop = containerRect.top + 60

      if (coords.bottom > comfortableBottom) {
        const delta = coords.bottom - comfortableBottom
        container.scrollBy({ top: delta + 8, behavior: isTyping ? 'smooth' : 'auto' })
        isUserScrolledAwayRef.current = false
      } else if (coords.top < comfortableTop) {
        const delta = comfortableTop - coords.top
        container.scrollBy({ top: -(delta + 8), behavior: isTyping ? 'smooth' : 'auto' })
        isUserScrolledAwayRef.current = false
      }
    } catch (_) {}
  }, [editor])

  keepCaretVisibleRef.current = keepCaretVisible

  // Listen to manual scrolling (Zero layout thrashing at 120 FPS)
  const handleContainerScroll = useCallback(() => {
    isUserScrollingRef.current = true
    isUserScrolledAwayRef.current = true

    if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current)
    scrollTimeoutRef.current = setTimeout(() => {
      isUserScrollingRef.current = false
      // Only measure caret position once scrolling has settled
      const container = scrollContainerRef.current
      if (!container || !editor || editor.isDestroyed) return
      try {
        const pos = editor.state.selection.from
        const coords = editor.view.coordsAtPos(pos)
        const containerRect = container.getBoundingClientRect()
        if (coords.bottom >= containerRect.top - 40 && coords.top <= containerRect.bottom + 40) {
          isUserScrolledAwayRef.current = false
        }
      } catch (_) {}
    }, 200)
  }, [editor])

  // Persist function
  const performSave = useCallback(
    async (overrideFields?: Partial<Scene>): Promise<boolean> => {
      let jsonContent: any
      let plainText: string

      if (editor && !editor.isDestroyed) {
        jsonContent = editor.getJSON()
        plainText = extractPlainTextFromDoc(jsonContent)
        latestContentRef.current = { content: jsonContent, body: plainText }
      } else if (latestContentRef.current) {
        jsonContent = latestContentRef.current.content
        plainText = latestContentRef.current.body
      } else {
        return true
      }

      const versionToSave = dirtyVersionRef.current
      isSavingRef.current = true
      setSaveState('saving')
      try {
        const updated: Scene = {
          ...currentSceneRef.current,
          title: titleRef.current.trim() || 'Untitled Scene',
          synopsis: synopsisRef.current.trim(),
          status: statusRef.current,
          content: jsonContent,
          body: plainText,
          ...overrideFields
        }

        const ok = await updateScene(updated)
        if (ok) {
          savedVersionRef.current = versionToSave
          if (dirtyVersionRef.current === versionToSave) {
            setSaveState('saved')
          } else {
            setSaveState('unsaved')
          }
          return true
        } else {
          setSaveState('error')
          return false
        }
      } catch (err) {
        console.error('Autosave failed:', err)
        setSaveState('error')
        return false
      } finally {
        isSavingRef.current = false
      }
    },
    [editor, updateScene]
  )

  const scheduleAutosave = useCallback(() => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current)
    }
    saveTimerRef.current = setTimeout(() => {
      performSave()
    }, settingsRef.current?.editorPreferences?.autoSaveInterval ?? 750)
  }, [performSave])

  // Controlled close protocol: flush unsaved changes upon window close request
  useEffect(() => {
    const unregister = registerSaveFlushHandler(async () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current)
        saveTimerRef.current = null
      }

      // If an async save is already in-flight, wait for it (bounded to 3000ms)
      const waitStart = Date.now()
      while (isSavingRef.current && Date.now() - waitStart < 3000) {
        await new Promise((resolve) => setTimeout(resolve, 40))
      }

      if (dirtyVersionRef.current !== savedVersionRef.current) {
        const ok = await performSave()
        if (!ok) {
          return { success: false, hasUnsaved: true, error: 'Sahne değişiklikleri diske kaydedilemedi.' }
        }
      }
      return { success: true, hasUnsaved: false }
    })

    return () => unregister()
  }, [performSave])

  // Flush pending changes before page/window reload or app close (non-blocking safety hook)
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (dirtyVersionRef.current !== savedVersionRef.current && editor && !editor.isDestroyed) {
        performSave().catch((err) => console.error('beforeunload save failed:', err))
      }
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [editor, performSave])

  // Flush on unmount or scene change
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current)
      }
      if (editor && !editor.isDestroyed) {
        try {
          const jsonContent = editor.getJSON()
          const plainText = extractPlainTextFromDoc(jsonContent)
          const targetScene = currentSceneRef.current
          const savedTitle = titleRef.current.trim() || 'Untitled Scene'
          const savedSynopsis = synopsisRef.current.trim()
          const savedStatus = statusRef.current

          updateScene({
            ...targetScene,
            title: savedTitle,
            synopsis: savedSynopsis,
            status: savedStatus,
            content: jsonContent,
            body: plainText
          }).catch((err) => console.error('Unmount flush failed:', err))
        } catch (_) {}
      } else if (latestContentRef.current) {
        const targetScene = currentSceneRef.current
        const savedTitle = titleRef.current.trim() || 'Untitled Scene'
        const savedSynopsis = synopsisRef.current.trim()
        const savedStatus = statusRef.current
        const { content, body } = latestContentRef.current

        updateScene({
          ...targetScene,
          title: savedTitle,
          synopsis: savedSynopsis,
          status: savedStatus,
          content,
          body
        }).catch((err) => console.error('Unmount flush failed:', err))
      }
    }
  }, [updateScene, editor])

  // Keyboard shortcut listener (F11 for Focus Mode, Esc to exit)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F11') {
        e.preventDefault()
        toggleFocusMode()
      } else if (e.key === 'Escape' && isFocusMode) {
        e.preventDefault()
        setFocusMode(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isFocusMode, toggleFocusMode, setFocusMode])

  // Writing Macros listener
  useEffect(() => {
    if (!editor || editor.isDestroyed) return

    const handleMacroKey = (e: KeyboardEvent) => {
      const macros = settings?.writingMacros || []
      for (const macro of macros) {
        if (macro.shortcut && matchShortcut(e, macro.shortcut)) {
          e.preventDefault()
          e.stopPropagation()
          executeWritingMacro(editor, macro)
          return
        }
      }
    }

    const dom = editor.view.dom
    dom.addEventListener('keydown', handleMacroKey)

    const handleTypewriterSound = (e: KeyboardEvent) => {
      if (!isTypewriterSound) return
      if (e.ctrlKey || e.altKey || e.metaKey) return
      if (e.key === 'Enter') {
        playTypewriterSound('enter')
      } else if (e.key === ' ') {
        playTypewriterSound('space')
      } else if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Delete') {
        playTypewriterSound('key')
      }
    }
    dom.addEventListener('keydown', handleTypewriterSound)

    return () => {
      dom.removeEventListener('keydown', handleMacroKey)
      dom.removeEventListener('keydown', handleTypewriterSound)
    }
  }, [editor, settings?.writingMacros, isTypewriterSound])

  const readingMinutes = Math.max(1, Math.ceil(words / 225))
  const readingTimeText = words < 80
    ? t('editor.readingTimeShort')
    : `~${readingMinutes} ${t('editor.minRead')}`

  const renderSaveIndicator = () => {
    let indicatorIcon = null
    let titleText = ''

    switch (saveState) {
      case 'saving':
        titleText = t('editor.saving')
        indicatorIcon = (
          <Loader2
            size={13}
            color="var(--text-muted)"
            style={{ animation: 'spin 1s linear infinite', flexShrink: 0 }}
          />
        )
        break
      case 'unsaved':
        titleText = t('editor.autoSaving')
        indicatorIcon = (
          <span
            style={{
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              backgroundColor: 'var(--text-faint)',
              flexShrink: 0
            }}
          />
        )
        break
      case 'saved':
        titleText = t('editor.saved')
        indicatorIcon = (
          <Check size={15} color="var(--text-faint)" style={{ flexShrink: 0 }} strokeWidth={2} />
        )
        break
      case 'error':
        titleText = t('editor.errorSaving')
        indicatorIcon = (
          <X size={15} color="var(--severity-high)" style={{ flexShrink: 0 }} strokeWidth={2.5} />
        )
        break
    }

    return (
      <button
        type="button"
        className="editor-save-container"
        title={saveState === 'error' ? `${titleText} — ${t('editor.retry', 'Tekrar dene')}` : titleText}
        aria-label={titleText}
        aria-live="polite"
        disabled={saveState !== 'error'}
        onClick={saveState === 'error' ? () => { void performSave() } : undefined}
        style={{
          width: '28px',
          height: '28px',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          border: 'none',
          borderRadius: '6px',
          background: 'transparent',
          padding: 0,
          flexShrink: 0,
          cursor: saveState === 'error' ? 'pointer' : 'default'
        }}
      >
        {indicatorIcon}
      </button>
    )
  }

  const editorPrefs = settings?.editorPreferences
  const spellcheckOn = editorPrefs?.spellcheck === true
  useEffect(() => {
    if (editor && !editor.isDestroyed) editor.view.dom.setAttribute('spellcheck', String(spellcheckOn))
  }, [editor, spellcheckOn])
  const fontFamilyStyle = formatSafeFontFamily(editorPrefs?.fontFamily)

  return (
    <div data-indent-first-line={editorPrefs?.indentFirstLine === true || undefined}
      data-tour="editor-container"
      className="view-enter"
      style={{
        flex: 1,
        minWidth: 0,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: 'var(--bg-canvas)',
        overflow: 'hidden',
        position: 'relative',
        ['--editor-line-height' as any]: editorPrefs?.lineHeight ? String(editorPrefs.lineHeight) : '1.85',
        ['--editor-paragraph-spacing' as any]: editorPrefs?.paragraphSpacing ? `${editorPrefs.paragraphSpacing}em` : '1.7em',
        ['--editor-font-size' as any]: editorPrefs?.fontSize ? `${editorPrefs.fontSize}px` : '18px',
        ['--editor-font-family' as any]: fontFamilyStyle,
        ['--editor-text-align' as any]: editorPrefs?.textAlign || 'left'
      }}
    >
      <style>{`
        .editor-save-container:focus-visible { outline: none; box-shadow: var(--focus-ring); }
        .editor-float-toolbar {
          position: absolute; left: 0; right: 0; bottom: 54px; margin: 0 auto; width: fit-content; max-width: calc(100% - 32px);
          z-index: 15; padding: 4px 6px; border-radius: 14px;
          background: color-mix(in srgb, var(--bg-surface) 86%, transparent);
          -webkit-backdrop-filter: blur(14px) saturate(1.3); backdrop-filter: blur(14px) saturate(1.3);
          border: 1px solid var(--border-subtle);
          box-shadow: 0 18px 40px -14px rgba(0,0,0,.65), 0 2px 8px rgba(0,0,0,.25);
          animation: float-bar-in .5s cubic-bezier(.16,1,.3,1);
          transition: opacity .45s ease, transform .45s cubic-bezier(.16,1,.3,1);
        }
        .editor-float-toolbar[data-typing="true"] { opacity: .16; transform: translateY(6px); }
        .editor-float-toolbar:hover { opacity: 1; transform: none; }
        @keyframes float-bar-in { from { opacity: 0; transform: translateY(14px) scale(.98); } to { opacity: 1; transform: none; } }
        @media (prefers-reduced-motion: reduce) { .editor-float-toolbar { animation: none; transition: none; } }
        @media (max-width: 1000px) {
          .editor-top-bar { grid-template-columns: minmax(0, 1fr) auto !important; }
          .editor-top-left-anchor { display: none !important; }
          .editor-toolbar-wrapper { justify-content: flex-start !important; }
        }
        @container editor-bar (max-width: 1000px) {
          .editor-top-bar { grid-template-columns: minmax(0, 1fr) auto !important; }
          .editor-top-left-anchor { display: none !important; }
          .editor-toolbar-wrapper { justify-content: flex-start !important; }
        }
        @container editor-bar (max-width: 640px) {
          .editor-top-bar { padding: 4px 8px !important; gap: 6px !important; }
          .editor-status-label { display: none !important; }
        }
        @media (max-width: 640px) {
          .editor-top-bar { padding: 4px 8px !important; gap: 6px !important; }
          .editor-status-label { display: none !important; }
        }
      `}</style>

      {/* Top bar: toolbar centred, quiet save icon + status on the right */}
      <div style={{ containerType: 'inline-size', containerName: 'editor-bar', flexShrink: 0, position: 'relative', zIndex: 5 }}>
      <div
        className="editor-top-bar"
        style={{
          padding: '0 16px',
          minHeight: floating ? '40px' : '48px',
          borderBottom: floating ? '1px solid transparent' : '1px solid var(--border-subtle)',
          backgroundColor: floating ? 'transparent' : 'var(--bg-surface)',
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)',
          alignItems: 'center',
          flexShrink: 0,
          minWidth: 0,
          gap: '12px',
          zIndex: 10
        }}
      >
        <div className="editor-top-left-anchor" aria-hidden="true" />

        <div className="editor-toolbar-wrapper" style={{ minWidth: 0, display: 'flex', justifyContent: 'center' }}>
          {!floating && <EditorToolbar editor={editor} />}
        </div>

        <div className="editor-status-container" style={{ display: 'flex', alignItems: 'center', gap: '4px', justifyContent: 'flex-end', minWidth: 0 }}>
          {renderSaveIndicator()}
          <StatusMenu
            value={status}
            label={t('editor.status', 'Durum')}
            options={[
              { id: 'draft', label: t('editor.statusDraft', 'Taslak') },
              { id: 'in_progress', label: t('editor.statusInProgress', 'Yazılıyor') },
              { id: 'complete', label: t('editor.statusComplete', 'Tamamlandı') },
              { id: 'needs_revision', label: t('editor.statusRevision', 'Revizyon gerekli') },
              { id: 'final', label: t('editor.statusFinal', 'Nihai') }
            ]}
            onChange={(newStatus) => {
              setStatus(newStatus)
              statusRef.current = newStatus
              performSave({ status: newStatus })
            }}
          />
        </div>
      </div>
      </div>

      {/* Active Search Highlight Notification Pill */}
      {searchHighlightQuery && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '5px 20px',
            backgroundColor: '#fef9c3',
            borderBottom: '1px solid #fde047',
            color: '#854d0e',
            fontSize: '12px',
            fontWeight: 500,
            zIndex: 9
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span
              style={{
                backgroundColor: '#fde047',
                color: '#713f12',
                padding: '1px 6px',
                borderRadius: '3px',
                fontWeight: 700,
                fontSize: '11px'
              }}
            >
              {t('common.search', 'Arama')}
            </span>
            <span>
              "{searchHighlightQuery}" eşleşmeleri sarı renkle vurgulanıyor
            </span>
          </div>
          <button
            type="button"
            onClick={() => clearSearchHighlightQuery()}
            title={t('common.clear', 'Arama Vurgusunu Temizle')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              border: 'none',
              background: 'rgba(0,0,0,0.06)',
              color: '#854d0e',
              cursor: 'pointer',
              padding: '2px 8px',
              borderRadius: '4px',
              fontSize: '11.5px',
              fontWeight: 600,
              transition: 'background-color 0.15s ease'
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgba(0,0,0,0.12)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'rgba(0,0,0,0.06)')}
          >
            <span>{t('common.clear', 'Temizle')}</span>
            <X size={13} />
          </button>
        </div>
      )}

      {/* Main Scrollable Canvas Area with generous scroll padding & bottom space */}
      <div
        ref={scrollContainerRef}
        className={isSheetMode ? 'editor-sheet-desk' : undefined}
        onScroll={handleContainerScroll}
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          overflowY: 'auto',
          scrollPaddingBottom: '240px',
          padding: isFocusMode ? '40px 24px min(50vh, 460px) 24px' : '28px 24px min(50vh, 420px) 24px'
        }}
        onClick={(e) => {
          isUserScrolledAwayRef.current = false
          // If clicked empty space below editor, focus the end of the editor
          if (e.target === e.currentTarget && editor) {
            editor.commands.focus('end')
          }
        }}
      >
        <div
          style={{
            maxWidth: isSheetMode ? '700px' : 'var(--editor-max-width, 740px)',
            width: '100%',
            margin: '0 auto',
            display: 'flex',
            flexDirection: 'column',
            flex: 1
          }}
        >
          <div
            className={isSheetMode ? 'editor-sheet-page' : ''}
            style={{
              display: 'flex',
              flexDirection: 'column',
              flex: 1
            }}
          >
            {/* Running Book Header when in Physical Page Sheet Mode */}
            {isSheetMode && (
              <div
                className="editor-sheet-head"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingBottom: '18px',
                  marginBottom: '28px',
                  borderBottom: '1px solid var(--border-subtle)',
                  fontSize: '11px',
                  letterSpacing: '0',
                  textTransform: 'none',
                  color: 'var(--text-faint)',
                  fontFamily: 'var(--font-serif)'
                }}
              >
                <span>{projectTitle || 'Vrigo Studio'}</span>
                <span style={{ color: 'var(--accent)', opacity: 0.7 }}>✦</span>
                <span>{chapterTitle || scene.title}</span>
              </div>
            )}

            
            {/* Editable Scene Title */}
            <div style={{ marginBottom: '24px' }}>
              <input
                type="text"
                value={title}
                onChange={(e) => {
                  dirtyVersionRef.current++
                  setSaveState('unsaved')
                  setTitle(e.target.value)
                  titleRef.current = e.target.value
                  scheduleAutosave()
                }}
                onBlur={() => performSave()}
                placeholder={t('editor.sceneTitlePlaceholder', 'Sahne Başlığı...')}
                style={{
                  fontFamily: 'var(--font-serif)',
                  fontSize: '28px',
                  fontWeight: 700,
                  color: 'var(--text-main)',
                  border: 'none',
                  outline: 'none',
                  backgroundColor: 'transparent',
                  width: '100%',
                  padding: '4px 0',
                  letterSpacing: '-0.01em'
                }}
              />
              <div
                style={{
                  width: '40px',
                  height: '2px',
                  backgroundColor: 'var(--accent)',
                  marginTop: '12px',
                  opacity: 0.6
                }}
              />
            </div>

            {/* Tiptap Manuscript Prose Editor */}
            <div
              className={`vrigo-editor-wrapper ${isParagraphFocusMode ? 'paragraph-focus-active' : ''} ${isScreenplay ? 'screenplay-doc' : ''}`}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                minHeight: '400px',
                paddingBottom: isSheetMode ? '60px' : '160px'
              }}
              onClick={() => {
                isUserScrolledAwayRef.current = false
                if (editor && !editor.isFocused) {
                  editor.commands.focus()
                }
              }}
            >
              <EditorContent editor={editor} />
            </div>

            {/* Running Book Footer when in Physical Page Sheet Mode */}
            {isSheetMode && (
              <div
                className="editor-sheet-foot"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingTop: '20px',
                  marginTop: '20px',
                  borderTop: '1px solid var(--border-subtle)',
                  fontSize: '11px',
                  color: 'var(--text-faint)',
                  fontFamily: 'var(--font-serif)'
                }}
              >
                <span>{t('editor.pageEstimate', { pages: Math.max(1, Math.ceil(words / 250)), words })}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Floating toolbar: a glass pill that glides over the page */}
      {floating && (
        <div
          className="editor-float-toolbar"
          data-typing={typing}
          onMouseEnter={() => setTyping(false)}
          onFocus={() => setTyping(false)}
        >
          <EditorToolbar editor={editor} />
        </div>
      )}

      {/* Bottom Status Bar */}
      <div
        style={{
          padding: '6px 24px',
          borderTop: '1px solid var(--border-subtle)',
          backgroundColor: 'var(--bg-surface)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: '12px',
          color: 'var(--text-muted)',
          flexShrink: 0,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          gap: '12px'
        }}
        className="editor-status-bar"
      >
        <style>{`
          @media (max-width: 760px) { .editor-status-bar .es-extra { display: none !important; } }
          @media (max-width: 520px) { .editor-status-bar .es-updated { display: none !important; } .editor-status-bar { padding: 6px 12px !important; } }
        `}</style>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', minWidth: 0 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
            <BookText size={13} color="var(--text-faint)" />
            <strong>{words.toLocaleString()}</strong> {t('common.words', 'kelime')}
            <span className="es-extra" style={{ color: 'var(--border-strong)' }}>&bull;</span>
            <span className="es-extra">{charactersCount.toLocaleString()} {t('editor.charCount', 'karakter')}</span>
            <span className="es-extra" style={{ color: 'var(--border-strong)' }}>&bull;</span>
            <span className="es-extra">{readingTimeText}</span>
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <span className="es-updated" style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--text-faint)' }}>
            <Clock size={12} />
            {t('editor.updated', 'Güncellendi')} {new Date(scene.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>
      </div>

      {/* Floating Character Info Popover Card */}
      <CharacterHoverCard
        character={hoveredCharacter?.character || null}
        position={hoveredCharacter?.pos || null}
        onClose={() => setHoveredCharacter(null)}
        onMouseEnter={() => {
          if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current)
        }}
        onMouseLeave={() => {
          if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current)
          hoverTimerRef.current = setTimeout(() => {
            setHoveredCharacter(null)
          }, 300)
        }}
      />

      {/* Selected Text Writing Tools Context Menu */}
      <EditorContextMenu
        editor={editor}
        position={contextMenuPos}
        onClose={() => {
          setContextMenuPos(null)
        }}
      />
    </div>
  )
}