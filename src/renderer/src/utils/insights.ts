import type { Character, Chapter, ProjectData, Scene } from '../types'

/* Everything here is plain text analysis: no network, no AI. */

export const toLower = (s: string) => s.toLocaleLowerCase('tr-TR')

export const countWords = (text: string) => (text ? text.trim().split(/\s+/).filter(Boolean).length : 0)

export function orderedChapters(project: ProjectData): Chapter[] {
  return [...project.chapters].sort((a, b) => a.order - b.order)
}

export function orderedScenes(project: ProjectData, chapterId: string): Scene[] {
  return [...(project.scenes[chapterId] || [])].sort((a, b) => a.order - b.order)
}

// Scenes are replaced (not mutated) when edited, so an unchanged scene object keeps its cached count
// and only the scene being typed in is recounted.
const sceneWordCache = new WeakMap<object, { body: string; words: number }>()

export function totalWords(project: ProjectData | null): number {
  if (!project) return 0
  let n = 0
  for (const list of Object.values(project.scenes)) {
    for (const s of list) {
      const body = s.body || ''
      const hit = sceneWordCache.get(s)
      if (hit && hit.body === body) { n += hit.words; continue }
      const words = countWords(body)
      sceneWordCache.set(s, { body, words })
      n += words
    }
  }
  return n
}

/* ───────────── Writing log (daily words, streaks) ───────────── */

export interface WritingLog {
  days: Record<string, number>
  last: number
}

export const dayKey = (d: Date = new Date()) => {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

const logKey = (projectId: string) => `vrigo_writing_log_${projectId}`

export function readLog(projectId: string): WritingLog {
  try {
    const raw = localStorage.getItem(logKey(projectId))
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && parsed.days) return { days: parsed.days, last: Number(parsed.last) || 0 }
    }
  } catch {
    /* corrupt log just starts over */
  }
  return { days: {}, last: -1 }
}

/** Adds the words written since the last check to today. Deleting never subtracts from the day. */
export function recordWords(projectId: string, total: number): WritingLog {
  const log = readLog(projectId)
  if (log.last < 0) {
    log.last = total
  } else if (total !== log.last) {
    const delta = total - log.last
    if (delta > 0 && delta < 20000) {
      const k = dayKey()
      log.days[k] = (log.days[k] || 0) + delta
    }
    log.last = total
  }
  try {
    localStorage.setItem(logKey(projectId), JSON.stringify(log))
  } catch {
    /* storage full */
  }
  return log
}

/** Words written per day across every book on this computer. */
export function readAllLogs(): Record<string, number> {
  const days: Record<string, number> = {}
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key || !key.startsWith('vrigo_writing_log_')) continue
      const parsed = JSON.parse(localStorage.getItem(key) || '{}')
      for (const [day, n] of Object.entries(parsed.days || {})) days[day] = (days[day] || 0) + Number(n || 0)
    }
  } catch {
    /* an unreadable log is skipped */
  }
  return days
}

export function streaks(days: Record<string, number>): { current: number; best: number } {
  const has = (d: Date) => (days[dayKey(d)] || 0) > 0
  const cursor = new Date()
  if (!has(cursor)) cursor.setDate(cursor.getDate() - 1)
  let current = 0
  while (has(cursor)) {
    current++
    cursor.setDate(cursor.getDate() - 1)
  }
  const keys = Object.keys(days).filter((k) => days[k] > 0).sort()
  let best = 0
  let run = 0
  let prev: Date | null = null
  for (const k of keys) {
    const d = new Date(`${k}T00:00:00`)
    if (prev && Math.round((d.getTime() - prev.getTime()) / 86400000) === 1) run++
    else run = 1
    best = Math.max(best, run)
    prev = d
  }
  return { current, best: Math.max(best, current) }
}

/* ───────────── Text statistics ───────────── */

const STOP = new Set(
  (
    'bir bu şu ve ile ama fakat çünkü için gibi kadar daha çok en de da mi mı mu mü ne ki ya veya ise ben sen o biz siz onlar ' +
    'bana sana ona bize size onlara beni seni onu bizi sizi onları benim senin onun bizim sizin onların kendi her hiç hep ' +
    'şey sonra önce artık bile ancak yine hala hâlâ belki sadece tam çok az olan oldu olarak olduğu olduğunu oluyor var yok ' +
    'diye dedi dedim dedin demek diyor böyle şöyle öyle burada orada şimdi zaman gibi ise değil değildi idi imiş ' +
    'the and was for that with his her had you not but she him they are this from have been what were their there'
  ).split(' ')
)

export interface TextStats {
  words: number
  sentences: number
  avgSentence: number
  longSentences: number
  dialogueRatio: number
  readingMinutes: number
  topWords: Array<{ word: string; count: number }>
  topStarters: Array<{ word: string; count: number }>
}

