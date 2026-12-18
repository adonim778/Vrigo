import { FEMALE_NAMES, MALE_NAMES, UNISEX_NAMES } from '../wheels/turkishNames'

export interface CandidateCharacter {
  name: string
  matchedWord: string
  snippet: string
  index: number
}

export function toTurkishLower(str: string): string {
  return str.toLocaleLowerCase('tr-TR')
}

// Universal Stopwords and Common Turkish Non-Person Nouns / Temporal Words
export const NON_NAME_STOPWORDS = new Set([
  // Turkish pronouns & demonstratives
  'bir', 'bu', 'o', 'şu', 'her', 'hiç', 'ben', 'sen', 'biz', 'siz', 'onlar',
  'bana', 'sana', 'ona', 'bize', 'size', 'onlara', 'beni', 'seni', 'onu', 'bizi', 'sizi', 'onları',
  'benim', 'senin', 'onun', 'bizim', 'sizin', 'onların', 'kendim', 'kendisi', 'kendi', 'kendileri',
  // Turkish conjunctions & particles
  'ama', 'fakat', 'lakin', 'ancak', 'çünkü', 'eğer', 'madem', 'hatta', 'yoksa', 'oysa', 'halbuki',
  've', 'veya', 'ile', 'ki', 'de', 'da', 'diye', 'gibi', 'kadar', 'için', 'göre', 'karşı', 'doğru',
  // Turkish adverbs & interrogatives
  'sonra', 'önce', 'şimdi', 'daha', 'böyle', 'şöyle', 'nasıl', 'neden', 'niçin', 'niye', 'nerede',
  'nereden', 'nereye', 'ne', 'kim', 'hangi', 'kaç', 'artık', 'yine', 'tekrar', 'henüz', 'zaten',
  'belki', 'tamam', 'peki', 'tabii', 'elbette', 'evet', 'hayır', 'asla', 'sakın', 'hemen', 'birden',
  // Turkish temporal words & days
  'sabah', 'akşam', 'gece', 'öğle', 'gündüz', 'bugün', 'dün', 'yarın', 'gün', 'ay', 'yıl', 'saat',
  'dakika', 'saniye', 'zaman', 'vakit', 'an', 'şafak', 'geceyarısı', 'öğleden', 'ikindi',
  'pazar', 'pazartesi', 'salı', 'çarşamba', 'perşembe', 'cuma', 'cumartesi',
  // Food & meals
  'kahvaltı', 'öğün', 'yemek', 'aş', 'çorba', 'ekmek', 'çay', 'kahve',
  // Turkish common inanimate nouns & concepts that might match homograph names
  'kapı', 'pencere', 'masa', 'sandalye', 'oda', 'ev', 'sokak', 'cadde', 'şehir', 'yol', 'duvar',
  'tavan', 'yer', 'ışık', 'ses', 'hava', 'su', 'rüzgar', 'deniz', 'gökyüzü', 'ayna', 'bardak',
  'kitap', 'defter', 'kalem', 'kağıt', 'telefon', 'çanta', 'ceket', 'palto', 'gömlek',
  'gül', 'çiçek', 'ağaç', 'orman', 'toprak', 'kaya', 'demir', 'altın', 'gümüş',
  // Turkish generic person words
  'adam', 'kadın', 'çocuk', 'insan', 'insanlar', 'biri', 'birisi', 'kimse', 'hepsi', 'herkes',
  'şey', 'şeyler', 'kişi', 'ahali', 'millet',
  // Turkish quantifiers & state words
  'çok', 'az', 'biraz', 'fazla', 'bütün', 'tüm', 'bazı', 'başka', 'diğer', 'öteki',
  'var', 'yok', 'oldu', 'olur', 'olan', 'olacak', 'olmuş', 'idi', 'imiş', 'ise'
])

// Common Turkish noun suffixes (sorted by length descending)
export const TURKISH_NOUN_SUFFIXES = [
  'ndan', 'nden', 'ndaki', 'ndeki', 'ların', 'lerin', 'larda', 'lerde',
  'lardan', 'lerden', 'larıyla', 'leriyle', 'sından', 'sinden', 'sında', 'sinde',
  'sına', 'sine', 'sını', 'sini', 'nın', 'nin', 'nun', 'nün', 'dan', 'den',
  'tan', 'ten', 'nda', 'nde', 'yla', 'yle', 'lar', 'ler', 'ya', 'ye', 'yı',
  'yi', 'yu', 'yü', 'ın', 'in', 'un', 'ün', 'da', 'de', 'ta', 'te', 'la',
  'le', 'na', 'ne', 'nı', 'ni', 'a', 'e', 'ı', 'i', 'u', 'ü'
]

