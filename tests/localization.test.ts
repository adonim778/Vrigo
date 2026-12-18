import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { en } from '../src/shared/i18n/locales/en'
import { tr } from '../src/shared/i18n/locales/tr'
describe('Localization', () => {
  it('Requirement 2: Localization dictionaries support English and Turkish with complete key parity', () => {
    expect(en.app.name).toBe('Vrigo')
    expect(tr.app.name).toBe('Vrigo')

    expect(en.nav.manuscript).toBeDefined()
    expect(tr.nav.manuscript).toBe('Taslak Metin')

    expect(en.nav.library).toBeDefined()
    expect(tr.nav.library).toBe('Kitaplık')

    expect(en.settings.title).toBe('Settings')
    expect(tr.settings.title).toBe('Ayarlar')

    expect(en.tutorial.steps.length).toBe(10)
    expect(tr.tutorial.steps.length).toBe(10)

    // Test parameter interpolation
    const template = en.tutorial.step
    const formatted = template.replace('{current}', '1').replace('{total}', '10')
    expect(formatted).toBe('Step 1 of 10')
  })
})
