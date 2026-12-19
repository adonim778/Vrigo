import { useUiStore } from '../../store/uiStore'
import { LANGUAGES } from '../../../../shared/i18n/languages'
import { VrigoSettings } from '../../types'

const FALLBACK_SETTINGS: VrigoSettings = {
  recentProjects: [],
  theme: 'dark',
  language: 'tr',
  editorPreferences: {
    fontFamily: 'Newsreader',
    fontSize: 16,
    lineHeight: 1.8,
    paragraphSpacing: 1.7,
    textAlign: 'left',
    focusDimming: true,
    autoSaveInterval: 750,
    typewriterScrolling: false,
    autoFocus: true,
    indentFirstLine: false,
    smartPunctuation: false,
    spellcheck: false
  },
  ai: {
    enabled: true,
    provider: 'ollama',
    model: 'qwen3.5:9b',
    apiKey: '',
    endpoint: 'http://localhost:11434',
    thinkingEnabled: true,
    thinkingLevel: 'medium',
    thinkingBudget: 4096,
    permissions: {
      allowDocumentEdit: true,
      allowAppControl: true
    },
    characterHighlight: true,
    aiWarningsEnabled: true,
    warningSound: true,
    consistencyWarnings: true,
    writingMode: 'standard',
    maxContextTokens: 8192
  },
  backupPreferences: {
    maxBackups: 10
  },
  tutorialCompleted: false,
  animationsEnabled: true,
  shortcuts: {},
  writingMacros: [],
  authorName: '',
  libraryFolders: [],
  libraryBookOrder: [],
  bookshelves: [],
  activeBookshelfId: 'default'
}

import React, { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useSettingsStore } from '../../store/settingsStore'
import { useThemeStore, type ThemeMode } from '../../store/themeStore'
import { useLayoutStore } from '../../store/layoutStore'
import { useTranslation, tt } from '../../i18n/i18nStore'
import { ShortcutsSettingsTab } from './tabs/ShortcutsSettingsTab'
import { AiConnectionsSettingsTab } from './tabs/AiConnectionsSettingsTab'
import { AiModeChooser, useAiMode } from './AiModeChooser'
import { Personalize, Guide } from './Personalize'
import { Compass as GuideIcon } from 'lucide-react'
import { ArrowLeft } from 'lucide-react'
import { useProjectStore } from '../../store/projectStore'

type SettingsCategory = 'writing' | 'theme' | 'ai' | 'storage' | 'app' | 'guide'
import {
  SlidersHorizontal,
  Search,
  X,
  PenTool,
  Palette,
  Sparkles,
  HardDrive,
  Keyboard,
  Eye,
  EyeOff,
  RefreshCw,
  Brain,
  Shield,
  FolderOpen,
  HelpCircle,
  User
} from 'lucide-react'
import { AIProviderType, AIModelInfo, AIThinkingLevel } from '../../types'
import { VrigoLogo } from '../common/VrigoLogo'
import { useTutorialStore } from '../../store/tutorialStore'
import { THEMES } from '../../../../shared/themes'

const CURATED_LITERARY_FONTS = [
  'Newsreader',
  'Georgia',
  'Garamond',
  'EB Garamond',
  'Palatino Linotype',
  'Charter',
  'Sitka Text',
  'Cambria',
  'Merriweather',
  'Bookerly',
  'Baskerville',
  'Libre Baskerville',
  'Lora',
  'Crimson Pro',
  'Crimson Text',
  'Aptos',
  'Inter',
  'Segoe UI',
  'Consolas',
  'Fira Code'
]

