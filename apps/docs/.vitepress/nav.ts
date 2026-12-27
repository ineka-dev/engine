export interface NavLink { text: string, link: string }
export interface NavGroup { text: string, items: NavLink[] }

const guide = (text: string, page: string): NavLink => ({ text, link: `/guide/${page}` })

/** The pages in reading order: the links to the previous and the next page follow it. */
export const GUIDES: NavGroup[] = [
  {
    text: 'Start',
    items: [
      guide('What is Ineka?', ''),
      guide('Installation', 'installation'),
      guide('Your first game', 'tutorial'),
      guide('Coming from another engine', 'coming-from'),
    ],
  },
  {
    text: 'The engine',
    items: [
      guide('Nodes, traits and systems', 'concepts'),
      guide('Traits', 'advanced-traits'),
      guide('Queries and systems', 'queries'),
      guide('Writing a plugin', 'plugins'),
      guide('How it works inside', 'architecture'),
      guide('Performance', 'performance'),
    ],
  },
  {
    text: 'Packages',
    items: [
      guide('Rendering', 'rendering'),
      guide('3D', 'three'),
      guide('3D passes and effects', 'three-passes'),
      guide('Camera', 'camera'),
      guide('Input', 'input'),
      guide('Collision', 'collision'),
      guide('Physics', 'physics'),
      guide('Scenes', 'scenes'),
      guide('Tween', 'tween'),
      guide('Assets', 'assets'),
      guide('Audio', 'audio'),
    ],
  },
  {
    text: 'Recipes',
    items: [
      guide('Move a player', 'movement'),
      guide('Platformer player', 'platformer'),
      guide('Shooting and enemies', 'shooting'),
      guide('Health and damage', 'health'),
      guide('Menus and pause', 'menus'),
      guide('Save the progress', 'saving'),
      guide('Publish your game', 'publishing'),
    ],
  },
  {
    text: 'Tools',
    items: [
      guide('Editor', 'editor'),
      guide('Testing', 'testing'),
      guide('AI agents', 'agents'),
    ],
  },
]

export interface Package {
  name: string
  guide: string
  text: string
  /** In kB, compressed. The tools have none: players do not download them. */
  size?: string
}

export const PACKAGES: Package[] = [
  { name: 'engine', guide: 'concepts', size: '9.8', text: 'Nodes, traits, systems and the game loop' },
  { name: 'pixi', guide: 'rendering', size: '5.1', text: 'Shapes, sprites, texts and animations, with PixiJS' },
  { name: 'three', guide: 'three', size: '11.4', text: 'Models and thousands of copies in 3D, with three.js' },
  { name: 'collision', guide: 'collision', size: '14.3', text: 'What touches what, rays, and characters that slide along walls' },
  { name: 'scene', guide: 'scenes', size: '4.2', text: 'Levels, prefabs and saved games' },
  { name: 'physics', guide: 'physics', size: '3.7', text: 'Speed, gravity, pushes and bounces' },
  { name: 'tween', guide: 'tween', size: '3.1', text: 'Any number, animated over time' },
  { name: 'actions', guide: 'input#actions', size: '2.5', text: 'Jump instead of Space, on keys that players can change' },
  { name: 'pointer', guide: 'input', size: '2.4', text: 'Mouse, touch and pens' },
  { name: 'assets', guide: 'assets', size: '2.3', text: 'Images and sounds, loaded by name' },
  { name: 'gamepad', guide: 'input', size: '1.8', text: 'Controllers, sticks and rumble' },
  { name: 'camera', guide: 'camera', size: '1.7', text: 'Follow, zoom and shake' },
  { name: 'keyboard', guide: 'input', size: '1.6', text: 'Keys, on any layout' },
  { name: 'howler', guide: 'audio', size: '4.0', text: 'Sounds and music, with howler' },
  { name: 'editor', guide: 'editor', text: 'The editor over the running game, commands and debug layers' },
  { name: 'test', guide: 'testing', text: 'Tests that play the game without a browser' },
  { name: 'agent', guide: 'agents', text: 'Tools for coding agents: MCP server, command line and chat' },
]

export const API: NavGroup[] = [
  {
    text: 'API reference',
    items: [
      { text: 'Overview', link: '/api/' },
      ...PACKAGES.map(({ name }) => ({ text: `@ineka/${name}`, link: `/api/${name}/src/` })),
    ],
  },
]
