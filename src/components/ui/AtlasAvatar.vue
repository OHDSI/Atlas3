<!-- src/components/ui/AtlasAvatar.vue -->
<template>
  <v-avatar v-bind="$attrs">
    <template
      v-for="(_, name) in slots"
      #[name]="slotProps"
    >
      <slot
        :name="name"
        v-bind="slotProps ?? {}"
      />
    </template>
  </v-avatar>
</template>

<script setup lang="ts">
import { useSlots, type Slots } from 'vue'
const slots: Slots = useSlots()
defineOptions({ inheritAttrs: false })
</script>
