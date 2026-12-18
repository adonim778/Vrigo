import { describe, it, expect } from 'vitest'
import { ProposalNormalizer } from '../src/shared/ai/ProposalNormalizer'

describe('Universal Model-Agnostic ProposalNormalizer Test Suite', () => {
  describe('1. Intent Detection: Natural Turkish & English Edit vs Pure Analysis', () => {
    it('correctly identifies pure analysis inquiries as NOT edit intent', () => {
      const pureAnalysisQueries = [
        'Bu sahne hakkında ne düşünüyorsun?',
        'Burada ne anlatılıyor?',
        'Sahneyi analiz et',
        'Karakter analizi yap',
        'Nasıl buldun?',
        'Sence nasıl?',
        'Fikrin ne?',
        'Görüşün nedir?',
        'Neden böyle oldu?',
        'Ne anlama geliyor?',
        'Kimdir bu karakter?',
        'Nasıl biri?',
        'Sence bu sahne inandırıcı mı?'
      ]

      for (const query of pureAnalysisQueries) {
        expect(ProposalNormalizer.detectEditIntent(query)).toBe(false)
      }
    })

    it('correctly identifies all natural Turkish text editing & rewriting intents', () => {
      const editQueries = [
        'bu kısmı düzelt',
        'daha akıcı yap',
        'burayı edebi bir dille yeniden yaz',
        'şu cümleyi değiştir',
        'paragrafı kısalt',
        'paragrafı genişlet',
        'Merve\'nin diyaloğunu daha sert yap',
        'Merve\'nin buradaki tepkisini biraz daha kırgın ve mesafeli yap',
        'sonuna devam ekle',
        'bunu yerine koy',
        'burayı güçlendir',
        'canlandır',
        'Merve\'nin burada daha kararlı görünmesini sağlayabilir miyiz?',
        'biraz daha edebi bir üslupla yaz',
        'kelimeleri zenginleştir',
        'üslubu sertleştir',
        'metni cilala',
        'devamını yaz',
        'altına ekle'
      ]

      for (const query of editQueries) {
        expect(ProposalNormalizer.detectEditIntent(query)).toBe(true)
      }
    })

    it('correctly identifies English editing intents', () => {
      expect(ProposalNormalizer.detectEditIntent('rewrite this sentence')).toBe(true)
      expect(ProposalNormalizer.detectEditIntent('polish this paragraph')).toBe(true)
      expect(ProposalNormalizer.detectEditIntent('make it more dramatic')).toBe(true)
      expect(ProposalNormalizer.detectEditIntent('shorten the description')).toBe(true)
      expect(ProposalNormalizer.detectEditIntent('expand on the emotions')).toBe(true)
    })
  })

  describe('2. Multi-Format Structured Extraction', () => {
    it('parses standard ```action code fence (Qwen format)', () => {
      const modelOutput = `Harika bir sahne. Merve'nin duygusunu derinleştirdim.

\`\`\`action
{
  "action": "replace_text",
  "targetMode": "replace",
  "description": "Merve'nin kırgın tepkisi",
  "original": "Merve kapıda durdu.",
  "suggested": "Merve eşikte bir heykel gibi kaskatı kesildi; bakışları Ahmet'in gözlerini delip geçiyordu."
}
\`\`\`
Umarım beğenirsiniz.`

      const proposal = ProposalNormalizer.normalizeProposal(modelOutput, {
        allowDocumentEdit: true,
        allowAppControl: true
      })

      expect(proposal).toBeDefined()
      expect(proposal?.type).toBe('document_edit')
      expect(proposal?.actionName).toBe('replace_text')
      expect(proposal?.targetMode).toBe('replace')
      expect(proposal?.description).toBe("Merve'nin kırgın tepkisi")
      expect(proposal?.diff?.original).toBe('Merve kapıda durdu.')
      expect(proposal?.diff?.suggested).toContain('Merve eşikte bir heykel gibi')
      expect(proposal?.status).toBe('pending')
    })

    it('parses standard ```json code fence (Gemma / Gemini format)', () => {
      const gemmaOutput = `Elbette, sahneyi daha vurucu ve mesafeli bir dille yeniden kaleme aldım:

\`\`\`json
{
  "action": "replace_text",
  "targetMode": "replace",
  "description": "Daha vurucu diyalog tonu",
  "original": "Konuşmamız gerek dedi.",
  "suggested": "Sesindeki tüm sıcaklık çekilmişti: 'Konuşacaklarımız var.'"
}
\`\`\``

      const proposal = ProposalNormalizer.normalizeProposal(gemmaOutput, {
        allowDocumentEdit: true,
        allowAppControl: true
      })

      expect(proposal).toBeDefined()
      expect(proposal?.actionName).toBe('replace_text')
      expect(proposal?.description).toBe('Daha vurucu diyalog tonu')
      expect(proposal?.diff?.suggested).toContain('Sesindeki tüm sıcaklık çekilmişti')
    })

    it('parses unfenced raw JSON embedded in response', () => {
      const rawJsonOutput = `Sahneyi düzenledim.
{
  "action": "replace_text",
  "targetMode": "replace",
  "description": "Ham JSON formatı",
  "original": "Eski cümle",
  "suggested": "Yeni ve edebi cümle"
}
İşte bu kadar.`

      const proposal = ProposalNormalizer.normalizeProposal(rawJsonOutput, {
        allowDocumentEdit: true,
        allowAppControl: true
      })

      expect(proposal).toBeDefined()
      expect(proposal?.description).toBe('Ham JSON formatı')
      expect(proposal?.diff?.suggested).toBe('Yeni ve edebi cümle')
    })

    it('handles JSON with trailing commas gracefully', () => {
      const trailingCommaJson = `\`\`\`json
{
  "action": "replace_text",
  "targetMode": "replace",
  "description": "Trailing comma test",
  "original": "Eski",
  "suggested": "Yeni",
}
\`\`\``

      const proposal = ProposalNormalizer.normalizeProposal(trailingCommaJson, {
        allowDocumentEdit: true,
        allowAppControl: true
      })

      expect(proposal).toBeDefined()
      expect(proposal?.diff?.suggested).toBe('Yeni')
    })

    it('handles field variations (actionName, originalText, newText)', () => {
      const variantOutput = `\`\`\`json
{
  "actionName": "rewrite",
  "title": "Varyant başlık",
  "originalText": "Eski metin varyantı",
  "newText": "Yeni metin varyantı"
}
\`\`\``

      const proposal = ProposalNormalizer.normalizeProposal(variantOutput, {
        allowDocumentEdit: true,
        allowAppControl: true
      })

      expect(proposal).toBeDefined()
      expect(proposal?.description).toBe('Varyant başlık')
      expect(proposal?.diff?.original).toBe('Eski metin varyantı')
      expect(proposal?.diff?.suggested).toBe('Yeni metin varyantı')
    })
  })

  describe('3. Permission Enforcement & Safety', () => {
    it('returns undefined if allowDocumentEdit is false for document edit proposals', () => {
      const output = `\`\`\`action
{
  "action": "replace_text",
  "suggested": "Yeni metin"
}
\`\`\``

      const proposal = ProposalNormalizer.normalizeProposal(output, {
        allowDocumentEdit: false,
        allowAppControl: true
      })

      expect(proposal).toBeUndefined()
    })

    it('returns undefined if allowAppControl is false for create_scene', () => {
      const output = `\`\`\`action
{
  "action": "create_scene",
  "title": "Yeni Sahne"
}
\`\`\``

      const proposal = ProposalNormalizer.normalizeProposal(output, {
        allowDocumentEdit: true,
        allowAppControl: false
      })

      expect(proposal).toBeUndefined()
    })

    it('rejects generic non-action JSON without suggested or action', () => {
      const genericJson = `\`\`\`json
{
  "characters": ["Merve", "Ahmet"],
  "mood": "tense"
}
\`\`\``

      const proposal = ProposalNormalizer.normalizeProposal(genericJson, {
        allowDocumentEdit: true,
        allowAppControl: true
      })

      expect(proposal).toBeUndefined()
    })
  })

  describe('4. Heuristic Fallback Extraction', () => {
    it('extracts proposal when user had edit intent but model replied with prose and no JSON', () => {
      const modelProseResponse = `Merve'nin buradaki tepkisini daha kırgın ve mesafeli bir dille şöyle düzenledim:

Merve kapının eşiğinde durdu, içeri bir adım dahi atmadı. Bakışları Ahmet'in gözlerine değil, omzunun üzerinden boşluğa kilitlenmişti. "Konuşmamız gereken şeyler var," dedi buz gibi, mesafeli bir tonla.`

      const proposal = ProposalNormalizer.normalizeProposal(
        modelProseResponse,
        { allowDocumentEdit: true, allowAppControl: true },
        {
          isEditIntent: true,
          selectedText: 'Merve tereddütle kapıda durdu ve Ahmet’in yüzüne baktı.',
          userPrompt: 'Merve\'nin buradaki tepkisini biraz daha kırgın ve mesafeli yap'
        }
      )

      expect(proposal).toBeDefined()
      expect(proposal?.type).toBe('document_edit')
      expect(proposal?.diff?.original).toBe('Merve tereddütle kapıda durdu ve Ahmet’in yüzüne baktı.')
      expect(proposal?.diff?.suggested).toContain('Merve kapının eşiğinde durdu')
      expect(proposal?.status).toBe('pending')
    })

    it('extracts proposal from markdown blockquote fallback', () => {
      const blockquoteResponse = `İşte önerilen yeni versiyon:

> Yağmur camları döverken Merve içeri süzüldü. Islak pardösüsünü çıkarmadan öylece dikildi. "Vaktimiz kalmadı," dedi.`

      const proposal = ProposalNormalizer.normalizeProposal(
        blockquoteResponse,
        { allowDocumentEdit: true, allowAppControl: true },
        {
          isEditIntent: true,
          selectedText: 'Merve geldi.',
          userPrompt: 'bu kısmı daha edebi yaz'
        }
      )

      expect(proposal).toBeDefined()
      expect(proposal?.diff?.suggested).toContain('Yağmur camları döverken')
      expect(proposal?.diff?.suggested.startsWith('>')).toBe(false)
    })

    it('does NOT trigger fallback proposal when user was only asking pure analysis question', () => {
      const analysisResponse = `Bu sahnede atmosfer oldukça başarılı kurulmuş. Yağmur ve sis karakterlerin iç dünyasındaki belirsizliği simgeliyor. Merve'nin tedirginliği okuyucuda merak uyandırıyor.`

      const proposal = ProposalNormalizer.normalizeProposal(
        analysisResponse,
        { allowDocumentEdit: true, allowAppControl: true },
        {
          isEditIntent: false,
          userPrompt: 'Bu sahne hakkında ne düşünüyorsun?'
        }
      )

      expect(proposal).toBeUndefined()
    })
  })

  describe('5. stripActionBlocks: Clean UI Message Display', () => {
    it('strips ```action fences completely from display text', () => {
      const raw = `Sahneyi düzenledim:
\`\`\`action
{
  "action": "replace_text",
  "suggested": "Yeni metin"
}
\`\`\`
Umarım beğenirsiniz.`

      const clean = ProposalNormalizer.stripActionBlocks(raw)
      expect(clean).toContain('Sahneyi düzenledim:')
      expect(clean).toContain('Umarım beğenirsiniz.')
      expect(clean).not.toContain('```action')
      expect(clean).not.toContain('"action"')
    })

    it('strips ```json fences containing action proposal from display text', () => {
      const raw = `Açıklama metni.
\`\`\`json
{
  "action": "replace_text",
  "suggested": "Gemma önerisi"
}
\`\`\`
Görüşlerinizi bekliyorum.`

      const clean = ProposalNormalizer.stripActionBlocks(raw)
      expect(clean).toContain('Açıklama metni.')
      expect(clean).toContain('Görüşlerinizi bekliyorum.')
      expect(clean).not.toContain('```json')
      expect(clean).not.toContain('Gemma önerisi')
    })
  })
})