export const SettingsModal: React.FC = () => {
  const {
    isSettingsOpen,
    closeSettings,
    activeTab,
    settings: rawSettings,
    loadSettings,
    setLanguage,
    setTheme,
    updateEditorPreferences,
    updateAi,
    updateBackupPreferences,
    setAnimationsEnabled,
    setAuthorName
  } = useSettingsStore()
  const liveTheme = useThemeStore((s) => s.theme)
  const motionPack = useUiStore((s) => s.motionPack)
  const motionIntensity = useUiStore((s) => s.motionIntensity)
  const setMotionPack = useUiStore((s) => s.setMotionPack)
  const setMotionIntensity = useUiStore((s) => s.setMotionIntensity)
  const motionSpeed = useUiStore((s) => s.motionSpeed)
  const setMotionSpeed = useUiStore((s) => s.setMotionSpeed)

  const settings = rawSettings || FALLBACK_SETTINGS
  const { t, language } = useTranslation()
  const novelParagraphs = useLayoutStore((s) => s.novelParagraphs)
  const setNovelParagraphs = useLayoutStore((s) => s.setNovelParagraphs)
  const [showApiKey, setShowApiKey] = useState(false)
  const [localModels, setLocalModels] = useState<AIModelInfo[]>([])
  const [systemFonts, setSystemFonts] = useState<string[]>([])
  const [isLoadingModels, setIsLoadingModels] = useState(false)
  const [ollamaConnected, setOllamaConnected] = useState<boolean | null>(null)
  const [currentBooksDir, setCurrentBooksDir] = useState<string>('')
  const [activeCategory, setActiveCategory] = useState<SettingsCategory>('writing')
  const { mode: aiMode, choose: chooseAiMode, error: aiModeError } = useAiMode()
  const hasOpenBook = useProjectStore((s) => Boolean(s.project))

  const contentRef = useRef<HTMLDivElement>(null)
  const openTutorial = useTutorialStore((s) => s.openTutorial)

  const fetchOllamaModels = async () => {
    setIsLoadingModels(true)
    try {
      const api = window.vrigoApi
      if (api?.listAiModels) {
        const res = await api.listAiModels()
        if (res.success && Array.isArray(res.data)) {
          setLocalModels(res.data)
          setOllamaConnected(res.data.length > 0)
          if (
            settings?.ai?.provider === 'ollama' &&
            res.data.length > 0 &&
            (!settings?.ai?.model || !res.data.some((m) => m.name === settings?.ai?.model))
          ) {
            const preferred = res.data.find((m) => m.name.includes('gemma4:12b')) || res.data[0]
            updateAi({ model: preferred.name })
          }
        } else {
          setOllamaConnected(false)
        }
      }
    } catch {
      setOllamaConnected(false)
    } finally {
      setIsLoadingModels(false)
    }
  }

  const fetchBooksDirectory = async () => {
    try {
      const api = window.vrigoApi
      if (api?.getBooksDirectory) {
        const res = await api.getBooksDirectory()
        if (res.success && res.data) {
          setCurrentBooksDir(res.data)
        }
      }
    } catch {
      // ignore
    }
  }

  const handleOpenBooksDirectory = async () => {
    try {
      const api = window.vrigoApi
      if (api?.openBooksDirectory) {
        await api.openBooksDirectory()
      }
    } catch {
      // ignore
    }
  }

  const handleChangeBooksDirectory = async () => {
    try {
      const api = window.vrigoApi
      if (api?.selectDirectory) {
        const res = await api.selectDirectory()
        if (res.success && res.data) {
          if (api.setBooksDirectory) {
            await api.setBooksDirectory(res.data)
          }
          setCurrentBooksDir(res.data)
          await loadSettings()
        }
      }
    } catch {
      // ignore
    }
  }

  const handleResetBooksDirectory = async () => {
    try {
      const api = window.vrigoApi
      if (api?.resetBooksDirectory) {
        const res = await api.resetBooksDirectory()
        if (res.success && res.data) {
          setCurrentBooksDir(res.data)
          await loadSettings()
        }
      }
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    if (isSettingsOpen) {
      loadSettings()
      fetchBooksDirectory()
      if (settings?.ai?.provider === 'ollama' || settings?.ai?.provider === 'custom') {
        fetchOllamaModels()
      }
      const fetchFonts = async () => {
        const api = window.vrigoApi
        if (api?.getSystemFonts) {
          const res = await api.getSystemFonts()
          if (res?.success && Array.isArray(res.data)) {
            setSystemFonts(res.data)
          }
        }
      }
      fetchFonts()
    }
  }, [isSettingsOpen, settings?.ai?.provider])

  const [searchQuery, setSearchQuery] = useState('')
  const [noHits, setNoHits] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const pageRef = useRef<HTMLDivElement>(null)

  // Opened for a specific page (e.g. from the AI panel): jump straight to it.
  useEffect(() => {
    if (isSettingsOpen && activeTab) {
      const byTab: Record<string, SettingsCategory> = {
        general: 'writing', editor: 'writing', writing: 'writing', shortcuts: 'writing',
        theme: 'theme', ai: 'ai', storage: 'storage', backup: 'storage', about: 'app'
      }
      setActiveCategory(byTab[activeTab] ?? 'writing')
      setSearchQuery('')
      contentRef.current?.scrollTo({ top: 0 })
    }
  }, [isSettingsOpen, activeTab])

  // Escape: clear the search first, then close.
  useEffect(() => {
    if (!isSettingsOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      if (searchQuery) setSearchQuery('')
      else closeSettings()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [isSettingsOpen, searchQuery, closeSettings])

  // Search: mark which sections match, and keep each section's title for result headings.
  useEffect(() => {
    if (!isSettingsOpen) return
    const page = pageRef.current
    if (!page) return
    const q = searchQuery.trim().toLocaleLowerCase('tr-TR')
    let any = false
    page.querySelectorAll(':scope > section').forEach((sec) => {
      const title = sec.querySelector(':scope > div:first-child span')?.textContent || ''
      sec.setAttribute('data-title', title)
      const hit = q.length > 0 && (sec.textContent || '').toLocaleLowerCase('tr-TR').includes(q)
      sec.setAttribute('data-hit', hit ? 'true' : 'false')
      if (hit) any = true
    })
    setNoHits(q.length > 0 && !any)
  }, [searchQuery, isSettingsOpen, language, settings])

  if (!isSettingsOpen) return null

  // Five pages; each shows one or more of the sections rendered below.
  const categories: Array<{ id: SettingsCategory; icon: React.ReactNode; sections: string[] }> = [
    { id: 'writing', icon: <PenTool size={17} />, sections: ['editor', 'shortcuts'] },
    { id: 'theme', icon: <Palette size={17} />, sections: ['theme'] },
    { id: 'ai', icon: <Sparkles size={17} />, sections: ['aimode', 'ai', 'connections'] },
    { id: 'storage', icon: <HardDrive size={17} />, sections: ['storage'] },
    { id: 'app', icon: <SlidersHorizontal size={17} />, sections: ['general', 'about'] },
    { id: 'guide', icon: <GuideIcon size={17} />, sections: ['guide'] }
  ]

  const pageMeta = Object.fromEntries(
    categories.map((c) => [c.id, { title: t(`settingsUi.cat.${c.id}`), desc: t(`settingsUi.cat.${c.id}Desc`) }])
  ) as Record<SettingsCategory, { title: string; desc: string }>

  const selectCategory = (catId: SettingsCategory) => {
    setSearchQuery('')
    setActiveCategory(catId)
    contentRef.current?.scrollTo({ top: 0 })
  }

  const searching = searchQuery.trim().length > 0
  const activeMeta = pageMeta[activeCategory]

  const pageCss = `
    .st-overlay {
      position: fixed; inset: 0; z-index: 1000;
      background: var(--bg-canvas);
      animation: st-fade 0.16s ease both;
    }
    @keyframes st-fade { from { opacity: 0; } to { opacity: 1; } }
    .st-shell {
      display: grid; grid-template-columns: 264px minmax(0, 1fr);
      width: 100%; height: 100%; overflow: hidden;
      background: var(--bg-canvas); color: var(--text-main);
      font-family: var(--font-ui);
    }
    .st-rail {
      display: flex; flex-direction: column; min-height: 0;
      background: var(--bg-surface);
      border-right: 1px solid var(--border-subtle);
      padding: 14px 12px 14px;
    }
    .st-rail-title {
      font-family: var(--font-display); font-size: 22px; font-weight: 600;
      letter-spacing: -0.015em; padding: 18px 10px 16px;
    }
    .st-search { position: relative; display: block; margin: 0 2px 14px; }
    .st-search svg { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); color: var(--text-faint); pointer-events: none; }
    .st-page input.st-search-input, .st-search input {
      width: 100%; height: 34px; padding: 0 10px 0 32px;
      border-radius: 9px; border: 1px solid var(--border-subtle);
      background: var(--bg-surface); color: var(--text-main);
      font-family: inherit; font-size: 12.5px; outline: none;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    .st-search input::placeholder { color: var(--text-faint); }
    .st-search input:focus { border-color: var(--text-muted); box-shadow: 0 0 0 3px var(--accent-dim); }
    .st-nav { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 16px; }
    .st-group-label { padding: 0 10px 6px; font-size: 11px; font-weight: 600; color: var(--text-faint); }
    .st-nav-btn {
      display: flex; align-items: center; gap: 11px; width: 100%;
      height: 36px; padding: 0 10px; border: 0; border-radius: 9px;
      background: transparent; color: var(--text-muted);
      font-family: inherit; font-size: 13px; font-weight: 500; text-align: left; cursor: pointer;
      transition: background-color 0.15s ease, color 0.15s ease;
    }
    .st-nav-btn svg { flex-shrink: 0; color: var(--text-faint); transition: color 0.15s ease; }
    .st-nav-btn:hover { background: var(--bg-surface-hover); color: var(--text-main); }
    .st-nav-btn[aria-current='page'] { background: var(--bg-surface-active); color: var(--text-main); font-weight: 600; }
    .st-nav-btn[aria-current='page'] svg { color: var(--text-main); }
    .st-back {
      display: flex; align-items: center; gap: 8px; height: 34px; padding: 0 10px; width: 100%;
      border: 0; border-radius: 8px; background: transparent; color: var(--text-muted);
      font-family: inherit; font-size: 13px; font-weight: 500; text-align: left; cursor: pointer;
      transition: background-color 0.15s ease, color 0.15s ease;
    }
    .st-back:hover { background: var(--bg-surface-hover); color: var(--text-main); }
    .st-back:focus-visible { outline: none; box-shadow: var(--focus-ring); }
    .st-nav-btn:focus-visible, .st-close:focus-visible { outline: none; box-shadow: var(--focus-ring); }
    .st-rail-foot { padding: 10px 10px 0; font-size: 11px; color: var(--text-faint); border-top: 1px solid var(--border-subtle); margin-top: 8px; }

    .st-main { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
    .st-head {
      display: flex; align-items: flex-start; justify-content: space-between; gap: 16px;
      padding: 56px 24px 22px 64px; flex-shrink: 0;
    }
    .st-head h2 {
      margin: 0; font-family: var(--font-display); font-size: 30px; font-weight: 600;
      letter-spacing: -0.02em; line-height: 1.1;
    }
    .st-head p { margin: 7px 0 0; font-size: 13px; color: var(--text-muted); line-height: 1.5; }
    .st-close {
      display: grid; place-items: center; width: 32px; height: 32px; flex-shrink: 0;
      border: 0; border-radius: 8px; background: transparent; color: var(--text-muted); cursor: pointer;
      transition: background-color 0.15s ease, color 0.15s ease;
    }
    .st-close:hover { background: var(--bg-surface-hover); color: var(--text-main); }
    .st-scroll { flex: 1; min-height: 0; overflow-y: auto; padding: 4px 40px 80px 64px; scrollbar-width: thin; scrollbar-color: var(--border-strong) transparent; }
    .st-page { max-width: 660px; display: flex; flex-direction: column; gap: 28px; }
    .st-empty { padding: 40px 0; color: var(--text-muted); font-size: 13px; }

    /* One page at a time (all matching pages while searching) */
    .st-page > section { display: none !important; }
    ${categories
      .flatMap((c) => c.sections.map((sec) => `.st-scroll[data-cat='${c.id}'][data-searching='false'] #settings-sec-${sec} { display: flex !important; }`))
      .join('\n    ')}
    .st-scroll[data-searching='false'][data-ai-mode='off'] #settings-sec-ai,
    .st-scroll[data-searching='false']:not([data-ai-mode='own']) #settings-sec-connections { display: none !important; }
    .st-scroll[data-searching='false'][data-ai-mode='own']:not([data-ai-inapp='true']) #settings-sec-ai { display: none !important; }
    .st-scroll[data-searching='false'] #settings-sec-aimode { order: -2; }
    .st-scroll[data-searching='false'] #settings-sec-connections { order: -1; }
    .st-scroll[data-searching='false'] #settings-sec-shortcuts::before {
      content: attr(data-title); font-family: var(--font-display); font-size: 19px; font-weight: 600; letter-spacing: -0.01em;
      padding-top: 26px; border-top: 1px solid var(--border-subtle);
    }
    .st-scroll[data-searching='true'] .st-page > section[data-hit='true'] { display: flex !important; }

    /* Re-skin the existing section content */
    .st-page > section { padding: 0 !important; border: 0 !important; gap: 18px !important; }
    .st-page > section:not(#settings-sec-about) > div:first-child { display: none !important; }
    .st-scroll[data-searching='true'] .st-page > section:not(#settings-sec-about)::before {
      content: attr(data-title); font-family: var(--font-display); font-size: 19px; font-weight: 600; letter-spacing: -0.01em;
    }
    .st-page input[type='text'], .st-page input[type='password'], .st-page input[type='number'],
    .st-page input[type='search'], .st-page input:not([type]), .st-page select, .st-page textarea {
      background: var(--bg-canvas) !important;
      border: 1px solid var(--border-subtle) !important;
      border-radius: 9px !important;
      color: var(--text-main) !important;
      font-family: inherit; outline: none;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    .st-page input:focus, .st-page select:focus, .st-page textarea:focus {
      border-color: var(--text-muted) !important; box-shadow: 0 0 0 3px var(--accent-dim);
    }
    .st-page input[type='checkbox'], .st-page input[type='radio'], .st-page input[type='range'] { accent-color: var(--accent); }
    .st-page section > div[style*='border-radius: 8px'][style*='border: 1px solid'],
    .st-page section > div[style*='border-radius: 10px'][style*='border: 1px solid'] {
      border-radius: 12px !important;
    }
    .st-page button:focus-visible { outline: none; box-shadow: var(--focus-ring); }

    @media (max-width: 760px) {
      .st-shell { grid-template-columns: 1fr; grid-template-rows: auto minmax(0, 1fr); }
      .st-rail { padding: 10px; border-right: 0; border-bottom: 1px solid var(--border-subtle); }
      .st-rail-title, .st-rail-foot, .st-group-label { display: none; }
      .st-nav { flex-direction: row; overflow-x: auto; gap: 4px; }
      .st-nav > div { display: flex; gap: 4px; }
      .st-nav-btn { width: auto; white-space: nowrap; }
      .st-head { padding-top: 18px; }
      .st-head, .st-scroll { padding-left: 18px; padding-right: 18px; }
    }
    @media (prefers-reduced-motion: reduce) { .st-overlay, .st-shell { animation: none; } }
  `

  return createPortal(
    <div
      className="st-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeSettings()
      }}
    >
      <style>{pageCss}</style>
      <div className="st-shell" role="dialog" aria-modal="true" aria-label={t('settings.title', 'Ayarlar')}>
        <aside className="st-rail">
          <button type="button" className="st-back" onClick={closeSettings} data-testid="settings-back-btn">
            <ArrowLeft size={16} className="rtl-flip" />
            {t(hasOpenBook ? 'settingsUi.backToBook' : 'settingsUi.backToLibrary')}
          </button>
          <div className="st-rail-title">{t('settings.title', 'Ayarlar')}</div>

          <label className="st-search">
            <Search size={14} />
            <input
              ref={searchRef}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tt("auto.3634bad1")}
              aria-label={tt("auto.3634bad1")}
            />
          </label>

          <nav className="st-nav" aria-label={t('settings.title', 'Ayarlar')}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className="st-nav-btn"
                  data-testid={`settings-tab-${cat.id}`}
                  aria-current={!searching && activeCategory === cat.id ? 'page' : undefined}
                  onClick={() => selectCategory(cat.id)}
                >
                  {cat.icon}
                  <span>{pageMeta[cat.id].title}</span>
                </button>
              ))}
            </div>
          </nav>

          <div className="st-rail-foot">{tt("auto.d32977d8")}</div>
        </aside>

        <main className="st-main">
          <header className="st-head">
            <div>
              <h2>{searching ? (tt("auto.3219475e")) : activeMeta.title}</h2>
              <p>{searching ? `“${searchQuery.trim()}”` : activeMeta.desc}</p>
            </div>
            <button
              type="button"
              className="st-close"
              onClick={closeSettings}
              data-testid="settings-close-btn"
              aria-label={t('common.done', 'Tamam')}
              title={`${t('common.done', 'Tamam')} (Esc)`}
            >
              <X size={18} />
            </button>
          </header>

          <div ref={contentRef} className="st-scroll settings-content-scroll" data-cat={activeCategory} data-searching={searching ? 'true' : 'false'} data-ai-mode={aiMode} data-ai-inapp={settings.ai?.enabled !== false}>
            <div className="st-page" ref={pageRef}>
              {searching && noHits && <div className="st-empty">{tt("auto.6c6d0e5a")}</div>}
          {/* 1. GENEL BÖLÜMÜ */}
          <section
            id="settings-sec-general"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              paddingBottom: '24px',
              borderBottom: '1px solid var(--border-subtle)',
              scrollMarginTop: '16px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '15px', fontWeight: 700, color: 'var(--text-main)' }}>
              <SlidersHorizontal size={17} style={{ color: 'var(--accent)' }} />
              <span>{t('settings.tabGeneral', 'Genel Ayarlar')}</span>
            </div>

            {/* Author Name / Mahlas (Phase 11) */}
            <div style={{ padding: '12px 14px', borderRadius: '8px', backgroundColor: 'var(--bg-canvas)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                <User size={14} style={{ color: 'var(--accent)' }} />
                <label style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-main)' }}>
                  {t('settings.authorName', 'Yazar Adı / Mahlas')}
                </label>
              </div>
              <input
                type="text"
                value={settings.authorName || ''}
                placeholder={tt("auto.66d3ad0e")}
                onChange={(e) => setAuthorName(e.target.value)}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-main)',
                  fontSize: '13px'
                }}
              />
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                {tt("auto.4324f60a")}
              </div>
            </div>

            {/* Language Selection */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                {t('settings.language')}
              </label>
              <div
                role="radiogroup"
                aria-label={t('settings.language')}
                style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '8px' }}
              >
                {LANGUAGES.map((l) => {
                  const on = language === l.code
                  return (
                    <button
                      key={l.code}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      dir={'rtl' in l && l.rtl ? 'rtl' : 'ltr'}
                      onClick={() => setLanguage(l.code)}
                      title={l.english}
                      style={{
                        padding: '9px 12px',
                        borderRadius: '8px',
                        textAlign: 'start',
                        border: `1.5px solid ${on ? 'var(--accent)' : 'var(--border-subtle)'}`,
                        backgroundColor: on ? 'var(--bg-surface-active)' : 'var(--bg-surface)',
                        color: on ? 'var(--accent)' : 'var(--text-main)',
                        fontWeight: on ? 600 : 400,
                        fontSize: '13px',
                        cursor: 'pointer'
                      }}
                    >
                      {l.native}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Auto-save interval */}
            </section>

          {/* 2. GÖRÜNÜM & TEMA BÖLÜMÜ */}
          <section
            id="settings-sec-theme"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              paddingBottom: '24px',
              borderBottom: '1px solid var(--border-subtle)',
              scrollMarginTop: '16px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '15px', fontWeight: 700, color: 'var(--text-main)' }}>
              <Palette size={17} style={{ color: 'var(--accent)' }} />
              <span>{t('settings.tabTheme', 'Görünüm & Tema')}</span>
            </div>

            <Personalize systemFonts={systemFonts} />

            <div>
              <label id="vrigo-theme-picker-label" style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '8px' }}>
                {t('settings.theme')}
              </label>
              <div
                role="radiogroup"
                aria-labelledby="vrigo-theme-picker-label"
                style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: '8px', width: '100%' }}
              >
                {[
                  ...THEMES.map((d) => ({
                    id: d.id as string,
                    label: language === 'tr' ? d.tr : d.en,
                    desc: language === 'tr' ? d.descTr : d.descEn,
                    swatch: [...d.swatch] as string[] | null
                  })),
                  { id: 'system', label: t('settings.themeSystem', 'Sistem'), desc: t('settings.themeSystemDesc', 'İşletim sistemini takip eder'), swatch: null as string[] | null }
                ].map((th) => {
                  const isSelected = liveTheme === th.id
                  return (
                    <button
                      key={th.id}
                      type="button"
                      role="radio"
                      data-testid={`theme-${th.id}`}
                      aria-checked={isSelected}
                      onClick={() => setTheme(th.id as ThemeMode)}
                      style={{
                        padding: '10px 12px',
                        borderRadius: '8px',
                        fontSize: '12px',
                        border: `1.5px solid ${isSelected ? 'var(--accent)' : 'var(--border-subtle)'}`,
                        outline: isSelected ? '1px solid var(--accent)' : 'none',
                        outlineOffset: '1px',
                        backgroundColor: isSelected ? 'var(--bg-surface-active)' : 'var(--bg-surface)',
                        color: isSelected ? 'var(--accent-text, var(--accent))' : 'var(--text-main)',
                        textAlign: 'left',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px',
                        minWidth: 0,
                        boxSizing: 'border-box',
                        width: '100%',
                        overflow: 'hidden',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                        {th.swatch ? (
                          <span
                            aria-hidden="true"
                            style={{ display: 'inline-flex', flexShrink: 0, borderRadius: '6px', overflow: 'hidden', border: '1px solid var(--border-strong)', width: 46, height: 20 }}
                          >
                            <span style={{ flex: 2, backgroundColor: th.swatch[0] }} />
                            <span style={{ flex: 1.4, backgroundColor: th.swatch[1] }} />
                            <span style={{ flex: 1, backgroundColor: th.swatch[2] }} />
                          </span>
                        ) : (
                          <span
                            aria-hidden="true"
                            style={{ width: 44, height: 14, flexShrink: 0, borderRadius: '4px', border: '1px dashed var(--border-strong, var(--border-subtle))', display: 'inline-flex', overflow: 'hidden' }}
                          >
                            <span style={{ flex: 1, backgroundColor: '#150f0e' }} />
                            <span style={{ flex: 1, backgroundColor: '#fefdfb' }} />
                          </span>
                        )}
                        <span style={{ fontWeight: 650, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={th.label}>{th.label}</span>
                      </span>
                      <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', lineHeight: 1.3, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{th.desc}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Animations Toggle */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
              <div>
                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>
                  {t('settings.animations', 'Arayüz Animasyonları')}
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  {t('settings.animationsDesc', 'Pencere geçişleri ve menü efektleri')}
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.animationsEnabled ?? true}
                onChange={(e) => setAnimationsEnabled(e.target.checked)}
                style={{ width: '18px', height: '18px', accentColor: 'var(--accent)' }}
              />
            </div>

            {/* Motion pack */}
            <div style={{ paddingTop: '14px', borderTop: '1px solid var(--border-subtle)' }}>
              <style>{`
                .mp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(176px, 1fr)); gap: 10px; margin-top: 10px; }
                .mp-tile { text-align: start; padding: 10px; border-radius: 10px; border: 1.5px solid var(--border-subtle); background: var(--bg-surface); color: var(--text-main); cursor: pointer; display: flex; flex-direction: column; gap: 8px; transition: border-color .2s ease, background-color .2s ease; }
                .mp-tile:hover { border-color: var(--border-strong); }
                .mp-tile[aria-checked="true"] { border-color: var(--accent); background: var(--bg-surface-active); }
                .mp-prev { height: 58px; border-radius: 7px; background: var(--bg-canvas); position: relative; overflow: hidden; }
                .mp-prev i { position: absolute; display: block; }
                .mp-page i { left: 14px; top: 10px; width: 46%; height: 38px; border-radius: 3px; background: var(--text-muted); transform-origin: left center; animation: mp-flip 2.6s ease-in-out infinite; }
                .mp-ink i { left: 50%; top: 50%; width: 120px; height: 120px; margin: -60px 0 0 -60px; border-radius: 50%; background: var(--text-muted); animation: mp-ink 2.6s ease-in-out infinite; }
                .mp-table i { width: 26%; height: 34px; top: 12px; border-radius: 4px; background: var(--text-muted); animation: mp-deal 2.6s cubic-bezier(.34,1.45,.64,1) infinite; }
                .mp-table i:nth-child(1) { left: 8%; } .mp-table i:nth-child(2) { left: 37%; animation-delay: .18s; } .mp-table i:nth-child(3) { left: 66%; animation-delay: .36s; }
                @keyframes mp-flip { 0%, 15% { transform: perspective(160px) rotateY(0); opacity: 1; } 55%, 100% { transform: perspective(160px) rotateY(-100deg); opacity: 0; } }
                .mp-type i { left: 14px; right: 18%; height: 5px; border-radius: 2px; background: var(--text-muted); animation: mp-type 2.6s steps(12, end) infinite; }
                .mp-type i:nth-child(1) { top: 14px; } .mp-type i:nth-child(2) { top: 26px; right: 30%; animation-delay: .35s; } .mp-type i:nth-child(3) { top: 38px; right: 44%; animation-delay: .7s; }
                .mp-curtain i { inset: 9px 14px; border-radius: 3px; background: var(--text-muted); animation: mp-curtain 2.6s cubic-bezier(.6,0,.2,1) infinite; }
                @keyframes mp-type { 0% { clip-path: inset(0 100% 0 0); } 45%, 100% { clip-path: inset(0 0 0 0); } }
                @keyframes mp-curtain { 0%, 8% { clip-path: inset(0 50% 0 50%); } 55%, 100% { clip-path: inset(0 0 0 0); } }
                @keyframes mp-ink { 0% { transform: scale(0); opacity: .9; } 70%, 100% { transform: scale(1); opacity: 0; } }
                @keyframes mp-deal { 0% { transform: translateY(-30px) rotate(-5deg); opacity: 0; } 35%, 100% { transform: none; opacity: 1; } }
                @media (prefers-reduced-motion: reduce) { .mp-prev i { animation: none; } }
              `}</style>
              <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>
                {t('settings.motionPack')}
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                {tt("auto.bfbff035")}
              </div>
              <div className="mp-grid" role="radiogroup" aria-label={tt("auto.da6dea36")}>
                {([
                  ['page', tt("auto.f3fdbd76"), tt("auto.d8392674")],
                  ['ink', tt("auto.1f46021b"), tt("auto.6a3ef0db")],
                  ['table', tt("auto.2fcfeaed"), tt("auto.a96c05f6")],
                  ['type', t('motionUi.type'), t('motionUi.typeDesc')],
                  ['curtain', t('motionUi.curtain'), t('motionUi.curtainDesc')]
                ] as const).map(([id, name, desc]) => (
                  <button key={id} type="button" role="radio" aria-checked={motionPack === id} className="mp-tile" onClick={() => setMotionPack(id)}>
                    <div className={`mp-prev mp-${id}`} aria-hidden="true">
                      <i />
                      {(id === 'table' || id === 'type') && <><i /><i /></>}
                    </div>
                    <div>
                      <div style={{ fontSize: '13px', fontWeight: 600 }}>{name}</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px', lineHeight: 1.4 }}>{desc}</div>
                    </div>
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '14px' }}>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{tt("auto.ec4e147b")}</span>
                <div role="group" style={{ display: 'inline-flex', padding: '3px', gap: '2px', border: '1px solid var(--border-subtle)', borderRadius: '9px' }}>
                  {([
                    ['soft', tt("auto.591589fa")],
                    ['normal', tt("auto.58b8f2d5")],
                    ['lively', tt("auto.cb45f78b")]
                  ] as const).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={motionIntensity === id}
                      onClick={() => setMotionIntensity(id)}
                      style={{
                        height: '26px',
                        padding: '0 12px',
                        borderRadius: '6px',
                        border: 'none',
                        fontSize: '12.5px',
                        cursor: 'pointer',
                        background: motionIntensity === id ? 'var(--bg-surface-active)' : 'transparent',
                        color: motionIntensity === id ? 'var(--text-main)' : 'var(--text-muted)'
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '12px' }}>
                <label htmlFor="motion-speed" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{t('settings.motionSpeed', 'Geçiş süresi')}</label>
                <span style={{ fontSize: '11px', color: 'var(--text-faint)' }}>{t('settings.motionFast', 'Hızlı')}</span>
                <input
                  id="motion-speed"
                  type="range"
                  min={0.5}
                  max={3}
                  step={0.1}
                  value={motionSpeed}
                  onChange={(e) => setMotionSpeed(parseFloat(e.target.value))}
                  style={{ width: '180px', accentColor: 'var(--accent)' }}
                />
                <span style={{ fontSize: '11px', color: 'var(--text-faint)' }}>{t('settings.motionSlow', 'Yavaş')}</span>
                <span style={{ fontSize: '12px', color: 'var(--text-main)', minWidth: '34px', fontVariantNumeric: 'tabular-nums' }}>×{motionSpeed.toFixed(1)}</span>
              </div>
            </div>
          </section>

          {/* 3. EDİTÖR & YAZIM BÖLÜMÜ */}
          <section
            id="settings-sec-editor"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              paddingBottom: '24px',
              borderBottom: '1px solid var(--border-subtle)',
              scrollMarginTop: '16px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '15px', fontWeight: 700, color: 'var(--text-main)' }}>
              <PenTool size={17} style={{ color: 'var(--accent)' }} />
              <span>{t('settings.tabEditor', 'Editör & Yazım')}</span>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                {t('settings.fontFamily')}
              </label>
              <select
                value={settings.editorPreferences?.fontFamily || 'Newsreader'}
                onChange={(e) => updateEditorPreferences({ fontFamily: e.target.value })}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-main)',
                  fontSize: '13px'
                }}
              >
                <optgroup label={tt("auto.ab931590")}>
                  {CURATED_LITERARY_FONTS.map((font) => (
                    <option key={`curated-${font}`} value={font}>
                      {font}
                    </option>
                  ))}
                </optgroup>
                {systemFonts.filter((f) => !CURATED_LITERARY_FONTS.includes(f)).length > 0 && (
                  <optgroup label={tt("auto.fc17ccb0")}>
                    {systemFonts
                      .filter((f) => !CURATED_LITERARY_FONTS.includes(f))
                      .map((font) => (
                        <option key={`sys-${font}`} value={font}>
                          {font}
                        </option>
                      ))}
                  </optgroup>
                )}
              </select>
            </div>

            {/* Font Size Slider */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                  {t('settings.fontSize')}
                </label>
                <span style={{ fontSize: '12px', color: 'var(--text-main)', fontWeight: 500 }}>
                  {settings.editorPreferences?.fontSize || 16}px
                </span>
              </div>
              <input
                type="range"
                min="12"
                max="32"
                value={settings.editorPreferences?.fontSize || 16}
                onChange={(e) => updateEditorPreferences({ fontSize: Number(e.target.value) })}
                style={{ width: '100%', accentColor: 'var(--accent)' }}
              />
            </div>

            {/* Line Height Slider */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                  {t('settings.lineHeight')}
                </label>
                <span style={{ fontSize: '12px', color: 'var(--text-main)', fontWeight: 500 }}>
                  {settings.editorPreferences?.lineHeight || 1.8}
                </span>
              </div>
              <input
                type="range"
                min="1.2"
                max="2.6"
                step="0.1"
                value={settings.editorPreferences?.lineHeight || 1.8}
                onChange={(e) => updateEditorPreferences({ lineHeight: Number(e.target.value) })}
                style={{ width: '100%', accentColor: 'var(--accent)' }}
              />
            </div>

            {/* Paragraph Spacing Slider. The unit is em; book paragraphs have no gap, so it is off then. */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <label htmlFor="st-novel" style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>
                {t('pageUi.novel')}
              </label>
              <input
                id="st-novel"
                data-testid="st-novel"
                type="checkbox"
                checked={novelParagraphs}
                onChange={(e) => setNovelParagraphs(e.target.checked)}
                style={{ width: '18px', height: '18px', accentColor: 'var(--accent)' }}
              />
            </div>
            <div style={{ opacity: novelParagraphs ? 0.45 : 1 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                  {t('settings.paragraphSpacing', 'Paragraf Boşluğu')}
                </label>
                <span style={{ fontSize: '12px', color: 'var(--text-main)', fontWeight: 500 }}>
                  {Math.min(3, settings.editorPreferences?.paragraphSpacing ?? 1.7).toFixed(1)}
                </span>
              </div>
              <input
                type="range"
                data-testid="st-spacing"
                min="0.2"
                max="3"
                step="0.1"
                disabled={novelParagraphs}
                value={Math.min(3, settings.editorPreferences?.paragraphSpacing ?? 1.7)}
                onChange={(e) => updateEditorPreferences({ paragraphSpacing: Number(e.target.value) })}
                style={{ width: '100%', accentColor: 'var(--accent)' }}
              />
            </div>

            {/* Smart Typography Options */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>
                    {t('settings.indentFirstLine', 'İlk Satır Girintisi (Paragraf Başı)')}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    {t('settings.indentFirstLineDesc', 'Her yeni paragrafın başlangıcına otomatik edebi girinti uygular')}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.editorPreferences?.indentFirstLine ?? false}
                  onChange={(e) => updateEditorPreferences({ indentFirstLine: e.target.checked })}
                  style={{ width: '18px', height: '18px', accentColor: 'var(--accent)' }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>
                    {t('settings.smartPunctuation', 'Akıllı Noktalama & Tırnaklar')}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    {t('settings.smartPunctuationDesc', 'Düz tırnakları ve tireleri otomatik edebi tipografiye dönüştürür')}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.editorPreferences?.smartPunctuation ?? false}
                  onChange={(e) => updateEditorPreferences({ smartPunctuation: e.target.checked })}
                  style={{ width: '18px', height: '18px', accentColor: 'var(--accent)' }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>
                    {t('settings.spellcheck', 'Yazım Denetimi')}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    {t('settings.spellcheckDesc', 'Yazarken hatalı kelimelerin altını çizer')}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.editorPreferences?.spellcheck ?? false}
                  onChange={(e) => updateEditorPreferences({ spellcheck: e.target.checked })}
                  style={{ width: '18px', height: '18px', accentColor: 'var(--accent)' }}
                />
              </div>
            </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
              <div>
                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>
                  {t('settings.autoSave', 'Otomatik Kaydetme Sıklığı')}
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  {t('settings.autoSaveDesc', 'Yazarken yapılan değişikliklerin otomatik diske yazılma aralığı')}
                </div>
              </div>
              <select
                value={settings.editorPreferences?.autoSaveInterval || 750}
                onChange={(e) => updateEditorPreferences({ autoSaveInterval: Number(e.target.value) })}
                style={{
                  padding: '6px 10px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-main)',
                  fontSize: '12px'
                }}
              >
                <option value={750}>{t('settingsUi.autosaveInstant')}</option>
                <option value={2000}>2 {t('common.seconds', 'saniye')}</option>
                <option value={5000}>5 {t('common.seconds', 'saniye')}</option>
                <option value={10000}>10 {t('common.seconds', 'saniye')}</option>
              </select>
            </div>

            {/* Auto Focus */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
              <div>
                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>
                  {t('settings.autoFocus', 'Açılışta Editöre Otomatik Odaklan')}
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  {t('settings.autoFocusDesc', 'Kısım seçildiğinde klavye odağını doğrudan yazı alanına taşır')}
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.editorPreferences?.autoFocus ?? true}
                onChange={(e) => updateEditorPreferences({ autoFocus: e.target.checked })}
                style={{ width: '18px', height: '18px', accentColor: 'var(--accent)' }}
              />
            </div>
          </section>

          {/* 4. DEPOLAMA & YEDEKLEME BÖLÜMÜ */}
          <section
            id="settings-sec-storage"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              paddingBottom: '24px',
              borderBottom: '1px solid var(--border-subtle)',
              scrollMarginTop: '16px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '15px', fontWeight: 700, color: 'var(--text-main)' }}>
              <HardDrive size={17} style={{ color: 'var(--accent)' }} />
              <span>{t('settings.tabStorage', 'Depolama & Yedekleme')}</span>
            </div>

            {/* Books Directory Section */}
            <div
              style={{
                padding: '14px 16px',
                borderRadius: '8px',
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <FolderOpen size={16} color="var(--accent)" />
                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>
                  {t('settings.booksDirectory', 'VRIGO Kitaplar Klasörü')}
                </div>
              </div>

              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', lineHeight: '1.5' }}>
                {tt("auto.6e938ce0")}
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '8px 12px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: '12px',
                  color: 'var(--text-main)',
                  wordBreak: 'break-all',
                  fontFamily: 'monospace'
                }}
              >
                <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {currentBooksDir || settings.booksDirectory || '...'}
                </span>
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
                <button
                  type="button"
                  onClick={handleOpenBooksDirectory}
                  style={{
                    padding: '7px 12px',
                    borderRadius: '6px',
                    border: '1px solid var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-main)',
                    fontSize: '12px',
                    fontWeight: 500,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <FolderOpen size={14} />
                  <span>{tt("auto.fc109128")}</span>
                </button>

                <button
                  type="button"
                  onClick={handleChangeBooksDirectory}
                  style={{
                    padding: '7px 12px',
                    borderRadius: '6px',
                    border: '1px solid var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-main)',
                    fontSize: '12px',
                    fontWeight: 500,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <span>{tt("auto.e0f34186")}</span>
                </button>

                <button
                  type="button"
                  onClick={handleResetBooksDirectory}
                  style={{
                    padding: '7px 12px',
                    borderRadius: '6px',
                    border: '1px solid var(--border-subtle)',
                    backgroundColor: 'transparent',
                    color: 'var(--text-muted)',
                    fontSize: '12px',
                    cursor: 'pointer'
                  }}
                >
                  <span>{tt("auto.e1f88699")}</span>
                </button>
              </div>
            </div>

            {/* Backup Retention Section */}
            <div
              style={{
                padding: '14px 16px',
                borderRadius: '8px',
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px'
              }}
            >
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>
                {t('settings.backupRetention', 'Otomatik Yedek Saklama Sınırı')}
              </label>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', lineHeight: '1.5' }}>
                {tt("auto.5ad81961")}
              </div>
              <select
                value={settings.backupPreferences?.maxBackups ?? 10}
                onChange={(e) => updateBackupPreferences({ maxBackups: Number(e.target.value) })}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-main)',
                  fontSize: '13px'
                }}
              >
                <option value={5}>{tt("auto.05ea7466")}</option>
                <option value={10}>{tt("auto.1a997e72")}</option>
                <option value={20}>{tt("auto.745647a2")}</option>
              </select>
            </div>
          </section>

          <section id="settings-sec-guide" style={{ display: 'flex', flexDirection: 'column' }}>
            <div>
              <span>{pageMeta.guide.title}</span>
            </div>
            <Guide onOpenAppearance={() => selectCategory('theme')} onOpenAi={() => selectCategory('ai')} />
          </section>

          <section id="settings-sec-aimode" style={{ display: 'flex', flexDirection: 'column' }}>
            <div>
              <span>{pageMeta.ai.title}</span>
            </div>
            <AiModeChooser mode={aiMode} onChoose={chooseAiMode} error={aiModeError} showKeepInApp />
          </section>

          {/* 5. YAPAY ZEKÂ BÖLÜMÜ */}
          <section
            id="settings-sec-ai"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              paddingBottom: '24px',
              borderBottom: '1px solid var(--border-subtle)',
              scrollMarginTop: '16px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '15px', fontWeight: 700, color: 'var(--text-main)' }}>
              <Sparkles size={17} style={{ color: 'var(--accent)' }} />
              <span>{t('settings.tabAI', 'Yapay Zekâ')}</span>
            </div>

            {/* Provider Selection */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                {t('settings.aiProvider', 'Yapay Zeka Sağlayıcısı')}
              </label>
              <select
                value={settings.ai?.provider || 'ollama'}
                onChange={(e) => {
                  const prov = e.target.value as AIProviderType
                  const defaultModelMap: Record<string, string> = {
                    openai: 'gpt-4o-mini',
                    gemini: 'gemini-1.5-flash',
                    anthropic: 'claude-3-5-haiku-20241022',
                    openrouter: 'anthropic/claude-3.5-haiku',
                    ollama: 'qwen3.5:9b',
                    custom: settings.ai?.model || 'glm-5.3'
                  }
                  const defaultModel = defaultModelMap[prov]
                  updateAi({ provider: prov, model: settings.ai?.provider === prov ? settings.ai?.model : defaultModel })
                }}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-main)',
                  fontSize: '13px'
                }}
              >
                <option value="ollama">{tt('aiUi.ollamaOption')}</option>
                <option value="gemini">Google Gemini</option>
                <option value="openai">OpenAI (ChatGPT)</option>
                <option value="anthropic">Anthropic Claude</option>
                <option value="openrouter">OpenRouter</option>
                <option value="custom">{tt('aiUi.customOption')}</option>
              </select>
            </div>

            {/* Privacy Badge */}
            <div
              style={{
                padding: '8px 12px',
                borderRadius: '6px',
                backgroundColor: settings.ai?.provider === 'ollama' ? 'rgba(16, 185, 129, 0.08)' : 'rgba(59, 130, 246, 0.08)',
                border: `1px solid ${settings.ai?.provider === 'ollama' ? 'rgba(16, 185, 129, 0.25)' : 'rgba(59, 130, 246, 0.25)'}`,
                fontSize: '11.5px',
                color: 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <span>{settings.ai?.provider === 'ollama' ? '🔒' : '☁️'}</span>
              <span>{settings.ai?.provider === 'ollama' ? t('settings.aiPrivacyLocal', 'Tamamen yerel: Metinleriniz bilgisayarınızdan dışarı çıkmaz.') : t('settings.aiPrivacyCloud', 'Bulut tabanlı: İstekler şifreli SSL üzerinden API sunucusuna iletilir.')}</span>
            </div>

            {/* Model Selection */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                  {t('settings.aiModel', 'Model')}
                </label>
                {(settings.ai?.provider === 'ollama' || settings.ai?.provider === 'custom') && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px', color: ollamaConnected ? '#10b981' : '#ef4444' }}>
                      <span style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: ollamaConnected ? '#10b981' : '#ef4444' }} />
                      {ollamaConnected ? t('settings.aiConnected', 'Bağlı') : t('settings.aiNotConnected', 'Bağlantı Yok')}
                    </span>
                    <button
                      type="button"
                      onClick={fetchOllamaModels}
                      disabled={isLoadingModels}
                      title={t('settings.aiRefreshModels', 'Modelleri Yenile')}
                      style={{
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        color: 'var(--text-muted)',
                        display: 'flex',
                        alignItems: 'center',
                        padding: '2px'
                      }}
                    >
                      <RefreshCw size={13} className={isLoadingModels ? 'animate-spin' : ''} />
                    </button>
                  </div>
                )}
              </div>

              {settings.ai?.provider === 'ollama' && localModels.length > 0 ? (
                <select
                  value={settings.ai?.model}
                  onChange={(e) => updateAi({ model: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '6px',
                    border: '1px solid var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-main)',
                    fontSize: '13px'
                  }}
                >
                  {localModels.map((m) => (
                    <option key={m.name} value={m.name}>
                      {m.name} {m.supportsThinking ? '🧠 Thinking' : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={settings.ai?.model || ''}
                  onChange={(e) => updateAi({ model: e.target.value })}
                  placeholder={settings.ai?.provider === 'ollama' ? tt('aiUi.exModels', undefined, { models: 'qwen3.5:9b, gemma4:12b' }) : tt('aiUi.exModels', undefined, { models: 'gpt-4o-mini, gemini-1.5-flash' })}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '6px',
                    border: '1px solid var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-main)',
                    fontSize: '13px'
                  }}
                />
              )}
            </div>

            {/* API Key */}
            {settings.ai?.provider !== 'ollama' && (
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                  {t('settings.aiApiKey', 'API Anahtarı (API Key)')}
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showApiKey ? 'text' : 'password'}
                    value={settings.ai?.apiKey || ''}
                    onChange={(e) => updateAi({ apiKey: e.target.value })}
                    placeholder="sk-..."
                    style={{
                      width: '100%',
                      padding: '9px 40px 9px 12px',
                      borderRadius: '6px',
                      border: '1px solid var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-main)',
                      fontSize: '13px'
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey(!showApiKey)}
                    style={{
                      position: 'absolute',
                      right: '10px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-faint)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center'
                    }}
                  >
                    {showApiKey ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
            )}

            {/* Endpoint for Ollama / Custom */}
            {(settings.ai?.provider === 'ollama' || settings.ai?.provider === 'custom') && (
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                  {t('settings.aiEndpoint', 'Model Endpoint / Sunucu Adresi')}
                </label>
                <input
                  type="text"
                  value={settings.ai?.endpoint || ''}
                  onChange={(e) => updateAi({ endpoint: e.target.value })}
                  placeholder={settings.ai?.provider === 'ollama' ? 'http://localhost:11434' : 'https://api.example.com/v1'}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '6px',
                    border: '1px solid var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-main)',
                    fontSize: '13px'
                  }}
                />
              </div>
            )}

            {/* Thinking & Reasoning Mode */}
            <div
              style={{
                padding: '12px 14px',
                borderRadius: '8px',
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Brain size={16} color="var(--accent)" />
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>
                      {t('settings.aiThinking', 'Düşünme Modu (Thinking / Reasoning)')}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      {t('settings.aiThinkingDesc', 'Modelin karmaşık olay örgülerini cevaplamadan önce mantık yürütmesini sağlar')}
                    </div>
                  </div>
                </div>
                <select
                  value={settings.ai?.thinkingLevel || 'medium'}
                  onChange={(e) => {
                    const lvl = e.target.value as AIThinkingLevel
                    updateAi({
                      thinkingLevel: lvl,
                      thinkingEnabled: lvl !== 'off'
                    })
                  }}
                  style={{
                    padding: '6px 10px',
                    borderRadius: '6px',
                    border: '1px solid var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-main)',
                    fontSize: '12px'
                  }}
                >
                  <option value="off">{t('settings.aiThinkingOff', 'Kapalı')}</option>
                  <option value="low">{t('settings.aiThinkingLow', 'Düşük (Hızlı)')}</option>
                  <option value="medium">{t('settings.aiThinkingMedium', 'Orta (Dengeli)')}</option>
                  <option value="high">{t('settings.aiThinkingHigh', 'Yüksek (Derin Kurgu)')}</option>
                  <option value="custom">{t('settings.aiThinkingCustom', 'Özel Token Bütçesi')}</option>
                </select>
              </div>

              {settings.ai?.thinkingLevel === 'custom' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', paddingTop: '6px', borderTop: '1px solid var(--border-subtle)' }}>
                  <label style={{ fontSize: '12px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                    {t('settings.aiThinkingBudget', 'Düşünme Bütçesi')}:
                  </label>
                  <input
                    type="range"
                    min="512"
                    max="16384"
                    step="512"
                    value={settings.ai?.thinkingBudget || 4096}
                    onChange={(e) => updateAi({ thinkingBudget: Number(e.target.value) })}
                    style={{ flex: 1, accentColor: 'var(--accent)' }}
                  />
                  <span style={{ fontSize: '12px', color: 'var(--text-main)', minWidth: '45px', textAlign: 'right' }}>
                    {settings.ai?.thinkingBudget || 4096}
                  </span>
                </div>
              )}
            </div>

            {/* Project Permissions & Consistency Warnings */}
            <div
              style={{
                padding: '12px 14px',
                borderRadius: '8px',
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Shield size={16} color="var(--accent)" />
                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>
                  {t('settings.aiPermissionsHeader', 'İzinler ve Tutarlılık Uyarıları')}
                </div>
              </div>

              {/* Document Edit Permission */}
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px' }}>
                <div>
                  <div style={{ fontSize: '12.5px', fontWeight: 500, color: 'var(--text-main)' }}>
                    {t('settings.aiAllowDocEdit', 'Doğrudan Metin Düzenleme İzni')}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    {t('settings.aiAllowDocEditDesc', 'Yapay zekanın seçili metni editör üzerinde otomatik güncellemesine izin ver')}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.ai?.permissions?.allowDocumentEdit ?? true}
                  onChange={(e) =>
                    updateAi({
                      permissions: {
                        allowDocumentEdit: e.target.checked,
                        allowAppControl: settings.ai?.permissions?.allowAppControl ?? true
                      }
                    })
                  }
                  style={{ width: '16px', height: '16px', accentColor: 'var(--accent)', marginTop: '2px' }}
                />
              </div>

              {/* AI Warnings / Background Character Detection */}
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
                <div>
                  <div style={{ fontSize: '12.5px', fontWeight: 500, color: 'var(--text-main)' }}>
                    {t('settings.aiWarnings', 'Akıllı Uyarılar (Yeni Karakter Tespiti)')}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    {t('settings.aiWarningsDesc', 'Metinde geçen kayıt dışı yeni isimleri tespit edip uyarı olarak sunar')}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.ai?.aiWarningsEnabled ?? true}
                  onChange={(e) => updateAi({ aiWarningsEnabled: e.target.checked })}
                  style={{ width: '16px', height: '16px', accentColor: 'var(--accent)', marginTop: '2px' }}
                />
              </div>

              {/* Sound Effect */}
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
                <div>
                  <div style={{ fontSize: '12.5px', fontWeight: 500, color: 'var(--text-main)' }}>
                    {t('settings.warningSound', 'Uyarı Bildirim Sesi')}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    {t('settings.warningSoundDesc', 'Yeni bir karakter veya tutarsızlık tespit edildiğinde hafif bir ses çalar')}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.ai?.warningSound ?? true}
                  onChange={(e) => updateAi({ warningSound: e.target.checked })}
                  style={{ width: '16px', height: '16px', accentColor: 'var(--accent)', marginTop: '2px' }}
                />
              </div>
            </div>
          </section>

          <section
            id="settings-sec-connections"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              paddingBottom: '24px',
              borderBottom: '1px solid var(--border-subtle)',
              scrollMarginTop: '16px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '15px', fontWeight: 700, color: 'var(--text-main)' }}>
              <Sparkles size={17} style={{ color: 'var(--accent)' }} />
              <span>{t('aiMode.own')}</span>
            </div>
            <AiConnectionsSettingsTab key={aiMode} embedded />
          </section>

          {/* 6. KISAYOLLAR BÖLÜMÜ */}
          <section
            id="settings-sec-shortcuts"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              paddingBottom: '24px',
              borderBottom: '1px solid var(--border-subtle)',
              scrollMarginTop: '16px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '15px', fontWeight: 700, color: 'var(--text-main)' }}>
              <Keyboard size={17} style={{ color: 'var(--accent)' }} />
              <span>{t('settings.tabShortcuts', 'Klavye Kısayolları')}</span>
            </div>
            <ShortcutsSettingsTab />
          </section>

          {/* 7. HAKKINDA BÖLÜMÜ */}
          <section
            id="settings-sec-about"
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              gap: '16px',
              paddingTop: '8px',
              paddingBottom: '20px',
              scrollMarginTop: '16px'
            }}
          >
            <div style={{ width: '64px', height: '64px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <VrigoLogo size={52} />
            </div>

            <div>
              <h3 style={{ fontSize: '18px', fontWeight: 700, margin: '0 0 4px 0', color: 'var(--text-main)', letterSpacing: '0.02em' }}>
                Vrigo
              </h3>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 500 }}>
                {tt("auto.ced81fb6")}
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-faint)', marginTop: '4px' }}>
                v{__APP_VERSION__} • Tauri + Rust + React 19 + TypeScript
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-faint)', marginTop: '2px' }}>
                © 2026 Adnan Efe Yavuz • GPL-3.0-or-later
              </div>
            </div>

            <div
              style={{
                maxWidth: '460px',
                padding: '12px 16px',
                borderRadius: '8px',
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-subtle)',
                fontSize: '12px',
                lineHeight: '1.6',
                color: 'var(--text-muted)'
              }}
            >
              {tt("auto.297df62e")}
            </div>

            {/* Interactive Tutorial Button */}
            <button
              type="button"
              onClick={() => {
                closeSettings()
                openTutorial(0)
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '9px 18px',
                borderRadius: '6px',
                backgroundColor: 'var(--accent-dim, rgba(var(--accent-rgb), 0.15))',
                color: 'var(--accent)',
                border: '1px solid var(--accent)',
                fontSize: '12.5px',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'opacity 0.15s ease'
              }}
            >
              <HelpCircle size={15} />
              <span>{tt("auto.98896be2")}</span>
            </button>
          </section>
            </div>
          </div>
        </main>
      </div>
    </div>,
    document.body
  )
}
