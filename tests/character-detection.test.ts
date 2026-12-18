import { describe, it, expect } from 'vitest'
import { detectCandidateCharacters } from '../src/shared/ai/CharacterDetector'

describe('Vrigo Candidate Character Detection with Name Database', () => {
  it('1. Detects Merve from "Kahvaltı yaparken sabah Merve geldi." without mistaking Kahvaltı or sabah', () => {
    const text = 'Kahvaltı yaparken sabah Merve geldi.'
    const candidates = detectCandidateCharacters(text)

    expect(candidates.length).toBe(1)
    expect(candidates[0].name).toBe('Merve')
    expect(candidates.some((c) => c.name.toLowerCase() === 'kahvaltı')).toBe(false)
    expect(candidates.some((c) => c.name.toLowerCase() === 'sabah')).toBe(false)
  })

  it('2. Supports apostrophe-separated Turkish suffixes like "Merve\'nin" and "Ahmet\'e"', () => {
    const text = "Merve'nin çantası masadaydı. Ahmet'e haber verdin mi?"
    const candidates = detectCandidateCharacters(text)

    expect(candidates.length).toBe(2)
    const names = candidates.map((c) => c.name)
    expect(names).toContain('Merve')
    expect(names).toContain('Ahmet')
  })

  it('3. Supports non-apostrophe Turkish suffixes like "Merveye" and "Merveden"', () => {
    const text = 'Merveye doğru baktı ve Merveden bir işaret bekledi.'
    const candidates = detectCandidateCharacters(text)

    expect(candidates.length).toBe(1)
    expect(candidates[0].name).toBe('Merve')
  })

  it('4. Ignores registered Story Bible characters', () => {
    const text = 'Kahvaltı yaparken sabah Merve ve Zeynep geldi.'
    // Merve is registered in Story Bible, Zeynep is not
    const candidates = detectCandidateCharacters(text, ['Merve'])

    expect(candidates.length).toBe(1)
    expect(candidates[0].name).toBe('Zeynep')
  })

  it('5. Ignores days of the week, meal names and common stopwords even if capitalized at sentence start', () => {
    const text = 'Pazar günü buluştuk. Sabah erkenden kalktı. Kahvaltı çok güzeldi. Sonra Cemil aradı.'
    const candidates = detectCandidateCharacters(text)

    expect(candidates.length).toBe(1)
    expect(candidates[0].name).toBe('Cemil')
    expect(candidates.some((c) => c.name === 'Pazar')).toBe(false)
    expect(candidates.some((c) => c.name === 'Sabah')).toBe(false)
    expect(candidates.some((c) => c.name === 'Kahvaltı')).toBe(false)
  })

  it('6. Supports custom user name lists passed to detector', () => {
    const text = 'Karanlık dehlizden Eldrin çıktı.'
    const candidates = detectCandidateCharacters(text, [], ['Eldrin'])

    expect(candidates.length).toBe(1)
    expect(candidates[0].name).toBe('Eldrin')
  })
})
