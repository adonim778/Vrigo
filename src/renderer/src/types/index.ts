import type { ThemeSetting } from '../../../shared/themes'
import type { LanguageCode } from '../../../shared/i18n/languages'
export type SceneStatus = 'draft' | 'in_progress' | 'complete' | 'needs_revision' | 'final'
import { CustomNameList } from '../../../shared/wheels/customLists'
export type { CustomNameList }

export interface BookCover {
  color: string
  style:
    | 'classic-gold'
    | 'embossed-leather'
    | 'gilded-ornament'
    | 'minimal-leather'
    | 'fine-leather'
    | 'vintage'
    | 'antique'
    | 'modern'
    | 'editorial'
    | 'ornamental'
    | 'gilded'
    | 'debossed'
    | 'clothbound'
    | 'library-edition'
    | 'heritage'
    | 'art-deco'
    | 'art-nouveau'
    | 'dark-academia'
    | 'manuscript'
    | 'collectors-edition'
    | 'journal'
  textColor?: string
  customCoverImage?: string | null
  hideCoverText?: boolean
  isLocked?: boolean
  passwordHash?: string | null
  coverSymbolId?: string | null
  symbolColor?: string
  customSvgSymbol?: string
}

export type ProjectType = 'novel' | 'screenplay'
export type ScreenplayTemplate = 'feature' | 'tv' | 'short' | 'blank'
export type ScreenplayElementType =
  | 'scene_heading'
  | 'action'
  | 'character'
  | 'parenthetical'
  | 'dialogue'
  | 'transition'

export interface ProjectMetadata {
  id: string
  title: string
  author: string
  description: string
  createdAt: string
  updatedAt: string
  schemaVersion: number
  appVersion: string
  cover?: BookCover
  isArchived?: boolean
  archivedAt?: string | null
  customCoverImage?: string | null
  projectType?: ProjectType
  screenplayTemplate?: ScreenplayTemplate
}

export interface Chapter {
  id: string
  projectId: string
  title: string
  order: number
  createdAt: string
  updatedAt: string
}

export interface Scene {
  id: string
  chapterId: string
  title: string
  body: string
  content?: any // Tiptap JSONContent structured document AST
  synopsis: string
  status: SceneStatus
  order: number
  characterIds?: string[]
  locationIds?: string[]
  povCharacterId?: string | null
  primaryLocationId?: string | null
  color?: string | null
  notes?: string | null
  goal?: string | null
  conflict?: string | null
  outcome?: string | null
  createdAt: string
  updatedAt: string
}

export interface CharacterCustomField {
  id: string
  name: string
  value: string
  type?: string
}

export interface Character {
  id: string
  projectId: string
  name: string
  role?: string
  aliases: string[]
  description: string
  age?: string
  occupation?: string
  appearance?: string
  personality?: string
  background?: string
  goals?: string
  fears?: string
  characterArc?: string
  notes?: string
  tags: string[]
  imageAssetId?: string
  // Extended character fields
  height?: string
  weight?: string
  hairColor?: string
  eyeColor?: string
  skinColor?: string
  hairType?: string
  bodyType?: string
  facialFeatures?: string
  distinguishingFeatures?: string
  firstName?: string
  surname?: string
  birthYear?: string
  characteristicTraits?: string
  strengths?: string
  weaknesses?: string
  habits?: string
  desires?: string
  values?: string
  speechStyle?: string
  education?: string
  hometown?: string
  currentResidence?: string
  interests?: string
  skills?: string
  customFields?: CharacterCustomField[]
  personalityTraits?: string[]
  lore?: string
  // Legacy relationship support during migration
  relationships?: any
  createdAt: string
  updatedAt: string
}

export interface CharacterRelationship {
  id: string
  projectId: string
  sourceCharacterId: string
  targetCharacterId: string
  type: string
  description?: string
  createdAt: string
  updatedAt: string
}

export interface Location {
  id: string
  projectId: string
  name: string
  type?: string
  description: string
  atmosphere?: string
  importantObjects?: string
  residents?: string
  notes?: string
  tags: string[]
  imageAssetId?: string
  createdAt: string
  updatedAt: string
}

