/**
 * EntityNormalizer.ts
 *
 * Universal, model-agnostic normalizer and extractor for AIEntityProposal cards
 * (Character and Location creation, filling, enrichment, and batch detection).
 * Works across Qwen, Gemma, Gemini, OpenAI, Claude, and all LLMs.
 */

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

export interface EntityIntentResult {
  isEntityIntent: boolean
  entityType?: 'character' | 'location'
  operation?: 'create' | 'update' | 'fill' | 'enrich'
  targetName?: string
  isBatchFill?: boolean
  onlyNameProvided?: boolean
}

export interface EntityExtractionContext {
  userPrompt?: string
  sceneContent?: string
  intent?: EntityIntentResult
}

export interface ExistingEntityRef {
  id: string
  name: string
  [key: string]: any
}

function generateRandomId(): string {
  return `ent_${Math.random().toString(36).substring(2, 10)}`
}

function toTurkishLower(str: string): string {
  return str ? str.toLocaleLowerCase('tr-TR').trim() : ''
}

/**
 * Clean trailing commas and formatting quirks from LLM JSON strings
 */
function sanitizeJsonString(raw: string): string {
  let cleaned = raw.trim()
  // Strip fences
  cleaned = cleaned.replace(/^```(?:entity|character|location|json|text)?\s*/i, '').replace(/\s*```$/i, '').trim()
  // Strip trailing commas before closing braces/brackets
  cleaned = cleaned.replace(/,\s*([}\]])/g, '$1')
  return cleaned
}

// Canonical Character field keys in Vrigo
export const VALID_CHARACTER_FIELDS = new Set([
  'role',
  'aliases',
  'description',
  'age',
  'occupation',
  'appearance',
  'personality',
  'background',
  'goals',
  'fears',
  'characterArc',
  'notes',
  'tags'
])

// Canonical Location field keys in Vrigo
export const VALID_LOCATION_FIELDS = new Set([
  'type',
  'description',
  'atmosphere',
  'importantObjects',
  'residents',
  'notes',
  'tags'
])

