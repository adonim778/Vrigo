import { ProjectData, AIDocumentContext, AIContextSourceRef } from '../../../shared/types'

export interface BuildBookContextOptions {
  project: ProjectData
  activeChapterId?: string | null
  activeSceneId?: string | null
  selectedText?: string
  userPrompt?: string
  maxTokensBudget?: number
}

export class BookContextService {
  /**
   * Builds rich, deterministic full-book context for the AI Assistant.
   * Selection is strictly optional. If no selection exists, active scene & manuscript
   * hierarchy are used.
   */
  static buildContext(options: BuildBookContextOptions): AIDocumentContext {
    const { project, activeChapterId, activeSceneId, selectedText, userPrompt } = options
    const contextSources: AIContextSourceRef[] = []

    let currentChapter = activeChapterId
      ? project.chapters?.find((c) => c.id === activeChapterId)
      : undefined
    let currentScene = (activeChapterId && activeSceneId)
      ? project.scenes?.[activeChapterId]?.find((s) => s.id === activeSceneId)
      : undefined

    // Fallback: if activeSceneId exists but activeChapterId wasn't found, scan all chapters
    if (!currentScene && activeSceneId && project.scenes) {
      for (const [chapId, scenes] of Object.entries(project.scenes)) {
        const found = scenes.find((s) => s.id === activeSceneId)
        if (found) {
          currentScene = found
          if (!currentChapter) {
            currentChapter = project.chapters?.find((c) => c.id === chapId)
          }
          break
        }
      }
    }

    // Record selection source if present
    const cleanSelection = selectedText?.trim() || undefined
    if (cleanSelection) {
      const wordCount = cleanSelection.split(/\s+/).filter(Boolean).length
      contextSources.push({
        type: 'selection',
        title: `Seçili Metin (${wordCount} kelime)`,
        detail: cleanSelection.slice(0, 80) + (cleanSelection.length > 80 ? '...' : '')
      })
    }

    // Active Chapter & Scene details
    let previousSceneSummary: string | undefined = undefined
    let nextSceneSummary: string | undefined = undefined

    if (currentChapter) {
      contextSources.push({
        type: 'chapter',
        title: currentChapter.title,
        detail: `Bölüm ${(currentChapter.order ?? 0) + 1}`
      })
    }

    if (currentScene && currentChapter) {
      contextSources.push({
        type: 'scene',
        title: currentScene.title,
        detail: currentChapter.title
      })

      // Resolve previous and next scenes in the active chapter
      const chapterScenes = project.scenes?.[currentChapter.id] || []
      const sceneIndex = chapterScenes.findIndex((s) => s.id === currentScene!.id)
      if (sceneIndex > 0) {
        const prev = chapterScenes[sceneIndex - 1]
        previousSceneSummary = prev.synopsis || (prev.body ? prev.body.slice(0, 200) + '...' : undefined)
      }
      if (sceneIndex !== -1 && sceneIndex < chapterScenes.length - 1) {
        const next = chapterScenes[sceneIndex + 1]
        nextSceneSummary = next.synopsis || (next.body ? next.body.slice(0, 200) + '...' : undefined)
      }
    }

    // Story Bible Characters & Locations mapping
    const storyBibleCharacters: Array<{ name: string; role?: string; description?: string }> = []
    const storyBibleLocations: Array<{ name: string; description?: string }> = []

    // 1. Linked characters in active scene
    const linkedCharIds = new Set<string>(currentScene?.characterIds || [])
    if (currentScene?.povCharacterId) linkedCharIds.add(currentScene.povCharacterId)

    // 2. Search for mentioned character/location names in user prompt, selection or scene prose
    const searchableText = `${userPrompt || ''} ${cleanSelection || ''} ${currentScene?.body || ''}`.toLowerCase()

    for (const char of project.characters || []) {
      const isDirectlyLinked = linkedCharIds.has(char.id)
      const nameMatch = char.name && searchableText.includes(char.name.toLowerCase())
      const aliasMatch = (char.aliases || []).some((a) => a && searchableText.includes(a.toLowerCase()))

      if (isDirectlyLinked || nameMatch || aliasMatch) {
        if (!storyBibleCharacters.some((c) => c.name === char.name)) {
          storyBibleCharacters.push({
            name: char.name,
            role: char.role || undefined,
            description: [char.description, char.personality, char.notes].filter(Boolean).join(' ') || undefined
          })
          contextSources.push({
            type: 'character',
            title: char.name,
            detail: char.role || 'Karakter'
          })
        }
      }
    }

    // 3. Linked or mentioned locations
    const linkedLocIds = new Set<string>(currentScene?.locationIds || [])
    if (currentScene?.primaryLocationId) linkedLocIds.add(currentScene.primaryLocationId)

    for (const loc of project.locations || []) {
      const isDirectlyLinked = linkedLocIds.has(loc.id)
      const nameMatch = loc.name && searchableText.includes(loc.name.toLowerCase())

      if (isDirectlyLinked || nameMatch) {
        if (!storyBibleLocations.some((l) => l.name === loc.name)) {
          storyBibleLocations.push({
            name: loc.name,
            description: [loc.description, loc.atmosphere].filter(Boolean).join(' ') || undefined
          })
          contextSources.push({
            type: 'location',
            title: loc.name,
            detail: loc.type || 'Mekân'
          })
        }
      }
    }

    // Look for historical chapter/scene inquiries (e.g. "Bölüm 1'de ne oldu?")
    if (userPrompt && project.chapters) {
      const chapterQueryMatch = userPrompt.match(/bölüm\s*(\d+)/i) || userPrompt.match(/chapter\s*(\d+)/i)
      if (chapterQueryMatch) {
        const targetOrder = parseInt(chapterQueryMatch[1], 10) - 1
        const targetChap = project.chapters.find((c) => c.order === targetOrder)
        if (targetChap && targetChap.id !== currentChapter?.id) {
          const chapScenes = project.scenes?.[targetChap.id] || []
          const summaryOfChap = chapScenes
            .map((s) => `- ${s.title}: ${s.synopsis || (s.body ? s.body.slice(0, 150) + '...' : 'İçerik yok')}`)
            .join('\n')

          contextSources.push({
            type: 'chapter',
            title: targetChap.title,
            detail: `${chapScenes.length} sahne tarandı`
          })

          if (summaryOfChap) {
            if (!previousSceneSummary) {
              previousSceneSummary = `[${targetChap.title} Özeti]:\n${summaryOfChap}`
            } else {
              previousSceneSummary += `\n\n[${targetChap.title} Özeti]:\n${summaryOfChap}`
            }
          }
        }
      }
    }

    // POV Character name
    const povCharacter = currentScene?.povCharacterId
      ? project.characters?.find((c) => c.id === currentScene?.povCharacterId)?.name
      : undefined

    // Primary Location name
    const location = currentScene?.primaryLocationId
      ? project.locations?.find((l) => l.id === currentScene?.primaryLocationId)?.name
      : undefined

    // Story Bible Notes string
    const notesArr: string[] = []
    if (storyBibleCharacters.length > 0) {
      notesArr.push(`Karakterler: ${storyBibleCharacters.map((c) => `${c.name}${c.role ? ` (${c.role})` : ''}`).join(', ')}`)
    }
    if (storyBibleLocations.length > 0) {
      notesArr.push(`Mekânlar: ${storyBibleLocations.map((l) => l.name).join(', ')}`)
    }

    return {
      sceneId: currentScene?.id,
      sceneTitle: currentScene?.title,
      chapterTitle: currentChapter?.title,
      currentChapterOrder: currentChapter?.order,
      content: currentScene?.body || '',
      fullText: currentScene?.body || '',
      selectedText: cleanSelection,
      synopsis: currentScene?.synopsis || undefined,
      povCharacter,
      location,
      previousSceneSummary,
      nextSceneSummary,
      storyBibleCharacters: storyBibleCharacters.length > 0 ? storyBibleCharacters : undefined,
      storyBibleLocations: storyBibleLocations.length > 0 ? storyBibleLocations : undefined,
      storyBibleNotes: notesArr.length > 0 ? notesArr.join('\n') : undefined,
      contextSources
    }
  }

