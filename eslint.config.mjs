import antfu from '@antfu/eslint-config'

export default antfu({
  // The fndn/ui components are kept as the fndn tool writes them, so that it can update them.
  ignores: ['.changeset', '.claude', '**/CHANGELOG.md', 'packages/editor/src/components/ui', 'apps/docs/.vitepress/theme/ui'],
})
