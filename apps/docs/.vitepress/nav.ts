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

const PACKAGES = ['engine', 'pixi', 'camera', 'keyboard', 'gamepad', 'pointer', 'actions', 'collision', 'physics', 'scene', 'tween', 'assets', 'howler', 'editor', 'test', 'agent']

export const API: NavGroup[] = [
  {
    text: 'API reference',
    items: [
      { text: 'Overview', link: '/api/' },
      ...PACKAGES.map(name => ({ text: `@ineka/${name}`, link: `/api/${name}/src/` })),
    ],
  },
]
