import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { PROJECT_TEMPLATES, getTemplate } from '../src/shared/projectTemplates'
describe('Project templates', () => {
  it('ships every template in both languages with matching structure sizes', () => {
    expect(PROJECT_TEMPLATES.length).toBeGreaterThanOrEqual(6)
    for (const tpl of PROJECT_TEMPLATES) {
      expect(tpl.structure.tr.length).toBeGreaterThan(0)
      expect(tpl.structure.tr.length).toBe(tpl.structure.en.length)
      tpl.structure.tr.forEach((chapter, i) => {
        expect(chapter.scenes.length).toBe(tpl.structure.en[i].scenes.length)
      })
    }
    expect(getTemplate('does-not-exist').id).toBe(PROJECT_TEMPLATES[0].id)
  })
})
