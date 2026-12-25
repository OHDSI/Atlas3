<template>
  <v-btn-group v-bind="$attrs">
    <template
      v-for="(_, name) in slots"
      #[name]="slotProps"
    >
      <slot
        :name="name"
        v-bind="slotProps ?? {}"
      />
    </template>
  </v-btn-group>
</template>

<script setup lang="ts">
import { useSlots, type Slots } from 'vue'

defineOptions({ inheritAttrs: false })
const slots: Slots = useSlots()
</script>
