<!-- src/components/ui/AtlasRadio.vue -->
<template>
  <input
    v-if="standalone"
    type="radio"
    :value="value"
    :disabled="disabled"
    :aria-label="ariaLabel"
    v-bind="$attrs"
  >
  <v-radio
    v-else
    :value="value"
    :label="label"
    :disabled="disabled"
    :aria-label="ariaLabel"
    v-bind="$attrs"
  />
</template>

<script setup lang="ts">
interface Props {
  ariaLabel?: string
  standalone?: boolean
  value: string | number
  label?: string
  disabled?: boolean
}

withDefaults(defineProps<Props>(), {
  ariaLabel: undefined,
  standalone: false,
  label: undefined,
  disabled: false,
})

defineOptions({ inheritAttrs: false })
</script>
