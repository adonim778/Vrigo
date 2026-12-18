/**
 * Minimal MCP server logic (tools only) for the Streamable HTTP transport, stateless, JSON responses.
 * Pure JSON-RPC in → JSON-RPC out; the HTTP layer and the app bridge live in McpService.
 */

import { MCP_TOOLS, MCP_TOOL_MAP, MCP_INSTRUCTIONS } from '../../../shared/mcp/tools'

export interface ToolOutcome {
  ok: boolean
  message: string
  data?: string
}

export type ToolRunner = (name: string, args: Record<string, any>) => Promise<ToolOutcome>

const SUPPORTED_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']

export function listToolsResult() {
  return {
    tools: MCP_TOOLS.map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
      annotations: {
        readOnlyHint: t.risk === 'read',
        destructiveHint: t.risk === 'destructive',
        openWorldHint: false
      }
    }))
  }
}

export function initializeResult(requestedVersion: unknown, appVersion: string) {
  return {
    protocolVersion: SUPPORTED_VERSIONS.includes(String(requestedVersion)) ? String(requestedVersion) : SUPPORTED_VERSIONS[1],
    capabilities: { tools: {} },
    serverInfo: { name: 'vrigo', title: 'Vrigo', version: appVersion },
    instructions: MCP_INSTRUCTIONS
  }
}

/** Returns a human readable problem, or null when the arguments fit the tool's schema. */
export function validateArgs(name: string, args: Record<string, any>): string | null {
  const tool = MCP_TOOL_MAP[name]
  if (!tool) return `Unknown tool: ${name}`
  for (const key of tool.inputSchema.required) {
    const v = args[key]
    if (v === undefined || v === null || (typeof v === 'string' && !v.trim())) return `Missing required argument: ${key}`
  }
  for (const [key, value] of Object.entries(args)) {
    const schema = tool.inputSchema.properties[key]
    if (!schema) return `Unknown argument "${key}" for ${name}. Accepted: ${Object.keys(tool.inputSchema.properties).join(', ') || '(none)'}`
    if (value === undefined || value === null) continue
    const actual = Array.isArray(value) ? 'array' : typeof value
    if (schema.type && actual !== schema.type) return `Argument "${key}" must be of type ${schema.type}.`
  }
  return null
}

/** Whether the writer has to approve this call in the app before it runs. */
export function needsApproval(name: string, args: Record<string, any>): boolean {
  if (MCP_TOOL_MAP[name]?.risk === 'destructive') return true
  // The saved API key is sent to whatever endpoint/provider is configured, so redirecting it is not a silent change.
  if (name === 'update_settings' && args.ai && typeof args.ai === 'object') {
    return 'endpoint' in args.ai || 'provider' in args.ai
  }
  return false
}

const rpcResult = (id: unknown, result: unknown) => ({ jsonrpc: '2.0', id, result })
const rpcError = (id: unknown, code: number, message: string) => ({ jsonrpc: '2.0', id, error: { code, message } })
const toolResult = (text: string, isError: boolean) => ({ content: [{ type: 'text', text }], isError })

/** Handles one JSON-RPC message. Returns null for notifications and client responses (nothing to send back). */
export async function handleMessage(msg: any, run: ToolRunner, appVersion: string): Promise<object | null> {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return rpcError(null, -32600, 'Invalid Request')
  const { id, method } = msg
  if (typeof method !== 'string') return 'result' in msg || 'error' in msg ? null : rpcError(id ?? null, -32600, 'Invalid Request')
  if (id === undefined || id === null) return null

  switch (method) {
    case 'initialize':
      return rpcResult(id, initializeResult(msg.params?.protocolVersion, appVersion))
    case 'ping':
      return rpcResult(id, {})
    case 'tools/list':
      return rpcResult(id, listToolsResult())
    case 'tools/call': {
      const name = String(msg.params?.name ?? '')
      if (!MCP_TOOL_MAP[name]) return rpcError(id, -32602, `Unknown tool: ${name}`)
      const args = msg.params?.arguments ?? {}
      if (typeof args !== 'object' || Array.isArray(args)) return rpcError(id, -32602, 'arguments must be an object')
      const problem = validateArgs(name, args)
      if (problem) return rpcResult(id, toolResult(problem, true))
      try {
        const out = await run(name, args)
        const text = out.data ? `${out.message}\n\n${out.data}` : out.message
        return rpcResult(id, toolResult(text, !out.ok))
      } catch (err: any) {
        return rpcResult(id, toolResult(err?.message || String(err), true))
      }
    }
    default:
      return rpcError(id, -32601, `Method not found: ${method}`)
  }
}
