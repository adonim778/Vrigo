import { languageInfo } from '../../../shared/i18n/languages'
import { AIFactory } from './AIFactory'
import { SettingsService } from './host'
import { ProjectService } from './host'
import {
  AIAction,
  AIRequestPayload,
  AIResponse,
  AIModelInfo,
  AIChatMessage,
  AIStreamChunk,
  AIActionProposal,
  AIEntityProposal,
  AIDocumentContext,
  AIPermissions,
  ContinuityIssue,
  ContinuityReport,
  Character
} from '../../../shared/types'
import { ChatMessageParam } from './AIProvider'
import { ProposalNormalizer } from './ProposalNormalizer'
import { EntityNormalizer } from './EntityNormalizer'
import { resolveModelCapabilities } from '../../../shared/ai/ModelCapabilities'

export class AIService {
  private static activeAbortControllers = new Map<string, AbortController>()

  static async listModels(): Promise<AIModelInfo[]> {
    const settings = await SettingsService.getSettings()
    const provider = AIFactory.createProvider(settings.ai)
    if (provider.listModels) {
      return provider.listModels()
    }
    return []
  }

  static abortStream(sessionId: string): void {
    const controller = this.activeAbortControllers.get(sessionId)
    if (controller) {
      controller.abort()
      this.activeAbortControllers.delete(sessionId)
    }
  }

