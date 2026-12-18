import { create } from 'zustand'

export type MotionPack = 'page' | 'ink' | 'table'
export type MotionIntensity = 'soft' | 'normal' | 'lively'

const readChoice = <T extends string>(key: string, allowed: readonly T[], fallback: T): T => {
  try {
    const v = localStorage.getItem(key)
    return allowed.includes(v as T) ? (v as T) : fallback
  } catch {
    return fallback
  }
}

export type EditorPresentationMode = 'standard' | 'writing' | 'full'


export interface NewlyCreatedProjectOpeningInfo {
  id: string
  title: string
  author?: string
  cover?: any
}

interface UiState {
  isFocusMode: boolean
  isSidebarCollapsed: boolean
  isContextPanelOpen: boolean
  isSynopsisOpen: boolean
  cursorPositions: Record<string, number>
  editorMode: EditorPresentationMode
  isSearchOpen: boolean
  searchHighlightQuery: string
  isAiModalOpen: boolean
  isAiPanelOpen: boolean
  isAiPanelWide: boolean
  isContinuityModalOpen: boolean
  isImportModalOpen: boolean

  // Typewriter & Paper Texture & Book Spread Preview & Focus Modes
  isParagraphFocusMode: boolean
  isSheetMode: boolean
  isTypewriterSound: boolean
  isFacingPagesOpen: boolean
  /** Formatting toolbar: pinned to the top bar, or floating over the page. */
  toolbarMode: 'docked' | 'floating'
  motionPack: MotionPack
  motionIntensity: MotionIntensity
  /** Duration multiplier for screen transitions: 0.5 (twice as fast) to 3 (three times slower). */
  motionSpeed: number
  setMotionSpeed: (speed: number) => void
  setMotionPack: (pack: MotionPack) => void
  setMotionIntensity: (level: MotionIntensity) => void
  setToolbarMode: (mode: 'docked' | 'floating') => void
  toggleParagraphFocusMode: () => void
  setParagraphFocusMode: (value: boolean) => void
  toggleSheetMode: () => void
  setSheetMode: (value: boolean) => void
  toggleTypewriterSound: () => void
  setTypewriterSound: (value: boolean) => void
  toggleFacingPages: () => void
  setFacingPagesOpen: (value: boolean) => void

  // New Book Opening & Onboarding
  newlyCreatedProjectForOpening: NewlyCreatedProjectOpeningInfo | null
  setNewlyCreatedProjectForOpening: (info: NewlyCreatedProjectOpeningInfo | null) => void
  isOnboardingModalOpen: boolean
  onboardingProjectId: string | null
  openOnboardingModal: (projectId: string) => void
  closeOnboardingModal: () => void

  // Actions
  toggleFocusMode: () => void
  setFocusMode: (value: boolean) => void
  toggleSidebar: () => void
  setSidebarCollapsed: (value: boolean) => void
  isCommandPaletteOpen: boolean
  openCommandPalette: () => void
  closeCommandPalette: () => void
  toggleCommandPalette: () => void
  chapterWordGoal: number
  setChapterWordGoal: (value: number) => void
  toggleContextPanel: () => void
  setContextPanelOpen: (value: boolean) => void
  toggleSynopsis: () => void
  setSynopsisOpen: (value: boolean) => void
  openSearch: () => void
  closeSearch: () => void
  toggleSearch: () => void
  setSearchHighlightQuery: (query: string) => void
  clearSearchHighlightQuery: () => void
  openAiModal: () => void
  closeAiModal: () => void
  toggleAiPanel: () => void
  setAiPanelOpen: (value: boolean) => void
  toggleAiPanelWide: () => void
  setAiPanelWide: (value: boolean) => void
  openContinuityModal: () => void
  closeContinuityModal: () => void
  openImportModal: () => void
  closeImportModal: () => void
  saveCursorPosition: (sceneId: string, pos: number) => void
  getCursorPosition: (sceneId: string) => number
  setEditorMode: (mode: EditorPresentationMode) => void
}

const getInitialAiPanelWide = (): boolean => {
  try {
    return localStorage.getItem('vrigo_ai_chat_wide') === 'true'
  } catch {
    return false
  }
}

const getInitialParagraphFocusMode = (): boolean => {
  try {
    return localStorage.getItem('vrigo_paragraph_focus') === 'true'
  } catch {
    return false
  }
}

const getInitialSheetMode = (): boolean => {
  try {
    return localStorage.getItem('vrigo_sheet_mode') === 'true'
  } catch {
    return false
  }
}

const getInitialTypewriterSound = (): boolean => {
  try {
    return localStorage.getItem('vrigo_typewriter_sound') === 'true'
  } catch {
    return false
  }
}

const getInitialChapterWordGoal = (): number => {
  try {
    const n = parseInt(localStorage.getItem('vrigo_chapter_goal') || '', 10)
    return Number.isFinite(n) && n >= 100 ? n : 3000
  } catch {
    return 3000
  }
}

const getInitialSidebarCollapsed = (): boolean => {
  try {
    return localStorage.getItem('vrigo_sidebar_collapsed') === 'true'
  } catch {
    return false
  }
}

