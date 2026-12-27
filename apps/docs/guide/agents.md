---
description: Let a coding agent play the running game, with MCP tools, commands and a chat
---

# AI agents

`@ineka/agent` lets a coding agent such as Claude Code, Codex or Cursor play your running game. It reads your nodes, changes their values and holds keys for an exact number of steps, to check that its code works.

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

Start your development server, open the game in a browser, and ask for something that your agent has to see: "Hold right for one second. Does the player stop at the wall?"

A build contains nothing of the plugin.

## What init writes

| File | |
| --- | --- |
| `.mcp.json` | The MCP server `ineka`, next to the ones you have |
| `AGENTS.md` | A few lines about the engine, between two markers |
| `CLAUDE.md` | A link to `AGENTS.md`, if you do not have this file |
| `.claude/skills`, `.agents/skills` | Four skills: write gameplay, playtest, debug, make it faster |

It keeps the rest of these files. Commit them, and run `init` again after an update of the package. The development server reminds you: `inekaAgent({ hints: false })` stops that.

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

Each MCP tool is also a command that you can try in a terminal:

| Tool | Command | |
| --- | --- | --- |
| `game_status` | `npx ineka status` | The whole game at a glance, with silent mistakes such as a trait without its plugin |
| `game_inspect` | `npx ineka inspect Player` | The values of a node, or a list of nodes |
| `game_set` | `npx ineka set '{"values": {"Player.Transform.x": 400}}'` | Puts the game in the state to try |
| `game_advance` | `npx ineka advance '{"steps": 60, "hold": ["gameplay.jump"]}'` | Plays exact steps, and tells what has changed |
| `game_control` | `npx ineka control '{"action": "restart"}'` | Play, hold, restart, reload |
| `game_command` | `npx ineka command '{"name": "win"}'` | Your own [commands](./editor#your-own-commands) |
| `game_performance` | `npx ineka performance` | [Why the game is slow](#find-out-why-the-game-is-slow) |
| `game_screenshot` | `npx ineka screenshot` | How it looks |
| `game_logs` | `npx ineka logs` | The console of the page |
| `ineka_docs` | `npx ineka docs raycast` | These guides, for the installed version |

Addresses such as `Player.Transform.x` and conditions such as `count(Brick) == 0` are the ones of [`@ineka/test`](./testing#read-and-write-values). Except for `ineka_docs`, the page has to be open in a browser.

### Exact steps

With `game_advance`, time stops between two calls, so your agent can think. "How high does the player jump in the [platformer](./platformer)?" takes one call:

```bash
npx ineka advance '{"steps": 60, "hold": ["keyboard:Space"], "watch": ["Player.Transform.y"]}'
```

```json
{
  "steps": 60,
  "watched": {
    "Player.Transform.y": {
      "from": 303.05,
      "to": 303.05,
      "min": 209.7167,
      "max": 303.05,
      "samples": [[5, 263.05], [10, 234.1611], [20, 209.7167], [30, 229.7166], [45, 303.05]]
    }
  }
}
```

`from` minus `min` gives 93 pixels, reached after 20 steps. (The real answer has more samples.)

When a check matters for later, ask the agent to write it as a [test](./testing): the addresses and the conditions are the same.

::: tip The game stands still?
An agent that advances the game takes it off the clock. Click the badge "An agent holds the game. Play" to play again.
:::

### Find out why the game is slow

`npx ineka performance` measures the game for 5 seconds. This is a part of its answer:

```json
{
  "framesPerSecond": 16,
  "graphicsCard": {
    "average": 64.16,
    "passes": {
      "mirror": {
        "milliseconds": 17.05,
        "drawCalls": 40,
        "triangles": 19008,
        "programChanges": 3,
        "heaviest": [
          { "name": "creature", "drawCalls": 1, "triangles": 15000 },
          { "name": "Rock", "drawCalls": 34, "triangles": 680 }
        ]
      }
    }
  },
  "systems": {
    "average": 7.65,
    "slowest": { "three": { "average": 7.26, "longest": 384.7 } }
  },
  "longestFrames": [{
    "milliseconds": 422.1,
    "afterSeconds": 2.44,
    "why": ["2 new shaders: MeshPhysicalMaterial for Boss", "system three: 385 ms, usually 2.8"]
  }]
}
```

In the mirror, the creatures have most of the triangles, and the rocks need 34 draw calls that one [`Instance`](./three#draw-thousands-of-copies) can replace. The game stopped for 422 ms when the boss appeared, because its material was not ready. [Performance](./performance#find-out-why-the-game-stutters) explains each reason of a long frame.

When a system is the slow part, the answer lists the functions that take its time, in milliseconds per frame:

```json
{
  "byOwnTime": [
    {
      "name": "findClosest",
      "at": "src/systems/enemies.ts:9",
      "own": 4.61,
      "systems": "think",
      "samples": 33
    }
  ]
}
```

This works in Chrome and Edge. To find smaller functions, measure for longer: `npx ineka performance '{"seconds": 20}'`.

::: details Get exact numbers with a debugging port
In a tight loop, the browser often fails to name the function. The debugging port of Chrome gives more than ten times as many samples, and loses none.

Close the game in your usual browser, then start another Chrome with a port and an empty folder for its settings:

```bash
google-chrome --remote-debugging-port=9222 --user-data-dir=/tmp/ineka-chrome http://localhost:5173
```

```bash
npx ineka performance '{"port": 9222}'
```

While this Chrome is open, any program on your machine can control it, so do not log in to anything there. Ineka connects to `127.0.0.1`, and to the pages of your development server.

Without a port, the plugin uses the [JS Self-Profiling API](https://developer.mozilla.org/en-US/docs/Web/API/JS_Self-Profiling_API), which needs the header `Document-Policy: js-profiling`. Vite sends it for you. If another server gives the page, send this header from there.
:::

## Help your agent

- Give a `Name` to your nodes, and a name to your systems and your actions.
- Add [commands](./editor#your-own-commands) for what takes long to reach: `goToLevel`, `giveAllItems`, `win`.
- [Split the setup](./testing#split-the-setup) of the game from its renderer, so that your agent can write tests.
- Ask for numbers: "Make the jump 120 pixels high and check it."

## Give these guides to an AI

This site follows [llms.txt](https://llmstxt.org):

| Address | |
| --- | --- |
| [`llms.txt`](https://ineka-dev.github.io/engine/llms.txt) | The place to start: a short introduction, and a link to each page |
| [`llms-full.txt`](https://ineka-dev.github.io/engine/llms-full.txt) | All the guides in one file |
| `guide/physics.md` | A page as Markdown: write `.md` in place of `.html` |
| `api/physics.md` | Everything that one package exports |

In a project, prefer `ineka_docs`: it reads the guides of the version that you have installed.

## The chat

With [`@ineka/editor`](./editor), the plugin adds a chat window to the editor. It talks to a coding agent on your machine, with your own account.

Type `@` to mention a node, one of its values, a system, the logs or a picture of the screen. The agent receives its value at that moment:

> Why does `@Ball.Velocity.y` stay at 0 after the launch?

The agent asks in the chat before it changes a file or runs a command, unless its own settings already allow it. Claude Code uses the game tools without asking, since they change the game in memory.

The chat uses the first agent of this list that it finds: `claude`, `codex` (with the command `codex-acp`), `gemini`, `opencode`, `copilot`. You can choose another one, or have no chat:

```ts
inekaAgent({ agent: 'codex' }) // The first one to use
inekaAgent({ agent: { command: 'my-agent', args: ['--acp'] } })
inekaAgent({ chat: false }) // The tools, without the chat
```

A `command` works with any agent that speaks the [Agent Client Protocol](https://agentclientprotocol.com). So far, we have tried Claude Code from end to end, and not the others.

## Security

The chat starts an agent that can run commands, so the plugin answers to:

- **This machine.** A phone on the same network, or a tunnel, gets the game without any of this. Open the page at `localhost`.
- **The pages of this server.** Another website cannot reach it.
- **Your programs.** They need a token, in a file that your user alone can read.

Any code that runs in the page of your game can use the chat as you do, including your dependencies. On a machine that you share with people you do not trust, use `inekaAgent({ chat: false })`.

::: details How does the plugin check who is asking?
| | A page | A program, such as `npx ineka` |
| --- | --- | --- |
| Connection | From this machine | From this machine |
| Headers | `Host` is a local name, `Origin` is this server, nothing from a proxy | No `Origin` and no `Sec-Fetch-Site`, which browsers add |
| Token | In the script that the server gives to the page | In a file with the mode `600`, in a folder with the mode `700` |

The check on `Host` stops DNS rebinding, where a website points its own name to your machine. The one on the headers of a proxy stops a tunnel that you open to show the game to somebody.
:::

::: details What happens between the agent and your game?
1. The agent starts `npx ineka mcp`, a small program that speaks the [Model Context Protocol](https://modelcontextprotocol.io).
2. For each call, it looks for the development server of its folder. In a monorepo, the closest folder wins.
3. The server passes the call to the page over the websocket of Vite. With several tabs, the visible one that you used last gets it.
4. The page runs the tool with `drive(engine)` from [`@ineka/test`](./testing#drive-a-game-in-a-page).

`game_advance` runs at most 36,000 steps and stops after 25 seconds of your time. A page that does not answer for 60 seconds gives an error, which often means an endless loop.
:::
