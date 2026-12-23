/** A tool as agents see it. The same list serves the MCP server and the command line. */
export interface Tool {
  readonly name: string
  readonly title: string
  readonly description: string
  readonly inputSchema: Readonly<Record<string, unknown>>
  /** Whether it leaves the game as it is. */
  readonly isReadOnly: boolean
}

const ADDRESS = 'A name, or else a trait (`Player`), only a trait (`[Player]`), one node (`Ball#12`, `#12`), or a name with spaces in quotes (`"Big boss"`)'
const CONTROLS = 'Controls such as `keyboard:ArrowRight`, `gamepad:A`, `pointer:LEFT`, or actions of the game such as `gameplay.jump` and `gameplay.move.left`'

function object(properties: Record<string, unknown>, required: string[] = []): Record<string, unknown> {
  return { type: 'object', properties, required, additionalProperties: false }
}

/** What runs in the page of the game. */
export const GAME_TOOLS: readonly Tool[] = [
  {
    name: 'game_status',
    title: 'Look at the whole game',
    description: 'The running game at a glance: scene, how many nodes have each name and trait, systems in order, actions and their controls, commands, what the developer has selected in the editor, recent errors, silent mistakes such as a trait without its plugin, and what the project could use. Start here.',
    inputSchema: object({}),
    isReadOnly: true,
  },
  {
    name: 'game_inspect',
    title: 'Look at nodes',
    description: 'One node with all its values, its parent and children, where it is on screen and what it touches. When several nodes match, a short list of them.',
    inputSchema: object({
      target: { type: 'string', description: `${ADDRESS}. Without it, all the nodes` },
      where: { type: 'string', description: 'A condition on each node, such as `Health.value < 10 && Transform.x > 0`' },
      fields: { type: 'array', items: { type: 'string' }, maxItems: 10, description: 'Values to list for each node, such as `Velocity.x`' },
      limit: { type: 'integer', minimum: 1, maximum: 100, description: 'How many nodes to list. 30 by default' },
      offset: { type: 'integer', minimum: 0, description: 'To go on from `nextOffset`' },
    }),
    isReadOnly: true,
  },
  {
    name: 'game_set',
    title: 'Change values in the game',
    description: 'Puts the running game in the state to try, instead of playing up to it: move the player next to the boss, set its health to 1, leave one brick. It changes the game in memory, not its code.',
    inputSchema: object({
      values: { type: 'object', description: 'Values by address, such as `{ "Player.Transform.x": 400, "Boss.Health.value": 1 }`. Each address must lead to one node' },
      leave: { type: 'object', additionalProperties: { type: 'integer', minimum: 0 }, description: 'Destroys the nodes that match until this many are left: `{ "Brick": 1, "Enemy": 0 }`' },
    }),
    isReadOnly: false,
  },
  {
    name: 'game_advance',
    title: 'Advance the game',
    description: 'Plays the game by exact steps (60 for a second), much faster than real time, with controls held, and tells what has changed: values over time, nodes created and destroyed, scene, errors. This is how to check that a change works. The game then waits, so that calls can follow each other; `game_control` gives it back to the player.',
    inputSchema: object({
      steps: { type: 'integer', minimum: 0, maximum: 36000, description: 'How many steps to run, or to try with `until`' },
      until: { type: 'string', description: 'Stops when it is true: `Player.Transform.x > 100`, `count(Brick) == 0`, `scene == "Level"`, `!Player.Player.isGrounded`, joined with `&&`. `Brick` counts the nodes with this name, and `[Brick]` the ones with this trait: they differ when a node loses its trait before it disappears. The result says if it was `reached`' },
      hold: { type: 'array', items: { type: 'string' }, description: `Held all along. ${CONTROLS}` },
      press: { type: 'array', items: { type: 'string' }, description: 'Pressed on the first step only' },
      pointer: { ...object({ x: { type: 'number' }, y: { type: 'number' } }, ['x', 'y']), description: 'Where to put the pointer first, in the view' },
      watch: { type: 'array', items: { type: 'string' }, maxItems: 10, description: 'Values to follow, such as `Player.Transform.y` or `count(Ball)`' },
      seed: { type: 'integer', description: 'Makes `Math.random` give the same numbers each time in this call, to play the same thing again' },
    }),
    isReadOnly: false,
  },
  {
    name: 'game_control',
    title: 'Hold, play or restart',
    description: 'Gives the game back to the clock and to the player (`play`), holds it, starts its scene again (`restart`), or loads the page again (`reload`).',
    inputSchema: object({
      action: { type: 'string', enum: ['play', 'hold', 'restart', 'reload'] },
      speed: { type: 'number', exclusiveMinimum: 0, maximum: 10, description: 'How fast it runs: 0.5 is slow motion' },
    }, ['action']),
    isReadOnly: false,
  },
  {
    name: 'game_command',
    title: 'Run a command of the game',
    description: 'Runs a command that the game has added for its developers with `addCommand`. `game_status` lists them with their arguments.',
    inputSchema: object({
      name: { type: 'string' },
      args: { type: 'array', description: 'The arguments, in order' },
    }, ['name']),
    isReadOnly: false,
  },
  {
    name: 'game_screenshot',
    title: 'See the game',
    description: 'A picture of the game as it is now. It says how things look. For what they do, the values of `game_inspect` and `game_advance` are exact and cost less.',
    inputSchema: object({
      size: { type: 'integer', minimum: 64, maximum: 1568, description: 'The longest side, in pixels. 800 by default' },
    }),
    isReadOnly: true,
  },
  {
    name: 'game_performance',
    title: 'Measure the speed',
    description: 'Lets the game run for a moment and measures it: frames per second, how long each system and the graphics card take in milliseconds, what each pass draws in one frame with its heaviest models, what happened in the longest frames, and which functions take the time of the systems, with their file and line. Use it before you change anything to make the game faster, and after.',
    inputSchema: object({
      seconds: { type: 'number', minimum: 0.5, maximum: 20, description: '5 by default. Longer finds smaller functions' },
      port: { type: 'integer', description: 'The debugging port of the browser, if the developer has started one with `--remote-debugging-port`: the functions are then exact' },
    }),
    isReadOnly: false,
  },
  {
    name: 'game_logs',
    title: 'Read the console',
    description: 'The last messages of the console of the page, with the errors.',
    inputSchema: object({
      level: { type: 'string', enum: ['all', 'warn', 'error'], description: 'The least serious ones to include' },
      limit: { type: 'integer', minimum: 1, maximum: 200, description: '30 by default' },
    }),
    isReadOnly: true,
  },
]

export const DOCS_TOOL: Tool = {
  name: 'ineka_docs',
  title: 'Read the documentation of Ineka',
  description: 'The guides of the installed version of Ineka. A few words find the sections about them, and `page` gives a whole guide, or the code of an example. Without anything, the list. It works without a running game.',
  inputSchema: object({
    query: { type: 'string', description: 'What to look for, such as `one-way platform` or `raycast`' },
    page: { type: 'string', description: 'The name of a guide, such as `physics`' },
  }),
  isReadOnly: true,
}

export const TOOLS: readonly Tool[] = [...GAME_TOOLS, DOCS_TOOL]
