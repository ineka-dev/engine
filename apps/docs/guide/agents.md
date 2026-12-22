---
description: Let a coding agent play the running game, with MCP tools, commands and a chat
---

# AI agents

`@ineka/agent` lets a coding agent such as Claude Code, Codex or Cursor play your running game. The agent reads your nodes, changes their values, holds keys for an exact number of steps, and checks that the code it wrote works. The package also adds a chat to the [editor](./editor).

```bash
npm install -D @ineka/agent
```

Add the plugin to Vite, version 6 or later, with Node 22 or later:

```ts
// vite.config.ts
import { inekaAgent } from '@ineka/agent'
import { defineConfig } from 'vite'

export default defineConfig({ plugins: [inekaAgent()] })
```

Then tell the agents of this project about it:

```bash
npx ineka init
```

Start your development server, open the game in a browser, and ask your agent for something that it has to see: "Hold right for one second. Does the player stop at the wall?"

You change nothing in the code of the game. The plugin works in the development server, and a build contains nothing of it.

## What init writes

| File | |
| --- | --- |
| `.mcp.json` | The MCP server `ineka`, next to the ones you have |
| `AGENTS.md` | A few lines about the engine, between two markers |
| `CLAUDE.md` | A link to `AGENTS.md`, if you do not have this file |
| `.claude/skills`, `.agents/skills` | Three skills: write gameplay, playtest, debug |

It keeps the rest of these files. Run it again after an update of the package.

### Other agents

Some agents do not read `.mcp.json`. Give them the same command in their own settings:

::: code-group

```toml [Codex: .codex/config.toml]
[mcp_servers.ineka]
command = "npx"
args = [
  "--no-install",
  "ineka",
  "mcp"
]
```

```json [Cursor: .cursor/mcp.json]
{ "mcpServers": { "ineka": { "command": "npx", "args": ["--no-install", "ineka", "mcp"] } } }
```

```json [VS Code: .vscode/mcp.json]
{ "servers": { "ineka": { "command": "npx", "args": ["--no-install", "ineka", "mcp"] } } }
```

:::

## What an agent can do

Each tool of the MCP server is also a command, so you can try them yourself in a terminal:

| Tool | Command | |
| --- | --- | --- |
| `game_status` | `npx ineka status` | The whole game at a glance, with silent mistakes such as a trait without its plugin |
| `game_inspect` | `npx ineka inspect Player` | The values of a node, or a list of nodes |
| `game_set` | `npx ineka set '{"values": {"Player.Transform.x": 400}}'` | Puts the game in the state to try |
| `game_advance` | `npx ineka advance '{"steps": 60, "hold": ["gameplay.jump"]}'` | Plays exact steps, and tells what has changed |
| `game_control` | `npx ineka control '{"action": "restart"}'` | Play, hold, restart, reload |
| `game_command` | `npx ineka command '{"name": "win"}'` | Your own [commands](./editor#your-own-commands) |
| `game_screenshot` | `npx ineka screenshot` | How it looks |
| `game_logs` | `npx ineka logs` | The console of the page |
| `ineka_docs` | `npx ineka docs raycast` | These guides, for the installed version |

`npx ineka advance --help` lists the options of one command. Addresses such as `Player.Transform.x` and conditions such as `count(Brick) == 0` are the ones of [`@ineka/test`](./testing#read-and-write-values).

The page has to be open in a browser. After a change of the code, it loads again and the next call waits for it. Without a browser, an agent can still read `ineka_docs` and write [tests](./testing).

::: tip The game stands still?
An agent that advances the game takes it off the clock, and nothing moves between two calls. The page shows a badge, "An agent holds the game. Play". Click it to play again.
:::

## Give these guides to an AI

This site follows [llms.txt](https://llmstxt.org), so any assistant can read it, with or without the package:

| Address | |
| --- | --- |
| [`llms.txt`](https://ineka-dev.github.io/engine/llms.txt) | The place to start: a short introduction, and a link to each page |
| [`llms-full.txt`](https://ineka-dev.github.io/engine/llms-full.txt) | All the guides in one file |
| `guide/physics.md` | A page as Markdown: write `.md` in place of `.html` |
| `api/physics.md` | Everything that one package exports |

"Copy as Markdown", at the top of each page, puts the page in your clipboard. In a project, prefer `ineka_docs`: it reads the guides of the version that you have installed.

## Help your agent

- Give a `Name` to your nodes, and a name to your systems and your actions. "The red slime stops too early" is easy to look into when a node is called `Red slime`.
- Add [commands](./editor#your-own-commands) for what takes long to reach: `goToLevel`, `giveAllItems`, `win`.
- [Split the setup](./testing#split-the-setup) of the game from its renderer, so that your agent can write tests.
- Ask for numbers. "Make the jump 120 pixels high and check it" gives the agent something to measure.

## The chat

With [`@ineka/editor`](./editor), the plugin adds a chat window to the editor. It talks to a coding agent that is installed on your machine, with your own account. Ineka never sees your account.

Type `@` to mention something of the game: a node, one of its values, a system, the logs or a picture of the screen. The agent receives its value at that moment.

> Why does `@Ball.Velocity.y` stay at 0 after the launch?

The agent works in the folder of the game. It asks in the chat before it changes a file or runs a command, unless its own settings already allow it. Claude Code uses the game tools without asking, since they change the game in memory and not your files.

The chat uses the first agent of this list that it finds on your machine:

| Agent | Needs the command |
| --- | --- |
| `claude` | `claude` |
| `codex` | `codex-acp` |
| `gemini` | `gemini` |
| `opencode` | `opencode` |
| `copilot` | `copilot` |

You can choose another one, or have no chat:

```ts
inekaAgent({ agent: 'codex' }) // The first one to use
inekaAgent({ agent: { command: 'my-agent', args: ['--acp'] } })
inekaAgent({ chat: false }) // Only the tools
```

A `command` works with any agent that speaks the [Agent Client Protocol](https://agentclientprotocol.com). So far, we have tried Claude Code from end to end, and not the other ones.

## Security

The chat starts an agent that can run commands, so the plugin is strict about who may use it:

- **This machine.** A phone on the same network, or a tunnel, gets the game without any of this. Open the page at `localhost`.
- **The pages of this server.** Another website cannot reach it.
- **Your programs.** They need a token, in a file that your user alone can read.

::: warning Code in your page can use the chat
Any code that runs in the page of your game can use the chat as you do, including your dependencies. On a machine that you share with people you do not trust, use `inekaAgent({ chat: false })`.
:::
