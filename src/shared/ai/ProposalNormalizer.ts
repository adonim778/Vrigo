/**
 * ProposalNormalizer.ts
 *
 * Universal, model-agnostic normalizer and extractor for AIActionProposal cards.
 * Works seamlessly across Qwen, Gemma, Gemini, OpenAI, Claude, and future LLMs.
 */

import { APP_TOOL_REGISTRY } from './AIAppControl'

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

export interface AIPermissions {
  allowDocumentEdit: boolean
  allowAppControl: boolean
}

export interface ProposalExtractionContext {
  isEditIntent?: boolean
  selectedText?: string
  sceneContent?: string
  userPrompt?: string
}

function generateRandomId(): string {
  return `act_${Math.random().toString(36).substring(2, 10)}`
}

/**
 * Clean trailing commas and minor syntax errors from LLM JSON strings
 */
function sanitizeJsonString(raw: string): string {
  let cleaned = raw.trim()
  // Remove markdown code fence markers if inside the string
  cleaned = cleaned.replace(/^```(?:action|json|text)?/i, '').replace(/```$/i, '').trim()
  // Remove trailing commas before closing braces/brackets
  cleaned = cleaned.replace(/,\s*([}\]])/g, '$1')
  return cleaned
}

export class ProposalNormalizer {
  /**
   * Robust natural language detection of Turkish & English text-editing intent.
   * Distinguishes pure conversational/analytical questions from requests to modify/enrich prose.
   */
  static detectEditIntent(message: string): boolean {
    if (!message || typeof message !== 'string') return false
    const trimmed = message.trim()
    if (!trimmed) return false

    // Pure conversational/analytical inquiries
    const PURE_ANALYSIS_REGEX = /^(?:bu\s+sahne\s+hakkında\s+ne\s+düşünüyorsun|burada\s+ne\s+anlatılıyor|sahneyi\s+analiz\s+et|karakter\s+analizi\s+yap|nasıl\s+buldun|sence\s+nasıl|fikrin\s+ne|görüşün\s+nedir|neden\s+böyle\s+oldu|ne\s+anlama\s+geliyor|kimdir|nasıl\s+biri|ne\s+demek\s+istiyor|yorumun\s+ne|hakkındaki\s+görüşün|değerlendirir\s+misin|eleştirir\s+misin)\??$/i
    if (PURE_ANALYSIS_REGEX.test(trimmed)) {
      return false
    }

    // Secondary analysis check: if it ends with inquiry and lacks explicit editing action verbs
    const INQUIRY_ONLY_REGEX = /(?:ne\s+düşünüyorsun|fikrin\s+ne|görüşün\s+nedir|nasıl\s+buldun|sence\s+nasıl)\??$/i
    const HAS_EXPLICIT_EDIT_IMPERATIVE = /(?:yeniden\s+yaz|değiştir|düzelt|düzenle|ekle|parlat|iyileştir|akıcı\s+yap|güçlendir|kısalt|genişlet)/i
    if (INQUIRY_ONLY_REGEX.test(trimmed) && !HAS_EXPLICIT_EDIT_IMPERATIVE.test(trimmed)) {
      return false
    }

    // 1. Direct editing action verbs and phrases (Turkish)
    const TR_ACTION_VERBS = /(?:düzelt|düzenle|akıcı\s*yap|akıcılaştır|kısalt|uzat|genişlet|parlat|cilala|iyileştir|geliştir|güçlendir|canlandır|zenginleştir|yeniden\s*yaz|baştan\s*yaz|değiştir|revize\s*et|tamamla|uygula|çevir|yerine\s*koy|yerine\s*yaz)/i

    // 2. Append & Continuation verbs (Turkish)
    const TR_APPEND_VERBS = /(?:devam\s*ekle|devamını\s*yaz|sonuna\s*ekle|devam\s*ettir|altına\s*ekle|ekleme\s*yap|devamını\s*getir|devam\s*et)/i

    // 3. Comparative stylistic adjectives with action (Turkish: "daha duygulu yap", "daha sert yaz")
    const TR_COMPARATIVE_STYLE = /(?:daha|biraz\s+daha)\s+(?:akıcı|edebi|vurucu|duygulu|sert|kırgın|mesafeli|sakin|gerilimli|şiirsel|doğal|etkileyici|güçlü|cesur|kararlı|derin|canlı|hızlı|yavaş|romantik|karanlık|hüzünlü|net|anlaşılır)\s*(?:yap|yaz|anlat|olsun|hale\s*getir|kıl|görünmesini\s*sağla|yapabilir\s*miyiz|yazabilir\s*misin)?/i

    // 4. Targeted changes (Turkish: "diyaloğu değiştir", "üslubu sertleştir", "burayı edebi yap")
    const TR_TARGETED_EDIT = /(?:diyaloğu|tepkisini|üslubu|tonu|anlatımı|cümleyi|paragrafı|kelimeleri|burayı|şurayı|metni|sahneyi)\s+(?:daha|biraz\s+daha|yeniden|farklı|başka|değiştir|düzelt|güçlendir|sertleştir|iyileştir|yaz)/i

    // 5. English edit intents
    const EN_EDIT_INTENT = /(?:rewrite|fix|polish|shorten|expand|continue|replace|edit|rephrase|enhance|improve|make\s+it\s+more|revise)/i

    return (
      TR_ACTION_VERBS.test(trimmed) ||
      TR_APPEND_VERBS.test(trimmed) ||
      TR_COMPARATIVE_STYLE.test(trimmed) ||
      TR_TARGETED_EDIT.test(trimmed) ||
      EN_EDIT_INTENT.test(trimmed)
    )
  }

