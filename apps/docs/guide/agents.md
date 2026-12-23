---
description: Let a coding agent play the running game, with MCP tools, commands and a chat
---

# AI agents

`@ineka/agent` lets a coding agent such as Claude Code, Codex or Cursor play your running game. The agent reads your nodes, changes their values and holds keys for an exact number of steps, to check that its code works. The package also adds a chat to the [editor](./editor).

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

You change nothing in the code of the game, and a build contains nothing of the plugin.

::: details What happens between the agent and your game
1. The agent starts `npx ineka mcp`, a small program that speaks the [Model Context Protocol](https://modelcontextprotocol.io) on its standard input and output.
2. For each call, this program looks for the development server of the folder it runs in. A server writes its address and a token in a file of your temporary folder when it starts. In a monorepo, the closest folder wins.
3. It sends the call to the server, which passes it to the page over the websocket of Vite. With several tabs, the visible one that you used last gets it.
4. The page runs the tool with `drive(engine)` from [`@ineka/test`](./testing#drive-a-game-in-a-page), and the answer comes back as short JSON.

The page finds your engine without your help: the plugin adds a script before yours, and each new `Engine` announces itself to it.

`game_advance` runs at most 36,000 steps, ten minutes of game, and stops after 25 seconds of your time with `isTooSlow`. A page that does not answer for 60 seconds gives an error, which often means an endless loop.
:::

## What init writes

| File | |
| --- | --- |
| `.mcp.json` | The MCP server `ineka`, next to the ones you have |
| `AGENTS.md` | A few lines about the engine, between two markers |
| `CLAUDE.md` | A link to `AGENTS.md`, if you do not have this file |
| `.claude/skills`, `.agents/skills` | Four skills: write gameplay, playtest, debug, make it faster |

It keeps the rest of these files. Commit them, and run `init` again after an update of the package.

Until you do, the development server reminds you in three places: the terminal, the console of the page and `game_status`. The last two also say when the game has no [editor](./editor), because an agent that does not know about it writes its own frame counter. To hear nothing, use `inekaAgent({ hints: false })`.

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
| `game_performance` | `npx ineka performance` | Frames per second, the time of each system and of the graphics card, what each pass draws, and what happened in the longest frames |
| `game_screenshot` | `npx ineka screenshot` | How it looks |
| `game_logs` | `npx ineka logs` | The console of the page |
| `ineka_docs` | `npx ineka docs raycast` | These guides, for the installed version |

`npx ineka advance --help` lists the options of one command. Addresses such as `Player.Transform.x` and conditions such as `count(Brick) == 0` are the ones of [`@ineka/test`](./testing#read-and-write-values).

The page has to be open in a browser. Without one, an agent can still read `ineka_docs` and write [tests](./testing).

### Why a frame is slow

`npx ineka performance` measures the game for two seconds, then counts what ten frames draw:

```json
{
  "framesPerSecond": 15,
  "graphicsCard": {
    "average": 71.17,
    "triangles": 72136,
    "passes": {
      "mirror": {
        "milliseconds": 18.59,
        "drawCalls": 40,
        "triangles": 19008,
        "programChanges": 3,
        "sentKilobytes": 0,
        "heaviest": [{ "name": "creature", "drawCalls": 1, "triangles": 15000 }]
      }
    }
  },
  "longestFrames": [{
    "milliseconds": 368.1,
    "afterSeconds": 2.4,
    "why": ["2 new shaders: MeshPhysicalMaterial for Boss", "system three: 334 ms, usually 2.1"]
  }]
}
```

The agent reads that the creatures are most of the mirror, and that the boss needs its material before it appears. (The real answer has more passes and the systems.) [Performance](./performance#find-out-why-the-game-stutters) explains each reason.

### Exact steps

An agent needs several seconds to think between two calls, and a game that runs does not wait. With `game_advance`, time stops between two calls. The same steps with the same keys give the same result, in a few milliseconds.

"How high does the player jump in the [platformer](./platformer)?" takes one call:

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

`seed` makes `Math.random` give the same numbers for this call. When a check matters for later, ask the agent to write it as a [test](./testing): the addresses and the conditions are the same.

::: tip The game stands still?
An agent that advances the game takes it off the clock. Click the badge "An agent holds the game. Play" to play again.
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

- Give a `Name` to your nodes, and a name to your systems and your actions. "The red enemy stops too early" is easy to look into when a node is called `Red enemy`.
- Add [commands](./editor#your-own-commands) for what takes long to reach: `goToLevel`, `giveAllItems`, `win`.
- [Split the setup](./testing#split-the-setup) of the game from its renderer, so that your agent can write tests.
- Ask for numbers. "Make the jump 120 pixels high and check it" gives the agent something to measure.

## The chat

With [`@ineka/editor`](./editor), the plugin adds a chat window to the editor. It talks to a coding agent that is installed on your machine, with your own account.

Type `@` to mention something of the game: a node, one of its values, a system, the logs or a picture of the screen. The agent receives its value at that moment.

> Why does `@Ball.Velocity.y` stay at 0 after the launch?

The agent asks in the chat before it changes a file or runs a command, unless its own settings already allow it. Claude Code uses the game tools without asking, since they only change the game in memory.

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

A `command` works with any agent that speaks the [Agent Client Protocol](https://agentclientprotocol.com). So far, we have only tried Claude Code from end to end.

## Security

The chat starts an agent that can run commands, so the plugin is strict about who may use it:

- **This machine.** A phone on the same network, or a tunnel, gets the game without any of this. Open the page at `localhost`.
- **The pages of this server.** Another website cannot reach it.
- **Your programs.** They need a token, in a file that your user alone can read.

::: details How the plugin checks who is asking
| | A page | A program, such as `npx ineka` |
| --- | --- | --- |
| Connection | From this machine | From this machine |
| Headers | `Host` is a local name, `Origin` is this server, nothing from a proxy | No `Origin` and no `Sec-Fetch-Site`, which browsers add |
| Token | In the script that the server gives to the page | In a file with the mode `600`, in a folder with the mode `700` |

The server makes both tokens when it starts, and neither side can use the token of the other. The check on `Host` stops DNS rebinding, where a website points its own name to your machine. The one on the headers of a proxy stops a tunnel that you open to show the game to somebody.
:::

Any code that runs in the page of your game can use the chat as you do, including your dependencies. On a machine that you share with people you do not trust, use `inekaAgent({ chat: false })`.