export type IdeaStatus = 'inbox' | 'considering' | 'accepted' | 'rejected' | 'implemented'

export interface Idea {
  id: string
  projectId: string
  title: string
  content: string
  status: IdeaStatus
  tags: string[]
  relatedSceneIds: string[]
  relatedCharacterIds: string[]
  createdAt: string
  updatedAt: string
}

export type NoteEntityType = 'project' | 'chapter' | 'scene' | 'character' | 'location' | 'world'

export interface NoteAttachment {
  entityType: NoteEntityType
  entityId?: string
  entityTitle?: string
}

export type NoteKind = 'note' | 'todo' | 'clue'

export interface NoteTodoItem {
  id: string
  text: string
  done: boolean
}

/** Extra data for a clue card (what used to live in the separate Chekhov list). */
export interface NoteClue {
  type: 'object' | 'secret' | 'weapon' | 'prophecy' | 'promise'
  status: 'planted' | 'foreshadowed' | 'fired'
  plantedSceneId?: string | null
  resolvedSceneId?: string | null
}

export interface Note {
  id: string
  projectId: string
  title: string
  content: string
  /** A card is a plain note unless it says otherwise. */
  kind?: NoteKind
  todos?: NoteTodoItem[]
  clue?: NoteClue
  /** A to-do card can be folded down to its title. */
  collapsed?: boolean
  attachedTo?: NoteAttachment
  tags: string[]
  createdAt: string
  updatedAt: string
}

export interface WorldEntity {
  id: string
  projectId: string
  name: string
  category: string
  description: string
  content: string
  tags: string[]
  relatedEntityIds: string[]
  createdAt: string
  updatedAt: string
}

export type TimelineDatePrecision =
  | 'exact'
  | 'day'
  | 'month'
  | 'year'
  | 'approximate'
  | 'relative'
  | 'unknown'

export type TimelineRelativeRelation = 'before' | 'after' | 'during'

export interface TimelineEvent {
  id: string
  projectId: string
  title: string
  description: string
  dateText: string // Human or fictional date representation: e.g. "September 12, 1987", "Three days later"
  endDateText?: string // Optional end date for date ranges
  precision: TimelineDatePrecision
  year?: number | null // Optional year or sort index for chronological grouping
  order: number // Sequence order for deterministic sorting
  relativeToEventId?: string | null // Referenced event for relative chronology
  relativeRelation?: TimelineRelativeRelation | null // 'before' | 'after' | 'during'
  characterIds: string[]
  locationIds: string[]
  sceneIds: string[]
  tags: string[]
  createdAt: string
  updatedAt: string
}

export interface ProjectData {
  metadata: ProjectMetadata
  path: string
  chapters: Chapter[]
  scenes: Record<string, Scene[]> // chapterId -> Scene[]
  characters: Character[]
  characterRelationships: CharacterRelationship[]
  locations: Location[]
  ideas: Idea[]
  notes: Note[]
  worldEntities: WorldEntity[]
  timelineEvents: TimelineEvent[]
  snapshots?: SnapshotIndexItem[]
  customNameLists?: CustomNameList[]
}

export type SnapshotTrigger = 'manual' | 'auto_deletion' | 'auto_restore_safety' | 'auto_session' | 'auto_structure'

export interface SnapshotIndexItem {
  id: string
  projectId: string
  label: string
  trigger: SnapshotTrigger
  createdAt: string
  wordCount: number
  chapterCount: number
  sceneCount: number
}

export interface Snapshot {
  id: string
  projectId: string
  label: string
  trigger: SnapshotTrigger
  createdAt: string
  wordCount: number
  chapterCount: number
  sceneCount: number
  metadata: ProjectMetadata
  chapters: Chapter[]
  scenes: Record<string, Scene[]>
  characters?: Character[]
  characterRelationships?: CharacterRelationship[]
  locations?: Location[]
  ideas?: Idea[]
  notes?: Note[]
  worldEntities?: WorldEntity[]
  timelineEvents?: TimelineEvent[]
}

