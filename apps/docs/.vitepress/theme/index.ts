import type { Theme } from 'vitepress'
import CodeTabs from './CodeTabs.vue'
import Example from './Example.vue'
import Layout from './Layout.vue'
import Note from './Note.vue'
import './style.css'

export default {
  Layout,
  enhanceApp({ app }) {
    app.component('Example', Example)
    app.component('Note', Note)
    app.component('CodeTabs', CodeTabs)
  },
} satisfies Theme
