/** State of the local MCP server, as shown in Settings > AI connections. */
export interface McpStatus {
  enabled: boolean
  running: boolean
  port: number
  token: string
  url: string
  error: string | null
  /** Executable MCP clients launch for the stdio bridge (Vrigo itself, in Node mode). */
  command: string
  scriptPath: string
}
