<!-- src/components/ui/AtlasSelect.vue -->
<template>
  <v-select
    :class="chrome && 'atlas-field-' + chrome"
    :model-value="modelValue"
    :items="items"
    :label="displayLabel"
    :hint="hint"
    :error-messages="errorMessages"
    :disabled="disabled"
    :item-title="itemTitle"
    :item-value="itemValue"
    :multiple="multiple"
    :clearable="clearable"
    :placeholder="placeholder"
    :aria-required="required ? 'true' : undefined"
    :aria-invalid="hasError ? 'true' : undefined"
    density="compact"
    v-bind="forwardAttrs"
    @update:model-value="(v: unknown) => $emit('update:modelValue', v)"
    @blur="$emit('blur', $event)"
    @focus="$emit('focus', $event)"
  />
</template>

<script setup lang="ts">
import { computed, useAttrs } from 'vue'

interface Props {
  chrome?: 'filter' | 'dense'
  modelValue?: unknown
  items: unknown[]
  label?: string
  hint?: string
  error?: string
  optionalLabel?: string
  required?: boolean
  disabled?: boolean
  itemTitle?: string
  itemValue?: string
  multiple?: boolean
  clearable?: boolean
  placeholder?: string
}

const props = withDefaults(defineProps<Props>(), {
  chrome: undefined,
  modelValue: undefined,
  label: undefined,
  hint: undefined,
  error: undefined,
  optionalLabel: undefined,
  required: false,
  disabled: false,
  itemTitle: 'title',
  itemValue: 'value',
  multiple: false,
  clearable: false,
  placeholder: undefined,
})

defineEmits<{
  'update:modelValue': [value: unknown]
  blur: [event: FocusEvent]
  focus: [event: FocusEvent]
}>()

defineOptions({ inheritAttrs: false })

const displayLabel = computed(() => {
  if (!props.label) return undefined
  if (props.required) return `${props.label} *`
  return props.optionalLabel ? `${props.label} (${props.optionalLabel})` : props.label
})

const errorMessages = computed(() => (props.error ? [props.error] : undefined))

const hasError = computed(() => !!props.error)

const attrs = useAttrs()
const forwardAttrs = computed(() => {
  const { density: _d, ...rest } = attrs as Record<string, unknown>
  void _d
  return rest
})
</script>
