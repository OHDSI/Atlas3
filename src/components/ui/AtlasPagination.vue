<!-- src/components/ui/AtlasPagination.vue -->
<template>
  <v-pagination
    density="compact"
    v-bind="forwardAttrs"
  >
    <template
      v-for="(_, name) in slots"
      #[name]="slotProps"
    >
      <slot
        :name="name"
        v-bind="slotProps ?? {}"
      />
    </template>
  </v-pagination>
</template>

<script setup lang="ts">
import { computed, useAttrs, useSlots, type Slots } from 'vue'
const slots: Slots = useSlots()

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()
const forwardAttrs = computed(() => {
  const { density: _d, ...rest } = attrs as Record<string, unknown>
  void _d
  return rest
})
</script>
