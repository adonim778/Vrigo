import { describe, it, expect } from 'vitest'
import { formatDialogueString } from '../src/shared/utils/dialogue'

describe('Vrigo Editor — Dialogue Utilities & Formatting', () => {
  it('formats regular sentence into -"Sentence" dialogue pattern', () => {
    expect(formatDialogueString('Nereye gidiyorsun?')).toBe('-"Nereye gidiyorsun?"')
    expect(formatDialogueString('Bunu beklemiyordum.')).toBe('-"Bunu beklemiyordum."')
  })

  it('normalizes existing double quotes without creating duplicate quotes', () => {
    expect(formatDialogueString('"Nereye gidiyorsun?"')).toBe('-"Nereye gidiyorsun?"')
    expect(formatDialogueString('""Bunu beklemiyordum.""')).toBe('-"Bunu beklemiyordum."')
  })

  it('normalizes curly / typographic quotes (“ ” and « »)', () => {
    expect(formatDialogueString('“Geri dönecek misin?”')).toBe('-"Geri dönecek misin?"')
    expect(formatDialogueString('«Bunu bilmiyorum»')).toBe('-"Bunu bilmiyorum"')
    expect(formatDialogueString('‘Yarın görüşürüz’')).toBe('-"Yarın görüşürüz"')
  })

  it('normalizes leading dash or hyphen with quote without duplicating', () => {
    expect(formatDialogueString('-"Zamanımız kalmadı."')).toBe('-"Zamanımız kalmadı."')
    expect(formatDialogueString('—"Zamanımız kalmadı."')).toBe('-"Zamanımız kalmadı."')
    expect(formatDialogueString('–"Zamanımız kalmadı."')).toBe('-"Zamanımız kalmadı."')
    expect(formatDialogueString('- Zamanımız kalmadı.')).toBe('-"Zamanımız kalmadı."')
    expect(formatDialogueString('— Zamanımız kalmadı.')).toBe('-"Zamanımız kalmadı."')
  })

  it('preserves all Turkish characters and punctuation', () => {
    const turkishSentence = 'Şu dağların ardında çığlıklar yükseliyor, acele etmeliyiz!'
    expect(formatDialogueString(turkishSentence)).toBe('-"' + turkishSentence + '"')

    const ellipsisSentence = 'Ilık bir rüzgâr esiyordu... Kimse konuşmadı.'
    expect(formatDialogueString(ellipsisSentence)).toBe('-"' + ellipsisSentence + '"')
  })

  it('handles empty and whitespace-only strings gracefully', () => {
    expect(formatDialogueString('')).toBe('""')
    expect(formatDialogueString('   ')).toBe('""')
  })

  it('strips unnecessary outer spaces inside the quotes', () => {
    expect(formatDialogueString('   Bekle lütfen.   ')).toBe('-"Bekle lütfen."')
  })
})
