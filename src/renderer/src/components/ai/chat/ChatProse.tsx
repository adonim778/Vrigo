import React, { useMemo } from 'react'

/**
 * Small, dependency-free markdown renderer for assistant replies.
 * Renders to React nodes only (never raw HTML). Supports paragraphs, headings, ordered/unordered
 * lists, blockquotes, fenced code, rules, inline bold / italic / code, and — for fiction —
 * em-dash dialogue lines.
 */

type Block =
  | { kind: 'p'; lines: string[] }
  | { kind: 'h'; level: number; text: string }
  | { kind: 'ul'; items: string[] }
  | { kind: 'ol'; items: string[] }
  | { kind: 'quote'; lines: string[] }
  | { kind: 'code'; text: string }
  | { kind: 'hr' }
  | { kind: 'dialogue'; lines: string[] }

function parseBlocks(src: string): Block[] {
  const lines = src.replace(/\r\n/g, '\n').split('\n')
  const blocks: Block[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    if (!trimmed) { i++; continue }

    if (trimmed.startsWith('```')) {
      const buf: string[] = []
      i++
      while (i < lines.length && !lines[i].trim().startsWith('```')) buf.push(lines[i++])
      i++ // closing fence (or EOF while streaming)
      blocks.push({ kind: 'code', text: buf.join('\n') })
      continue
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) { blocks.push({ kind: 'hr' }); i++; continue }

    const h = trimmed.match(/^(#{1,4})\s+(.*)$/)
    if (h) { blocks.push({ kind: 'h', level: h[1].length, text: h[2] }); i++; continue }

    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = []
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) items.push(lines[i++].trim().replace(/^[-*•]\s+/, ''))
      blocks.push({ kind: 'ul', items })
      continue
    }

    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = []
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) items.push(lines[i++].trim().replace(/^\d+[.)]\s+/, ''))
      blocks.push({ kind: 'ol', items })
      continue
    }

    if (trimmed.startsWith('>')) {
      const buf: string[] = []
      while (i < lines.length && lines[i].trim().startsWith('>')) buf.push(lines[i++].trim().replace(/^>\s?/, ''))
      blocks.push({ kind: 'quote', lines: buf })
      continue
    }

    if (/^[—–]\s*\S/.test(trimmed)) {
      const buf: string[] = []
      while (i < lines.length && /^[—–]\s*\S/.test(lines[i].trim())) buf.push(lines[i++].trim())
      blocks.push({ kind: 'dialogue', lines: buf })
      continue
    }

    const buf: string[] = []
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('```') &&
      !/^(#{1,4})\s+/.test(lines[i].trim()) &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+[.)]\s+/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith('>') &&
      !/^[—–]\s*\S/.test(lines[i].trim())
    ) {
      buf.push(lines[i++])
    }
    blocks.push({ kind: 'p', lines: buf })
  }

  return blocks
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const out: React.ReactNode[] = []
  const re = /(`[^`\n]+`|\*\*[^*\n]+\*\*|(?<![*\w])\*[^*\n]+\*(?![*\w])|(?<![_\w])_[^_\n]+_(?![_\w]))/g
  let last = 0
  let m: RegExpExecArray | null
  let n = 0
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index))
    const tok = m[0]
    const key = `${keyPrefix}-${n++}`
    if (tok.startsWith('`')) out.push(<code key={key}>{tok.slice(1, -1)}</code>)
    else if (tok.startsWith('**')) out.push(<strong key={key}>{tok.slice(2, -2)}</strong>)
    else out.push(<em key={key}>{tok.slice(1, -1)}</em>)
    last = m.index + tok.length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

export const ChatProse: React.FC<{ text: string; streaming?: boolean }> = ({ text, streaming }) => {
  const blocks = useMemo(() => parseBlocks(text), [text])

  return (
    <div className={`vc-prose${streaming ? ' vc-streaming-caret' : ''}`}>
      {blocks.map((b, bi) => {
        const k = `b${bi}`
        switch (b.kind) {
          case 'h':
            return b.level <= 2 ? <h3 key={k}>{renderInline(b.text, k)}</h3> : <h4 key={k}>{renderInline(b.text, k)}</h4>
          case 'ul':
            return <ul key={k}>{b.items.map((it, ii) => <li key={ii}>{renderInline(it, `${k}-${ii}`)}</li>)}</ul>
          case 'ol':
            return <ol key={k}>{b.items.map((it, ii) => <li key={ii}>{renderInline(it, `${k}-${ii}`)}</li>)}</ol>
          case 'quote':
            return <blockquote key={k}>{b.lines.map((l, li) => <div key={li}>{renderInline(l, `${k}-${li}`)}</div>)}</blockquote>
          case 'code':
            return <pre key={k}><code>{b.text}</code></pre>
          case 'hr':
            return <hr key={k} />
          case 'dialogue':
            return (
              <div key={k}>
                {b.lines.map((l, li) => <div key={li} className="vc-dialogue">{renderInline(l, `${k}-${li}`)}</div>)}
              </div>
            )
          default:
            return (
              <p key={k}>
                {b.lines.map((l, li) => (
                  <React.Fragment key={li}>
                    {li > 0 && <br />}
                    {renderInline(l, `${k}-${li}`)}
                  </React.Fragment>
                ))}
              </p>
            )
        }
      })}
    </div>
  )
}