export const useUiStore = create<UiState>((set, get) => ({
  isFocusMode: false,
  isSidebarCollapsed: getInitialSidebarCollapsed(),
  isContextPanelOpen: false,
  isSynopsisOpen: false,
  cursorPositions: {},
  editorMode: 'standard',
  isSearchOpen: false,
  searchHighlightQuery: '',
  isAiModalOpen: false,
  isAiPanelOpen: false,
  isAiPanelWide: getInitialAiPanelWide(),
  isContinuityModalOpen: false,
  isImportModalOpen: false,

  isParagraphFocusMode: (typeof window !== 'undefined' && typeof (window as any).__VRIGO_INITIAL_PARAGRAPH_FOCUS__ === 'boolean') ? (window as any).__VRIGO_INITIAL_PARAGRAPH_FOCUS__ : getInitialParagraphFocusMode(),
  isSheetMode: (typeof window !== 'undefined' && typeof (window as any).__VRIGO_INITIAL_SHEET_MODE__ === 'boolean') ? (window as any).__VRIGO_INITIAL_SHEET_MODE__ : getInitialSheetMode(),
  isTypewriterSound: getInitialTypewriterSound(),
  isFacingPagesOpen: false,
  toolbarMode: (() => {
    try {
      return localStorage.getItem('vrigo_toolbar_mode') === 'floating' ? ('floating' as const) : ('docked' as const)
    } catch {
      return 'docked' as const
    }
  })(),
  motionPack: readChoice<MotionPack>('vrigo_motion_pack', ['page', 'ink', 'table'], 'page'),
  motionIntensity: readChoice<MotionIntensity>('vrigo_motion_intensity', ['soft', 'normal', 'lively'], 'normal'),
  motionSpeed: (() => {
    try {
      const v = parseFloat(localStorage.getItem('vrigo_motion_speed') ?? '')
      return Number.isFinite(v) ? Math.min(3, Math.max(0.5, v)) : 1
    } catch {
      return 1
    }
  })(),
  setMotionSpeed: (speed) => {
    const v = Math.min(3, Math.max(0.5, speed))
    try {
      localStorage.setItem('vrigo_motion_speed', String(v))
    } catch {
      /* ignore */
    }
    set({ motionSpeed: v })
  },
  setMotionPack: (pack) => {
    try {
      localStorage.setItem('vrigo_motion_pack', pack)
    } catch {
      /* ignore */
    }
    set({ motionPack: pack })
  },
  setMotionIntensity: (level) => {
    try {
      localStorage.setItem('vrigo_motion_intensity', level)
    } catch {
      /* ignore */
    }
    set({ motionIntensity: level })
  },
  setToolbarMode: (mode) => {
    try {
      localStorage.setItem('vrigo_toolbar_mode', mode)
    } catch {
      /* the choice just resets next launch */
    }
    set({ toolbarMode: mode })
  },
  isCommandPaletteOpen: false,
  openCommandPalette: () => set({ isCommandPaletteOpen: true }),
  closeCommandPalette: () => set({ isCommandPaletteOpen: false }),
  toggleCommandPalette: () => set((state) => ({ isCommandPaletteOpen: !state.isCommandPaletteOpen })),
  chapterWordGoal: getInitialChapterWordGoal(),
  setChapterWordGoal: (value: number) => {
    const safe = Math.max(100, Math.min(100000, Math.round(Number(value) || 3000)))
    try {
      localStorage.setItem('vrigo_chapter_goal', String(safe))
    } catch {}
    set({ chapterWordGoal: safe })
  },

  toggleParagraphFocusMode: () => {
    const next = !get().isParagraphFocusMode
    try {
      localStorage.setItem('vrigo_paragraph_focus', String(next))
    } catch {}
    if (next) { try { localStorage.setItem('vrigo_sheet_mode', 'false') } catch {} }
    set(next ? { isParagraphFocusMode: true, isSheetMode: false } : { isParagraphFocusMode: false })
  },
  setParagraphFocusMode: (value: boolean) => {
    try {
      localStorage.setItem('vrigo_paragraph_focus', String(value))
    } catch {}
    if (value) { try { localStorage.setItem('vrigo_sheet_mode', 'false') } catch {} }
    set(value ? { isParagraphFocusMode: true, isSheetMode: false } : { isParagraphFocusMode: false })
  },

  toggleSheetMode: () => {
    const next = !get().isSheetMode
    try {
      localStorage.setItem('vrigo_sheet_mode', String(next))
    } catch {}
    if (next) {
      try {
        localStorage.setItem('vrigo_paragraph_focus', 'false')
      } catch {}
    }
    set(next ? { isSheetMode: true, isParagraphFocusMode: false, isFacingPagesOpen: false } : { isSheetMode: false })
  },
  setSheetMode: (value: boolean) => {
    try {
      localStorage.setItem('vrigo_sheet_mode', String(value))
    } catch {}
    if (value) {
      try {
        localStorage.setItem('vrigo_paragraph_focus', 'false')
      } catch {}
    }
    set(value ? { isSheetMode: true, isParagraphFocusMode: false, isFacingPagesOpen: false } : { isSheetMode: false })
  },

  toggleTypewriterSound: () => {
    const next = !get().isTypewriterSound
    try {
      localStorage.setItem('vrigo_typewriter_sound', String(next))
    } catch {}
    set({ isTypewriterSound: next })
  },
  setTypewriterSound: (value: boolean) => {
    try {
      localStorage.setItem('vrigo_typewriter_sound', String(value))
    } catch {}
    set({ isTypewriterSound: value })
  },

  toggleFacingPages: () => set((state) => (state.isFacingPagesOpen ? { isFacingPagesOpen: false } : { isFacingPagesOpen: true, isSheetMode: false })),
  setFacingPagesOpen: (value: boolean) => set({ isFacingPagesOpen: value }),

  newlyCreatedProjectForOpening: null,
  setNewlyCreatedProjectForOpening: (info) => set({ newlyCreatedProjectForOpening: info }),
  isOnboardingModalOpen: false,
  onboardingProjectId: null,
  openOnboardingModal: (projectId) => set({ isOnboardingModalOpen: true, onboardingProjectId: projectId }),
  closeOnboardingModal: () => set({ isOnboardingModalOpen: false, onboardingProjectId: null }),

  toggleFocusMode: () => {
    const next = !get().isFocusMode
    set({
      isFocusMode: next,
      editorMode: next ? 'full' : get().isSidebarCollapsed ? 'writing' : 'standard'
    })
  },

  setFocusMode: (value: boolean) => {
    set({
      isFocusMode: value,
      editorMode: value ? 'full' : get().isSidebarCollapsed ? 'writing' : 'standard'
    })
  },

  toggleSidebar: () => {
    const next = !get().isSidebarCollapsed
    try {
      localStorage.setItem('vrigo_sidebar_collapsed', String(next))
    } catch {}
    set({
      isSidebarCollapsed: next,
      editorMode: get().isFocusMode ? 'full' : next ? 'writing' : 'standard'
    })
  },

  setSidebarCollapsed: (value: boolean) => {
    try {
      localStorage.setItem('vrigo_sidebar_collapsed', String(value))
    } catch {}
    set({
      isSidebarCollapsed: value,
      editorMode: get().isFocusMode ? 'full' : value ? 'writing' : 'standard'
    })
  },

  toggleContextPanel: () => set((state) => ({ isContextPanelOpen: !state.isContextPanelOpen })),
  setContextPanelOpen: (value: boolean) => set({ isContextPanelOpen: value }),

  toggleSynopsis: () => set((state) => ({ isSynopsisOpen: !state.isSynopsisOpen })),
  setSynopsisOpen: (value: boolean) => set({ isSynopsisOpen: value }),

  openSearch: () => set({ isSearchOpen: true }),
  closeSearch: () => set({ isSearchOpen: false }),
  toggleSearch: () => set((state) => ({ isSearchOpen: !state.isSearchOpen })),
  setSearchHighlightQuery: (query: string) => set({ searchHighlightQuery: query }),
  clearSearchHighlightQuery: () => set({ searchHighlightQuery: '' }),

  openAiModal: () => set({ isAiPanelOpen: true }),
  closeAiModal: () => set({ isAiModalOpen: false }),
  toggleAiPanel: () => set((state) => ({ isAiPanelOpen: !state.isAiPanelOpen })),
  setAiPanelOpen: (value: boolean) => set({ isAiPanelOpen: value }),
  toggleAiPanelWide: () => {
    const next = !get().isAiPanelWide
    try {
      localStorage.setItem('vrigo_ai_chat_wide', String(next))
    } catch {}
    set({ isAiPanelWide: next })
  },
  setAiPanelWide: (value: boolean) => {
    try {
      localStorage.setItem('vrigo_ai_chat_wide', String(value))
    } catch {}
    set({ isAiPanelWide: value })
  },
  openContinuityModal: () => set({ isContinuityModalOpen: true }),
  closeContinuityModal: () => set({ isContinuityModalOpen: false }),
  openImportModal: () => set({ isImportModalOpen: true }),
  closeImportModal: () => set({ isImportModalOpen: false }),

  saveCursorPosition: (sceneId: string, pos: number) => {
    set((state) => ({
      cursorPositions: {
        ...state.cursorPositions,
        [sceneId]: pos
      }
    }))
  },

  getCursorPosition: (sceneId: string) => {
    return get().cursorPositions[sceneId] ?? 0
  },

  setEditorMode: (mode: EditorPresentationMode) => {
    if (mode === 'full') {
      set({ editorMode: 'full', isFocusMode: true, isSidebarCollapsed: true, isContextPanelOpen: false })
    } else if (mode === 'writing') {
      set({ editorMode: 'writing', isFocusMode: false, isSidebarCollapsed: true, isContextPanelOpen: false })
    } else {
      set({ editorMode: 'standard', isFocusMode: false, isSidebarCollapsed: false })
    }
  }
}))
