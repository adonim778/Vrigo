# Connecting an AI app to Vrigo

Vrigo includes a local [Model Context Protocol](https://modelcontextprotocol.io) server. A connected
app can read your books, plan and write in them, manage characters and timelines, make covers and
export. Changes appear live in the open window.

## Turn it on

In Vrigo open **Settings › AI** and choose *With my own AI app*; this switches the connection on.
Then, under *Connect an AI app*, pick yours.
The page shows a ready-to-paste block for each app, with your token and paths already filled in.
Copy it from there; the examples below only show the shape.

Vrigo has to be running for the tools to work.

| App | Transport | Where it goes |
| --- | --- | --- |
| Claude Code | HTTP | a `claude mcp add` command in your terminal |
| Cursor | HTTP | `mcp.json` |
| Claude Desktop | stdio | `claude_desktop_config.json` |
| Codex | stdio | `config.toml` |

```sh
# Claude Code
claude mcp add --scope user --transport http vrigo http://127.0.0.1:47821/mcp --header "Authorization: Bearer <token>"
```

```json
{
  "mcpServers": {
    "vrigo": { "command": "<path to vrigo.exe>", "args": ["--mcp-bridge", "<mcp settings folder>"] }
  }
}
```

Any other client that speaks MCP over stdio or Streamable HTTP can be configured the same way.

## What the tools can do

There are 75 tools in three groups.

| Group | Examples | Asks you first |
| --- | --- | --- |
| Read | list books, read a chapter or scene, search, outline, characters, timeline | no |
| Write | create books and scenes, write and edit text, set covers, notes, export | no, except changing the AI service |
| Delete and restore | delete scenes or books, restore a snapshot or backup | yes, every time |

The full catalogue is in [`src/shared/mcp/tools.ts`](../src/shared/mcp/tools.ts).

Safety details are in [SECURITY.md](../SECURITY.md).
