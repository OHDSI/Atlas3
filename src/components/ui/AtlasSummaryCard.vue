<template>
  <AtlasCard
    tag="button"
    type="button"
    interactive
    class="atlas-summary"
    :disabled="disabled"
  >
    <strong>{{ title }}</strong>
    <AtlasChip
      v-if="status"
      :tone="status.tone"
      size="sm"
    >
      {{ status.label }}
    </AtlasChip>
    <span
      v-if="description"
      class="summary-description"
    >{{ description }}</span>
  </AtlasCard>
</template>
<script setup lang="ts">
import AtlasCard from './AtlasCard.vue'
import AtlasChip from './AtlasChip.vue'
import type { AtlasChipTone } from './types'
defineProps<{ title: string; description?: string; status?: { label: string; tone: AtlasChipTone }; disabled?: boolean }>()
</script>
<style scoped>
.atlas-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  text-align: start;
  color: rgb(var(--v-theme-on-surface));
  overflow-wrap: anywhere;
}
strong { flex: 1; }
.summary-description { flex-basis: 100%; font-size: .875rem; }
.atlas-summary:focus-visible { outline: 2px solid rgb(var(--v-theme-primary)); outline-offset: 3px; }
.atlas-summary:disabled { cursor: default; opacity: .6; }
</style>