export class EntityNormalizer {
  /**
   * Natural language intent detection for Character and Location card operations.
   * Accurately rejects pure analytical / conversational inquiries so normal chat is never hijacked.
   */
  static detectEntityIntent(message: string): EntityIntentResult {
    if (!message || typeof message !== 'string') {
      return { isEntityIntent: false }
    }
    const trimmed = message.trim()
    if (!trimmed) {
      return { isEntityIntent: false }
    }

    // 1. PURE CONVERSATIONAL / ANALYTICAL INQUIRIES MUST NEVER BE ENTITY INTENT
    const PURE_ANALYSIS_REGEX = /^(?:bu\s+(?:karakter|mekan|sahne|durum)\s+hakkında\s+ne\s+düşünüyorsun|sence\s+.*(?:nasıl|biri|kimdir|güvenilir\s*mi|mantıklı\s*mı)|.*(?:motivasyonu|ilişkisi|gelişimi|hakkındaki\s+görüşün)\s+(?:nasıl|mantıklı\s*mı|ne|nedir)|mekanın\s+atmosferi\s+nasıl|karakter(?:leri|\s+analizi)?\s+analiz\s+et|yorumun\s+ne|fikrin\s+ne|nasıl\s+buldun|değerlendirir\s+misin|eleştirir\s+misin)\??$/i
    if (PURE_ANALYSIS_REGEX.test(trimmed)) {
      return { isEntityIntent: false }
    }

    const INQUIRY_ONLY_REGEX = /(?:ne\s+düşünüyorsun|fikrin\s+ne|görüşün\s+nedir|nasıl\s+buldun|sence\s+nasıl|nasıl\s+biri)\??$/i
    const HAS_EXPLICIT_CARD_VERB = /(?:kartı?\s*(?:oluştur|aç|ekle|doldur|dök|güncelle|kaydet)|karakter\s+(?:oluştur|yarat|ekle|doldur)|mekan\s+(?:oluştur|yarat|ekle|doldur))/i
    if (INQUIRY_ONLY_REGEX.test(trimmed) && !HAS_EXPLICIT_CARD_VERB.test(trimmed)) {
      return { isEntityIntent: false }
    }

    // 2. BATCH FILL INTENT ("Karakterleri doldur", "Tespit edilen karakterleri doldur")
    const BATCH_FILL_REGEX = /(?:(?:tespit\s+edilen\s+|mevcut\s+|tüm\s+)?karakterleri\s+(?:kartlara?\s+)?doldur|karakter\s+kartlarını\s+doldur|karakterleri\s+(?:metinden\s+)?çıkar|fill\s+characters|extract\s+characters|batch\s+fill\s+characters)/i
    if (BATCH_FILL_REGEX.test(trimmed)) {
      return {
        isEntityIntent: true,
        entityType: 'character',
        operation: 'fill',
        isBatchFill: true
      }
    }

    // 3. EXPLICIT LOCATION CREATION / FILL (Evaluated first to avoid name matching against 'mekan ekle')
    // e.g. "Yeni mekan: Eski Tren Garı", "Bir mekan kartı oluştur: Sisli Orman", "Sisli Orman adında bir mekan ekle"
    const LOC_CREATE_REGEX = /(?:(?:yeni\s+(?:bir\s+)?)?mekan\s+(?:kartı\s+)?(?:oluştur|yarat|ekle|aç|doldur)|yeni\s+mekan:\s*([A-ZÇĞİÖŞÜ][\p{L}\s]+)|mekan:\s*([A-ZÇĞİÖŞÜ][\p{L}\s]+)|create\s+(?:a\s+)?location|add\s+(?:a\s+)?location)/iu
    if (LOC_CREATE_REGEX.test(trimmed)) {
      let nameMatch = trimmed.match(/(?:yeni\s+mekan:\s*|mekan:\s*|mekan\s+kartı\s+oluştur:\s*|mekan\s+ekle:\s*)([A-ZÇĞİÖŞÜ][\p{L}\s]+)/u)
      if (!nameMatch) {
        nameMatch = trimmed.match(/([A-ZÇĞİÖŞÜ][\p{L}]+(?:\s+[A-ZÇĞİÖŞÜ][\p{L}]+)?)\s+(?:isminde|adında|adlı)\s+(?:bir\s+)?mekan/u)
      }
      return {
        isEntityIntent: true,
        entityType: 'location',
        operation: 'create',
        targetName: nameMatch ? nameMatch[1].trim() : undefined
      }
    }

    // 4. EXPLICIT CHARACTER CREATION / ADDITION
    // e.g. "Ahmet isminde bir karakter oluştur", "29 yaşında gazeteci Mert'i ekle", "Yeni karakter: Elif"
    const CHAR_CREATE_REGEX = /(?:(?:yeni\s+(?:bir\s+)?)?karakter\s+(?:kartı\s+)?(?:oluştur|yarat|ekle|aç)|(?:(?:isminde|adında|adlı)\s+)?(?:bir\s+)?karakter\s+(?:oluştur|yarat|ekle)|karakter\s+kartı:\s*([A-ZÇĞİÖŞÜ][\p{L}\s]+)|yeni\s+karakter:\s*([A-ZÇĞİÖŞÜ][\p{L}\s]+)|[A-ZÇĞİÖŞÜ][\p{L}]+['’]?(?:i|ı|u|ü|yi|yı|yu|yü)?\s+(?:karakter\s+olarak\s+)?ekle|create\s+(?:a\s+)?character|add\s+(?:a\s+)?character)/iu
    if (CHAR_CREATE_REGEX.test(trimmed)) {
      // Extract target name if available
      let nameMatch = trimmed.match(/(?:(?:isminde|adında|adlı)\s+(?:bir\s+)?|yeni\s+karakter:\s*|karakter:\s*|karakteri\s+ekle:\s*)([A-ZÇĞİÖŞÜ][\p{L}]+(?:\s+[A-ZÇĞİÖŞÜ][\p{L}]+)?)/u)
      if (!nameMatch) {
        // e.g. "Ahmet isminde bir karakter oluştur"
        nameMatch = trimmed.match(/^([A-ZÇĞİÖŞÜ][\p{L}]+(?:\s+[A-ZÇĞİÖŞÜ][\p{L}]+)?)\s+(?:isminde|adında|adlı)\s+bir\s+karakter/u)
      }
      if (!nameMatch) {
        // e.g. "Mert'i ekle"
        nameMatch = trimmed.match(/([A-ZÇĞİÖŞÜ][\p{L}]+)['’]?(?:i|ı|u|ü|yi|yı|yu|yü)?\s+(?:karakter\s+olarak\s+)?ekle/u)
      }

      // Check if user ONLY provided a name without attributes
      const hasSpecificAttributes = /(?:\d+\s+yaş|yaşında|mesleği|gözlü|saçlı|boylu|özelliği|rolü|kişilik)/i.test(trimmed)
      const targetName = nameMatch ? nameMatch[1].trim() : undefined

      return {
        isEntityIntent: true,
        entityType: 'character',
        operation: 'create',
        targetName,
        onlyNameProvided: !hasSpecificAttributes
      }
    }

    // 5. CHARACTER CARD FILL / EXTRACTION FROM CONTEXT
    // e.g. "Mert'in karakter kartını metinden doldur", "Bu sahnedeki Elif'i karakter kartına dök", "Elif'in özelliklerini çıkar"
    const CHAR_FILL_REGEX = /(?:karakter\s+kartını\s+(?:metinden\s+)?doldur|karakter\s+kartına\s+dök|özelliklerini\s+(?:çıkar|kartına\s+yaz)|fill\s+character\s+card|extract\s+character)/i
    if (CHAR_FILL_REGEX.test(trimmed)) {
      const nameMatch = trimmed.match(/([A-ZÇĞİÖŞÜ][\p{L}]+)['’]?(?:in|ın|un|ün|nin|nın|nun|nün|i|ı|u|ü|e|a)?\s+(?:karakter\s+kartını|özelliklerini|karakterine)/u)
      return {
        isEntityIntent: true,
        entityType: 'character',
        operation: 'fill',
        targetName: nameMatch ? nameMatch[1].trim() : undefined
      }
    }

    return { isEntityIntent: false }
  }

  /**
   * Search and extract JSON string candidates from LLM response for entities.
   */
  static extractEntityCandidates(text: string): { jsonStr: string; rawMatch: string; format: string }[] {
    if (!text || typeof text !== 'string') return []
    const results: { jsonStr: string; rawMatch: string; format: string }[] = []

    // 1. ```entity ... ``` code fence (Highest priority)
    const entityFences = Array.from(text.matchAll(/```entity\s*([\s\S]*?)\s*```/gi))
    for (const m of entityFences) {
      results.push({ jsonStr: m[1], rawMatch: m[0], format: 'entity_fence' })
    }

    // 2. ```character ... ``` or ```location ... ``` code fences
    const specificFences = Array.from(text.matchAll(/```(?:character|location)\s*([\s\S]*?)\s*```/gi))
    for (const m of specificFences) {
      results.push({ jsonStr: m[1], rawMatch: m[0], format: 'specific_fence' })
    }

    // 3. ```json ... ``` code fence containing entity keys
    const jsonFences = Array.from(text.matchAll(/```json\s*([\s\S]*?)\s*```/gi))
    for (const m of jsonFences) {
      const candidate = m[1].trim()
      if (
        candidate.includes('"entityType"') ||
        candidate.includes('"character"') ||
        candidate.includes('"location"') ||
        candidate.includes('"fields"') ||
        candidate.includes('"occupation"') ||
        candidate.includes('"appearance"') ||
        candidate.includes('"atmosphere"')
      ) {
        results.push({ jsonStr: candidate, rawMatch: m[0], format: 'json_fence' })
      }
    }

    // 4. Raw JSON object or array matching entity markers (if fences not found)
    if (results.length === 0) {
      // Check for array [ { ... } ]
      const rawArrayRegex = /\[\s*\{[\s\S]*?"(?:entityType|name)"[\s\S]*?\}\s*\]/g
      let arrayMatch: RegExpExecArray | null
      while ((arrayMatch = rawArrayRegex.exec(text)) !== null) {
        const startIndex = arrayMatch.index
        let bracketCount = 0
        let endIndex = -1
        for (let i = startIndex; i < text.length; i++) {
          if (text[i] === '[') bracketCount++
          else if (text[i] === ']') {
            bracketCount--
            if (bracketCount === 0) {
              endIndex = i + 1
              break
            }
          }
        }
        if (endIndex !== -1) {
          const substr = text.slice(startIndex, endIndex)
          results.push({ jsonStr: substr, rawMatch: substr, format: 'raw_array' })
        }
      }

      // Check for single raw JSON object { "entityType": ... } or { "name": ... }
      if (results.length === 0) {
        const rawObjRegex = /\{[\s\r\n]*"(?:entityType|name)"[\s\S]*?\}/g
        let objMatch: RegExpExecArray | null
        while ((objMatch = rawObjRegex.exec(text)) !== null) {
          const startIndex = objMatch.index
          let braceCount = 0
          let endIndex = -1
          for (let i = startIndex; i < text.length; i++) {
            if (text[i] === '{') braceCount++
            else if (text[i] === '}') {
              braceCount--
              if (braceCount === 0) {
                endIndex = i + 1
                break
              }
            }
          }
          if (endIndex !== -1) {
            const substr = text.slice(startIndex, endIndex)
            if (
              substr.includes('"entityType"') ||
              substr.includes('"fields"') ||
              substr.includes('"occupation"') ||
              substr.includes('"appearance"') ||
              substr.includes('"atmosphere"')
            ) {
              results.push({ jsonStr: substr, rawMatch: substr, format: 'raw_object' })
            }
          }
        }
      }
    }

    return results
  }

  /**
   * Main normalizer method. Parses, validates, enriches, and resolves conflicts
   * for Character & Location proposals from model output.
   */
  static normalizeEntityProposals(
    rawText: string,
    existingCharacters: ExistingEntityRef[] = [],
    existingLocations: ExistingEntityRef[] = [],
    context: EntityExtractionContext = {}
  ): AIEntityProposal[] {
    if (!rawText || typeof rawText !== 'string') return []

    const candidates = this.extractEntityCandidates(rawText)
    const proposals: AIEntityProposal[] = []

    for (const cand of candidates) {
      try {
        const sanitized = sanitizeJsonString(cand.jsonStr)
        const parsed = JSON.parse(sanitized)

        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            const prop = this.processSingleProposalObject(item, existingCharacters, existingLocations, context)
            if (prop) proposals.push(prop)
          }
        } else if (parsed && typeof parsed === 'object') {
          // If wrapped in { entities: [ ... ] } or { proposals: [ ... ] }
          if (Array.isArray(parsed.entities)) {
            for (const item of parsed.entities) {
              const prop = this.processSingleProposalObject(item, existingCharacters, existingLocations, context)
              if (prop) proposals.push(prop)
            }
          } else if (Array.isArray(parsed.characters)) {
            for (const item of parsed.characters) {
              const prop = this.processSingleProposalObject({ ...item, entityType: 'character' }, existingCharacters, existingLocations, context)
              if (prop) proposals.push(prop)
            }
          } else if (Array.isArray(parsed.locations)) {
            for (const item of parsed.locations) {
              const prop = this.processSingleProposalObject({ ...item, entityType: 'location' }, existingCharacters, existingLocations, context)
              if (prop) proposals.push(prop)
            }
          } else {
            const prop = this.processSingleProposalObject(parsed, existingCharacters, existingLocations, context)
            if (prop) proposals.push(prop)
          }
        }
      } catch (err) {
        // Continue to other candidates
      }
    }

    // Heuristic Fallback: If no valid JSON proposal was extracted, but user had explicit intent
    if (proposals.length === 0 && context.intent?.isEntityIntent) {
      const fallbackProposal = this.fallbackExtractFromProse(rawText, existingCharacters, existingLocations, context)
      if (fallbackProposal) {
        proposals.push(fallbackProposal)
      }
    }

    return proposals
  }

  /**
   * Validate, normalize, and detect conflicts for a single entity proposal object.
   */
  private static processSingleProposalObject(
    rawObj: any,
    existingCharacters: ExistingEntityRef[],
    existingLocations: ExistingEntityRef[],
    context: EntityExtractionContext
  ): AIEntityProposal | null {
    if (!rawObj || typeof rawObj !== 'object') return null

    // Determine entity type
    let entityType: 'character' | 'location' = 'character'
    if (
      rawObj.entityType === 'location' ||
      rawObj.type === 'location' ||
      rawObj.atmosphere ||
      rawObj.importantObjects
    ) {
      entityType = 'location'
    } else if (
      rawObj.entityType === 'character' ||
      rawObj.type === 'character' ||
      rawObj.role ||
      rawObj.occupation ||
      rawObj.appearance ||
      rawObj.personality
    ) {
      entityType = 'character'
    } else if (context.intent?.entityType) {
      entityType = context.intent.entityType
    }

    // Determine Name
    let name = (rawObj.name || rawObj.title || rawObj.characterName || rawObj.locationName || '').trim()
    if (!name && context.intent?.targetName) {
      name = context.intent.targetName
    }
    if (!name) return null // Name is strictly required

    // Gather Fields
    const rawFields = rawObj.fields && typeof rawObj.fields === 'object' ? rawObj.fields : rawObj
    const validKeys = entityType === 'character' ? VALID_CHARACTER_FIELDS : VALID_LOCATION_FIELDS
    const fields: Record<string, any> = {}

    for (const [key, val] of Object.entries(rawFields)) {
      if (key === 'name' || key === 'entityType' || key === 'operation' || key === 'id' || key === 'status') continue
      if (validKeys.has(key) && val !== null && val !== undefined && val !== '') {
        fields[key] = typeof val === 'string' ? val.trim() : val
      }
    }

    // CRITICAL: Strictly prevent hallucination when user only gave a name
    // e.g. "Ahmet isminde bir karakter oluştur" with no context text
    if (
      context.intent?.onlyNameProvided &&
      (!context.sceneContent || context.sceneContent.trim().length === 0)
    ) {
      // Remove hallucinated physical and personal attributes
      delete fields.age
      delete fields.occupation
      delete fields.appearance
      delete fields.personality
      delete fields.background
      delete fields.goals
      delete fields.fears
      delete fields.characterArc
    }

    // Description fallback
    const description = (rawObj.description || fields.description || '').trim()

    // Determine operation and match with existing entities
    let operation: 'create' | 'update' | 'fill' | 'enrich' = rawObj.operation || 'create'
    let entityId: string | undefined = rawObj.entityId || rawObj.id

    const existingList = entityType === 'character' ? existingCharacters : existingLocations
    const nameLower = toTurkishLower(name)
    const existingMatch = existingList.find((e) => toTurkishLower(e.name) === nameLower)

    const conflicts: AIEntityConflict[] = []

    if (existingMatch) {
      entityId = existingMatch.id
      operation = operation === 'create' ? 'update' : operation

      // Detect conflicts between existing entity and proposed fields
      for (const [field, proposedVal] of Object.entries(fields)) {
        const existingVal = existingMatch[field]
        if (
          existingVal !== undefined &&
          existingVal !== null &&
          String(existingVal).trim().length > 0
        ) {
          const strExist = String(existingVal).trim()
          const strProp = String(proposedVal).trim()
          if (strExist.toLowerCase() !== strProp.toLowerCase()) {
            conflicts.push({
              field,
              existingValue: strExist,
              proposedValue: strProp,
              reason: `Mevcut kartta "${strExist}" yazıyor, metinden "${strProp}" önerildi.`
            })
          }
        }
      }
    }

    // Clean and validate evidence
    const evidence: AIEntityEvidence[] = []
    if (Array.isArray(rawObj.evidence)) {
      for (const ev of rawObj.evidence) {
        if (ev && typeof ev === 'object' && ev.field && ev.value) {
          evidence.push({
            field: String(ev.field),
            value: String(ev.value),
            sourceText: ev.sourceText ? String(ev.sourceText).trim() : undefined,
            confidence: typeof ev.confidence === 'number' ? ev.confidence : 1.0
          })
        }
      }
    }

    // Auto-extract source evidence from sceneContent if empty
    if (evidence.length === 0 && context.sceneContent) {
      const sceneText = context.sceneContent
      for (const [field, val] of Object.entries(fields)) {
        if (typeof val === 'string' && val.length > 2 && val.length < 80) {
          const idx = sceneText.toLowerCase().indexOf(val.toLowerCase())
          if (idx !== -1) {
            const start = Math.max(0, idx - 40)
            const end = Math.min(sceneText.length, idx + val.length + 40)
            evidence.push({
              field,
              value: val,
              sourceText: sceneText.slice(start, end).replace(/\n+/g, ' ').trim(),
              confidence: 0.95
            })
          }
        }
      }
    }

    return {
      id: generateRandomId(),
      entityType,
      operation,
      entityId,
      name,
      description: description || undefined,
      fields,
      evidence: evidence.length > 0 ? evidence : undefined,
      conflicts: conflicts.length > 0 ? conflicts : undefined,
      status: 'pending'
    }
  }

  /**
   * Fallback extractor for models that emit key-value lists or bullet points
   * instead of structured JSON code blocks.
   */
  private static fallbackExtractFromProse(
    prose: string,
    existingCharacters: ExistingEntityRef[],
    existingLocations: ExistingEntityRef[],
    context: EntityExtractionContext
  ): AIEntityProposal | null {
    const trimmed = prose.trim()
    let entityType: 'character' | 'location' = 'character'
    if (context.intent?.entityType) {
      entityType = context.intent.entityType
    } else if (/mekan|atmosfer/i.test(trimmed)) {
      entityType = 'location'
    }

    // Extract Name
    let name = context.intent?.targetName || ''
    if (!name) {
      const nameMatch = trimmed.match(/(?:İsim|Ad|Karakter|Mekan|Name):\s*([^\n\r*]+)/i)
      if (nameMatch) {
        name = nameMatch[1].trim()
      }
    }
    if (!name) return null

    const fields: Record<string, any> = {}

    // Character key patterns (supports both colon and parenthetical mentions e.g. "yaşı (29)")
    const FIELD_PATTERNS: Record<string, RegExp> = {
      age: /(?:Yaş|Age|yaşı)\s*(?::|\()\s*([^\n\r*)]+)/i,
      occupation: /(?:Meslek|İş|Occupation|mesleği)\s*(?::|\()\s*([^\n\r*)]+)/i,
      role: /(?:Rol|Role|rolü)\s*(?::|\()\s*([^\n\r*)]+)/i,
      appearance: /(?:Görünüm|Dış Görünüş|Fiziksel Özellikler|Appearance|görünüşü)\s*(?::|\()\s*([^\n\r*)]+)/i,
      personality: /(?:Kişilik|Karakter Özellikleri|Mizaç|Personality|kişiliği)\s*(?::|\()\s*([^\n\r*)]+)/i,
      background: /(?:Geçmiş|Arka Plan|Background|geçmişi)\s*(?::|\()\s*([^\n\r*)]+)/i,
      goals: /(?:Hedef|Amaç|Goals|amaçları|hedefi)\s*(?::|\()\s*([^\n\r*)]+)/i,
      fears: /(?:Korku|Fears|korkuları)\s*(?::|\()\s*([^\n\r*)]+)/i,
      type: /(?:Mekan Türü|Tür|Type|türü)\s*(?::|\()\s*([^\n\r*)]+)/i,
      atmosphere: /(?:Atmosfer|Hava|Atmosphere|atmosferi)\s*(?::|\()\s*([^\n\r*)]+)/i,
      importantObjects: /(?:Önemli Objeler|Nesneler|Objects|önemli eşyalar)\s*(?::|\()\s*([^\n\r*)]+)/i
    }

    for (const [key, regex] of Object.entries(FIELD_PATTERNS)) {
      const m = trimmed.match(regex)
      if (m && m[1].trim()) {
        fields[key] = m[1].trim().replace(/^[-*•\s]+/, '').replace(/\)$/, '')
      }
    }

    return this.processSingleProposalObject(
      {
        entityType,
        name,
        fields
      },
      existingCharacters,
      existingLocations,
      context
    )
  }

  /**
   * Remove ```entity ... ```, ```character ... ```, ```location ... ```, and
   * any raw entity JSON blocks so the chat bubble displays clean text.
   */
  static stripEntityBlocks(text: string): string {
    if (!text || typeof text !== 'string') return ''

    let cleaned = text

    // 1. Remove ```entity ... ``` blocks
    cleaned = cleaned.replace(/```entity[\s\S]*?(?:```|$)/gi, '')

    // 2. Remove ```character ... ``` and ```location ... ``` blocks
    cleaned = cleaned.replace(/```(?:character|location)[\s\S]*?(?:```|$)/gi, '')

    // 3. Remove ```json ... ``` blocks IF they contain entity proposals
    cleaned = cleaned.replace(
      /```json\s*(?:\{|\[)[\s\S]*?"(?:entityType|character|location|atmosphere|importantObjects|occupation)"[\s\S]*?(?:\}|\])\s*(?:```|$)/gi,
      ''
    )

    // 4. Remove unfenced raw JSON blocks with entity markers
    cleaned = cleaned.replace(/\{[\s\r\n]*"entityType"[\s\S]*?"fields"[\s\S]*?\}/gi, '')
    cleaned = cleaned.replace(/\[\s*\{[\s\r\n]*"entityType"[\s\S]*?\}\s*\]/gi, '')

    return cleaned.trim()
  }
}
