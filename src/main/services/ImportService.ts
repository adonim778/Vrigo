import fs from 'fs'
import path from 'path'
import AdmZip from 'adm-zip'
import { ProjectService } from './ProjectService'
import { ImportOptions, ImportResult, calculateWordCount, migratePlainTextToDoc } from '../types'

export class ImportService {
  /**
   * Imports a manuscript file (.txt, .md, .docx) into the canonical project hierarchy.
   */
  static async importFile(projectPath: string, options: ImportOptions): Promise<ImportResult> {
    if (!fs.existsSync(options.filePath)) {
      throw new Error(`Import source file not found: ${options.filePath}`)
    }

    const ext = path.extname(options.filePath).toLowerCase()
    const baseName = path.basename(options.filePath, ext)

    let parsedContent: { chapterTitle?: string; scenes: Array<{ title: string; body: string }> }

    if (ext === '.txt') {
      parsedContent = await this.parseTxt(options.filePath, baseName)
    } else if (ext === '.md' || ext === '.markdown') {
      parsedContent = await this.parseMarkdown(options.filePath, baseName)
    } else if (ext === '.docx') {
      parsedContent = await this.parseDocx(options.filePath, baseName)
    } else {
      throw new Error(`Unsupported import format: "${ext}". Supported formats are .txt, .md, and .docx.`)
    }

    if (!parsedContent.scenes || parsedContent.scenes.length === 0) {
      throw new Error('The selected file contains no readable text content to import.')
    }

    // Determine target chapter
    let targetChapterId = options.targetChapterId
    let chapterTitle = parsedContent.chapterTitle || baseName || 'Imported Chapter'

    if (!targetChapterId) {
      // Create new chapter
      const createdChapter = await ProjectService.createChapter(projectPath, chapterTitle)
      targetChapterId = createdChapter.id
      chapterTitle = createdChapter.title
    } else {
      const project = await ProjectService.loadProject(projectPath)
      const existing = project.chapters.find((c) => c.id === targetChapterId)
      if (existing) {
        chapterTitle = existing.title
      }
    }

    // Insert imported scenes
    let totalWords = 0
    for (const scn of parsedContent.scenes) {
      const createdScene = await ProjectService.createScene(
        projectPath,
        targetChapterId,
        scn.title || 'Imported Scene',
        '',
        'draft'
      )
      // Update scene with AST and body
      const content = (scn as any).content || migratePlainTextToDoc(scn.body)
      await ProjectService.updateScene(projectPath, {
        ...createdScene,
        body: scn.body,
        content
      })
      totalWords += calculateWordCount(scn.body)
    }

    return {
      chapterTitle,
      sceneCount: parsedContent.scenes.length,
      wordCount: totalWords
    }
  }


  private static async parseTxt(filePath: string, fallbackTitle: string) {
    const raw = await fs.promises.readFile(filePath, 'utf-8')
    // Split by scene breaks (* * * or # or ---)
    const rawScenes = raw.split(/\r?\n\s*(?:\*\s*\*\s*\*|---|___|###)\s*\r?\n/)
    const scenes: Array<{ title: string; body: string }> = []

    for (let i = 0; i < rawScenes.length; i++) {
      const text = rawScenes[i].trim()
      if (text.length > 0) {
        scenes.push({
          title: rawScenes.length === 1 ? fallbackTitle : `Scene ${i + 1}`,
          body: text
        })
      }
    }

    if (scenes.length === 0 && raw.trim().length > 0) {
      scenes.push({ title: fallbackTitle, body: raw.trim() })
    }

    return { chapterTitle: fallbackTitle, scenes }
  }

  private static async parseMarkdown(filePath: string, fallbackTitle: string) {
    const raw = await fs.promises.readFile(filePath, 'utf-8')
    const lines = raw.split(/\r?\n/)

    let chapterTitle = fallbackTitle
    const scenes: Array<{ title: string; body: string }> = []
    let currentSceneTitle = 'Scene 1'
    let currentBodyLines: string[] = []

    for (const line of lines) {
      const trimmed = line.trim()
      if (trimmed.startsWith('# ')) {
        // H1 is Chapter title
        chapterTitle = trimmed.substring(2).trim()
      } else if (trimmed.startsWith('## ') || trimmed === '* * *' || trimmed === '---') {
        // H2 or divider starts a new scene
        if (currentBodyLines.join('').trim().length > 0) {
          scenes.push({
            title: currentSceneTitle,
            body: currentBodyLines.join('\n').trim()
          })
        }
        currentBodyLines = []
        currentSceneTitle = trimmed.startsWith('## ') ? trimmed.substring(3).trim() : `Scene ${scenes.length + 1}`
      } else {
        currentBodyLines.push(line)
      }
    }

    if (currentBodyLines.join('').trim().length > 0) {
      scenes.push({
        title: currentSceneTitle,
        body: currentBodyLines.join('\n').trim()
      })
    }

    if (scenes.length === 0 && raw.trim().length > 0) {
      scenes.push({ title: fallbackTitle, body: raw.trim() })
    }

    return { chapterTitle, scenes }
  }

  private static async parseDocx(filePath: string, fallbackTitle: string) {
    const zip = new AdmZip(filePath)
    const docEntry = zip.getEntry('word/document.xml')
    if (!docEntry) {
      throw new Error('Invalid DOCX format: word/document.xml missing.')
    }

    const xml = zip.readAsText(docEntry)
    // Extract paragraphs <w:p>...</w:p>
    const paragraphMatches = xml.match(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g) || []
    const paragraphs: string[] = []

    for (const pXml of paragraphMatches) {
      // Extract text inside <w:t>...</w:t>
      const textMatches = pXml.match(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g) || []
      const text = textMatches
        .map((t) => t.replace(/<\/?w:t(?:\s[^>]*)?>/g, ''))
        .join('')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .trim()

      if (text.length > 0) {
        paragraphs.push(text)
      }
    }

    // Split paragraphs into scenes by * * * or treat as single scene
    const scenes: Array<{ title: string; body: string }> = []
    let currentLines: string[] = []

    for (const para of paragraphs) {
      if (para === '* * *' || para === '***' || para === '---') {
        if (currentLines.length > 0) {
          scenes.push({
            title: `Scene ${scenes.length + 1}`,
            body: currentLines.join('\n\n')
          })
          currentLines = []
        }
      } else {
        currentLines.push(para)
      }
    }

    if (currentLines.length > 0) {
      scenes.push({
        title: scenes.length === 0 ? fallbackTitle : `Scene ${scenes.length + 1}`,
        body: currentLines.join('\n\n')
      })
    }

    return { chapterTitle: fallbackTitle, scenes }
  }
}
