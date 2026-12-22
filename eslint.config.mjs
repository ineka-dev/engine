import antfu from '@antfu/eslint-config'

export default antfu({
  // The fndn/ui components are kept as the fndn tool writes them, so that it can update them.
  ignores: ['.changeset', '.claude', '**/CHANGELOG.md', 'packages/editor/src/components/ui', 'apps/docs/.vitepress/theme/ui', 'apps/docs/public'],
}).append({
  // In llms.txt, a title of level 2 is a list of links.
  files: ['apps/docs/.vitepress/llms/intro.md'],
  rules: { 'markdown/heading-increment': 'off' },
})
