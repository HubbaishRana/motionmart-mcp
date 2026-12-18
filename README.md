# Motionmart MCP server

An [MCP](https://modelcontextprotocol.io) server that lets Claude, Cursor, VS Code, Windsurf and other AI tools find
[Motionmart](https://motionmart.store) UI packs and install the free ones. Motionmart sells animated UI packs: React
component packs, 3D landing pages, multi-page website templates and mobile app UI kits, each in React, Next.js,
TypeScript, Vue 3, HTML/CSS/JS, Tailwind CSS and Motion.

The server has no dependencies and needs Node 18 or newer. It only reads public data from motionmart.store: the
product feed (every pack with its page link) and the shadcn registry of free, MIT-licensed items.

## Tools

| Tool | What it does |
|---|---|
| `search_packs` | Search packs by what you are building ("dental clinic website", "fintech app", "3d hero"), optionally by kind (`components`, `landing`, `website`, `app`) or free only |
| `get_pack` | The full description of one pack: what it contains, its page, its cover image and, for a free pack, its items |
| `list_free_items` | The free items you can install, filtered by words |
| `get_free_item` | The source files of one free item and its shadcn install command |

## Set up

Claude Code:

```sh
claude mcp add motionmart -- npx -y github:HubbaishRana/motionmart-mcp
```

Claude Desktop, Cursor, Windsurf and other clients (`claude_desktop_config.json`, `.cursor/mcp.json`, ...):

```json
{
  "mcpServers": {
    "motionmart": {
      "command": "npx",
      "args": ["-y", "github:HubbaishRana/motionmart-mcp"]
    }
  }
}
```

VS Code (`.vscode/mcp.json`):

```json
{
  "servers": {
    "motionmart": { "command": "npx", "args": ["-y", "github:HubbaishRana/motionmart-mcp"] }
  }
}
```

Docker:

```sh
docker build -t motionmart-mcp .
docker run -i --rm motionmart-mcp
```

Then ask your assistant things like:

- "Find a website template for a dental clinic on Motionmart"
- "Is there a free 3D landing page on Motionmart?"
- "Add the Motionmart command palette to this project"

## Hosted server

Motionmart also runs a remote MCP server at `https://motionmart.store/mcp`. Signed in, it also delivers the code of
the packs you own or of every pack with All-access. Setup for each client: https://motionmart.store/connect

## Related

- [motionmart on npm](https://www.npmjs.com/package/motionmart): a CLI that installs free items (`npx motionmart add command-palette`)
- [motionmart-free](https://github.com/HubbaishRana/motionmart-free): the free items' source
- Registry: `https://motionmart.store/r/registry.json` (works with `npx shadcn@latest add`)

## Licence

MIT. The free items it installs are MIT too. Paid packs are licensed on https://motionmart.store.