export interface RecentProject {
  id: string
  title: string
  author: string
  path: string
  lastOpenedAt: string
  lastChapterTitle?: string
  lastSceneTitle?: string
  lastChapterId?: string
  lastSceneId?: string
  lastSceneWords?: number
  totalWordCount?: number
  cover?: BookCover
  isArchived?: boolean
  archivedAt?: string | null
  customCoverImage?: string | null
  folderId?: string | null
  bookshelfId?: string | null
  order?: number
  projectType?: ProjectType
}

export interface LibraryFolder {
  id: string
  name: string
  color?: string
  isExpanded?: boolean
  createdAt: string
  order?: number
}

export interface Bookshelf {
  id: string
  name: string
  path?: string
  isDefault?: boolean
  createdAt: string
}

export const DEFAULT_BOOKSHELF_ID = 'default'

export type Language = LanguageCode

export interface EditorPreferences {
  fontFamily: string
  fontSize: number
  lineHeight: number
  paragraphSpacing?: number
  textAlign?: 'left' | 'justify'
  focusDimming: boolean
  autoSaveInterval?: number
  typewriterScrolling?: boolean
  autoFocus?: boolean
  indentFirstLine?: boolean
  smartPunctuation?: boolean
  spellcheck?: boolean
}

export type AIProviderType = 'gemini' | 'openai' | 'anthropic' | 'openrouter' | 'ollama' | 'custom'

export type AIThinkingLevel = 'off' | 'low' | 'medium' | 'high' | 'custom'

export interface AIModelInfo {
  name: string
  model: string
  size?: number
  parameterSize?: string
  quantizationLevel?: string
  contextLength?: number
  family?: string
  supportsThinking?: boolean
  supportsTools?: boolean
}

export interface AIPermissions {
  allowDocumentEdit: boolean
  allowAppControl: boolean
}

export type AIWritingMode = 'standard' | 'adult_fiction' | 'custom_local'

export interface AIContextSourceRef {
  type: 'chapter' | 'scene' | 'character' | 'location' | 'world' | 'note' | 'selection'
  title: string
  detail?: string
}

export interface AISettings {
  enabled: boolean
  provider: AIProviderType
  model: string
  apiKey?: string
  endpoint?: string
  thinkingEnabled?: boolean
  thinkingLevel?: AIThinkingLevel
  thinkingBudget?: number
  permissions?: AIPermissions
  characterHighlight?: boolean
  aiWarningsEnabled?: boolean
  warningSound?: boolean
  consistencyWarnings?: boolean
  writingMode?: AIWritingMode
  maxContextTokens?: number
}

export interface BackupPreferences {
  maxBackups: number
}

export interface WindowBounds {
  x: number
  y: number
  width: number
  height: number
  isMaximized: boolean
}

export interface WritingMacro {
  id: string
  name: string
  shortcut: string
  template: string
  description?: string
}

export interface AIWarning {
  id: string
  type: 'unregistered_character' | 'continuity'
  title: string
  message: string
  sceneId: string
  sceneTitle: string
  evidence?: string
  entityName?: string
  suggestedAction?: 'add_character' | 'ignore'
  timestamp: string
  dismissed?: boolean
  confidence?: 'high' | 'medium' | 'low'
  status?: 'active' | 'dismissed' | 'accepted' | 'resolved'
}

export interface VrigoSettings {
  recentProjects: RecentProject[]
  /* Matches the persisted settings schema in main/types (all shipped themes);
     'dark' here renders as the espresso :root palette. */
  theme: ThemeSetting
  language: Language
  editorPreferences: EditorPreferences
  ai: AISettings
  backupPreferences: BackupPreferences
  tutorialCompleted: boolean
  windowBounds?: WindowBounds
  animationsEnabled?: boolean
  shortcuts?: Record<string, string>
  writingMacros?: WritingMacro[]
  booksDirectory?: string
  lastAppVersion?: string
  authorName?: string
  libraryFolders?: LibraryFolder[]
  libraryBookOrder?: string[]
  bookshelves?: Bookshelf[]
  activeBookshelfId?: string
}


