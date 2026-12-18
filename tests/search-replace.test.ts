import { describe, it, expect } from 'vitest'
import {
  buildTurkishSearchRegex,
  buildExactStandaloneRegex,
  countMatchesInString,
  replaceInString,
  replaceInAST,
  countMatchesInAST,
  extractVariationsFromString,
  extractVariationsFromAST,
  cleanExtraBlankLinesInAST,
  cleanExcessiveSpacesInAST,
  cleanExtraBlankLinesInText,
  cleanExcessiveSpacesInText
} from '../src/shared/search/searchReplaceUtils'

describe('Turkish Search Regex & Word Boundaries', () => {
  it("matches base word and Turkish apostrophe suffixes for search (Ahmet, Ahmet'in, Ahmet’e, Ahmet'ten)", () => {
    const regex = buildTurkishSearchRegex('Ahmet', { wholeWord: true, matchSuffixes: true })
    expect(regex).not.toBeNull()

    const text = "Ahmet odaya girdi. Ahmet'in gözleri parlıyordu. Ahmet’e baktım. Ahmet'ten haber var mı?"
    const count = countMatchesInString(text, regex)
    expect(count).toBe(4)
  })

  it('strictly excludes compound words containing Ahmet (e.g. Ahmetcan, Ahmetler)', () => {
    const regex = buildTurkishSearchRegex('Ahmet', { wholeWord: true, matchSuffixes: true })
    expect(regex).not.toBeNull()

    const text = 'Ahmet geldi ama Ahmetcan gelmedi. Ahmetler toplantıdaydı.'
    const count = countMatchesInString(text, regex)
    // Only "Ahmet" should match, "Ahmetcan" and "Ahmetler" must NOT match!
    expect(count).toBe(1)
  })

  it('extracts all distinct variations correctly for search results', () => {
    const searchRegex = buildTurkishSearchRegex('Ahmet', { wholeWord: true, matchSuffixes: true })
    const text = `Ahmet eve geldi.
Ahmet'in telefonu çaldı.
Ahmet'e baktım.
Ahmet'i gördüm.
Ahmet'den haber geldi.
Ahmet'ten cevap bekledim.`

    const variations = extractVariationsFromString(text, searchRegex)
    expect(variations).toEqual({
      Ahmet: 1,
      "Ahmet'in": 1,
      "Ahmet'e": 1,
      "Ahmet'i": 1,
      "Ahmet'den": 1,
      "Ahmet'ten": 1
    })
  })

  it('Requirement 8: Replaces ONLY exact standalone Ahmet -> Şahika without corrupting suffixes', () => {
    const text = `Ahmet eve geldi.

Ahmet'in telefonu çaldı.

Ahmet'e baktım.

Ahmet'i gördüm.

Ahmet'den haber geldi.

Ahmet'ten cevap bekledim.`

    // Replace with exact standalone regex
    const exactRegex = buildExactStandaloneRegex('Ahmet')
    expect(exactRegex).not.toBeNull()

    const { newText, count } = replaceInString(text, exactRegex, 'Şahika')
    expect(count).toBe(1)

    // Verify expected exact text from user specification
    const expected = `Şahika eve geldi.

Ahmet'in telefonu çaldı.

Ahmet'e baktım.

Ahmet'i gördüm.

Ahmet'den haber geldi.

Ahmet'ten cevap bekledim.`

    expect(newText).toBe(expected)

    // Verify negative assertions: invalid Turkish derivations must NOT exist
    expect(newText).not.toContain("Şahika'den")
    expect(newText).not.toContain("Şahika'in")
    expect(newText).not.toContain("Şahika'e")
    expect(newText).not.toContain("Şahika'i")
    expect(newText).not.toContain("Şahika'ten")
  })

  it('Requirement 8 part 2: Separately replaces specific variation Ahmet\'den -> Şahika\'dan', () => {
    const text = `Şahika eve geldi.

Ahmet'in telefonu çaldı.

Ahmet'e baktım.

Ahmet'i gördüm.

Ahmet'den haber geldi.

Ahmet'ten cevap bekledim.`

    const regexAhmetden = buildExactStandaloneRegex("Ahmet'den")
    expect(regexAhmetden).not.toBeNull()

    const { newText, count } = replaceInString(text, regexAhmetden, "Şahika'dan")
    expect(count).toBe(1)

    expect(newText).toContain("Şahika'dan haber geldi.")
    expect(newText).toContain("Ahmet'in telefonu çaldı.")
    expect(newText).toContain("Ahmet'ten cevap bekledim.")
  })

  it('supports non-whole-word substring search when wholeWord is false', () => {
    const regex = buildTurkishSearchRegex('Ahmet', { wholeWord: false })
    const text = 'Ahmet ve Ahmetcan.'
    const count = countMatchesInString(text, regex)
    expect(count).toBe(2)
  })
})

