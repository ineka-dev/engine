# AI Agents

`@ineka/agent` lets a coding agent such as Claude Code, Codex or Cursor play your running game: it looks at the nodes, changes values, holds keys, and checks that what it wrote works. It also adds a chat to the editor.

```bash
npm install -D @ineka/agent
```

```ts
// vite.config.ts
import { inekaAgent } from '@ineka/agent'
import { defineConfig } from 'vite'

export default defineConfig({ plugins: [inekaAgent()] })
```

```bash
npx ineka init
```

The game itself does not change. The plugin only works in the development server: a build has nothing of it.

`init` adds the MCP server to `.mcp.json`, a few lines to `AGENTS.md`, and skills to `.claude/skills` and `.agents/skills`. It keeps what is already there. Run it again after an update.

---

## 1. What an Agent Can Do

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

The page has to be open in a browser. After a change of the code it loads again by itself, and the next call waits for it.

While an agent advances the game, it does not run by itself. A small badge says so, and gives it back to you.

Without a browser, agents write [tests](./testing).

### Other agents

Those that do not read `.mcp.json` need the same command in their own settings: `npx --no-install ineka mcp`.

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

---

## 2. Help Them

- Give a `Name` to your nodes and your systems. They are the words that you and the agent share.
- Add [commands](./editor#your-own-commands) for what takes long to reach: `goToLevel`, `giveAllItems`, `win`.
- [Split the setup](./testing) of the game from its renderer, so that it can be tested.

---

## 3. The Chat

With [`@ineka/editor`](./editor), the plugin also gives a chat inside the game. You talk to a coding agent that is **already installed and signed in on your machine**. Nothing else is needed, and Ineka never sees your account.

Type `@` to mention something of the game: a node, one of its values, a system, the logs or a picture of the screen. The agent receives its value at that moment.

> Why does `@Ball.Velocity.y` stay at 0 after the launch?

The agent works in the folder of the game. It asks in the chat before it changes a file or runs a command, unless its own settings already allow it. Its game tools do not ask, since they only change the game in memory.

```ts
inekaAgent({ agent: 'codex' }) // The first one to use
inekaAgent({ agent: { command: 'my-agent', args: ['--acp'] } })
inekaAgent({ chat: false }) // Only the tools
```

| Agent | Needs |
| --- | --- |
| `claude` | `claude` |
| `codex` | `codex-acp` |
| `gemini` | `gemini` |
| `opencode` | `opencode` |
| `copilot` | `copilot` |

Any other agent that speaks the [Agent Client Protocol](https://agentclientprotocol.com) works with a `command`. Claude Code is the one tried from end to end so far.

---

## 4. Security

The chat starts an agent that can run commands, so the plugin is strict about who may use it:

- Only this machine: a phone on the same network, or a tunnel, gets the game without any of this. Open the page at `localhost`.
- Only the pages of this server: another website cannot reach it.
- Other programs need a token, in a file that only your user can read.

Any code that runs in the page of your game can use the chat as you do, including your dependencies. On a machine that you share with people you do not trust, use `inekaAgent({ chat: false })`.
