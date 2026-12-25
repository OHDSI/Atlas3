<template>
  <input
    v-if="hidden"
    ref="input"
    type="file"
    hidden
    :aria-label="ariaLabel"
    v-bind="$attrs"
  >
  <v-file-input
    v-else
    ref="field"
    variant="outlined"
    :aria-label="ariaLabel"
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
  </v-file-input>
</template>

<script setup lang="ts">
import { ref, useSlots, type Slots } from 'vue'
import type { VFileInput } from 'vuetify/components'

defineOptions({ inheritAttrs: false })
const slots: Slots = useSlots()
defineProps<{ hidden?: boolean; ariaLabel?: string }>()
const input = ref<HTMLInputElement>()
const field = ref<InstanceType<typeof VFileInput>>()
defineExpose({
  click() {
    if (input.value) input.value.click()
    else field.value?.$el.querySelector('input')?.click()
  },
})
</script>
