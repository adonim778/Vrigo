import { describe, it, expect } from 'vitest'
import {
  FEMALE_NAMES,
  MALE_NAMES,
  UNISEX_NAMES,
  SURNAMES,
  getFilteredNames,
  getAllSurnames
} from '../src/shared/wheels/turkishNames'

describe('Vrigo Wheels / Turkish Names & Surnames Local Dataset', () => {
  it('Requirement 1: Dataset contains rich collections of female, male, and unisex names', () => {
    expect(FEMALE_NAMES.length).toBeGreaterThanOrEqual(50)
    expect(MALE_NAMES.length).toBeGreaterThanOrEqual(50)
    expect(UNISEX_NAMES.length).toBeGreaterThanOrEqual(20)
    expect(SURNAMES.length).toBeGreaterThanOrEqual(50)
  })

  it('Requirement 2: Contains zero duplicate first names across all collections', () => {
    const allFirstNames = [...FEMALE_NAMES, ...MALE_NAMES, ...UNISEX_NAMES].map((n) => n.name)
    const uniqueFirstNames = new Set(allFirstNames)
    expect(allFirstNames.length).toBe(uniqueFirstNames.size)
  })

  it('Requirement 3: Contains zero duplicate surnames', () => {
    const allSurnames = SURNAMES.map((s) => s.surname)
    const uniqueSurnames = new Set(allSurnames)
    expect(allSurnames.length).toBe(uniqueSurnames.size)
  })

  it('Requirement 4: Preserves authentic Turkish Unicode characters accurately without corruption', () => {
    const joined = [...FEMALE_NAMES, ...MALE_NAMES, ...UNISEX_NAMES, ...SURNAMES]
      .map((item) => ('name' in item ? item.name : item.surname))
      .join(' ')

    expect(joined).toMatch(/[ÇĞİÖŞÜçğıöşü]/)
    expect(joined).toContain('Çelik')
    expect(joined).toContain('Öztürk')
    expect(joined).toContain('Şahin')
    expect(joined).toContain('Yıldırım')
    expect(joined).toContain('Gülşen')
  })

  it('Requirement 5: Gender filter correctly filters names and all returns full pool', () => {
    const female = getFilteredNames('female')
    expect(female.every((n) => n.gender === 'female')).toBe(true)
    expect(female.length).toBe(FEMALE_NAMES.length)

    const male = getFilteredNames('male')
    expect(male.every((n) => n.gender === 'male')).toBe(true)
    expect(male.length).toBe(MALE_NAMES.length)

    const unisex = getFilteredNames('unisex')
    expect(unisex.every((n) => n.gender === 'unisex')).toBe(true)
    expect(unisex.length).toBe(UNISEX_NAMES.length)

    const all = getFilteredNames('all')
    expect(all.length).toBe(FEMALE_NAMES.length + MALE_NAMES.length + UNISEX_NAMES.length)
  })

  it('Requirement 6: getAllSurnames returns complete surname dataset offline', () => {
    const surnames = getAllSurnames()
    expect(surnames.length).toBe(SURNAMES.length)
    expect(surnames.some((s) => s.surname === 'Yılmaz')).toBe(true)
    expect(surnames.some((s) => s.surname === 'Demir')).toBe(true)
  })
})
