/** State of the local MCP server, as shown in Settings > AI connections. */
export interface McpStatus {
  enabled: boolean
  running: boolean
  port: number
  token: string
  url: string
  error: string | null
  /** Program and arguments an MCP client launches for the stdio bridge (Vrigo itself). */
  command: string
  args: string[]
}
