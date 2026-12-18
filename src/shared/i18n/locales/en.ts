export const en = {
  app: {
    name: 'Vrigo',
    tagline: 'The Local-First Studio for Novelists & Writers',
    subtitle: 'Distraction-free personal writing environment'
  },
  common: {
    cancel: 'Cancel',
    save: 'Save',
    create: 'Create',
    delete: 'Delete',
    edit: 'Edit',
    rename: 'Rename',
    close: 'Close',
    back: 'Back',
    next: 'Next',
    previous: 'Previous',
    done: 'Done',
    loading: 'Loading...',
    search: 'Search',
    open: 'Open',
    words: 'words',
    scenes: 'scenes',
    chapters: 'chapters',
    confirm: 'Confirm',
    apply: 'Apply',
    discard: 'Discard',
    accept: 'Accept',
    reject: 'Reject',
    preview: 'Preview',
    error: 'Error',
    success: 'Success',
    yes: 'Yes',
    no: 'No',
    none: 'None',
    untitled: 'Untitled',
    all: 'All',
    clear: 'Clear'
  },
  nav: {
    library: 'Bookshelf / Library',
    manuscript: 'Manuscript',
    planning: 'Planning & Narrative',
    storyboard: 'Storyboard',
    timeline: 'Timeline',
    storyBible: 'Story Bible',
    characters: 'Characters',
    locations: 'Locations',
    ideas: 'Ideas',
    notes: 'Author Notes',
    world: 'World Lore',
    studio: 'Studio & Tools',
    history: 'History & Backup',
    export: 'Export Manuscript',
    aiAssistant: 'AI Writing Assistant',
    continuity: 'Story Continuity',
    settings: 'Settings',
    tutorial: 'Help & Guide'
  },
  library: {
    title: 'Your Library',
    subtitle: 'Local-first personal bookshelf',
    newBook: 'New Book',
    openBook: 'Open Existing Book',
    continueWriting: 'Continue Writing',
    resume: 'Resume',
    emptyTitle: 'No books on your shelf yet',
    emptySubtitle: 'Create your first book or open an existing directory from your drive.',
    lastEdited: 'Last edited',
    wordCount: 'Word count',
    renameBook: 'Rename Book',
    deleteBook: 'Delete Book',
    deleteWarning: 'Are you sure you want to delete this book? This will permanently remove the project files from your drive.',
    deleteConfirmText: 'Yes, delete book',
    openFolder: 'Reveal in Explorer'
  },
  editor: {
    chapter: 'Chapter',
    scene: 'Scene',
    wordCount: 'words',
    charCount: 'characters',
    synopsis: 'Synopsis',
    notes: 'Scene Notes',
    status: 'Status',
    statusDraft: 'Draft',
    statusInProgress: 'In Progress',
    statusRevision: 'Needs Revision',
    statusComplete: 'Complete',
    statusFinal: 'Final',
    povCharacter: 'POV Character',
    location: 'Primary Location',
    sceneBreak: 'Scene Break',
    emptyScenePrompt: 'Begin writing your story here...',
    selectScenePrompt: 'Select a scene from the manuscript sidebar to begin writing.'
  },
  storyboard: {
    title: 'Storyboard / Corkboard',
    subtitle: 'Plan and arrange scenes visually across chapters',
    addScene: 'Add Card',
    emptyChapter: 'No scenes in this chapter'
  },
  timeline: {
    title: 'Story Chronology & Timeline',
    subtitle: 'Track fictional events independently of manuscript reading order',
    addEvent: 'Add Event',
    emptyTitle: 'No timeline events recorded yet'
  },
  storyBible: {
    charactersTitle: 'Characters',
    locationsTitle: 'Locations',
    ideasTitle: 'Ideas & Sparks',
    notesTitle: 'Author Notes',
    worldTitle: 'World Building & Lore'
  },
  snapshots: {
    title: 'Version History & Project Backups',
    subtitle: 'Safeguard your manuscript with immutable local snapshots and standalone ZIP archives',
    tabSnapshots: 'Manuscript Snapshots',
    tabBackups: 'ZIP Project Backups',
    createSnapshot: 'Create Snapshot',
    createBackup: 'Create ZIP Backup',
    previewSnapshot: 'Preview',
    restoreSnapshot: 'Restore Snapshot',
    restoreWarning: 'An automatic safety snapshot will be created immediately before restore.'
  },
  export: {
    title: 'Compile & Export Manuscript',
    subtitle: 'Export directly from canonical manuscript hierarchy in standard formats',
    formatEpub: 'EPUB 3 (E-Book)',
    formatDocx: 'DOCX (Microsoft Word)',
    formatPdf: 'PDF / Printable Book',
    exportAction: 'Export Manuscript Now'
  },
  settings: {
    title: 'Settings',
    tabGeneral: 'General',
    tabWriting: 'Writing',
    tabAI: 'AI Assistant',
    tabBackup: 'Backup',
    language: 'Interface Language',
    theme: 'Theme',
    themeLight: 'Light (Paper)',
    themeDark: 'Dark (Ink)',
    themeSystem: 'System Default',
    fontFamily: 'Editor Font Family',
    fontSerif: 'Literary Serif (Georgia / Garamond)',
    fontSans: 'Modern Sans (Inter / System)',
    fontMono: 'Typewriter Monospace',
    fontSize: 'Font Size',
    lineHeight: 'Line Spacing',
    focusDimming: 'Focus Mode Dimming',
    aiEnabled: 'Enable AI Writing Assistant',
    aiProvider: 'AI Provider',
    aiModel: 'Model Name',
    aiApiKey: 'API Key',
    aiEndpoint: 'Custom Endpoint / Ollama Base URL',
    aiNotice: 'AI is completely optional. Vrigo operates 100% locally and offline by default.',
    backupRetention: 'Max Backups to Retain'
  },
  ai: {
    assistantTitle: 'AI Writing Assistant',
    continuityTitle: 'Narrative Continuity Check',
    scope: 'Working Scope',
    scopeSelection: 'Selected Text',
    scopeScene: 'Current Scene',
    scopeChapter: 'Current Chapter',
    scopeManuscript: 'Entire Manuscript (Explicit)',
    actionContinue: 'Continue Prose',
    actionRewrite: 'Rewrite & Enhance',
    actionImprove: 'Polish Style',
    actionShorten: 'Tighten & Shorten',
    actionExpand: 'Expand & Deepen',
    actionSummarize: 'Scene Synopsis',
    actionAnalyze: 'Critique & Pacing',
    runAction: 'Generate with AI',
    acceptReplace: 'Accept (Replace in Editor)',
    acceptAppend: 'Accept (Insert at End)',
    notConfigured: 'AI Assistant is not configured yet. Please select a provider and enter your API key or local Ollama URL in Settings.',
    openSettings: 'Open AI Settings',
    noContextSelected: 'No text or scene selected. Select prose in the editor to proceed.'
  },
  import: {
    title: 'Import Manuscript File',
    subtitle: 'Import existing .txt, .md, or .docx files into your canonical manuscript',
    selectFile: 'Select File to Import',
    targetChapter: 'Target Chapter',
    newChapter: 'Create as a New Chapter',
    currentChapter: 'Add into Selected Chapter',
    importBtn: 'Import Manuscript Content',
    successMsg: 'Successfully imported {sceneCount} scenes ({wordCount} words).'
  },
  tutorial: {
    title: 'Vrigo Interactive Guide',
    step: 'Step {current} of {total}',
    steps: [
      {
        title: '1. The Bookshelf / Library',
        desc: 'Vrigo organizes your writing projects like physical books on a calm wooden bookshelf. You can create, open, rename, and safeguard any number of independent book projects.'
      },
      {
        title: '2. Chapters & Structure',
        desc: 'Organize your book into canonical chapters using the Manuscript tree in the left sidebar. Reorder chapters easily via drag-and-drop or right-click context menus.'
      },
      {
        title: '3. Scenes & Prose',
        desc: 'Scenes are the fundamental building blocks of your novel. Click any scene to open the distraction-free rich-text editor.'
      },
      {
        title: '4. Zen Focus Mode',
        desc: 'Press F11 at any time to enter full Zen Focus Mode. All sidebars and chrome vanish, leaving just your words and the page.'
      },
      {
        title: '5. Story Bible',
        desc: 'Keep track of Characters, Locations, Ideas, Author Notes, and World Lore in dedicated project knowledge databases without polluting your prose.'
      },
      {
        title: '6. Narrative Timeline',
        desc: 'Track the chronological story-world calendar separately from the reader encounter order. Pinpoint relative dates, flashbacks, and character ages.'
      },
      {
        title: '7. Storyboard & Corkboard',
        desc: 'Switch to Storyboard to arrange scene index cards visually across chapter columns. Update planning synopses without altering the underlying prose.'
      },
      {
        title: '8. Immutable Snapshots',
        desc: 'Create milestone checkpoints before destructive edits. Vrigo also takes automatic pre-deletion safety snapshots so you never lose previous drafts.'
      },
      {
        title: '9. Standalone ZIP Backups',
        desc: 'Export portable full-project ZIP archives with a single click. Restore safely at any time with automatic pre-restore snapshots.'
      },
      {
        title: '10. Professional Export',
        desc: 'Compile your complete book into publication-ready EPUB 3, Microsoft Word (.docx), or printable PDF with standard literary typesetting.'
      }
    ]
  }
}
