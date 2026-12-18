import { describe, expect, it } from 'vitest'
import { LANGUAGES } from '../../../shared/i18n/languages'
import { en } from './locales/en'
import { extraEn } from './locales/extra.en'
import { uiEn } from './locales/ui.en'
import { autoEn } from './locales/auto.en'
import { autoTr } from './locales/auto.tr'

const cores = import.meta.glob('./locales/core/*.ts', { eager: true }) as Record<string, { default: Record<string, string> }>

function flatten(obj: any, prefix = '', out: Record<string, string> = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k
    if (typeof v === 'string') out[key] = v
    else if (v && typeof v === 'object') flatten(v, key, out)
  }
  return out
}

// The old tutorial dictionary (steps and shortcuts demo) belongs to a modal that no longer renders anything.
const retired = /^tutorial\.(steps|shortcutsDemo)\./
const english: Record<string, string> = Object.fromEntries(
  Object.entries({ ...flatten(en), ...extraEn, ...uiEn, ...autoEn }).filter(([k]) => !retired.test(k))
)
const placeholders = (s: string) => (s.match(/\{[A-Za-z]+\}/g) || []).sort().join(',')

describe('interface languages', () => {
  it('every language in the registry has a dictionary file (tr and en are built in)', () => {
    for (const l of LANGUAGES) {
      if (l.code === 'tr' || l.code === 'en') continue
      expect(cores[`./locales/core/${l.code}.ts`], `missing core file for ${l.code}`).toBeTruthy()
    }
  })

  it('no stray dictionary files for languages that were dropped', () => {
    const known = new Set(LANGUAGES.map((l) => l.code))
    for (const path of Object.keys(cores)) {
      const code = path.match(/core\/(\w+)\.ts$/)?.[1]
      expect(known.has(code as any), `${path} is not in the language registry`).toBe(true)
    }
  })

  it('Turkish and English cover the same inline strings', () => {
    expect(Object.keys(autoTr).sort()).toEqual(Object.keys(autoEn).sort())
  })

  for (const l of LANGUAGES) {
    if (l.code === 'tr' || l.code === 'en') continue
    it(`${l.native} has every English key with matching placeholders`, () => {
      const dict = cores[`./locales/core/${l.code}.ts`]?.default || {}
      const missing = Object.keys(english).filter((k) => !(k in dict))
      expect(missing.slice(0, 15), `${missing.length} keys missing in ${l.code}`).toEqual([])
      const bad = Object.keys(english).filter((k) => k in dict && placeholders(english[k]) !== placeholders(dict[k]))
      expect(bad.slice(0, 10)).toEqual([])
    })
  }
})
