/**
 * ModelCapabilities.ts
 *
 * Model-agnostic capability profile. The assistant adapts its behaviour (how many tools it is
 * told about, how many steps it may chain, how much history it keeps) to what the selected
 * model can realistically do. Shared by the main process (prompt building) and the renderer
 * (capability chips in the chat panel), so both always agree.
 */

export type CapabilityTier = 'compact' | 'standard' | 'full'

export interface ModelCapabilities {
  /** compact: small local models · standard: mid-size · full: frontier / large models */
  tier: CapabilityTier
  family: string
  /** Can drive the app through tool/action blocks. */
  tools: boolean
  /** Exposes a reasoning / thinking channel. */
  thinking: boolean
  /** Accepts images (informational — shown as a chip). */
  vision: boolean
  /** Approximate context window in tokens. */
  contextWindow: number
  /** How many app actions the model may emit in one reply. */
  maxActionsPerTurn: number
  /** How many read → think → act rounds the assistant may chain on its own. */
  maxAgentSteps: number
  /** Conversation turns kept in the prompt. */
  historyTurns: number
  /** Reply token budget floor. */
  minReplyTokens: number
}

export interface ModelInfoHint {
  supportsThinking?: boolean
  supportsTools?: boolean
  contextLength?: number
  parameterSize?: string
}

const TIER_PRESETS: Record<
  CapabilityTier,
  Pick<ModelCapabilities, 'maxActionsPerTurn' | 'maxAgentSteps' | 'historyTurns' | 'minReplyTokens'>
> = {
  compact: { maxActionsPerTurn: 1, maxAgentSteps: 1, historyTurns: 12, minReplyTokens: 2048 },
  standard: { maxActionsPerTurn: 4, maxAgentSteps: 3, historyTurns: 24, minReplyTokens: 4096 },
  full: { maxActionsPerTurn: 10, maxAgentSteps: 6, historyTurns: 40, minReplyTokens: 8192 }
}

function parseParamSizeB(model: string, parameterSize?: string): number | null {
  const source = `${parameterSize || ''} ${model}`.toLowerCase()
  const match = source.match(/(\d+(?:\.\d+)?)\s*b(?![a-z])/)
  if (match) return parseFloat(match[1])
  return null
}

function tierFromSize(sizeB: number | null, fallback: CapabilityTier): CapabilityTier {
  if (sizeB === null) return fallback
  if (sizeB < 8) return 'compact'
  if (sizeB <= 32) return 'standard'
  return 'full'
}

export function resolveModelCapabilities(
  provider: string | undefined,
  modelName: string | undefined,
  hint?: ModelInfoHint
): ModelCapabilities {
  const model = (modelName || '').toLowerCase()
  const prov = (provider || '').toLowerCase()
  const sizeB = parseParamSizeB(model, hint?.parameterSize)

  let family = 'generic'
  let tier: CapabilityTier = prov === 'ollama' ? 'standard' : 'full'
  let thinking = Boolean(hint?.supportsThinking)
  let vision = false
  let contextWindow = hint?.contextLength || 8192
  let tools = hint?.supportsTools !== false

  if (/claude|opus|sonnet|haiku|fable/.test(model)) {
    family = 'claude'
    tier = 'full'
    thinking = true
    vision = true
    contextWindow = Math.max(contextWindow, 200_000)
  } else if (/gpt-?5|gpt-?4|gpt-?3\.5|chatgpt|\bo[134](?:-|$)/.test(model)) {
    family = 'gpt'
    tier = /mini|nano|3\.5/.test(model) ? 'standard' : 'full'
    thinking = thinking || /gpt-?5|\bo[134]/.test(model)
    vision = /gpt-?4o|gpt-?4\.1|gpt-?5|gpt-?4-turbo|\bo[134]/.test(model)
    contextWindow = Math.max(contextWindow, /gpt-?3\.5/.test(model) ? 16_000 : 128_000)
  } else if (/gemini/.test(model)) {
    family = 'gemini'
    tier = /flash-?lite|nano/.test(model) ? 'standard' : 'full'
    thinking = thinking || /2\.5|3\.|thinking/.test(model)
    vision = true
    contextWindow = Math.max(contextWindow, 1_000_000)
  } else if (/deepseek/.test(model)) {
    family = 'deepseek'
    tier = sizeB !== null && sizeB < 32 ? tierFromSize(sizeB, 'standard') : 'full'
    thinking = thinking || /r1|reason/.test(model)
    contextWindow = Math.max(contextWindow, 64_000)
  } else if (/qwen/.test(model)) {
    family = 'qwen'
    tier = tierFromSize(sizeB, prov === 'ollama' ? 'standard' : 'full')
    thinking = thinking || /qwen-?3|qwq|thinking/.test(model)
    vision = /vl/.test(model)
    contextWindow = Math.max(contextWindow, 32_000)
  } else if (/gemma/.test(model)) {
    family = 'gemma'
    tier = tierFromSize(sizeB, 'standard')
    vision = /gemma-?3|gemma-?4/.test(model)
    contextWindow = Math.max(contextWindow, 8192)
  } else if (/llama/.test(model)) {
    family = 'llama'
    tier = tierFromSize(sizeB, 'standard')
    vision = /vision|llama-?3\.2-(?:11|90)b|llama-?4/.test(model)
    contextWindow = Math.max(contextWindow, 32_000)
  } else if (/mistral|mixtral|ministral|magistral/.test(model)) {
    family = 'mistral'
    tier = /large|mixtral|medium/.test(model) ? 'full' : tierFromSize(sizeB, 'standard')
    thinking = thinking || /magistral/.test(model)
    contextWindow = Math.max(contextWindow, 32_000)
  } else if (/phi/.test(model)) {
    family = 'phi'
    tier = tierFromSize(sizeB, 'compact')
  } else if (sizeB !== null) {
    tier = tierFromSize(sizeB, tier)
  }

  // Explicit server-side signal: an Ollama model that reports no tool support gets the safest profile.
  if (hint?.supportsTools === false && prov === 'ollama') {
    tier = 'compact'
    tools = true // text-protocol actions still work without native tool calling
  }

  const preset = TIER_PRESETS[tier]
  return {
    tier,
    family,
    tools,
    thinking,
    vision,
    contextWindow,
    maxActionsPerTurn: preset.maxActionsPerTurn,
    maxAgentSteps: preset.maxAgentSteps,
    historyTurns: preset.historyTurns,
    minReplyTokens: preset.minReplyTokens
  }
}

export function formatContextWindow(tokens: number): string {
  if (tokens >= 1_000_000) return `${Math.round(tokens / 100_000) / 10}M`
  if (tokens >= 1000) return `${Math.round(tokens / 1000)}K`
  return String(tokens)
}
