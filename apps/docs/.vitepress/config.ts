import { defineConfig } from 'vitepress'

export default defineConfig({
  // The site is served from https://ineka-dev.github.io/engine/
  base: '/engine/',
  title: 'Ineka Engine',
  description: 'A small and customizable data-oriented game engine',
  ignoreDeadLinks: true,
  themeConfig: {
    nav: [
      { text: 'Home', link: '/' },
      { text: 'API Reference', link: '/api/' },
    ],
    sidebar: [
      {
        text: 'Guide',
        items: [
          { text: 'Introduction', link: '/guide/' },
          { text: 'Installation', link: '/guide/installation' },
          { text: 'Tutorial', link: '/guide/tutorial' },
          { text: 'Platformer Player', link: '/guide/platformer' },
          { text: 'Queries & Systems', link: '/guide/queries' },
          { text: 'Architecture & ECS Design', link: '/guide/architecture' },
          { text: 'Advanced Traits', link: '/guide/advanced-traits' },
          { text: 'Writing a Plugin', link: '/guide/plugins' },
        ],
      },
      {
        text: 'Packages',
        items: [
          { text: 'Rendering', link: '/guide/rendering' },
          { text: 'Camera', link: '/guide/camera' },
          { text: 'Input', link: '/guide/input' },
          { text: 'Assets', link: '/guide/assets' },
          { text: 'Audio', link: '/guide/audio' },
          { text: 'Collision', link: '/guide/collision' },
          { text: 'Physics', link: '/guide/physics' },
          { text: 'Tween', link: '/guide/tween' },
          { text: 'Scenes', link: '/guide/scenes' },
          { text: 'Editor', link: '/guide/editor' },
          { text: 'Testing', link: '/guide/testing' },
          { text: 'AI Agents', link: '/guide/agents' },
        ],
      },
      {
        text: 'API Reference',
        items: [
          { text: 'Overview', link: '/api/' },
          { text: '@ineka/engine', link: '/api/engine/src/' },
          { text: '@ineka/pixi', link: '/api/pixi/src/' },
          { text: '@ineka/howler', link: '/api/howler/src/' },
          { text: '@ineka/gamepad', link: '/api/gamepad/src/' },
          { text: '@ineka/keyboard', link: '/api/keyboard/src/' },
          { text: '@ineka/pointer', link: '/api/pointer/src/' },
          { text: '@ineka/actions', link: '/api/actions/src/' },
          { text: '@ineka/assets', link: '/api/assets/src/' },
          { text: '@ineka/camera', link: '/api/camera/src/' },
          { text: '@ineka/collision', link: '/api/collision/src/' },
          { text: '@ineka/physics', link: '/api/physics/src/' },
          { text: '@ineka/tween', link: '/api/tween/src/' },
          { text: '@ineka/scene', link: '/api/scene/src/' },
          { text: '@ineka/editor', link: '/api/editor/src/' },
          { text: '@ineka/test', link: '/api/test/src/' },
          { text: '@ineka/agent', link: '/api/agent/src/' },
        ],
      },
    ],
    socialLinks: [
      { icon: 'github', link: 'https://github.com/ineka-dev/engine' },
    ],
  },
})
