import { describe, it, expect } from 'vitest'
import { ProposalNormalizer } from '../src/shared/ai/ProposalNormalizer'
import { APP_TOOLS, isToolDestructive, getToolCategory } from '../src/shared/ai/AIAppControl'

describe('AI App Control & Tool System', () => {
  it('registers all required tools across categories', () => {
    const toolNames = APP_TOOLS.map((t) => t.name)
    expect(toolNames).toContain('create_character')
    expect(toolNames).toContain('create_relationship')
    expect(toolNames).toContain('create_chapter')
    expect(toolNames).toContain('create_scene')
    expect(toolNames).toContain('change_cover')
    expect(toolNames).toContain('archive_book')
    expect(toolNames).toContain('delete_book')
    expect(toolNames).toContain('delete_character')
  })

  it('correctly identifies destructive actions for safety confirmation', () => {
    expect(isToolDestructive('delete_book')).toBe(true)
    expect(isToolDestructive('delete_character')).toBe(true)
    expect(isToolDestructive('create_character')).toBe(false)
    expect(isToolDestructive('create_scene')).toBe(false)
  })

  it('correctly maps tool categories', () => {
    expect(getToolCategory('create_character')).toBe('character')
    expect(getToolCategory('create_relationship')).toBe('relationship')
    expect(getToolCategory('create_scene')).toBe('story')
    expect(getToolCategory('archive_book')).toBe('library')
  })

  it('normalizes vrigo_action block into AIActionProposal', () => {
    const rawAiResponse = `
Anladım, Mert'in kardeşi Ayşe adında bir karakter oluşturuyorum.

\`\`\`vrigo_action
{
  "tool": "create_character",
  "parameters": {
    "name": "Ayşe Yılmaz",
    "role": "Mert'in kardeşi",
    "age": "14",
    "relativeOf": "Mert",
    "relationType": "Kardeş"
  }
}
\`\`\`
`
    const proposal = ProposalNormalizer.normalizeProposal(rawAiResponse)
    expect(proposal).toBeDefined()
    expect(proposal?.type).toBe('app_action')
    expect(proposal?.actionName).toBe('create_character')
    expect(proposal?.category).toBe('character')
    expect(proposal?.destructive).toBe(false)
    expect(proposal?.parameters.name).toBe('Ayşe Yılmaz')
    expect(proposal?.parameters.relativeOf).toBe('Mert')
  })

  it('flags destructive action in proposal when delete_character is called', () => {
    const rawAiResponse = `
\`\`\`vrigo_action
{
  "tool": "delete_character",
  "parameters": {
    "characterName": "Düşman Asker"
  }
}
\`\`\`
`
    const proposal = ProposalNormalizer.normalizeProposal(rawAiResponse)
    expect(proposal).toBeDefined()
    expect(proposal?.destructive).toBe(true)
    expect(proposal?.actionName).toBe('delete_character')
  })

  it('strips action blocks from user-visible text clean', () => {
    const raw = 'İşte cevabım:\n```vrigo_action\n{"tool":"create_chapter","parameters":{"title":"Bölüm 2"}}\n```\nUmarım beğenirsin.'
    const clean = ProposalNormalizer.stripActionBlocks(raw)
    expect(clean).not.toContain('```vrigo_action')
    expect(clean).not.toContain('"tool"')
    expect(clean).toContain('İşte cevabım:')
    expect(clean).toContain('Umarım beğenirsin.')
  })
})