export type AIScope = 'selection' | 'scene' | 'chapter' | 'bible' | 'timeline' | 'manuscript'
export type AIAction = 'continue' | 'rewrite' | 'improve' | 'shorten' | 'expand' | 'summarize' | 'analyze'

export interface AIRequestPayload {
  action: AIAction
  scope: AIScope
  contextText: string
  prompt?: string
  entityNames?: string[]
}

export interface AIChatMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  thinking?: string
  timestamp: string
  proposal?: AIActionProposal
  entityProposals?: AIEntityProposal[]
  contextSources?: AIContextSourceRef[]
  isPartial?: boolean
  /** Tool-result feedback turn: sent to the model but shown as a compact strip, not a bubble. */
  hidden?: boolean
  /** App actions (tool calls) parsed from this assistant reply, with their execution state. */
  actions?: AIAppActionItem[]
}

export type AIAppActionStatus = 'pending' | 'running' | 'done' | 'failed' | 'rejected'

export interface AIAppActionItem {
  id: string
  name: string
  category: string
  risk: 'read' | 'write' | 'destructive'
  description: string
  parameters: Record<string, any>
  status: AIAppActionStatus
  result?: string
}

export interface AIActionProposal {
  id: string
  type: 'document_edit' | 'app_action'
  actionName: string
  description: string
  parameters: Record<string, any>
  targetMode?: 'replace' | 'append' | 'insert'
  diff?: {
    original: string
    suggested: string
  }
  status: 'pending' | 'accepted' | 'rejected'
  category?: string
  destructive?: boolean
  confirmed?: boolean
  executionResult?: string | {
    success: boolean
    message: string
    data?: any
  }
}

export interface AIEntityEvidence {
  field: string
  value: string
  sourceText?: string
  confidence?: number
}

export interface AIEntityConflict {
  field: string
  existingValue: string
  proposedValue: string
  reason?: string
}

export interface AIEntityProposal {
  id: string
  entityType: 'character' | 'location'
  operation: 'create' | 'update' | 'fill' | 'enrich'
  entityId?: string
  name: string
  description?: string
  fields: Record<string, any>
  evidence?: AIEntityEvidence[]
  conflicts?: AIEntityConflict[]
  status: 'pending' | 'accepted' | 'rejected'
}

export interface AIDocumentContext {
  /** Compact snapshot of the app (outline, characters, library…) so the model can address real names. */
  appStateSummary?: string
  sceneId?: string
  sceneTitle?: string
  chapterTitle?: string
  content?: string
  selectedText?: string
  fullText?: string
  synopsis?: string
  povCharacter?: string
  location?: string
  storyBibleNotes?: string
  // Full Book Context fields
  currentChapterOrder?: number
  previousSceneSummary?: string
  nextSceneSummary?: string
  storyBibleCharacters?: Array<{ name: string; role?: string; description?: string }>
  storyBibleLocations?: Array<{ name: string; description?: string }>
  contextSources?: AIContextSourceRef[]
}

export interface AIStreamChunk {
  sessionId: string
  content?: string
  thinking?: string
  done: boolean
  error?: string
  model?: string
  proposal?: AIActionProposal
  entityProposals?: AIEntityProposal[]
  stage?: 'thinking' | 'content' | 'done' | 'error'
  isPartial?: boolean
  contextSources?: AIContextSourceRef[]
}

export interface AIResponse {
  text: string
  action?: AIAction
  scope?: AIScope
  modelUsed: string
  thinking?: string
  error?: string
}

export interface ContinuityIssue {
  id: string
  category: 'character' | 'timeline' | 'location' | 'world' | 'plot' | 'knowledge'
  title: string
  description: string
  evidence: string
  referenceEvidence?: string
  confidence?: 'high' | 'medium' | 'low'
  suggestedFix?: string
}

export interface ContinuityReport {
  timestamp: string
  totalIssues: number
  issues: ContinuityIssue[]
}

export interface ImportOptions {
  filePath: string
  format: 'txt' | 'md' | 'docx' | 'fountain'
  targetChapterId?: string
}

