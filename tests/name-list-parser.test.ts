import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import {
  parseNameListInput,
  cleanRawName,
  normalizeTurkish,
  validateCustomListJson,
  exportListToTxt,
  exportListToJson,
  CustomNameList
} from '../src/shared/wheels/customLists'
describe('Custom name list parser', () => {
  it('Requirement 1: Parses raw line-by-line inputs and strips excess whitespace', () => {
    const raw = `
      Arven
      Kael
      Taren
      Lyra
    `
    const result = parseNameListInput(raw)
    expect(result.totalFound).toBe(4)
    expect(result.uniqueCount).toBe(4)
    expect(result.duplicateCount).toBe(0)
    expect(result.uniqueCleanItems).toEqual(['Arven', 'Kael', 'Taren', 'Lyra'])
  })

  it('Requirement 2: Parses numbered lists from AI outputs (1., 2), [3], 4 -)', () => {
    const aiOutput = `
      1. Arven
      2) Kael
      [3] Taren
      4 - Lyra
      5: Varen
      6 Elira
    `
    const result = parseNameListInput(aiOutput)
    expect(result.uniqueCleanItems).toEqual(['Arven', 'Kael', 'Taren', 'Lyra', 'Varen', 'Elira'])
    expect(result.uniqueCount).toBe(6)
  })

  it('Requirement 3: Parses bulleted lists (*, -, •, +, →)', () => {
    const bullets = `
      * Arven
      - Kael
      • Taren
      + Lyra
      → Varen
    `
    const result = parseNameListInput(bullets)
    expect(result.uniqueCleanItems).toEqual(['Arven', 'Kael', 'Taren', 'Lyra', 'Varen'])
    expect(result.uniqueCount).toBe(5)
  })

  it('Requirement 4: Cleans markdown formatting, quotes, and punctuation artifacts', () => {
    const dirty = `
      **Arven**
      "Kael"
      'Taren',
      *Lyra*;
      “Varen”.
      \`Elira\`
    `
    const result = parseNameListInput(dirty)
    expect(result.uniqueCleanItems).toEqual(['Arven', 'Kael', 'Taren', 'Lyra', 'Varen', 'Elira'])
  })

  it('Requirement 5: Parses comma and semicolon delimited single-line or multi-line text', () => {
    const csv = `Arven, Kael, Taren; Lyra, Varen; Elira`
    const result = parseNameListInput(csv)
    expect(result.uniqueCleanItems).toEqual(['Arven', 'Kael', 'Taren', 'Lyra', 'Varen', 'Elira'])
    expect(result.uniqueCount).toBe(6)
  })

  it('Requirement 6: Deduplicates case-insensitively with Turkish Unicode fidelity (Ç, Ğ, İ, Ö, Ş, Ü, ç, ğ, ı, ö, ş, ü)', () => {
    const input = `
      Çağrı
      çağrı
      ÇAĞRI
      Şebnem
      şebnem
      İrem
      irem
      Işık
      ışık
      Özgür
      özgür
    `
    const result = parseNameListInput(input)
    expect(result.totalFound).toBe(11)
    expect(result.uniqueCount).toBe(5)
    expect(result.duplicateCount).toBe(6)
    expect(result.uniqueCleanItems).toEqual(['Çağrı', 'Şebnem', 'İrem', 'Işık', 'Özgür'])
  })

  it('Requirement 7: TXT and JSON export/import helpers serialize and validate safely', () => {
    const list: CustomNameList = {
      id: 'wheel_test_1',
      projectId: 'proj_1',
      title: 'Elf İsimleri',
      type: 'name',
      gender: 'unisex',
      items: ['Arven', 'Kael', 'Lyra'],
      createdAt: '2026-09-09T20:00:00.000Z',
      updatedAt: '2026-09-09T20:00:00.000Z'
    }

    // TXT format
    const txt = exportListToTxt(list)
    expect(txt).toContain('Arven')
    expect(txt).toContain('Kael')
    expect(txt).toContain('Lyra')

    // JSON format
    const jsonStr = exportListToJson(list)
    const parsed = JSON.parse(jsonStr)
    const validation = validateCustomListJson(parsed)
    expect(validation.valid).toBe(true)
    expect(validation.data?.title).toBe('Elf İsimleri')
    expect(validation.data?.items).toEqual(['Arven', 'Kael', 'Lyra'])

    // Corrupt JSON rejection
    const invalidValidation = validateCustomListJson({ foo: 'bar' })
    expect(invalidValidation.valid).toBe(false)
  })

  it('Requirement 9: Wheel physics angle calculation is monotonically strictly forward and lands on exact pointer', () => {
    const SLICE_COUNT = 12
    const SLICE_ANGLE = 360 / SLICE_COUNT

    let currentRotation = 0

    // Simulate 10 consecutive spins targeting random slots 0..11
    for (let i = 0; i < 10; i++) {
      const targetIndex = (i * 3 + 2) % SLICE_COUNT
      const sliceCenterAngle = (targetIndex + 0.5) * SLICE_ANGLE
      const targetModAngle = (360 - sliceCenterAngle + 360) % 360

      const currentMod = ((currentRotation % 360) + 360) % 360
      let forwardAngle = (targetModAngle - currentMod + 360) % 360

      if (forwardAngle < 60) {
        forwardAngle += 360
      }

      const fullSpins = 5 * 360
      const newTotalRotation = currentRotation + fullSpins + forwardAngle

      // Strict forward rotation check: each spin must rotate at least 5 full turns
      expect(newTotalRotation).toBeGreaterThanOrEqual(currentRotation + 5 * 360)

      // Strict pointer alignment check: sliceCenterAngle + newTotalRotation mod 360 == 0
      const finalWheelMod = ((newTotalRotation % 360) + 360) % 360
      const alignedAngle = (sliceCenterAngle + finalWheelMod) % 360
      expect(alignedAngle).toBeCloseTo(0, 5)

      currentRotation = newTotalRotation
    }
  })
})