  /**
   * Search for structured action or json code blocks, or raw JSON candidates
   */
  static extractJsonCandidate(text: string): { jsonStr: string; rawMatch: string; format: string } | null {
    if (!text || typeof text !== 'string') return null

    // 1. ```action ... ``` or ```vrigo_action ... ``` code fence (Highest priority)
    const actionFenceMatch = text.match(/```(?:action|vrigo_action)\s*([\s\S]*?)\s*```/i)
    if (actionFenceMatch) {
      return { jsonStr: actionFenceMatch[1], rawMatch: actionFenceMatch[0], format: 'action_fence' }
    }

    // 2. ```json ... ``` code fence
    const jsonFenceMatches = Array.from(text.matchAll(/```json\s*([\s\S]*?)\s*```/gi))
    for (const match of jsonFenceMatches) {
      const candidate = match[1].trim()
      // Verify that this json block represents an action proposal
      if (candidate.startsWith('{') && (
        candidate.includes('"action"') ||
        candidate.includes('"actionName"') ||
        candidate.includes('"suggested"') ||
        candidate.includes('"targetMode"')
      )) {
        return { jsonStr: candidate, rawMatch: match[0], format: 'json_fence' }
      }
    }

    // 3. Generic code fence containing action JSON: ``` ... ```
    const genericFenceMatches = Array.from(text.matchAll(/```(?:text|code|[a-zA-Z0-9_-]*)\s*(\{[\s\S]*?\})\s*```/gi))
    for (const match of genericFenceMatches) {
      const candidate = match[1].trim()
      if (
        candidate.includes('"action"') ||
        candidate.includes('"actionName"') ||
        candidate.includes('"suggested"') ||
        candidate.includes('"targetMode"')
      ) {
        return { jsonStr: candidate, rawMatch: match[0], format: 'generic_fence' }
      }
    }

    // 4. Raw unfenced JSON object: { "action": ... }
    const rawJsonRegex = /\{[\s\r\n]*"(?:action|actionName|targetMode|suggested)"[\s\S]*?\}/g
    let rawMatch: RegExpExecArray | null
    while ((rawMatch = rawJsonRegex.exec(text)) !== null) {
      // Find matching outer closing brace
      const startIndex = rawMatch.index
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
        const jsonSubstring = text.slice(startIndex, endIndex)
        return { jsonStr: jsonSubstring, rawMatch: jsonSubstring, format: 'raw_json' }
      }
    }

