<template>
  <v-combobox
    variant="underlined"
    v-bind="$attrs"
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
  </v-combobox>
</template>

<script setup lang="ts">
import { useSlots, type Slots } from 'vue'

defineOptions({ inheritAttrs: false })
const slots: Slots = useSlots()
</script>
