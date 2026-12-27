# @ineka/agent

Lets coding agents play a running [Ineka](https://github.com/ineka-dev/engine) game: they read its values, change them and hold its keys. It also gives `@ineka/editor` its chat.

```sh
npm install -D @ineka/agent
```

```ts
// vite.config.ts
import { inekaAgent } from '@ineka/agent'
import { defineConfig } from 'vite'

export default defineConfig({ plugins: [inekaAgent()] })
```

```sh
npx ineka init     # .mcp.json, AGENTS.md and skills
npx ineka status   # the same tools, from a terminal
```

Run `init` again after an update of the package.

The tools work in the development server and answer to this machine. A build contains nothing of them.

[Read the guide](https://ineka-dev.github.io/engine/guide/agents)
