import { describe, it, expect } from 'vitest'
import {
  APP_TOOLS,
  APP_TOOL_REGISTRY,
  buildAppControlPrompt,
  parseAppActionBlocks,
  getToolRisk
} from '../src/shared/ai/AIAppControl'
import { resolveModelCapabilities } from '../src/shared/ai/ModelCapabilities'

describe('AI tool registry', () => {
  it('covers the whole app: every category has tools and risks are consistent', () => {
    const categories = new Set(APP_TOOLS.map((t) => t.category))
    for (const c of ['library', 'book', 'story', 'editor', 'character', 'relationship', 'location', 'world', 'notes', 'timeline', 'snapshot', 'navigation', 'settings']) {
      expect(categories.has(c as any)).toBe(true)
    }
    expect(APP_TOOLS.length).toBeGreaterThanOrEqual(50)
    for (const t of APP_TOOLS) {
      expect(t.isDestructive).toBe(t.risk === 'destructive')
      expect(t.name).toMatch(/^[a-z_]+$/)
    }
  })

  it('classifies deletes and restores as destructive and inspection tools as read', () => {
    for (const n of ['delete_book', 'delete_chapter', 'delete_scene', 'delete_character', 'restore_snapshot']) {
      expect(getToolRisk(n)).toBe('destructive')
    }
    for (const n of ['get_outline', 'read_scene', 'search_text', 'list_characters', 'list_books']) {
      expect(getToolRisk(n)).toBe('read')
    }
    expect(getToolRisk('create_scene')).toBe('write')
  })
})

describe('Multi-action parsing', () => {
  it('extracts several vrigo_action blocks in order and ignores non-tool JSON', () => {
    const reply = `Önce okuyayım, sonra ekleyeyim.

\`\`\`vrigo_action
{"action":"read_scene","description":"Sahneyi oku","parameters":{"sceneTitle":"Giriş"}}
\`\`\`
\`\`\`vrigo_action
{"action":"create_character","description":"Ayşe'yi ekle","parameters":{"name":"Ayşe","role":"Antagonist"}}
\`\`\`
\`\`\`entity
{"entityType":"character","name":"Mert"}
\`\`\``
    const actions = parseAppActionBlocks(reply)
    expect(actions.map((a) => a.actionName)).toEqual(['read_scene', 'create_character'])
    expect(actions[0].risk).toBe('read')
    expect(actions[1].parameters.name).toBe('Ayşe')
  })

  it('accepts an actions array and enforces the per-turn limit', () => {
    const reply = `\`\`\`vrigo_action
{"actions":[
  {"action":"create_chapter","parameters":{"title":"A"}},
  {"action":"create_chapter","parameters":{"title":"B"}},
  {"action":"create_chapter","parameters":{"title":"C"}},
]}
\`\`\``
    expect(parseAppActionBlocks(reply, 10)).toHaveLength(3)
    expect(parseAppActionBlocks(reply, 2)).toHaveLength(2)
  })

  it('ignores unknown tools (no hallucinated actions) and document-edit blocks', () => {
    const reply = `\`\`\`vrigo_action
{"action":"launch_rocket","parameters":{}}
\`\`\`
\`\`\`action
{"action":"replace_text","suggested":"yeni metin"}
\`\`\``
    expect(parseAppActionBlocks(reply)).toHaveLength(0)
  })
})

describe('Model capability profiles', () => {
  it('gives frontier models the full toolset and long chains', () => {
    for (const [provider, model] of [['anthropic', 'claude-sonnet-4-5'], ['openai', 'gpt-4o'], ['gemini', 'gemini-2.5-pro']] as const) {
      const c = resolveModelCapabilities(provider, model)
      expect(c.tier).toBe('full')
      expect(c.maxActionsPerTurn).toBeGreaterThanOrEqual(8)
      expect(c.maxAgentSteps).toBeGreaterThanOrEqual(5)
    }
    expect(resolveModelCapabilities('anthropic', 'claude-opus-4-1').thinking).toBe(true)
    expect(resolveModelCapabilities('gemini', 'gemini-2.5-flash').vision).toBe(true)
  })

  it('scales local models by parameter count', () => {
    expect(resolveModelCapabilities('ollama', 'qwen3:4b').tier).toBe('compact')
    expect(resolveModelCapabilities('ollama', 'qwen3.5:9b').tier).toBe('standard')
    expect(resolveModelCapabilities('ollama', 'llama3.3:70b').tier).toBe('full')
    expect(resolveModelCapabilities('ollama', 'qwen3.5:9b').thinking).toBe(true)
    expect(resolveModelCapabilities('ollama', 'gemma3:1b').maxActionsPerTurn).toBe(1)
  })

  it('uses server-reported hints for unknown local models', () => {
    const c = resolveModelCapabilities('ollama', 'my-custom-model', { parameterSize: '27B', supportsThinking: true, contextLength: 32768 })
    expect(c.tier).toBe('standard')
    expect(c.thinking).toBe(true)
    expect(c.contextWindow).toBe(32768)
  })
})

describe('Capability-aware prompt', () => {
  it('compact models see a trimmed catalogue and a one-action limit; full models see everything', () => {
    const compact = buildAppControlPrompt('en', { tier: 'compact', maxActionsPerTurn: 1, maxAgentSteps: 1 })
    const full = buildAppControlPrompt('en', { tier: 'full', maxActionsPerTurn: 10, maxAgentSteps: 6 })
    expect(compact).toContain('create_scene')
    expect(compact).not.toContain('create_timeline_event')
    expect(full).toContain('create_timeline_event')
    expect(full).toContain('At most 10 action(s)')
    expect(compact.length).toBeLessThan(full.length)
    expect(Object.keys(APP_TOOL_REGISTRY).every((n) => full.includes(n))).toBe(true)
  })

  it('embeds the live app state so the model can use real names', () => {
    const prompt = buildAppControlPrompt('tr', { tier: 'standard', maxActionsPerTurn: 4, maxAgentSteps: 3 }, 'Açık kitap: "Kış Masalı"')
    expect(prompt).toContain('UYGULAMANIN ŞU ANKİ DURUMU')
    expect(prompt).toContain('Kış Masalı')
  })
})
