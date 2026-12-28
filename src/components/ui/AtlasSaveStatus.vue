<template>
  <span
    role="status"
    aria-atomic="true"
  >
    <AtlasChip
      :tone="tones[state]"
      size="sm"
    >{{ label }}</AtlasChip>
    <time
      v-if="savedAt && timestamp"
      :datetime="savedAt"
    >{{ timestamp }}</time>
  </span>
</template>
<script setup lang="ts">
import AtlasChip from './AtlasChip.vue'
const tones = { saved: 'info', unsaved: 'warning', saving: 'neutral', failed: 'danger' } as const
defineProps<{ state: keyof typeof tones; label: string; savedAt?: string; timestamp?: string }>()
</script>
<style scoped>
time { margin-inline-start: 6px; font-size: .875em; }
</style>
