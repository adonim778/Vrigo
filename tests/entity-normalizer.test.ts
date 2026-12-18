import { describe, it, expect } from 'vitest'
import { EntityNormalizer } from '../src/shared/ai/EntityNormalizer'

describe('Universal Model-Agnostic EntityNormalizer Test Suite', () => {
  describe('1. Intent Detection: Character & Location Intent vs Pure Inquiries', () => {
    it('correctly rejects pure conversational & analytical questions as NOT entity intent', () => {
      const pureInquiries = [
        'Bu karakter hakkında ne düşünüyorsun?',
        'Sence Elif nasıl biri?',
        'Ahmet\'in motivasyonu mantıklı mı?',
        'Bu mekanın atmosferi nasıl?',
        'Karakterlerin ilişkisini analiz et',
        'Karakter gelişimi nasıl görünüyor?',
        'Elif sence güvenilir mi?',
        'Buradaki karakterin davranışı mantıklı mı?',
        'Mekanı nasıl tasvir etmişim?',
        'Fikrin ne?',
        'Nasıl buldun?',
        'Yorumun ne?'
      ]

      for (const query of pureInquiries) {
        const res = EntityNormalizer.detectEntityIntent(query)
        expect(res.isEntityIntent).toBe(false)
      }
    })

    it('correctly detects explicit character creation intent and extracts target name', () => {
      const q1 = EntityNormalizer.detectEntityIntent('Ahmet isminde bir karakter oluştur')
      expect(q1.isEntityIntent).toBe(true)
      expect(q1.entityType).toBe('character')
      expect(q1.operation).toBe('create')
      expect(q1.targetName).toBe('Ahmet')
      expect(q1.onlyNameProvided).toBe(true)

      const q2 = EntityNormalizer.detectEntityIntent('29 yaşında gazeteci Mert\'i ekle')
      expect(q2.isEntityIntent).toBe(true)
      expect(q2.entityType).toBe('character')
      expect(q2.targetName).toBe('Mert')
      expect(q2.onlyNameProvided).toBe(false)

      const q3 = EntityNormalizer.detectEntityIntent('Yeni karakter: Leyla Aksoy')
      expect(q3.isEntityIntent).toBe(true)
      expect(q3.entityType).toBe('character')
      expect(q3.targetName).toBe('Leyla Aksoy')
    })

    it('correctly detects explicit location creation intent', () => {
      const q1 = EntityNormalizer.detectEntityIntent('Yeni mekan: Eski Tren Garı')
      expect(q1.isEntityIntent).toBe(true)
      expect(q1.entityType).toBe('location')
      expect(q1.operation).toBe('create')
      expect(q1.targetName).toBe('Eski Tren Garı')

      const q2 = EntityNormalizer.detectEntityIntent('Bir mekan kartı oluştur: Sisli Orman')
      expect(q2.isEntityIntent).toBe(true)
      expect(q2.entityType).toBe('location')
      expect(q2.targetName).toBe('Sisli Orman')

      const q3 = EntityNormalizer.detectEntityIntent('Sisli Orman adında bir mekan ekle')
      expect(q3.isEntityIntent).toBe(true)
      expect(q3.entityType).toBe('location')
      expect(q3.targetName).toBe('Sisli Orman')
    })

    it('correctly detects character fill / extraction intent from text', () => {
      const q1 = EntityNormalizer.detectEntityIntent('Mert\'in karakter kartını metinden doldur')
      expect(q1.isEntityIntent).toBe(true)
      expect(q1.entityType).toBe('character')
      expect(q1.operation).toBe('fill')
      expect(q1.targetName).toBe('Mert')

      const q2 = EntityNormalizer.detectEntityIntent('Bu sahnedeki Elif\'i karakter kartına dök')
      expect(q2.isEntityIntent).toBe(true)
      expect(q2.entityType).toBe('character')
      expect(q2.operation).toBe('fill')

      const q3 = EntityNormalizer.detectEntityIntent('Elif\'in özelliklerini çıkar')
      expect(q3.isEntityIntent).toBe(true)
      expect(q3.entityType).toBe('character')
      expect(q3.targetName).toBe('Elif')
    })

    it('correctly detects batch fill intent ("Karakterleri doldur")', () => {
      const batchQueries = [
        'Karakterleri doldur',
        'Karakter kartlarını doldur',
        'Tespit edilen karakterleri doldur',
        'Metindeki karakterleri çıkar',
        'Fill characters'
      ]

      for (const query of batchQueries) {
        const res = EntityNormalizer.detectEntityIntent(query)
        expect(res.isEntityIntent).toBe(true)
        expect(res.isBatchFill).toBe(true)
        expect(res.entityType).toBe('character')
      }
    })
  })

  describe('2. Multi-Format Proposal Extraction & Normalization', () => {
    it('extracts from ```entity code fences', () => {
      const text = `
Harika, Mert için bir karakter kartı hazırladım.

\`\`\`entity
{
  "entityType": "character",
  "operation": "create",
  "name": "Mert",
  "fields": {
    "role": "Başkarakter",
    "age": "29",
    "occupation": "Gazeteci",
    "appearance": "Uzun boylu, siyah saçlı"
  },
  "evidence": [
    { "field": "age", "value": "29", "sourceText": "Mert yirmi dokuz yaşındaydı." }
  ]
}
\`\`\`
      `

      const proposals = EntityNormalizer.normalizeEntityProposals(text)
      expect(proposals).toHaveLength(1)
      expect(proposals[0].entityType).toBe('character')
      expect(proposals[0].name).toBe('Mert')
      expect(proposals[0].fields.age).toBe('29')
      expect(proposals[0].fields.occupation).toBe('Gazeteci')
      expect(proposals[0].evidence?.[0].sourceText).toBe('Mert yirmi dokuz yaşındaydı.')
      expect(proposals[0].status).toBe('pending')
    })

    it('extracts location proposals from ```location or ```json fences', () => {
      const text = `
Mekan analizi tamamlandı:

\`\`\`location
{
  "entityType": "location",
  "operation": "create",
  "name": "Sisli Orman",
  "fields": {
    "type": "Doğal Alan",
    "atmosphere": "Karanlık, rutubetli ve tekinsiz",
    "importantObjects": "Terk edilmiş eski gözetleme kulesi"
  }
}
\`\`\`
      `

      const proposals = EntityNormalizer.normalizeEntityProposals(text)
      expect(proposals).toHaveLength(1)
      expect(proposals[0].entityType).toBe('location')
      expect(proposals[0].name).toBe('Sisli Orman')
      expect(proposals[0].fields.atmosphere).toBe('Karanlık, rutubetli ve tekinsiz')
    })

    it('extracts multiple entities from array in batch fill', () => {
      const text = `
Tespit edilen aday karakterlerin kartları oluşturuldu:

\`\`\`entity
[
  {
    "entityType": "character",
    "name": "Merve",
    "fields": { "role": "Yardımcı Karakter", "occupation": "Mimar" }
  },
  {
    "entityType": "character",
    "name": "Ahmet",
    "fields": { "role": "Arkadaş", "occupation": "Avukat" }
  }
]
\`\`\`
      `

      const proposals = EntityNormalizer.normalizeEntityProposals(text)
      expect(proposals).toHaveLength(2)
      expect(proposals[0].name).toBe('Merve')
      expect(proposals[0].fields.occupation).toBe('Mimar')
      expect(proposals[1].name).toBe('Ahmet')
      expect(proposals[1].fields.occupation).toBe('Avukat')
    })

    it('extracts from fallback bullet points if model failed to emit JSON', () => {
      const prose = `
Elbette, Ahmet için karakter kartı bilgilerini çıkardım:

İsim: Ahmet
Yaş: 34
Meslek: Doktor
Görünüm: Gözlüklü, kumral saçlı
Kişilik: Sakin ve metodik
      `

      const proposals = EntityNormalizer.normalizeEntityProposals(prose, [], [], {
        intent: { isEntityIntent: true, entityType: 'character', operation: 'create', targetName: 'Ahmet' }
      })

      expect(proposals).toHaveLength(1)
      expect(proposals[0].name).toBe('Ahmet')
      expect(proposals[0].fields.age).toBe('34')
      expect(proposals[0].fields.occupation).toBe('Doktor')
      expect(proposals[0].fields.personality).toBe('Sakin ve metodik')
    })
  })

  describe('3. Critical Rules: No Hallucination & Conflict Detection', () => {
    it('does NOT hallucinate physical or psychological traits when user ONLY gave a name without context', () => {
      const text = `
\`\`\`entity
{
  "entityType": "character",
  "name": "Ahmet",
  "fields": {
    "age": "32",
    "appearance": "Mavi gözlü, esmer",
    "personality": "Kıskanç ve hırslı",
    "occupation": "Mühendis"
  }
}
\`\`\`
      `

      const proposals = EntityNormalizer.normalizeEntityProposals(text, [], [], {
        intent: {
          isEntityIntent: true,
          entityType: 'character',
          operation: 'create',
          targetName: 'Ahmet',
          onlyNameProvided: true
        },
        sceneContent: '' // No scene context!
      })

      expect(proposals).toHaveLength(1)
      expect(proposals[0].name).toBe('Ahmet')
      // Hallucinated attributes should be pruned
      expect(proposals[0].fields.age).toBeUndefined()
      expect(proposals[0].fields.appearance).toBeUndefined()
      expect(proposals[0].fields.personality).toBeUndefined()
    })

    it('accurately detects conflicts against existing characters without silent overwrite', () => {
      const existingCharacters = [
        {
          id: 'char_101',
          name: 'Mert',
          age: '28',
          occupation: 'Gazeteci'
        }
      ]

      const text = `
\`\`\`entity
{
  "entityType": "character",
  "name": "Mert",
  "fields": {
    "age": "29",
    "occupation": "Gazeteci"
  }
}
\`\`\`
      `

      const proposals = EntityNormalizer.normalizeEntityProposals(text, existingCharacters)
      expect(proposals).toHaveLength(1)
      expect(proposals[0].entityId).toBe('char_101')
      expect(proposals[0].conflicts).toBeDefined()
      expect(proposals[0].conflicts).toHaveLength(1)
      expect(proposals[0].conflicts![0].field).toBe('age')
      expect(proposals[0].conflicts![0].existingValue).toBe('28')
      expect(proposals[0].conflicts![0].proposedValue).toBe('29')
    })

    it('extracts sourceText evidence automatically when matching text is found in sceneContent', () => {
      const sceneContent = 'Mert yirmi dokuz yaşındaydı ve eski bir fotoğraf makinesi taşıyordu.'

      const text = `
\`\`\`entity
{
  "entityType": "character",
  "name": "Mert",
  "fields": {
    "notes": "eski bir fotoğraf makinesi"
  }
}
\`\`\`
      `

      const proposals = EntityNormalizer.normalizeEntityProposals(text, [], [], {
        sceneContent
      })

      expect(proposals).toHaveLength(1)
      expect(proposals[0].evidence).toBeDefined()
      expect(proposals[0].evidence![0].sourceText).toContain('eski bir fotoğraf makinesi')
    })
  })

  describe('4. Text Stripping: Clean Conversational Bubble', () => {
    it('completely strips entity code blocks leaving conversational prose intact', () => {
      const modelOutput = `
Elbette! Mert için bir karakter kartı hazırladım.

\`\`\`entity
{
  "entityType": "character",
  "name": "Mert",
  "fields": { "age": "29" }
}
\`\`\`

Umarım bu kart karakter arşivin için yararlı olur!
      `

      const cleaned = EntityNormalizer.stripEntityBlocks(modelOutput)
      expect(cleaned).toContain('Elbette! Mert için bir karakter kartı hazırladım.')
      expect(cleaned).toContain('Umarım bu kart karakter arşivin için yararlı olur!')
      expect(cleaned).not.toContain('```entity')
      expect(cleaned).not.toContain('"entityType"')
      expect(cleaned).not.toContain('"fields"')
    })
  })
})