// Pre-build default database name map
let cachedDbMap: Map<string, string> | null = null

export function getNameDatabase(customNames: string[] = []): Map<string, string> {
  if (!cachedDbMap) {
    cachedDbMap = new Map<string, string>()
    for (const item of FEMALE_NAMES) {
      const norm = toTurkishLower(item.name.trim())
      if (!NON_NAME_STOPWORDS.has(norm)) {
        cachedDbMap.set(norm, item.name.trim())
      }
    }
    for (const item of MALE_NAMES) {
      const norm = toTurkishLower(item.name.trim())
      if (!NON_NAME_STOPWORDS.has(norm)) {
        cachedDbMap.set(norm, item.name.trim())
      }
    }
    for (const item of UNISEX_NAMES) {
      const norm = toTurkishLower(item.name.trim())
      if (!NON_NAME_STOPWORDS.has(norm)) {
        cachedDbMap.set(norm, item.name.trim())
      }
    }
  }

  if (customNames.length === 0) {
    return cachedDbMap
  }

  const combined = new Map(cachedDbMap)
  for (const name of customNames) {
    const trimmed = name.trim()
    const norm = toTurkishLower(trimmed)
    if (norm.length >= 2 && !NON_NAME_STOPWORDS.has(norm)) {
      combined.set(norm, trimmed)
    }
  }
  return combined
}

/**
 * Detects candidate characters strictly using the Vrigo name database.
 * Non-name words like "Kahvaltı", "Sabah", "Pazar" are NEVER returned as candidates.
 * Supports Turkish proper noun suffixes (e.g. "Merve'nin", "Merveye", "Ahmet'e").
 */
export function detectCandidateCharacters(
  text: string,
  existingCharacterNames: string[] = [],
  customNames: string[] = []
): CandidateCharacter[] {
  if (!text || text.trim().length === 0) return []

  const dbMap = getNameDatabase(customNames)
  const registeredSet = new Set(
    existingCharacterNames.map((name) => toTurkishLower(name.trim()))
  )

  const candidates: CandidateCharacter[] = []
  const seenCandidateNames = new Set<string>()

  // Matches words starting with an uppercase Turkish letter
  // May contain internal apostrophe e.g. Merve'nin, Ahmet'e
  const wordRegex = /(?:^|[^\p{L}\d'’‘])([A-ZÇĞİÖŞÜ][\p{L}'’‘]*)/gu

  let match: RegExpExecArray | null
  while ((match = wordRegex.exec(text)) !== null) {
    const rawMatched = match[1]
    const cleanWord = rawMatched.replace(/['’‘]+$/, '').trim()
    if (!cleanWord || cleanWord.length < 2) continue

    let matchedCandidate: string | null = null

    // 1. If word contains an apostrophe, extract base stem
    if (/['’‘]/.test(cleanWord)) {
      const parts = cleanWord.split(/['’‘]/)
      const baseStem = parts[0].trim()
      const baseLower = toTurkishLower(baseStem)

      if (dbMap.has(baseLower) && !NON_NAME_STOPWORDS.has(baseLower)) {
        matchedCandidate = dbMap.get(baseLower)!
      }
    } else {
      // 2. Exact match in name database
      const wordLower = toTurkishLower(cleanWord)
      if (dbMap.has(wordLower) && !NON_NAME_STOPWORDS.has(wordLower)) {
        matchedCandidate = dbMap.get(wordLower)!
      } else {
        // 3. Suffix stripping for unhyphenated Turkish declensions (e.g. Merveye, Mervenin)
        for (const suffix of TURKISH_NOUN_SUFFIXES) {
          if (wordLower.endsWith(suffix)) {
            const stem = wordLower.slice(0, -suffix.length)
            if (stem.length >= 3 && dbMap.has(stem) && !NON_NAME_STOPWORDS.has(stem)) {
              matchedCandidate = dbMap.get(stem)!
              break
            }
          }
        }
      }
    }

    if (!matchedCandidate) continue

    const candidateLower = toTurkishLower(matchedCandidate)

    // Skip if already in Story Bible registered characters
    if (registeredSet.has(candidateLower)) continue

    // Skip if already captured in this scan
    if (seenCandidateNames.has(candidateLower)) continue
    seenCandidateNames.add(candidateLower)

    // Compute snippet around match for evidence context
    const matchIndex = match.index + (match[0].length - rawMatched.length)
    const start = Math.max(0, matchIndex - 45)
    const end = Math.min(text.length, matchIndex + rawMatched.length + 45)
    const snippet = text.slice(start, end).replace(/\n+/g, ' ').trim()

    candidates.push({
      name: matchedCandidate,
      matchedWord: cleanWord,
      snippet,
      index: matchIndex
    })
  }

  return candidates
}
