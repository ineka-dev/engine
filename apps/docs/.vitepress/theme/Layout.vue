<script setup lang="ts">
import { useData, useRoute } from 'vitepress'
import { computed, onMounted, ref, watch } from 'vue'
import DocPage from './DocPage.vue'
import HomePage from './HomePage.vue'
import NotFound from './NotFound.vue'
import PlaygroundPage from './PlaygroundPage.vue'
import PlayPage from './PlayPage.vue'
import SideNav from './SideNav.vue'
import { readTheme } from './theme'
import TopBar from './TopBar.vue'

const { frontmatter, page } = useData()
const route = useRoute()
const layout = computed(() => page.value.isNotFound ? 'missing' : frontmatter.value.layout ?? 'doc')

const isMenuOpen = ref(false)
watch(() => route.path, () => isMenuOpen.value = false)
onMounted(readTheme)
</script>

<template>
  <PlayPage v-if="layout === 'play'" />
  <div v-else class="min-h-dvh bg-page text-ink">
    <a href="#content" class="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-control focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:shadow-raised">Skip to the content</a>
    <TopBar v-model:menu="isMenuOpen" :has-menu="layout === 'doc'" />
    <HomePage v-if="layout === 'home'" id="content" />
    <PlaygroundPage v-else-if="layout === 'playground'" id="content" />
    <NotFound v-else-if="layout === 'missing'" id="content" />
    <div v-else class="md:grid md:grid-cols-[15rem_minmax(0,1fr)]">
      <SideNav v-model:open="isMenuOpen" />
      <DocPage id="content" />
    </div>
  </div>
</template>
