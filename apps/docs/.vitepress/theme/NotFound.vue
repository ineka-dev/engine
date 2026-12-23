<script setup lang="ts">
import { withBase } from 'vitepress'
</script>

<template>
  <main class="mx-auto max-w-md px-6 py-32 text-center">
    <h1 class="text-2xl font-semibold tracking-tight">
      This page does not exist
    </h1>
    <p class="mt-2 text-ink-2">
      It may have moved. Search with Ctrl+K, or start from <a :href="withBase('/guide/')" class="font-medium text-ink underline underline-offset-4">the guides</a>.
    </p>
  </main>
</template>