export function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?…])\s+(?=[A-ZÇĞİÖŞÜ“"'—-])/u)
    .map((s) => s.trim())
    .filter(Boolean)
}

/** `ignore` holds words that are expected to repeat (character names) and would otherwise top every list. */
export function analyseText(text: string, ignore: Iterable<string> = []): TextStats {
  const skip = new Set<string>()
  for (const n of ignore) for (const part of toLower(n).split(/\s+/)) if (part.length > 1) skip.add(part)
  const words = countWords(text)
  const sentences = splitSentences(text)
  const lengths = sentences.map(countWords)
  const avg = lengths.length ? lengths.reduce((a, b) => a + b, 0) / lengths.length : 0

  // Dialogue = paragraphs opened by a dash or a quote, plus quoted runs.
  let dialogueWords = 0
  for (const para of text.split(/\n+/)) {
    const t = para.trim()
    if (/^[—–-]\s?\S/.test(t) || /^["“«]/.test(t)) dialogueWords += countWords(t)
    else {
      const quoted = t.match(/[“"«][^”"»]{3,}[”"»]/g)
      if (quoted) dialogueWords += quoted.reduce((a, q) => a + countWords(q), 0)
    }
  }

  const freq = new Map<string, number>()
  for (const raw of toLower(text).match(/[\p{L}’']+/gu) || []) {
    const w = raw.replace(/[’']/g, '')
    if (w.length < 4 || STOP.has(w) || skip.has(w)) continue
    freq.set(w, (freq.get(w) || 0) + 1)
  }
  const topWords = [...freq.entries()]
    .filter(([, c]) => c >= 3)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 14)
    .map(([word, count]) => ({ word, count }))

  const starters = new Map<string, number>()
  for (const s of sentences) {
    const first = toLower(s.replace(/^[—–\-“"«\s]+/, '').split(/\s+/)[0] || '').replace(/[^\p{L}]/gu, '')
    if (first.length > 1 && !skip.has(first)) starters.set(first, (starters.get(first) || 0) + 1)
  }
  const topStarters = [...starters.entries()]
    .filter(([, c]) => c >= 4)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([word, count]) => ({ word, count }))

  return {
    words,
    sentences: sentences.length,
    avgSentence: avg,
    longSentences: lengths.filter((l) => l > 35).length,
    dialogueRatio: words ? Math.min(1, dialogueWords / words) : 0,
    readingMinutes: Math.max(1, Math.ceil(words / 225)),
    topWords,
    topStarters
  }
}

/* ───────────── Character mentions ───────────── */

export function characterNames(c: Character): string[] {
  const names = [c.name, ...(c.aliases || [])].map((n) => n.trim()).filter((n) => n.length > 1)
  // First name alone is how most prose refers to someone.
  const first = c.name.trim().split(/\s+/)[0]
  if (first && first.length > 2 && !names.includes(first)) names.push(first)
  return [...new Set(names)]
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function mentionCount(text: string, c: Character): number {
  const names = characterNames(c)
  if (names.length === 0 || !text) return 0
  // Turkish suffixes follow the name ("Ayşe'nin", "Ayşe'ye"), so only the left edge is a boundary.
  const re = new RegExp(`(?<![\\p{L}])(?:${names.map(escapeRe).join('|')})`, 'giu')
  return (text.match(re) || []).length
}

/* ───────────── Rule-based consistency ───────────── */

const COLORS: Record<string, string[]> = {
  mavi: ['mavi', 'lacivert', 'gök'],
  yeşil: ['yeşil', 'zümrüt'],
  kahverengi: ['kahverengi', 'kahve', 'ela', 'bal rengi'],
  siyah: ['siyah', 'kara', 'simsiyah', 'kömür'],
  gri: ['gri', 'kurşuni', 'gümüş'],
  sarı: ['sarı', 'altın'],
  kızıl: ['kızıl', 'kumral', 'ateş'],
  beyaz: ['beyaz', 'bembeyaz', 'kar gibi'],
  kestane: ['kestane']
}

function colorsIn(text: string): string[] {
  const low = toLower(text)
  const out: string[] = []
  for (const [family, words] of Object.entries(COLORS)) {
    if (words.some((w) => new RegExp(`(?<![\\p{L}])${escapeRe(w)}`, 'iu').test(low))) out.push(family)
  }
  return out
}

export interface ConsistencyIssue {
  id: string
  characterId: string
  characterName: string
  chapterId: string
  sceneId: string
  sceneTitle: string
  kind: 'eye' | 'hair' | 'age'
  expected: string
  found: string
  sentence: string
}

export function findConsistencyIssues(project: ProjectData): ConsistencyIssue[] {
  const issues: ConsistencyIssue[] = []
  const characters = project.characters || []
  for (const chapter of orderedChapters(project)) {
    for (const scene of orderedScenes(project, chapter.id)) {
      const sentences = splitSentences(scene.body || '')
      for (const c of characters) {
        const names = characterNames(c)
        if (names.length === 0) continue
        const nameRe = new RegExp(`(?<![\\p{L}])(?:${names.map(escapeRe).join('|')})`, 'iu')
        const eyeSet = c.eyeColor ? colorsIn(c.eyeColor) : []
        const hairSet = c.hairColor ? colorsIn(c.hairColor) : []
        const ageNum = c.age ? parseInt(String(c.age).replace(/\D/g, ''), 10) : NaN
        for (const sentence of sentences) {
          if (!nameRe.test(sentence)) continue
          const low = toLower(sentence)
          if (eyeSet.length && /göz/u.test(low)) {
            const found = colorsIn(sentence)
            if (found.length && !found.some((f) => eyeSet.includes(f))) {
              issues.push({ id: `${scene.id}-${c.id}-eye-${issues.length}`, characterId: c.id, characterName: c.name, chapterId: chapter.id, sceneId: scene.id, sceneTitle: scene.title, kind: 'eye', expected: c.eyeColor || '', found: found.join(', '), sentence })
            }
          }
          if (hairSet.length && /saç/u.test(low)) {
            const found = colorsIn(sentence)
            if (found.length && !found.some((f) => hairSet.includes(f))) {
              issues.push({ id: `${scene.id}-${c.id}-hair-${issues.length}`, characterId: c.id, characterName: c.name, chapterId: chapter.id, sceneId: scene.id, sceneTitle: scene.title, kind: 'hair', expected: c.hairColor || '', found: found.join(', '), sentence })
            }
          }
          if (Number.isFinite(ageNum)) {
            const m = low.match(/(\d{1,3})\s*(?:yaşında|yaşındaki|yaşlarında)/u)
            if (m && parseInt(m[1], 10) !== ageNum) {
              issues.push({ id: `${scene.id}-${c.id}-age-${issues.length}`, characterId: c.id, characterName: c.name, chapterId: chapter.id, sceneId: scene.id, sceneTitle: scene.title, kind: 'age', expected: String(ageNum), found: m[1], sentence })
            }
          }
        }
      }
    }
  }
  return issues
}

/* ───────────── Draft markers ───────────── */

export interface Marker {
  id: string
  chapterId: string
  chapterTitle: string
  sceneId: string
  sceneTitle: string
  text: string
  kind: 'note' | 'todo'
}

export function findMarkers(project: ProjectData): Marker[] {
  const out: Marker[] = []
  for (const chapter of orderedChapters(project)) {
    for (const scene of orderedScenes(project, chapter.id)) {
      const body = scene.body || ''
      const re = /\[\[([^\]]{1,240})\]\]|(?:^|\s)(TODO|YAPILACAK|KONTROL)\s*[:：]\s*([^\n.!?]{1,200})/gimu
      let m: RegExpExecArray | null
      while ((m = re.exec(body))) {
        out.push({
          id: `${scene.id}-${m.index}`,
          chapterId: chapter.id,
          chapterTitle: chapter.title,
          sceneId: scene.id,
          sceneTitle: scene.title,
          text: (m[1] || m[3] || '').trim(),
          kind: m[1] ? 'note' : 'todo'
        })
      }
    }
  }
  return out
}

/* ───────────── Paragraph diff (version comparison) ───────────── */

export type DiffOp = { type: 'same' | 'add' | 'del'; text: string }

export function diffParagraphs(before: string, after: string): DiffOp[] {
  const a = before.split(/\n+/).map((p) => p.trim()).filter(Boolean)
  const b = after.split(/\n+/).map((p) => p.trim()).filter(Boolean)
  const n = a.length
  const m = b.length
  if (n * m > 4_000_000) {
    return [...a.map((text) => ({ type: 'del' as const, text })), ...b.map((text) => ({ type: 'add' as const, text }))]
  }
  const lcs: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1))
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
    }
  }
  const out: DiffOp[] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ type: 'same', text: a[i] })
      i++
      j++
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      out.push({ type: 'del', text: a[i++] })
    } else {
      out.push({ type: 'add', text: b[j++] })
    }
  }
  while (i < n) out.push({ type: 'del', text: a[i++] })
  while (j < m) out.push({ type: 'add', text: b[j++] })
  return out
}

/* ───────────── Read aloud (browser speech, works offline) ───────────── */

let speaking = false

export function isSpeaking() {
  return speaking
}

export function stopSpeaking() {
  speaking = false
  try {
    window.speechSynthesis?.cancel()
  } catch {
    /* no speech engine */
  }
}

export function speak(text: string, lang: string, onEnd?: () => void): boolean {
  const synth = window.speechSynthesis
  if (!synth || !text.trim()) return false
  stopSpeaking()
  const chunks = splitSentences(text).reduce<string[]>((acc, s) => {
    const last = acc[acc.length - 1]
    if (last && last.length + s.length < 220) acc[acc.length - 1] = `${last} ${s}`
    else acc.push(s)
    return acc
  }, [])
  const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()))
  speaking = true
  chunks.forEach((chunk, i) => {
    const u = new SpeechSynthesisUtterance(chunk)
    u.lang = lang
    if (voice) u.voice = voice
    u.rate = 0.95
    if (i === chunks.length - 1) {
      u.onend = () => {
        speaking = false
        onEnd?.()
      }
    }
    u.onerror = () => {
      speaking = false
    }
    synth.speak(u)
  })
  return true
}