describe('AST Search & Replace', () => {
  it('replaces exact matches inside TipTap JSONContent AST text nodes preserving node marks and structure', () => {
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Ahmet kapıyı açtı. ' },
            { type: 'text', marks: [{ type: 'bold' }], text: "Ahmet'in ceketi siyahtı." }
          ]
        },
        {
          type: 'sceneBreak'
        },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Ahmetcan orada değildi. Ahmet bahçedeydi.' }
          ]
        }
      ]
    }

    const searchRegex = buildTurkishSearchRegex('Ahmet', { wholeWord: true, matchSuffixes: true })
    const totalSearchMatches = countMatchesInAST(doc, searchRegex)
    expect(totalSearchMatches).toBe(3) // Ahmet, Ahmet'in, Ahmet

    const variations = extractVariationsFromAST(doc, searchRegex)
    expect(variations['Ahmet']).toBe(2)
    expect(variations["Ahmet'in"]).toBe(1)

    // When replacing with exact standalone match:
    const exactRegex = buildExactStandaloneRegex('Ahmet')
    const { newDoc, count } = replaceInAST(doc, exactRegex, 'Şahika')
    expect(count).toBe(2) // Only the two exact "Ahmet" instances

    expect(newDoc.content[0].content[0].text).toBe('Şahika kapıyı açtı. ')
    expect(newDoc.content[0].content[1].text).toBe("Ahmet'in ceketi siyahtı.") // Untouched!
    expect(newDoc.content[0].content[1].marks).toEqual([{ type: 'bold' }])
    expect(newDoc.content[1].type).toBe('sceneBreak')
    expect(newDoc.content[2].content[0].text).toBe('Ahmetcan orada değildi. Şahika bahçedeydi.')
  })
})

describe('Text Cleaning (Boş Satır ve Fazla Boşluk)', () => {
  it('collapses multiple contiguous empty paragraphs while preserving sceneBreak and text', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Paragraf 1' }] },
        { type: 'paragraph', content: [] },
        { type: 'paragraph', content: [{ type: 'text', text: '   ' }] },
        { type: 'paragraph', content: [] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Paragraf 2' }] },
        { type: 'sceneBreak' },
        { type: 'paragraph', content: [{ type: 'text', text: 'Paragraf 3' }] }
      ]
    }

    const { newDoc, removedCount } = cleanExtraBlankLinesInAST(doc)
    expect(removedCount).toBe(2) // 3 contiguous empty paragraphs reduced to 1
    expect(newDoc.content.length).toBe(5)
    expect(newDoc.content[0].content[0].text).toBe('Paragraf 1')
    expect(newDoc.content[1].type).toBe('paragraph')
    expect(newDoc.content[2].content[0].text).toBe('Paragraf 2')
    expect(newDoc.content[3].type).toBe('sceneBreak')
    expect(newDoc.content[4].content[0].text).toBe('Paragraf 3')
  })

  it('merges multiple consecutive spaces in text and AST', () => {
    const rawText = 'Bu    bir    deneme   cümlesidir.'
    const { newText, count } = cleanExcessiveSpacesInText(rawText)
    expect(count).toBe(3)
    expect(newText).toBe('Bu bir deneme cümlesidir.')

    const doc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Birinci   cümle.  İkinci    cümle.' }]
        }
      ]
    }
    const { newDoc, cleanedCount } = cleanExcessiveSpacesInAST(doc)
    expect(cleanedCount).toBe(3)
    expect(newDoc.content[0].content[0].text).toBe('Birinci cümle. İkinci cümle.')
  })
})

describe('BatchReplaceInManuscript Flow & Requirement 8 Verification', () => {
  it('Requirement 8: Replaces ONLY standalone Ahmet -> Şahika across scenes and leaves inflections untouched', () => {
    const testBody = `Ahmet eve geldi.

Ahmet'in telefonu çaldı.

Ahmet'e baktım.

Ahmet'i gördüm.

Ahmet'den haber geldi.

Ahmet'ten cevap bekledim.`

    // Simulate batch replace: Ahmet -> Şahika
    const exactRegex = buildExactStandaloneRegex('Ahmet')
    expect(exactRegex).not.toBeNull()

    const { newText: bodyAfter1, count: count1 } = replaceInString(testBody, exactRegex, 'Şahika')
    expect(count1).toBe(1)

    // Line 1 changed to Şahika eve geldi.
    expect(bodyAfter1).toContain('Şahika eve geldi.')
    // Suffixes must remain completely untouched!
    expect(bodyAfter1).toContain("Ahmet'in telefonu çaldı.")
    expect(bodyAfter1).toContain("Ahmet'e baktım.")
    expect(bodyAfter1).toContain("Ahmet'i gördüm.")
    expect(bodyAfter1).toContain("Ahmet'den haber geldi.")
    expect(bodyAfter1).toContain("Ahmet'ten cevap bekledim.")

    // Critical negative checks: no ungrammatical Turkish derivations!
    expect(bodyAfter1).not.toContain("Şahika'den")
    expect(bodyAfter1).not.toContain("Şahika'in")
    expect(bodyAfter1).not.toContain("Şahika'e")
    expect(bodyAfter1).not.toContain("Şahika'i")
    expect(bodyAfter1).not.toContain("Şahika'ten")

    // Now separately replace Ahmet'den -> Şahika'dan
    const regexAhmetden = buildExactStandaloneRegex("Ahmet'den")
    expect(regexAhmetden).not.toBeNull()

    const { newText: bodyAfter2, count: count2 } = replaceInString(bodyAfter1, regexAhmetden, "Şahika'dan")
    expect(count2).toBe(1)
    expect(bodyAfter2).toContain("Şahika'dan haber geldi.")
    expect(bodyAfter2).toContain("Ahmet'in telefonu çaldı.")
    expect(bodyAfter2).toContain("Ahmet'ten cevap bekledim.")
  })
})