export interface ImportResult {
  chapterTitle: string
  sceneCount: number
  wordCount: number
}

export interface CreateProjectParams {
  title: string
  author: string
  description?: string
  parentDirectory?: string
  cover?: BookCover
  projectType?: ProjectType
  screenplayTemplate?: ScreenplayTemplate
  /** Starting chapters and scenes. Falls back to one chapter with one scene. */
  structure?: Array<{ title: string; scenes: Array<{ title: string; synopsis?: string }> }>
}

export interface ExportOptions {
  format: 'epub' | 'docx' | 'pdf' | 'fountain'
  screenplayLayout?: boolean
  outputPath: string
  includeAllChapters: boolean
  selectedChapterIds?: string[]
  includeChapterTitles?: boolean
  fontFamily?: 'serif' | 'sans'
  fontSizePt?: number
  lineSpacing?: number
  pageSize?: 'a4' | 'letter'
}

export interface BackupItem {
  id: string
  projectId: string
  filename: string
  filepath: string
  createdAt: string
  sizeBytes: number
  trigger: 'manual' | 'auto_timer' | 'auto_restore_safety' | 'auto_close'
  wordCount: number
  chapterCount: number
  sceneCount: number
}

export interface IpcResult<T = void> {
  success: boolean
  data?: T
  error?: string
}

export function migratePlainTextToDoc(text: string): any {
  if (!text || !text.trim()) {
    return {
      type: 'doc',
      content: [{ type: 'paragraph' }]
    }
  }

  const paragraphs = text
    .split(/\r?\n\r?\n+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0)
    .map((para) => ({
      type: 'paragraph',
      content: [
        {
          type: 'text',
          text: para
        }
      ]
    }))

  return {
    type: 'doc',
    content: paragraphs.length > 0 ? paragraphs : [{ type: 'paragraph' }]
  }
}

export function extractPlainTextFromDoc(doc: any): string {
  if (!doc || !doc.content || !Array.isArray(doc.content)) {
    return ''
  }

  const paragraphs: string[] = []

  function traverse(node: any): string {
    if (!node) return ''
    if (node.type === 'text') {
      return node.text || ''
    }
    if (node.type === 'sceneBreak') {
      return '\n* * *\n'
    }
    if (node.content && Array.isArray(node.content)) {
      const innerText = node.content.map(traverse).join('')
      if (node.type === 'paragraph' || node.type === 'heading' || node.type === 'blockquote' || node.type === 'listItem') {
        paragraphs.push(innerText)
        return ''
      }
      return innerText
    }
    return ''
  }

  for (const node of doc.content) {
    const res = traverse(node)
    if (res && res.trim()) {
      paragraphs.push(res.trim())
    }
  }

  return paragraphs.join('\n\n')
}

export function calculateWordCount(text: string): number {
  if (!text || !text.trim()) return 0
  return text.trim().split(/\s+/).filter(Boolean).length
}

// ==================== UPDATE & MIGRATION TYPES ====================

export interface DetectedProjectInfo {
  id: string
  title: string
  author: string
  path: string
  schemaVersion: number
  needsMigration: boolean
  isArchived?: boolean
}

export interface InstallationDetectionResult {
  isInstalled: boolean
  installedVersion: string | null
  installedPath: string | null
  currentVersion: string
  isUpdate: boolean
  hasUserData: boolean
  userDataPath: string
  booksDirectory: string
  detectedProjectsCount: number
  projects: DetectedProjectInfo[]
}

export interface MigrationStepResult {
  step: string
  status: 'pending' | 'success' | 'failed' | 'skipped'
  message: string
  details?: Record<string, any>
}

export interface ProjectMigrationResult {
  projectId: string
  projectTitle: string
  projectPath: string
  oldSchemaVersion: number
  newSchemaVersion: number
  success: boolean
  steps: MigrationStepResult[]
  backupPath?: string
  error?: string
}

export interface SystemUpdateResult {
  success: boolean
  previousVersion: string | null
  currentVersion: string
  backupPath: string
  migratedProjects: ProjectMigrationResult[]
  settingsPreserved: boolean
  error?: string
  logs: string[]
}