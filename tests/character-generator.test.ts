import { describe, it, expect } from 'vitest'
import {
  calculateBirthYearFromAge,
  calculateAgeFromBirthYear,
  generateRandomName,
  generateRandomPhysical,
  generateRandomPersonality,
  generateFullCharacterCard,
  generateRelative,
  generateConnectedCharacter,
  getCurrentYear
} from '../src/shared/story/characterGenerator'
import { Character } from '../src/shared/types'

describe('Character Generator & Card System (Aşama 1)', () => {
  const currentYear = getCurrentYear()

  it('1. Calculates birth year and age consistently', () => {
    const age = 17
    const birthYear = calculateBirthYearFromAge(age, currentYear)
    expect(birthYear).toBe(currentYear - 17)

    const calcAge = calculateAgeFromBirthYear(birthYear!, currentYear)
    expect(calcAge).toBe(17)
  })

  it('2. Preserves user manually entered fields and does not overwrite them', () => {
    const existing: Partial<Character> = {
      firstName: 'Mert',
      surname: 'Yılmaz',
      name: 'Mert Yılmaz',
      age: '25',
      hairColor: 'Özel Mavi',
      occupation: 'Yıldız Gemisi Kaptanı'
    }

    const generated = generateFullCharacterCard({ existing, currentYear })

    expect(generated.firstName).toBe('Mert')
    expect(generated.surname).toBe('Yılmaz')
    expect(generated.name).toBe('Mert Yılmaz')
    expect(generated.age).toBe('25')
    expect(generated.birthYear).toBe(String(currentYear - 25))
    expect(generated.hairColor).toBe('Özel Mavi')
    expect(generated.occupation).toBe('Yıldız Gemisi Kaptanı')

    // Empty fields were populated
    expect(generated.eyeColor).toBeDefined()
    expect(generated.personality).toBeDefined()
    expect(generated.strengths).toBeDefined()
    expect(generated.hometown).toBeDefined()
  })

  it('3. Generates age and birth year together without contradiction when starting empty', () => {
    const generated = generateFullCharacterCard({ existing: {}, currentYear })

    expect(generated.name).toBeDefined()
    expect(generated.age).toBeDefined()
    expect(generated.birthYear).toBeDefined()

    const ageNum = parseInt(generated.age!, 10)
    const birthYearNum = parseInt(generated.birthYear!, 10)
    expect(currentYear - birthYearNum).toBe(ageNum)
  })

  it('4. Akraba Üret: 16-year-old character NEVER gets a child or older child', () => {
    const teenChar: Character = {
      id: 'char_teen',
      projectId: 'proj_1',
      name: 'Mert Genç',
      firstName: 'Mert',
      surname: 'Genç',
      age: '16',
      birthYear: String(currentYear - 16),
      aliases: [],
      description: 'Genç lise öğrencisi',
      tags: [],
      createdAt: '',
      updatedAt: ''
    }

    // Try generating relatives 20 times, none should ever be a child
    for (let i = 0; i < 20; i++) {
      const rel = generateRelative(teenChar)
      expect(rel.relationshipType).not.toBe('çocuğu')
      expect(rel.relationshipType).not.toBe('kızı')
      expect(rel.relationshipType).not.toBe('oğlu')

      const relAge = parseInt(rel.newCharacter.age || '0', 10)
      if (rel.relationshipType === 'anne' || rel.relationshipType === 'baba') {
        expect(relAge).toBeGreaterThanOrEqual(35) // Mother/father must be older
      }
    }
  })

  it('5. Akraba Üret: generates consistent relative character and relationship data', () => {
    const adultChar: Character = {
      id: 'char_adult',
      projectId: 'proj_1',
      name: 'Mert Demir',
      firstName: 'Mert',
      surname: 'Demir',
      age: '30',
      birthYear: String(currentYear - 30),
      aliases: [],
      description: 'Mimar',
      tags: [],
      createdAt: '',
      updatedAt: ''
    }

    const result = generateRelative(adultChar, 'Kardeş')
    expect(result.newCharacter).toBeDefined()
    expect(result.relationshipType).toBeDefined()
    expect(result.newCharacter.projectId).toBe('proj_1')
    expect(result.newCharacter.name).toContain('Demir')
    expect(result.newCharacter.id).toBeDefined()
  })

  it('6. Bağlantılı Karakter Üret: generates connected character with narrative context', () => {
    const baseChar: Character = {
      id: 'char_base',
      projectId: 'proj_1',
      name: 'Selin Doğan',
      age: '28',
      aliases: [],
      description: 'Dedektif',
      tags: [],
      createdAt: '',
      updatedAt: ''
    }

    const result = generateConnectedCharacter(baseChar, 'Düşman')
    expect(result.newCharacter).toBeDefined()
    expect(result.relationshipType).toBe('düşman')
    expect(result.newCharacter.name).toBeDefined()
    expect(result.newCharacter.description).toContain('Selin Doğan')
  })
})
