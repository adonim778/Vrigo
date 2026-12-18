import fs from 'fs'
import path from 'path'
import AdmZip from 'adm-zip'
import { ProjectData, ExportOptions, Chapter, Scene } from '../types'
import { AtomicFileService } from './AtomicFileService'

function escapeXml(unsafe: string): string {
  if (!unsafe) return ''
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function convertNodeToHtml(node: any): string {
  if (!node) return ''

  if (node.type === 'text') {
    let text = escapeXml(node.text || '')
    if (node.marks && Array.isArray(node.marks)) {
      for (const mark of node.marks) {
        if (mark.type === 'bold') text = `<strong>${text}</strong>`
        else if (mark.type === 'italic') text = `<em>${text}</em>`
        else if (mark.type === 'underline') text = `<u>${text}</u>`
        else if (mark.type === 'strike') text = `<s>${text}</s>`
        else if (mark.type === 'code') text = `<code>${text}</code>`
      }
    }
    return text
  }

  if (node.type === 'sceneBreak') {
    return '<div class="scene-break" style="text-align: center; margin: 2em 0; letter-spacing: 0.5em; color: #555;">* * *</div>'
  }

  const innerContent = node.content && Array.isArray(node.content)
    ? node.content.map(convertNodeToHtml).join('')
    : ''

  switch (node.type) {
    case 'paragraph':
      return `<p style="margin: 0 0 1em 0; text-indent: 1.5em; line-height: 1.8;">${innerContent || '&nbsp;'}</p>`
    case 'heading': {
      const level = node.attrs?.level || 2
      return `<h${level} style="margin-top: 1.5em; margin-bottom: 0.8em; font-weight: bold;">${innerContent}</h${level}>`
    }
    case 'blockquote':
      return `<blockquote style="margin: 1.5em 2em; font-style: italic; border-left: 3px solid #ccc; padding-left: 1em;">${innerContent}</blockquote>`
    case 'bulletList':
      return `<ul style="margin: 1em 0; padding-left: 2em;">${innerContent}</ul>`
    case 'orderedList':
      return `<ol style="margin: 1em 0; padding-left: 2em;">${innerContent}</ol>`
    case 'listItem':
      return `<li style="margin-bottom: 0.4em;">${innerContent}</li>`
    case 'doc':
      return innerContent
    default:
      return innerContent
  }
}

function convertSceneToHtml(scene: Scene): string {
  if (scene.content && scene.content.type === 'doc') {
    return convertNodeToHtml(scene.content)
  }
  if (!scene.body || !scene.body.trim()) {
    return ''
  }
  const paragraphs = scene.body.split(/\r?\n\r?\n+/)
  return paragraphs
    .map((p) => {
      const trimmed = p.trim()
      if (trimmed === '* * *' || trimmed === '***' || trimmed === '---') {
        return '<div class="scene-break" style="text-align: center; margin: 2em 0; letter-spacing: 0.5em; color: #555;">* * *</div>'
      }
      return `<p style="margin: 0 0 1em 0; text-indent: 1.5em; line-height: 1.8;">${escapeXml(trimmed)}</p>`
    })
    .join('\n')
}

function convertSceneToDocxXml(scene: Scene): string {
  const runsToXml = (runs: { text: string; bold?: boolean; italic?: boolean; underline?: boolean }[]) => {
    return runs
      .map((r) => {
        let rPr = ''
        if (r.bold) rPr += '<w:b/>'
        if (r.italic) rPr += '<w:i/>'
        if (r.underline) rPr += '<w:u w:val="single"/>'
        return `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${escapeXml(r.text)}</w:t></w:r>`
      })
      .join('')
  }

  if (scene.content && scene.content.type === 'doc' && Array.isArray(scene.content.content)) {
    let xml = ''
    for (const block of scene.content.content) {
      if (block.type === 'sceneBreak') {
        xml += `
          <w:p>
            <w:pPr><w:jc w:val="center"/><w:spacing w:before="240" w:after="240"/></w:pPr>
            <w:r><w:t>* * *</w:t></w:r>
          </w:p>`
        continue
      }
      if (block.type === 'paragraph' || block.type === 'heading' || block.type === 'blockquote') {
        const runs: { text: string; bold?: boolean; italic?: boolean; underline?: boolean }[] = []
        if (Array.isArray(block.content)) {
          for (const item of block.content) {
            if (item.type === 'text') {
              const bold = item.marks?.some((m: any) => m.type === 'bold')
              const italic = item.marks?.some((m: any) => m.type === 'italic')
              const underline = item.marks?.some((m: any) => m.type === 'underline')
              runs.push({ text: item.text || '', bold, italic, underline })
            }
          }
        }
        const runsXml = runsToXml(runs)
        const isHeading = block.type === 'heading'
        const isQuote = block.type === 'blockquote'

        let pPr = `<w:spacing w:after="160" w:line="360" w:lineRule="auto"/>`
        if (isHeading) {
          pPr = `<w:pStyle w:val="Heading2"/><w:spacing w:before="240" w:after="160"/>`
        } else if (isQuote) {
          pPr = `<w:ind w:left="720" w:right="720"/><w:spacing w:before="120" w:after="120"/>`
        } else {
          pPr += `<w:ind w:firstLine="360"/>`
        }

        xml += `<w:p><w:pPr>${pPr}</w:pPr>${runsXml}</w:p>\n`
      }
    }
    return xml
  }

  const paragraphs = (scene.body || '').split(/\r?\n\r?\n+/)
  let xml = ''
  for (const p of paragraphs) {
    const trimmed = p.trim()
    if (!trimmed) continue
    if (trimmed === '* * *' || trimmed === '***' || trimmed === '---') {
      xml += `
        <w:p>
          <w:pPr><w:jc w:val="center"/><w:spacing w:before="240" w:after="240"/></w:pPr>
          <w:r><w:t>* * *</w:t></w:r>
        </w:p>`
    } else {
      xml += `
        <w:p>
          <w:pPr>
            <w:ind w:firstLine="360"/>
            <w:spacing w:after="160" w:line="360" w:lineRule="auto"/>
          </w:pPr>
          <w:r><w:t xml:space="preserve">${escapeXml(trimmed)}</w:t></w:r>
        </w:p>\n`
    }
  }
  return xml
}

export class ExportService {
  static async exportManuscript(
    project: ProjectData,
    options: ExportOptions
  ): Promise<{ success: boolean; outputPath: string; sizeBytes: number }> {
    const { format, outputPath, includeAllChapters = true, selectedChapterIds = [] } = options

    const chaptersToExport: Chapter[] = includeAllChapters
      ? [...project.chapters].sort((a, b) => a.order - b.order)
      : project.chapters
          .filter((c) => selectedChapterIds.includes(c.id))
          .sort((a, b) => a.order - b.order)

    if (chaptersToExport.length === 0) {
      throw new Error('No chapters were selected for export.')
    }

    const dir = path.dirname(outputPath)
    await fs.promises.mkdir(dir, { recursive: true })

    switch (format) {
      case 'epub':
        await this.exportEpub(project, chaptersToExport, options, outputPath)
        break
      case 'docx':
        await this.exportDocx(project, chaptersToExport, options, outputPath)
        break
      case 'pdf':
        await this.exportPrintHtml(project, chaptersToExport, options, outputPath)
        break
      case 'fountain':
        await this.exportFountain(project, chaptersToExport, outputPath)
        break
      default:
        throw new Error(`Unsupported export format: ${format}`)
    }

    const stat = await fs.promises.stat(outputPath)
    return {
      success: true,
      outputPath,
      sizeBytes: stat.size
    }
  }

  /** Plain text of a Tiptap paragraph node. */
  private static nodeText(node: any): string {
    if (!node) return ''
    if (typeof node.text === 'string') return node.text
    if (!Array.isArray(node.content)) return ''
    return node.content.map((c: any) => (c.type === 'hardBreak' ? '\n' : this.nodeText(c))).join('')
  }

  /**
   * Writes a Fountain (.fountain) file, the plain-text screenplay format that Final Draft,
   * Highland, Fade In and others import. Paragraph `sp` attributes map to Fountain elements.
   */
  private static async exportFountain(
    project: ProjectData,
    chapters: Chapter[],
    outputPath: string
  ): Promise<void> {
    const out: string[] = []
    out.push(`Title: ${project.metadata.title || 'Untitled'}`)
    out.push(`Author: ${project.metadata.author || 'Anonymous'}`)
    out.push('Draft date: ' + new Date().toISOString().slice(0, 10))
    out.push('', '===', '')

    for (const chapter of chapters) {
      out.push(`# ${chapter.title}`, '')
      const scenes = [...(project.scenes[chapter.id] || [])].sort((a, b) => a.order - b.order)
      for (const scene of scenes) {
        const paragraphs: any[] = Array.isArray(scene.content?.content) ? scene.content.content : []
        if (paragraphs.length === 0 && scene.body) {
          for (const line of scene.body.split(/\n+/)) if (line.trim()) out.push(line.trim(), '')
          continue
        }
        for (const p of paragraphs) {
          const text = this.nodeText(p).trim()
          if (!text) continue
          switch (p.attrs?.sp) {
            case 'scene_heading':
              out.push(/^(INT|EXT|EST|INT\.\/EXT|I\/E)[. ]/i.test(text) ? text.toUpperCase() : '.' + text.toUpperCase(), '')
              break
            case 'character':
              out.push(/[a-z]/.test(text) ? '@' + text : text.toUpperCase())
              break
            case 'parenthetical':
              out.push(/^\(.*\)$/.test(text) ? text : `(${text})`)
              break
            case 'dialogue':
              out.push(text, '')
              break
            case 'transition':
              out.push(/TO:$/i.test(text) ? text.toUpperCase() : '> ' + text.toUpperCase(), '')
              break
            default:
              out.push(text, '')
          }
        }
      }
    }

    await fs.promises.writeFile(outputPath, out.join('\n').replace(/\n{3,}/g, '\n\n') + '\n', 'utf8')
  }

  private static async exportEpub(
    project: ProjectData,
    chapters: Chapter[],
    options: ExportOptions,
    outputPath: string
  ): Promise<void> {
    const zip = new AdmZip()
    const now = new Date().toISOString()
    const title = project.metadata.title || 'Untitled Book'
    const author = project.metadata.author || 'Anonymous'

    zip.addFile('mimetype', Buffer.from('application/epub+zip', 'utf-8'), '', 0)

    const containerXml = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`
    zip.addFile('META-INF/container.xml', Buffer.from(containerXml, 'utf-8'))

    const css = `
body {
  font-family: ${options.fontFamily === 'sans' ? 'sans-serif' : 'serif'};
  line-height: ${options.lineSpacing || 1.8};
  margin: 5%;
  color: #1a1a1a;
}
h1.book-title {
  text-align: center;
  margin-top: 30%;
  font-size: 2.2em;
  font-weight: bold;
}
h2.book-author {
  text-align: center;
  margin-top: 1em;
  font-size: 1.3em;
  font-weight: normal;
  color: #555;
}
h2.chapter-title {
  text-align: center;
  margin-top: 2em;
  margin-bottom: 1.5em;
  font-size: 1.6em;
  page-break-before: always;
}
p {
  margin: 0 0 1em 0;
  text-indent: 1.5em;
}
.scene-break {
  text-align: center;
  margin: 2em 0;
  letter-spacing: 0.5em;
  color: #666;
}
`
    zip.addFile('OEBPS/styles.css', Buffer.from(css, 'utf-8'))

    const titleHtml = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head>
  <title>${escapeXml(title)}</title>
  <link rel="stylesheet" href="styles.css" type="text/css"/>
</head>
<body>
  <div style="text-align: center; padding-top: 25%;">
    <h1 class="book-title">${escapeXml(title)}</h1>
    ${author ? `<h2 class="book-author">${escapeXml(author)}</h2>` : ''}
  </div>
</body>
</html>`
    zip.addFile('OEBPS/title.xhtml', Buffer.from(titleHtml, 'utf-8'))

    const chapterManifestItems: string[] = []
    const chapterSpineItems: string[] = []
    const navItems: string[] = []

    for (let i = 0; i < chapters.length; i++) {
      const chapter = chapters[i]
      const chapterId = `chapter_${i + 1}`
      const filename = `${chapterId}.xhtml`
      const scenes = (project.scenes[chapter.id] || []).sort((a, b) => a.order - b.order)

      let chapterContentHtml = ''
      if (options.includeChapterTitles !== false) {
        chapterContentHtml += `<h2 class="chapter-title">${escapeXml(chapter.title)}</h2>\n`
      }

      for (let s = 0; s < scenes.length; s++) {
        const scene = scenes[s]
        chapterContentHtml += convertSceneToHtml(scene)
        if (s < scenes.length - 1) {
          chapterContentHtml += '<div class="scene-break">* * *</div>\n'
        }
      }

      const chapterDoc = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head>
  <title>${escapeXml(chapter.title)}</title>
  <link rel="stylesheet" href="styles.css" type="text/css"/>
</head>
<body>
  ${chapterContentHtml}
</body>
</html>`

      zip.addFile(`OEBPS/${filename}`, Buffer.from(chapterDoc, 'utf-8'))
      chapterManifestItems.push(`<item id="${chapterId}" href="${filename}" media-type="application/xhtml+xml"/>`)
      chapterSpineItems.push(`<itemref idref="${chapterId}"/>`)
      navItems.push(`<li><a href="${filename}">${escapeXml(chapter.title)}</a></li>`)
    }

    const navHtml = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head>
  <title>Table of Contents</title>
  <link rel="stylesheet" href="styles.css" type="text/css"/>
</head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>Table of Contents</h1>
    <ol>
      ${navItems.join('\n      ')}
    </ol>
  </nav>
</body>
</html>`
    zip.addFile('OEBPS/nav.xhtml', Buffer.from(navHtml, 'utf-8'))

    const packageOpf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="pub-id">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="pub-id">urn:uuid:${project.metadata.id}</dc:identifier>
    <dc:title>${escapeXml(title)}</dc:title>
    <dc:creator>${escapeXml(author)}</dc:creator>
    <dc:language>tr</dc:language>
    <dc:date>${now}</dc:date>
    <meta property="dcterms:modified">${now.substring(0, 19)}Z</meta>
  </metadata>
  <manifest>
    <item id="styles" href="styles.css" media-type="text/css"/>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="title" href="title.xhtml" media-type="application/xhtml+xml"/>
    ${chapterManifestItems.join('\n    ')}
  </manifest>
  <spine>
    <itemref idref="title"/>
    ${chapterSpineItems.join('\n    ')}
  </spine>
</package>`
    zip.addFile('OEBPS/content.opf', Buffer.from(packageOpf, 'utf-8'))

    await zip.writeZipPromise(outputPath)
  }

  private static async exportDocx(
    project: ProjectData,
    chapters: Chapter[],
    options: ExportOptions,
    outputPath: string
  ): Promise<void> {
    const zip = new AdmZip()
    const title = project.metadata.title || 'Untitled Book'
    const author = project.metadata.author || 'Anonymous'

    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`
    zip.addFile('[Content_Types].xml', Buffer.from(contentTypesXml, 'utf-8'))

    const packageRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`
    zip.addFile('_rels/.rels', Buffer.from(packageRels, 'utf-8'))

    const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`
    zip.addFile('word/_rels/document.xml.rels', Buffer.from(docRels, 'utf-8'))

    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Georgia" w:hAnsi="Georgia" w:cs="Georgia"/>
        <w:sz w:val="24"/>
        <w:szCs w:val="24"/>
        <w:lang w:val="tr-TR"/>
      </w:rPr>
    </w:rPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:rPr>
      <w:b/>
      <w:sz w:val="40"/>
      <w:szCs w:val="40"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="heading 2"/>
    <w:rPr>
      <w:b/>
      <w:sz w:val="32"/>
      <w:szCs w:val="32"/>
    </w:rPr>
  </w:style>
</w:styles>`
    zip.addFile('word/styles.xml', Buffer.from(stylesXml, 'utf-8'))

    const now = new Date().toISOString()
    const coreXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>${escapeXml(title)}</dc:title>
  <dc:creator>${escapeXml(author)}</dc:creator>
  <cp:lastModifiedBy>Vrigo</cp:lastModifiedBy>
  <dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified>
</cp:coreProperties>`
    zip.addFile('docProps/core.xml', Buffer.from(coreXml, 'utf-8'))

    const appXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
  <Application>Vrigo Literary Studio</Application>
</Properties>`
    zip.addFile('docProps/app.xml', Buffer.from(appXml, 'utf-8'))

    let bodyXml = ''

    bodyXml += `
      <w:p>
        <w:pPr><w:jc w:val="center"/><w:spacing w:before="1200" w:after="300"/></w:pPr>
        <w:r><w:rPr><w:b/><w:sz w:val="56"/><w:szCs w:val="56"/></w:rPr><w:t>${escapeXml(title)}</w:t></w:r>
      </w:p>
      <w:p>
        <w:pPr><w:jc w:val="center"/><w:spacing w:after="1600"/></w:pPr>
        <w:r><w:rPr><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr><w:t>${escapeXml(author)}</w:t></w:r>
      </w:p>
      <w:p><w:r><w:br w:type="page"/></w:r></w:p>`

    for (let c = 0; c < chapters.length; c++) {
      const chapter = chapters[c]
      const scenes = (project.scenes[chapter.id] || []).sort((a, b) => a.order - b.order)

      if (options.includeChapterTitles !== false) {
        bodyXml += `
          <w:p>
            <w:pPr><w:jc w:val="center"/><w:spacing w:before="600" w:after="400"/></w:pPr>
            <w:r><w:rPr><w:b/><w:sz w:val="36"/><w:szCs w:val="36"/></w:rPr><w:t>${escapeXml(chapter.title)}</w:t></w:r>
          </w:p>`
      }

      for (let s = 0; s < scenes.length; s++) {
        const scene = scenes[s]
        bodyXml += convertSceneToDocxXml(scene)
        if (s < scenes.length - 1) {
          bodyXml += `
            <w:p>
              <w:pPr><w:jc w:val="center"/><w:spacing w:before="240" w:after="240"/></w:pPr>
              <w:r><w:t>* * *</w:t></w:r>
            </w:p>`
        }
      }

      if (c < chapters.length - 1) {
        bodyXml += `<w:p><w:r><w:br w:type="page"/></w:r></w:p>`
      }
    }

    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyXml}
    <w:sectPr>
      <w:pgSz w:w="12240" w:h="15840"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/>
    </w:sectPr>
  </w:body>
</w:document>`
    zip.addFile('word/document.xml', Buffer.from(documentXml, 'utf-8'))

    await zip.writeZipPromise(outputPath)
  }

  private static async exportPrintHtml(
    project: ProjectData,
    chapters: Chapter[],
    options: ExportOptions,
    outputPath: string
  ): Promise<void> {
    const title = project.metadata.title || 'Untitled Book'
    const author = project.metadata.author || 'Anonymous'

    let chaptersHtml = ''
    for (let c = 0; c < chapters.length; c++) {
      const chapter = chapters[c]
      const scenes = (project.scenes[chapter.id] || []).sort((a, b) => a.order - b.order)

      chaptersHtml += '<section class="chapter">\n'
      if (options.includeChapterTitles !== false) {
        chaptersHtml += `  <h2 class="chapter-title">${escapeXml(chapter.title)}</h2>\n`
      }

      for (let s = 0; s < scenes.length; s++) {
        const scene = scenes[s]
        chaptersHtml += convertSceneToHtml(scene)
        if (s < scenes.length - 1) {
          chaptersHtml += '  <div class="scene-break">* * *</div>\n'
        }
      }
      chaptersHtml += '</section>\n'
    }

    const fullHtml = `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <title>${escapeXml(title)}</title>
  <style>
    @page {
      size: A4;
      margin: 25mm 20mm;
      @bottom-center {
        content: counter(page);
        font-family: Georgia, serif;
        font-size: 10pt;
      }
    }
    body {
      font-family: ${options.fontFamily === 'sans' ? 'system-ui, -apple-system, sans-serif' : 'Georgia, "Sitka Text", Charter, serif'};
      font-size: ${options.fontSizePt || 11}pt;
      line-height: ${options.lineSpacing || 1.8};
      color: #111;
      margin: 0;
      padding: 0;
    }
    .title-page {
      page-break-after: always;
      text-align: center;
      padding-top: 35%;
      min-height: 80vh;
    }
    .title-page h1 {
      font-size: 28pt;
      margin-bottom: 12pt;
      font-weight: 700;
      letter-spacing: -0.02em;
    }
    .title-page h2 {
      font-size: 14pt;
      font-weight: 400;
      color: #555;
    }
    .chapter {
      page-break-before: always;
    }
    .chapter:first-of-type {
      page-break-before: always;
    }
    .chapter-title {
      font-size: 18pt;
      font-weight: 700;
      text-align: center;
      margin-top: 40pt;
      margin-bottom: 30pt;
    }
    p {
      margin: 0 0 0.8em 0;
      text-indent: 1.5em;
      text-align: justify;
      hyphens: auto;
    }
    .scene-break {
      text-align: center;
      margin: 2em 0;
      letter-spacing: 0.5em;
      color: #555;
    }
    @media print {
      body {
        margin: 0;
      }
    }
  </style>
</head>
<body>
  <div class="title-page">
    <h1 class="book-title">${escapeXml(title)}</h1>
    ${author ? `<h2 class="book-author">${escapeXml(author)}</h2>` : ''}
  </div>
  ${chaptersHtml}
</body>
</html>`

    if (outputPath.toLowerCase().endsWith('.pdf')) {
      try {
        const { BrowserWindow } = await import('electron')
        if (BrowserWindow) {
          const win = new BrowserWindow({
            show: false,
            width: 800,
            height: 1100,
            webPreferences: { offscreen: true }
          })
          await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(fullHtml)}`)
          const pdfBuffer = await win.webContents.printToPDF({
            printBackground: true,
            pageSize: 'A5',
            margins: { top: 0.5, bottom: 0.5, left: 0.5, right: 0.5 }
          })
          win.destroy()
          await fs.promises.writeFile(outputPath, pdfBuffer)
          return
        }
      } catch {
        // Fallback to HTML if Electron GUI window is unavailable (e.g. headless unit tests)
      }
    }
    await AtomicFileService.writeAtomic(outputPath, fullHtml)
  }

}
