<script setup lang="ts">
import { PhChatCircle } from '@phosphor-icons/vue'
import { useSession } from '../session'
import { Button } from './ui/button'
import { Tooltip } from './ui/tooltip'

/** Takes something of the editor to the chat, when there is one. */
defineOptions({ inheritAttrs: false })
defineProps<{ label: string }>()
defineEmits<{ ask: [] }>()

const { link } = useSession().chat
</script>

<template>
  <Tooltip v-if="link" :content="label" placement="left">
    <Button variant="ghost" size="xs" square muted :aria-label="label" v-bind="$attrs" @click="$emit('ask')">
      <template #icon>
        <PhChatCircle data-slot="icon" weight="bold" />
      </template>
    </Button>
  </Tooltip>
</template>
