# @ineka/agent

Lets coding agents play a running [Ineka](https://github.com/ineka-dev/engine) game: they look at it, change its values, hold its keys and check what they wrote. It also gives `@ineka/editor` its chat.

```sh
npm install -D @ineka/agent
```

```ts
// vite.config.ts
import { inekaAgent } from '@ineka/agent'

export default defineConfig({ plugins: [inekaAgent()] })
```

```sh
npx ineka init     # .mcp.json, AGENTS.md and skills
npx ineka status   # the same tools, from a terminal
```

Run `init` again after an update. The development server tells you when it is missing or old, and `inekaAgent({ hints: false })` stops that.

It only works in the development server and only answers to this machine. A build has nothing of it.

[Read the guide](https://ineka-dev.github.io/engine/guide/agents)