  /**
   * Formats the document context into a literary prompt block for the AI model.
   * Respects token budgets by slicing scene preview reasonably.
   */
  static formatPromptContext(context: AIDocumentContext, language: 'tr' | 'en' = 'tr'): string {
    const isTr = language === 'tr'
    const parts: string[] = []

    parts.push(isTr ? '=== [KİTAP VE BELGE BAĞLAMI] ===' : '=== [BOOK & MANUSCRIPT CONTEXT] ===')

    if (context.chapterTitle) {
      parts.push(isTr ? `Geçerli Bölüm: "${context.chapterTitle}"` : `Current Chapter: "${context.chapterTitle}"`)
    }
    if (context.sceneTitle) {
      parts.push(isTr ? `Geçerli Sahne: "${context.sceneTitle}"` : `Current Scene: "${context.sceneTitle}"`)
    }
    if (context.povCharacter) {
      parts.push(isTr ? `Bakış Açısı (POV): ${context.povCharacter}` : `Point of View (POV): ${context.povCharacter}`)
    }
    if (context.location) {
      parts.push(isTr ? `Mekân: ${context.location}` : `Location: ${context.location}`)
    }
    if (context.synopsis) {
      parts.push(isTr ? `Sahne Özeti: "${context.synopsis}"` : `Scene Synopsis: "${context.synopsis}"`)
    }

    // Previous & Next scene context
    if (context.previousSceneSummary) {
      parts.push(
        isTr
          ? `Önceki Sahne/Bölüm Akışı:\n"""\n${context.previousSceneSummary}\n"""`
          : `Previous Scene/Chapter Context:\n"""\n${context.previousSceneSummary}\n"""`
      )
    }
    if (context.nextSceneSummary) {
      parts.push(
        isTr
          ? `Sonraki Sahne Akışı:\n"""\n${context.nextSceneSummary}\n"""`
          : `Next Scene Context:\n"""\n${context.nextSceneSummary}\n"""`
      )
    }

    // Story Bible Characters
    if (context.storyBibleCharacters && context.storyBibleCharacters.length > 0) {
      const charDescriptions = context.storyBibleCharacters
        .map((c) => `- ${c.name}${c.role ? ` [${c.role}]` : ''}${c.description ? `: ${c.description}` : ''}`)
        .join('\n')
      parts.push(isTr ? `Story Bible Karakterleri:\n${charDescriptions}` : `Story Bible Characters:\n${charDescriptions}`)
    }

    // Story Bible Locations
    if (context.storyBibleLocations && context.storyBibleLocations.length > 0) {
      const locDescriptions = context.storyBibleLocations
        .map((l) => `- ${l.name}${l.description ? `: ${l.description}` : ''}`)
        .join('\n')
      parts.push(isTr ? `Story Bible Mekânları:\n${locDescriptions}` : `Story Bible Locations:\n${locDescriptions}`)
    }

    // Selected text (if present)
    if (context.selectedText) {
      parts.push(
        isTr
          ? `Kullanıcının Seçtiği Metin (Odak):\n"""\n${context.selectedText}\n"""`
          : `User Selected Text (Focus):\n"""\n${context.selectedText}\n"""`
      )
    }

    // Scene body text preview (clamped to 4000 characters to protect context budget)
    const sceneBody = context.fullText || context.content || ''
    if (sceneBody) {
      const preview = sceneBody.length > 4000 ? sceneBody.slice(0, 4000) + '... [devamı var]' : sceneBody
      parts.push(
        isTr
          ? `Geçerli Sahne Metni:\n"""\n${preview}\n"""`
          : `Current Scene Prose:\n"""\n${preview}\n"""`
      )
    }

    return parts.join('\n\n')
  }
}