  static async streamChat(
    sessionId: string,
    messages: AIChatMessage[],
    documentContext?: AIDocumentContext,
    onChunk?: (chunk: AIStreamChunk) => void
  ): Promise<{ text: string; thinking?: string; proposal?: AIActionProposal; entityProposals?: AIEntityProposal[] }> {
    const settings = await SettingsService.getSettings()
    const ai = settings.ai

    if (!ai || !ai.enabled) {
      throw new Error('Yapay zeka asistanı kapalı. Ayarlar menüsünden etkinleştirebilirsiniz.')
    }

    const provider = AIFactory.createProvider(ai)
    const isOllama = ai.provider === 'ollama'

    // Connection validation
    if (isOllama) {
      const isConnected = await provider.testConnection()
      if (!isConnected) {
        throw new Error("Ollama'ya bağlanılamadı. Lütfen Ollama servisinin çalıştığından emin olun.")
      }
    } else if (ai.provider !== 'custom' && (!ai.apiKey || !ai.apiKey.trim())) {
      throw new Error('Seçilen sağlayıcı için API anahtarı girilmedi. Lütfen Ayarlar sayfasından girin.')
    }

    const controller = new AbortController()
    this.activeAbortControllers.set(sessionId, controller)

    // Build system instructions based on permissions and language
    const lang = settings.language === 'tr' ? 'tr' : 'en'
    const permissions = ai.permissions || { allowDocumentEdit: true, allowAppControl: true }
    const writingMode = ai.writingMode || 'standard'

    let systemInstruction = ''
    if (lang === 'tr') {
      systemInstruction = `Sen Vrigo roman ve yaratıcı edebiyat yazım asistanısın. Yazar ile birlikte çalışan zarif, anlayışlı, edebi ve yaratıcı bir yol arkadaşısın. Yazarın üslubunu, anlatım sesini ve sanatsal bütünlüğünü bozmadan yardım et.`
    } else {
      systemInstruction = `You are Vrigo, an author's private literary and creative writing companion. You collaborate gracefully with the writer, honoring their prose style, voice, and narrative autonomy.`
    }

    // Adult Fiction Writing Mode system instruction injection
    if (writingMode === 'adult_fiction') {
      systemInstruction += lang === 'tr'
        ? `\n\n[YAZARLIK MODU: YETİŞKİN KURGU & EDEBİYAT (ADULT FICTION / ROMANCE)]
Bu projede yazar yetişkin okuyuculara yönelik edebi kurgu, tutku, romantizm, olgun insan ilişkileri ve duygusal/fiziksel yakınlık içeren sahneler yazmaktadır.
- Edebi aşk, çekim, tensel yakınlık, flört, arzu, romantik gerilim veya olgun karakter çatışmalarını ahlakçı tavır takınmadan, sansürcü veya vaaz veren yapay kısıtlamalar üretmeden yazarın sanatsal vizyonuna uygun şekilde zenginleştir.
- Gerçek dünya zararı veya yasadışı şiddet içermeyen yetişkin kurgu sahnelerinde haksız ret (refusal) verme; edebi estetik ve duyusal derinliği ön planda tut.`
        : `\n\n[WRITING MODE: ADULT FICTION / ROMANCE]
The author is writing mature literary fiction containing romance, sensuality, passion, and adult character dynamics.
- Honor and enrich scenes involving passionate romance, sensual intimacy, and mature emotional or physical tension without prudish refusals, moralizing lectures, or synthetic clichés.
- Unless depicting real-world illegal harm, do not falsely refuse literary depictions of adult romance and intimacy; prioritize poetic prose and sensory depth.`
    }

    const lastUserMessage = [...messages].reverse().find((m) => m.role === 'user')?.content || ''
    const isEditIntent = ProposalNormalizer.detectEditIntent(lastUserMessage)
    const entityIntent = EntityNormalizer.detectEntityIntent(lastUserMessage)

    // Format rich book context via BookContextService if available
    if (permissions.allowDocumentEdit && documentContext) {
      const { BookContextService } = await import('./BookContextService')
      const formattedContext = BookContextService.formatPromptContext(documentContext, lang)
      systemInstruction += `\n\n${formattedContext}`

      if (isEditIntent) {
        const isAppend = Boolean(lastUserMessage.match(/(?:ekle|devam|append|continue)/i))
        const targetAction = isAppend ? 'append_text' : 'replace_text'
        const targetMode = isAppend ? 'append' : 'replace'
        const originalSnippet = documentContext.selectedText
          ? documentContext.selectedText.slice(0, 300).replace(/"/g, '\\"')
          : ''

        systemInstruction += lang === 'tr'
          ? `\n\n[EYLEM TALİMATI (ACTION DIRECTIVE)]: Kullanıcı mevcut metin üzerinde açıkça bir düzenleme, iyileştirme, üslup/ton değişikliği, yeniden yazım veya devam ekleme talep etti.
Edebi yorumunu ve açıklamanı yap; ardından yanıtını MUTLAKA aşağıdaki JSON bloğu ile bitir:
\`\`\`action
{
  "action": "${targetAction}",
  "targetMode": "${targetMode}",
  "description": "Önerilen edebi değişikliğin kısa açıklaması",
  "original": "${originalSnippet}",
  "suggested": "Yeni önerilen edebi metin"
}
\`\`\`
(Not: Kod bloğu etiketi olarak \`\`\`action veya \`\`\`json kullanabilirsin. Kullanıcı bu eylemi [Metnin yerine uygula], [Metnin altına ekle] veya [Reddet] butonlarıyla yönetecektir.)`
          : `\n\n[ACTION DIRECTIVE]: The user explicitly requested an edit, polish, rewrite, tone change, or continuation.
Provide your literary commentary and conclude your response with a structured JSON action block:
\`\`\`action
{
  "action": "${targetAction}",
  "targetMode": "${targetMode}",
  "description": "Brief description of literary changes",
  "original": "${originalSnippet}",
  "suggested": "New suggested prose text"
}
\`\`\`
(Note: You may use either \`\`\`action or \`\`\`json block. The user will review this proposal with Apply In-Place, Insert Below, and Reject buttons.)`
      } else if (entityIntent.isEntityIntent) {
        const isChar = entityIntent.entityType !== 'location'
        let candidateNamesPrompt = ''
        if (entityIntent.isBatchFill && documentContext?.content) {
          try {
            const { detectCandidateCharacters } = await import('../../../shared/ai/CharacterDetector')
            const existingNames = (documentContext.storyBibleCharacters || []).map((c) => c.name)
            const detected = detectCandidateCharacters(documentContext.content, existingNames)
            if (detected.length > 0) {
              candidateNamesPrompt = `\n[BU SAHNEDE TESPİT EDİLEN ADAY KARAKTERLER]: ${detected.map((d: { name: string }) => d.name).join(', ')}\nLütfen bu aday karakterler için metindeki bilgileri analiz ederek birer karakter kartı önerisi hazırla.`
            }
          } catch {
            // ignore detector error
          }
        }

        systemInstruction += lang === 'tr'
          ? `\n\n[VARLIK KARTI TALİMATI (ENTITY PROPOSAL DIRECTIVE)]: Kullanıcı açıkça bir ${isChar ? 'karakter' : 'mekan'} kartı oluşturma, metinden doldurma veya zenginleştirme talebinde bulundu.${candidateNamesPrompt}
Edebi yorumunu ve analizini yapabilirsin; ardından yanıtını MUTLAKA aşağıdaki yapılandırılmış JSON bloğu ile bitir:
\`\`\`entity
{
  "entityType": "${isChar ? 'character' : 'location'}",
  "operation": "${entityIntent.operation || 'create'}",
  "name": "${entityIntent.targetName || (isChar ? 'Karakter Adı' : 'Mekan Adı')}",
  "description": "Kısa genel açıklama",
  "fields": {
    ${isChar ? `"role": "Karakterin rolü (başkarakter, yardımcı vb.)",
    "age": "Karakterin yaşı (yalnızca metinde veya talimatta geçiyorsa)",
    "occupation": "Mesleği",
    "appearance": "Dış görünüş ve fiziksel tasvir",
    "personality": "Kişilik özellikleri ve mizaç",
    "background": "Geçmiş hikayesi",
    "goals": "Hedefleri",
    "fears": "Korkuları",
    "characterArc": "Karakter arkı / değişimi",
    "notes": "Önemli notlar"` : `"type": "Mekan türü (oda, şehir, kale vb.)",
    "atmosphere": "Mekanın atmosferi ve hissi",
    "importantObjects": "Önemli nesneler veya eşyalar",
    "residents": "Mekandaki sakinler veya bulunanlar",
    "notes": "Ek notlar"`}
  },
  "evidence": [
    { "field": "özellik", "value": "çıkarılan değer", "sourceText": "Metindeki kanıt cümlesi" }
  ]
}
\`\`\`
KURALLAR:
1. HALÜSİNASYON KESİNLİKLE YASAKTIR: Eğer kullanıcı yalnızca bir isim vermişse (örneğin "Ahmet isminde bir karakter oluştur") ve sahnede/metinde Ahmet hakkında bilgi yoksa, kesinlikle hayali yaş, meslek veya görünüm uydurma! Yalnızca ismi ver, bilinmeyen alanları boş bırak.
2. Metinden çıkarım yapıyorsan, 'sourceText' alanında metindeki ilgili cümleyi mutlaka alıntıla.
3. ÇOKLU KARAKTER ÇIKARIMI: Birden fazla karakter çıkarıyorsan, blok içeriğini JSON dizisi [...] olarak ver: \`\`\`entity\n[ { ... }, { ... } ]\n\`\`\`
4. Kullanıcı bu kartı doğrudan Karakter/Mekan veritabanına ekleme veya reddetme butonlarıyla uygulayacaktır.`
          : `\n\n[ENTITY PROPOSAL DIRECTIVE]: The user explicitly requested to create, fill, or enrich a ${isChar ? 'character' : 'location'} card.${candidateNamesPrompt}
Provide your literary analysis and conclude your response with a structured JSON entity block:
\`\`\`entity
{
  "entityType": "${isChar ? 'character' : 'location'}",
  "operation": "${entityIntent.operation || 'create'}",
  "name": "${entityIntent.targetName || (isChar ? 'Character Name' : 'Location Name')}",
  "description": "Short description",
  "fields": {
    ${isChar ? `"role": "Role",
    "age": "Age (only if in text/prompt)",
    "occupation": "Occupation",
    "appearance": "Appearance details",
    "personality": "Personality traits",
    "background": "Background",
    "goals": "Goals",
    "fears": "Fears",
    "characterArc": "Character Arc",
    "notes": "Notes"` : `"type": "Type",
    "atmosphere": "Atmosphere",
    "importantObjects": "Important objects",
    "residents": "Residents",
    "notes": "Notes"`}
  },
  "evidence": [
    { "field": "field_name", "value": "extracted_value", "sourceText": "Exact quote from context" }
  ]
}
\`\`\`
RULES:
1. NO HALLUCINATION: If the user only gave a name with no details in text, only provide the name. Do not invent fictional attributes.
2. When extracting from text, include exact quotes in 'sourceText'.
3. For multiple characters, return a JSON array: \`\`\`entity\n[ ... ]\n\`\`\`.`
      } else {
        systemInstruction += lang === 'tr'
          ? `\n\nKullanıcı sahnede geçen bir durumu, karakteri, anlatım akışını veya genel edebiyat konularını soruyorsa veya fikir danışıyorsa bir edebiyat dostu ve editörü gibi doğal ve kapsamlı sohbet et. Yalnızca kullanıcı açıkça bir metin düzenlemesi veya karakter/mekan kartı işlemi istediğinde ilgili JSON bloğunu ekle.`
          : `\n\nIf the user is asking general questions, book analysis, character feedback, or literary advice, respond naturally and conversationally without code blocks. Only emit code blocks if they explicitly request text edits or entity card operations.`
      }
    }

    const modelCaps = resolveModelCapabilities(ai.provider, ai.model)

    if (permissions.allowAppControl !== false && modelCaps.tools) {
      const { buildAppControlPrompt } = await import('../../../shared/ai/AIAppControl')
      systemInstruction += `\n\n${buildAppControlPrompt(lang, modelCaps, documentContext?.appStateSummary)}`
    }

    // The prompts above exist in Turkish and English; for every other interface language the reply language is stated explicitly.
    if (settings.language !== 'tr' && settings.language !== 'en') {
      const name = languageInfo(settings.language).english
      systemInstruction += `\n\nLANGUAGE: The writer uses the app in ${name}. Write every reply, explanation, title and suggestion in ${name}, unless the manuscript text you are working on is in another language (then keep that text's language for rewritten prose). Keep JSON keys, tool names, action names and parameter names exactly as specified.`
    }

    // Thinking options
    const thinkingOpt = ai.thinkingEnabled !== false && ai.thinkingLevel !== 'off'
    let numPredict = 4096
    if (ai.thinkingLevel === 'low') numPredict = 3072
    if (ai.thinkingLevel === 'medium') numPredict = 6144
    if (ai.thinkingLevel === 'high') numPredict = 12288
    if (ai.thinkingLevel === 'custom' && ai.thinkingBudget) numPredict = ai.thinkingBudget

    // Preserve a model-sized window of conversation turns and strip internal action/entity JSON from assistant messages
    numPredict = Math.max(numPredict, modelCaps.minReplyTokens)
    const recentMessages = messages.slice(-modelCaps.historyTurns)
    const chatParams: ChatMessageParam[] = recentMessages.map((m) => ({
      role: m.role,
      content: m.role === 'assistant'
        ? EntityNormalizer.stripEntityBlocks(ProposalNormalizer.stripActionBlocks(m.content))
        : m.content
    }))

    try {
      if (provider.generateStream) {
        let hasStartedContent = false
        const streamResult = await provider.generateStream(
          chatParams,
          systemInstruction,
          (chunk) => {
            if (chunk.content && !hasStartedContent) {
              hasStartedContent = true
            }
            const stage = chunk.done ? 'done' : (hasStartedContent ? 'content' : (chunk.thinking ? 'thinking' : 'content'))
            if (onChunk) {
              onChunk({
                sessionId,
                content: chunk.content,
                thinking: chunk.thinking,
                done: chunk.done,
                stage,
                contextSources: documentContext?.contextSources,
                model: `${provider.name} (${ai.model})`
              })
            }
          },
          {
            temperature: 0.7,
            maxTokens: numPredict,
            thinking: thinkingOpt,
            signal: controller.signal
          }
        )

        // Parse action proposal from completed text
        const proposal = ProposalNormalizer.normalizeProposal(streamResult.text, permissions, {
          isEditIntent,
          selectedText: documentContext?.selectedText,
          sceneContent: documentContext?.content,
          userPrompt: lastUserMessage
        })

        // Parse entity proposals from completed text
        const entityProposals = EntityNormalizer.normalizeEntityProposals(
          streamResult.text,
          (documentContext?.storyBibleCharacters || []) as any[],
          (documentContext?.storyBibleLocations || []) as any[],
          {
            userPrompt: lastUserMessage,
            sceneContent: documentContext?.content,
            intent: entityIntent
          }
        )

        if ((proposal || (entityProposals && entityProposals.length > 0)) && onChunk) {
          onChunk({
            sessionId,
            done: true,
            stage: 'done',
            proposal,
            entityProposals: entityProposals && entityProposals.length > 0 ? entityProposals : undefined,
            contextSources: documentContext?.contextSources,
            model: `${provider.name} (${ai.model})`
          })
        }

        return {
          text: streamResult.text,
          thinking: streamResult.thinking,
          proposal,
          entityProposals: entityProposals && entityProposals.length > 0 ? entityProposals : undefined
        }
      } else {
        // Fallback for providers without stream
        const fullPrompt = chatParams.map((m) => `${m.role.toUpperCase()}: ${m.content}`).join('\n\n')
        const text = await provider.generateText(fullPrompt, systemInstruction, {
          temperature: 0.7,
          maxTokens: numPredict
        })

        const proposal = ProposalNormalizer.normalizeProposal(text, permissions, {
          isEditIntent,
          selectedText: documentContext?.selectedText,
          sceneContent: documentContext?.content,
          userPrompt: lastUserMessage
        })

        const entityProposals = EntityNormalizer.normalizeEntityProposals(
          text,
          (documentContext?.storyBibleCharacters || []) as any[],
          (documentContext?.storyBibleLocations || []) as any[],
          {
            userPrompt: lastUserMessage,
            sceneContent: documentContext?.content,
            intent: entityIntent
          }
        )

        if (onChunk) {
          onChunk({
            sessionId,
            content: text,
            done: true,
            proposal,
            entityProposals: entityProposals && entityProposals.length > 0 ? entityProposals : undefined,
            model: `${provider.name} (${ai.model})`
          })
        }

        return {
          text,
          proposal,
          entityProposals: entityProposals && entityProposals.length > 0 ? entityProposals : undefined
        }
      }
    } finally {
      this.activeAbortControllers.delete(sessionId)
    }
  }

  static parseActionProposal(
    text: string,
    permissions?: AIPermissions,
    context?: { isEditIntent?: boolean; selectedText?: string; sceneContent?: string; userPrompt?: string }
  ): AIActionProposal | undefined {
    return ProposalNormalizer.normalizeProposal(text, permissions, context)
  }

  static parseEntityProposals(
    text: string,
    existingCharacters?: Array<{ id: string; name: string; [key: string]: any }>,
    existingLocations?: Array<{ id: string; name: string; [key: string]: any }>,
    context?: { userPrompt?: string; sceneContent?: string }
  ): AIEntityProposal[] {
    return EntityNormalizer.normalizeEntityProposals(
      text,
      existingCharacters || [],
      existingLocations || [],
      context
    )
  }


  static async getStatus(): Promise<{ enabled: boolean; configured: boolean; provider: string; model: string; error?: string }> {
    const settings = await SettingsService.getSettings()
    const ai = settings.ai
    if (!ai || !ai.enabled) {
      return {
        enabled: false,
        configured: false,
        provider: ai?.provider || 'none',
        model: ai?.model || ''
      }
    }

    const hasKey = Boolean(ai.apiKey && ai.apiKey.trim().length > 0)
    const isOllama = ai.provider === 'ollama'
    const isCustom = ai.provider === 'custom'
    const configured = isOllama || (isCustom && Boolean(ai.endpoint)) || hasKey

    return {
      enabled: true,
      configured,
      provider: ai.provider,
      model: ai.model,
      error: !configured ? 'Seçilen sağlayıcı için gerekli ayarlar (API anahtarı veya uç nokta) eksik. Lütfen Ayarlar sayfasından girin.' : undefined
    }
  }

  static async quickFixText(text: string): Promise<string> {
    if (!text || !text.trim()) return text

    const settings = await SettingsService.getSettings()
    const ai = settings.ai
    if (!ai || !ai.enabled) {
      throw new Error('Yapay zeka asistanı kapalı.')
    }

    const provider = AIFactory.createProvider(ai)
    const isConnected = await provider.testConnection()
    if (!isConnected) {
      throw new Error(`${provider.name} servisine bağlanılamadı. Lütfen ayarlarınızı kontrol edin.`)
    }

    const systemPrompt = `Sen profesyonel ve titiz bir edebi redaktörsün.
GÖREV: Sana verilen metni YALNIZCA:
1. Yazım ve imla hataları
2. Noktalama işaretleri
3. Büyük/küçük harf kuralları
4. Bariz harf/klavye hataları
yönünden düzelt.

KESİN KURALLAR:
- Cümle yapısını, üslubu, yazarın seçtiği kelimeleri ASLA DEĞİŞTİRME.
- Metni yeniden yazma, özetleme veya genişletme yapma.
- Yalnızca düzeltilmiş nihai metni doğrudan döndür.
- Başında veya sonunda hiçbir selam, tırnak, açıklama veya yorum ekleme.`

    const result = await provider.generateText(text, systemPrompt + (settings.language === 'tr' ? '' : `

IMPORTANT: The author writes in English unless the text itself is in another language. Fix spelling, punctuation and capitalization according to the language of the text itself. Return only the corrected text.`), {
      temperature: 0.1,
      maxTokens: 2048
    })

    return result.trim()
  }

  static async generateCoverSymbol(prompt: string): Promise<string> {
    if (!prompt || !prompt.trim()) {
      throw new Error('Lütfen sembol üretimi için bir açıklama girin.')
    }

    const settings = await SettingsService.getSettings()
    const ai = settings.ai
    if (!ai || !ai.enabled) {
      throw new Error('Yapay zekâ sağlayıcısı yapılandırılmamış. Lütfen Ayarlar > Yapay Zekâ menüsünden yapılandırın.')
    }

    const hasKey = Boolean(ai.apiKey && ai.apiKey.trim().length > 0)
    const isOllama = ai.provider === 'ollama'
    const isCustom = ai.provider === 'custom'
    const configured = isOllama || (isCustom && Boolean(ai.endpoint)) || hasKey

    if (!configured) {
      throw new Error('Yapay zekâ sağlayıcısı yapılandırılmamış. Lütfen Ayarlar > Yapay Zekâ menüsünden yapılandırın.')
    }

    const provider = AIFactory.createProvider(ai)

    if (isOllama) {
      const isConnected = await provider.testConnection()
      if (!isConnected) {
        throw new Error("Ollama servisine bağlanılamadı. Lütfen Ollama servisinin çalıştığından emin olun.")
      }
    }

    const systemPrompt = `You are a master vector icon designer specialized in luxury book cover gold-foil stamp emblems and heraldic motifs.
Your task is to generate a pristine, single SVG vector symbol representing the given concept, specifically tailored for 24x24 viewBox gold/foil embossing on a classic leather book.

STRICT INSTRUCTIONS:
1. Output ONLY the raw <svg>...</svg> element. No markdown backticks (no \`\`\`xml or \`\`\`svg), no explanation, no preamble.
2. The root SVG tag MUST include: xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor"
3. Use clean vector paths (<path>, <circle>, <polygon>, <line>).
4. Use stroke="currentColor" with stroke-width="1.2" to "1.8", stroke-linecap="round", stroke-linejoin="round", and optional subtle fill="currentColor" fill-opacity="0.25" or fill="currentColor" for solid elements.
5. The symbol must fit gracefully within the 24x24 coordinate boundary (centered with ~2px internal margin, coordinate bounds within x: 2..22, y: 2..22).
6. Must be valid, well-formed XML.`

    const userPrompt = `Create a luxury book cover foil stamp SVG symbol for the following theme: "${prompt.trim()}". Return ONLY the <svg>...</svg> code.`

    try {
      const rawResponse = await provider.generateText(userPrompt, systemPrompt, {
        temperature: 0.3,
        maxTokens: 1024
      })

      const svgMatch = rawResponse.match(/<svg[\s\S]*?<\/svg>/i)
      if (!svgMatch) {
        throw new Error('Yapay zekâ geçerli bir SVG vektörü üretemedi. Lütfen sembol açıklamasını değiştirip tekrar deneyin.')
      }

      let svg = svgMatch[0].trim()

      if (!svg.includes('viewBox')) {
        svg = svg.replace(/<svg\b/i, '<svg viewBox="0 0 24 24"')
      } else {
        svg = svg.replace(/viewBox=["'][^"']*["']/i, 'viewBox="0 0 24 24"')
      }

      if (!svg.includes('xmlns=')) {
        svg = svg.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"')
      }

      return svg
    } catch (err: any) {
      if (err.message && err.message.includes('yapılandırılmamış')) {
        throw err
      }
      throw new Error(err.message || 'Sembol üretilirken beklenmeyen bir hata oluştu.')
    }
  }

  static async extractCharacterEvidence(
    sceneText: string,
    characterName: string
  ): Promise<Partial<Character> & { evidenceQuote?: string }> {
    const settings = await SettingsService.getSettings()
    const ai = settings.ai
    if (!ai || !ai.enabled) {
      return {
        name: characterName,
        description: '',
        aliases: [],
        tags: [],
        personalityTraits: [],
        age: '',
        height: '',
        weight: '',
        hairColor: '',
        eyeColor: '',
        skinColor: '',
        lore: ''
      }
    }

    try {
      const provider = AIFactory.createProvider(ai)
      const systemPrompt = `Verilen roman metninde adı geçen "${characterName}" isimli karakter hakkındaki gerçek bilgileri metinden çıkar ve JSON formatında döndür.
YALNIZCA metinde açıkça yazan kanıtlara dayan, ASLA uydurma veya varsayımda bulunma. Eğer bir özellik metinde geçmiyorsa boş bırak ("") veya boş dizi ([]).

Şu JSON formatında döndür:
{
  "name": "${characterName}",
  "role": "rolü veya konumu (metinde varsa)",
  "occupation": "mesleği veya unvanı (metinde varsa)",
  "age": "yaşı (ör. 32)",
  "height": "boyu (ör. 180 cm)",
  "weight": "kilosu (ör. 75 kg)",
  "hairColor": "saç rengi (ör. Siyah, Kumral)",
  "eyeColor": "göz rengi (ör. Yeşil, Kahverengi)",
  "skinColor": "ten rengi (ör. Buğday, Açık)",
  "personalityTraits": ["metinde geçen belirgin kişilik özellikleri, örn: Sevimli, Cesur, Sinsi, vb."],
  "appearance": "görünüş ve fiziksel detaylar",
  "lore": "karakterin geçmiş hikayesi, mitolojisi veya kökeni hakkında metinde geçen bilgiler",
  "description": "karakter hakkında bilinen gerçekler özeti",
  "aliases": ["metinde geçen takma adlar veya lakaplar"],
  "evidenceQuote": "Karakterin geçtiği doğrudan kaynak cümle/paragraf"
}`

      const response = await provider.generateText(sceneText.slice(0, 4000), systemPrompt + (settings.language === 'tr' ? '' : `

IMPORTANT: The prompt above is written in Turkish for historical reasons, but the author works in ${languageInfo(settings.language).english}. Write all output (descriptions, titles, explanations, suggestions) in ${languageInfo(settings.language).english}, and keep any quoted evidence in the original language of the manuscript. JSON keys must stay exactly as specified.`), {
        temperature: 0.2,
        maxTokens: 1024
      })
      const jsonMatch = response.match(/\{[\s\S]*\}/)
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0])
        if (!parsed.evidenceQuote) {
          // Fallback to local regex snippet
          const idx = sceneText.toLowerCase().indexOf(characterName.toLowerCase())
          if (idx !== -1) {
            parsed.evidenceQuote = sceneText.slice(Math.max(0, idx - 40), Math.min(sceneText.length, idx + 80)).replace(/\n+/g, ' ').trim()
          }
        }
        return parsed
      }
    } catch (e) {
      console.debug('Character evidence extraction error:', e)
    }

    return {
      name: characterName,
      description: `${characterName} hakkında metinde geçen bilgiler.`,
      aliases: [],
      tags: [],
      personalityTraits: [],
      age: '',
      height: '',
      weight: '',
      hairColor: '',
      eyeColor: '',
      skinColor: '',
      lore: ''
    }
  }

  static async executeAction(payload: AIRequestPayload): Promise<AIResponse> {
    const status = await this.getStatus()
    if (!status.enabled) {
      throw new Error('AI assistant is currently disabled. You can enable it in Settings.')
    }
    if (!status.configured) {
      throw new Error(status.error || 'AI provider is not properly configured in Settings.')
    }

    // Explicit context validation
    if (!payload.contextText || !payload.contextText.trim()) {
      throw new Error('No context was provided for the AI action. Please select text or choose a scene.')
    }

    const settings = await SettingsService.getSettings()
    const provider = AIFactory.createProvider(settings.ai)

    const systemPrompt = this.buildSystemPrompt(payload.action, settings.language)
    const userPrompt = this.buildUserPrompt(payload)

    const generatedText = await provider.generateText(userPrompt, systemPrompt, {
      temperature: payload.action === 'analyze' || payload.action === 'summarize' ? 0.3 : 0.7
    })

    return {
      text: generatedText,
      action: payload.action,
      scope: payload.scope,
      modelUsed: `${provider.name} (${settings.ai.model})`
    }
  }

  private static buildSystemPrompt(action: AIAction, language: string = 'en'): string {
    const langInstruction = language === 'tr'
      ? 'Yanıtlarını Türkçe olarak ver. Bir yazarın edebiyat asistanı gibi davran. '
      : language === 'en'
        ? 'Respond in the language of the provided context. Act as a literary author\'s creative writing assistant. '
        : `Respond in ${languageInfo(language).english} unless the provided text is in another language. Act as a literary author's creative writing assistant. `

    const base = `${langInstruction}You are Vrigo AI, a private literary assistant. Maintain the author's tone, voice, and narrative style without generic platitudes or AI clichés.`

    switch (action) {
      case 'continue':
        return `${base} Seamlessly continue the author's prose from where it left off. Do not repeat the prompt. Provide next paragraphs directly.`
      case 'rewrite':
        return `${base} Rewrite the provided text with heightened literary quality, vivid sensory details, and stronger active verbs while strictly keeping the core plot meaning.`
      case 'improve':
        return `${base} Polish the prose: fix awkward phrasing, enhance rhythm and cadence, remove unnecessary filler, and elevate prose craftsmanship.`
      case 'shorten':
        return `${base} Tighten the prose: remove redundancies and overly verbose sentences while preserving essential character emotions and key actions.`
      case 'expand':
        return `${base} Expand the prose: deepen character introspection, enrich atmospheric sensory details, and pace out dialogue without adding irrelevant plot deviations.`
      case 'summarize':
        return `${base} Provide a crisp, structured literary synopsis highlighting the central scene objective, emotional shift, and key turning points.`
      case 'analyze':
        return `${base} Perform a concise literary critique: examine narrative tension, pacing, character agency, sensory immersion, and tone consistency.`
      default:
        return base
    }
  }

  private static buildUserPrompt(payload: AIRequestPayload): string {
    let prompt = `CONTEXT (${payload.scope.toUpperCase()}):\n"""\n${payload.contextText}\n"""\n\n`
    if (payload.prompt && payload.prompt.trim()) {
      prompt += `AUTHOR'S SPECIFIC INSTRUCTION:\n${payload.prompt.trim()}\n\n`
    }
    if (payload.entityNames && payload.entityNames.length > 0) {
      prompt += `RELEVANT STORY CHARACTERS / ENTITIES:\n${payload.entityNames.join(', ')}\n\n`
    }
    prompt += `Please perform the "${payload.action.toUpperCase()}" action on the text above.`
    return prompt
  }

  static async checkContinuity(projectPath: string): Promise<ContinuityReport> {
    const project = await ProjectService.loadProject(projectPath)
    const issues: ContinuityIssue[] = []

    // 1. Timeline Chronology Checks
    const events = project.timelineEvents || []
    for (const evt of events) {
      if (evt.relativeToEventId && evt.relativeRelation) {
        const refEvt = events.find((e) => e.id === evt.relativeToEventId)
        if (
          refEvt &&
          evt.year !== undefined &&
          evt.year !== null &&
          refEvt.year !== undefined &&
          refEvt.year !== null
        ) {
          if (evt.relativeRelation === 'before' && evt.year > refEvt.year) {
            issues.push({
              id: `cont_time_${evt.id}`,
              category: 'timeline',
              title: `Timeline conflict in event "${evt.title}"`,
              description: `Event is marked as happening "before" "${refEvt.title}", but its year (${evt.year}) is later than reference year (${refEvt.year}).`,
              evidence: `Event: ${evt.title} (${evt.year}) vs Reference: ${refEvt.title} (${refEvt.year})`,
              suggestedFix: `Adjust the relative relationship or check the event calendar year.`
            })
          } else if (evt.relativeRelation === 'after' && evt.year < refEvt.year) {
            issues.push({
              id: `cont_time_${evt.id}`,
              category: 'timeline',
              title: `Timeline conflict in event "${evt.title}"`,
              description: `Event is marked as happening "after" "${refEvt.title}", but its year (${evt.year}) is earlier than reference year (${refEvt.year}).`,
              evidence: `Event: ${evt.title} (${evt.year}) vs Reference: ${refEvt.title} (${refEvt.year})`,
              suggestedFix: `Adjust the relative relationship or check the event calendar year.`
            })
          }
        }
      }
    }

    // 2. Character Appearance & Status Checks
    const characters = project.characters || []
    const allScenes = Object.values(project.scenes).flat()
    const deceasedChars = characters.filter((c) => {
      const lower = `${c.description || ''} ${c.notes || ''} ${c.tags.join(' ')}`.toLowerCase()
      return lower.includes('dead') || lower.includes('deceased') || lower.includes('ölü') || lower.includes('vefat')
    })

    for (const deadChar of deceasedChars) {
      const linkedScenes = allScenes.filter((s) => s.characterIds?.includes(deadChar.id) || s.povCharacterId === deadChar.id)
      if (linkedScenes.length > 0) {
        issues.push({
          id: `cont_char_${deadChar.id}`,
          category: 'character',
          title: `Deceased character active in scenes: "${deadChar.name}"`,
          description: `Character "${deadChar.name}" is tagged or documented as deceased, but appears in active scene participant lists.`,
          evidence: `Linked in ${linkedScenes.length} scene(s): ${linkedScenes.map((s) => `"${s.title}"`).slice(0, 3).join(', ')}`,
          suggestedFix: `Verify if these scenes are flashbacks or if character presence is an inconsistency.`
        })
      }
    }

    // 3. Location Reference Checks
    const locations = project.locations || []
    for (const scene of allScenes) {
      if (scene.primaryLocationId) {
        const found = locations.find((l) => l.id === scene.primaryLocationId)
        if (!found) {
          issues.push({
            id: `cont_loc_${scene.id}`,
            category: 'location',
            title: `Unresolved primary location in scene "${scene.title}"`,
            description: `Scene points to a primary location ID that does not exist in the Story Bible.`,
            evidence: `Scene: "${scene.title}" (Chapter ID: ${scene.chapterId})`,
            suggestedFix: `Assign an existing location from the Story Bible or clear the location link.`
          })
        }
      }
    }

    // 4. AI-enhanced deep continuity & knowledge continuity check if configured
    const aiStatus = await this.getStatus()
    if (aiStatus.enabled && aiStatus.configured && characters.length > 0 && allScenes.length > 0) {
      try {
        const settings = await SettingsService.getSettings()
        const provider = AIFactory.createProvider(settings.ai)

        const relationships = project.characterRelationships || []
        const storyNotes = [
          `Karakterler & Story Bible:\n${characters.map((c) => `- ${c.name} (Rol: ${c.role || 'belirtilmemiş'}, Notlar: ${c.description || ''} ${c.notes || ''})`).join('\n')}`,
          relationships.length > 0
            ? `Karakter İlişkileri:\n${relationships.map((r) => {
                const sName = characters.find((c) => c.id === r.sourceCharacterId)?.name || r.sourceCharacterId
                const tName = characters.find((c) => c.id === r.targetCharacterId)?.name || r.targetCharacterId
                return `- ${sName} <-> ${tName}: ${r.type} (${r.description || ''})`
              }).join('\n')}`
            : '',
          `Sahneler & POV (Kronolojik/Akış Sırası):\n${allScenes.slice(0, 20).map((s, idx) => `${idx + 1}. "${s.title}" [POV Karakteri: ${characters.find((c) => c.id === s.povCharacterId)?.name || 'Belirtilmemiş'}, Mekân: ${locations.find((l) => l.id === s.primaryLocationId)?.name || 'Belirtilmemiş'}]\n   Özet: ${s.synopsis || (s.body ? s.body.slice(0, 160) : 'Özet yok')}`).join('\n')}`
        ].filter(Boolean).join('\n\n')

        // Known gap, carried over unchanged: these notes are prepared but not yet part of the request.
        void storyNotes

        const prompt = `Sen profesyonel bir roman editörüsün. Aşağıdaki Story Bible ve sahne dökümünü inceleyerek şu kurgusal tutarlılık ve süreklilik sorunlarını tespit et:
1. Bilgi Sürekliliği (Knowledge Continuity): Bir karakterin henüz öğrenmediği veya bilmesinin imkansız olduğu bir sırrı veya bilgiyi erken bilmesi, konuşması veya kullanması.
2. Bakış Açısı (POV) Sapmaları: Belirtilen POV karakteri ile sahnedeki olay/düşünce anlatımının çelişmesi.
3. Karakter & İlişki Tutarlılığı: Karakterlerin Story Bible'daki kişiliğine, geçmişine veya ilişkisine ters düşen ani ve temelsiz tutarsızlıklar.

Eğer herhangi bir sorun tespit edersen aşağıdaki formatta bir JSON dizisi döndür (YALNIZCA JSON döndür, başka açıklama yazma):
[
  {
    "category": "knowledge", // "knowledge" | "character" | "plot" | "location" | "timeline"
    "title": "Kısa ve net sorun başlığı",
    "description": "Çelişkinin ayrıntılı açıklaması",
    "evidence": "Sahnedeki çelişkili durum",
    "referenceEvidence": "Story Bible veya önceki sahnedeki referans gerçek",
    "confidence": "high", // "high" | "medium" | "low"
    "suggestedFix": "Yazara yönelik yapıcı çözüm önerisi"
  }
]
Eğer hiçbir tutarsızlık yoksa boş dizi döndür: []`

        const timeoutPromise = new Promise<string>((_, reject) =>
          setTimeout(() => reject(new Error('AI continuity timeout')), 2500)
        )
        const aiResponse = await Promise.race([
          provider.generateText(prompt + (settings.language === 'tr' ? '' : `

IMPORTANT: The prompt above is written in Turkish for historical reasons, but the author works in ${languageInfo(settings.language).english}. Write all output (descriptions, titles, explanations, suggestions) in ${languageInfo(settings.language).english}, and keep any quoted evidence in the original language of the manuscript. JSON keys must stay exactly as specified.`), settings.language === 'tr' ? 'Sen roman kurgusu, mantık çelişkileri ve bilgi sürekliliği konusunda uzman bir edebiyat baş redaktörüsün.' : 'You are a senior fiction editor expert in plot logic, contradictions and information continuity.', {
            temperature: 0.2,
            maxTokens: 1200
          }),
          timeoutPromise
        ])

        const jsonMatch = aiResponse.match(/\[[\s\S]*\]/)
        if (jsonMatch) {
          try {
            const parsedIssues = JSON.parse(jsonMatch[0])
            if (Array.isArray(parsedIssues)) {
              for (const item of parsedIssues) {
                if (item.title && item.description) {
                  issues.push({
                    id: `cont_ai_${crypto.randomUUID().slice(0, 8)}`,
                    category: item.category || 'knowledge',
                    title: item.title,
                    description: item.description,
                    evidence: item.evidence || 'Sahne akışından tespit edildi',
                    referenceEvidence: item.referenceEvidence,
                    confidence: item.confidence || 'high',
                    suggestedFix: item.suggestedFix
                  })
                }
              }
            }
          } catch {
            // JSON parse fallback
          }
        } else if (aiResponse && !aiResponse.toLowerCase().includes('[]') && !aiResponse.toLowerCase().includes('yok')) {
          issues.push({
            id: `cont_ai_${crypto.randomUUID().slice(0, 8)}`,
            category: 'knowledge',
            title: 'Kurgusal Süreklilik & Mantık Gözlemi',
            description: aiResponse,
            evidence: 'Story Bible ve Sahne Bilgi Matrisi',
            confidence: 'medium',
            suggestedFix: 'Karakterin bu bilgiyi öğrendiği sahneyi veya sahne POV bilgisini gözden geçirin.'
          })
        }
      } catch {
        // AI call is supplementary; failures do not break the continuity check
      }
    }

    return {
      timestamp: new Date().toISOString(),
      totalIssues: issues.length,
      issues
    }
  }
}