    return null
  }

  /**
   * Main normalizer method: parses structured blocks or uses heuristic fallback to guarantee
   * an AIActionProposal whenever the user intends a text edit, regardless of LLM used.
   */
  static normalizeProposal(
    text: string,
    permissions?: AIPermissions,
    context?: ProposalExtractionContext
  ): AIActionProposal | undefined {
    if (!text || typeof text !== 'string') return undefined

    // 1. Structured JSON candidate extraction
    const candidate = this.extractJsonCandidate(text)
    if (candidate) {
      try {
        const parsed = JSON.parse(sanitizeJsonString(candidate.jsonStr))
        const action = parsed.action || parsed.actionName || parsed.tool || parsed.type || (context?.userPrompt?.match(/(?:ekle|devam|append|continue)/i) ? 'append_text' : 'replace_text')
        const id = generateRandomId()

        // Document edit actions
        if (
          action === 'replace_text' ||
          action === 'rewrite' ||
          action === 'append_text' ||
          action === 'document_edit' ||
          parsed.suggested ||
          parsed.newText ||
          parsed.replacement
        ) {
          if (permissions && !permissions.allowDocumentEdit) {
            return undefined // Blocked by permission
          }

          const targetMode =
            parsed.targetMode ||
            (action === 'append_text' || action === 'append' ? 'append' : 'replace')

          const original =
            parsed.original ??
            parsed.originalText ??
            parsed.diff?.original ??
            parsed.before ??
            parsed.source ??
            context?.selectedText ??
            ''

          const suggested =
            parsed.suggested ??
            parsed.newText ??
            parsed.diff?.suggested ??
            parsed.after ??
            parsed.replacement ??
            parsed.content ??
            parsed.prose ??
            ''

          if (!suggested || !suggested.trim()) {
            return undefined
          }

          return {
            id,
            type: 'document_edit',
            actionName: action === 'append_text' ? 'append_text' : 'replace_text',
            description: parsed.description || parsed.title || parsed.summary || 'Metin Düzenleme Önerisi',
            parameters: parsed,
            targetMode,
            diff: {
              original: String(original).trim(),
              suggested: String(suggested).trim()
            },
            status: 'pending'
          }
        }

        // App control actions
        const toolDef = APP_TOOL_REGISTRY[action]
        if (action === 'create_scene' || action === 'app_action' || Boolean(toolDef)) {
          if (permissions && permissions.allowAppControl === false) {
            return undefined
          }
          return {
            id,
            type: 'app_action',
            actionName: action,
            category: parsed.category || toolDef?.category || 'story',
            description: parsed.description || toolDef?.descriptionTr || `Uygulama Eylemi: ${action}`,
            parameters: parsed.parameters || parsed,
            destructive: parsed.destructive ?? toolDef?.isDestructive ?? false,
            status: 'pending'
          }
        }
      } catch {
        // Syntax error in JSON; proceed to fallback if edit intent is active
      }
    }

    // 2. Heuristic Fallback Extraction:
    // If no valid action JSON block was found, but the user explicitly requested a text edit
    // and document edit permissions are granted, extract the proposed rewritten text from model's prose.
    if (context?.isEditIntent && permissions?.allowDocumentEdit !== false) {
      const fallbackProposal = this.extractFallbackProposal(text, context)
      if (fallbackProposal) {
        return fallbackProposal
      }
    }

    return undefined
  }

  /**
   * Fallback heuristic for models that output plain text prose without structured action JSON.
   */
  private static extractFallbackProposal(
    text: string,
    context: ProposalExtractionContext
  ): AIActionProposal | null {
    const trimmed = text.trim()
    if (!trimmed || trimmed.length < 15) return null

    // Determine targetMode from user prompt
    const isAppend = Boolean(context.userPrompt && /(?:ekle|devam|append|continue)/i.test(context.userPrompt))
    const targetMode = isAppend ? 'append' : 'replace'
    const actionName = isAppend ? 'append_text' : 'replace_text'

    let suggestedProse = ''

    // Pattern A: Text contains markdown blockquote: > prose
    const blockquoteLines = trimmed
      .split('\n')
      .filter((l) => l.trim().startsWith('>'))
      .map((l) => l.replace(/^>\s?/, ''))

    if (blockquoteLines.length > 0) {
      suggestedProse = blockquoteLines.join('\n').trim()
    }

    // Pattern B: Section headers like "### Yeni Metin", "**Önerilen Düzenleme:**", "İşte önerim:"
    if (!suggestedProse) {
      const headerMatch = trimmed.match(
        /(?:###?\s*(?:Yeni\s+Metin|Öneri|Düzenlenmiş\s+Metin|Yeni\s+Hali)|(?:\*\*|__)(?:Öneri|Düzenlenmiş\s+Metin|Yeni\s+Hali):?(?:\*\*|__)|(?:İşte\s+(?:sahnenin|yeni|önerilen)\s+hali:?))\s*\n+([\s\S]+)$/i
      )
      if (headerMatch && headerMatch[1].trim()) {
        suggestedProse = headerMatch[1].trim()
      }
    }

    // Pattern C: Conversational intro followed by double newline and prose paragraphs
    if (!suggestedProse) {
      const paragraphs = trimmed.split(/\n\s*\n/)
      if (paragraphs.length >= 2) {
        const firstP = paragraphs[0].trim()
        // If the first paragraph is an intro like "Elbette, sahneyi daha sert bir dille şu şekilde düzenledim:"
        if (
          firstP.length < 250 &&
          /(?:düzenledim|yazdım|uyarladım|hazırladım|önerim|aşağıdaki|şöyle|şekilde):?$/i.test(firstP)
        ) {
          suggestedProse = paragraphs.slice(1).join('\n\n').trim()
        }
      }
    }

    // Pattern D: Text inside quotes "..." if significantly long
    if (!suggestedProse) {
      const quoteMatch = trimmed.match(/["“]([\s\S]{30,})["”]/)
      if (quoteMatch) {
        suggestedProse = quoteMatch[1].trim()
      }
    }

    // Pattern E: Entire response is the rewritten prose
    if (!suggestedProse) {
      suggestedProse = trimmed
    }

    if (!suggestedProse || suggestedProse.length < 10) return null

    // Clean any residual raw fences from suggested prose
    suggestedProse = suggestedProse
      .replace(/^```[a-z]*\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim()

    return {
      id: generateRandomId(),
      type: 'document_edit',
      actionName,
      description: 'Metin Düzenleme Önerisi',
      parameters: { fallback: true },
      targetMode,
      diff: {
        original: (context.selectedText || '').trim(),
        suggested: suggestedProse
      },
      status: 'pending'
    }
  }

  /**
   * Strip action blocks (fences or raw JSON) from model response so the chat message bubble
   * only displays clean, conversational explanation without technical syntax leaking into UI.
   */
  static stripActionBlocks(text: string): string {
    if (!text || typeof text !== 'string') return ''

    let cleaned = text

    // 1. Remove ```action ... ``` or ```vrigo_action ... ``` blocks
    cleaned = cleaned.replace(/```(?:action|vrigo_action)[\s\S]*?(?:```|$)/gi, '')

    // 2. Remove ```json ... ``` blocks IF they contain action proposals
    cleaned = cleaned.replace(/```json\s*\{[\s\S]*?"(?:action|actionName|suggested|targetMode)"[\s\S]*?\}\s*(?:```|$)/gi, '')

    // 3. Remove generic fences containing action proposals
    cleaned = cleaned.replace(/```(?:text|code|[a-zA-Z0-9_-]*)\s*\{[\s\S]*?"(?:action|actionName|suggested|targetMode)"[\s\S]*?\}\s*(?:```|$)/gi, '')

    // 4. Remove unfenced raw JSON blocks with action markers
    cleaned = cleaned.replace(/\{[\s\r\n]*"(?:action|actionName)"[\s\S]*?"(?:suggested|description|original)"[\s\S]*?\}/gi, '')

    return cleaned.trim()
  }
}
