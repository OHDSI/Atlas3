<!-- src/components/ui/AtlasTextField.vue -->
<template>
  <component
    :is="rootComponent"
    :class="chrome && 'atlas-field-' + chrome"
    :model-value="modelValue"
    :label="displayLabel"
    :hint="hint"
    :error-messages="errorMessages"
    :disabled="disabled"
    :readonly="readonly"
    :type="multiline ? undefined : type"
    :placeholder="placeholder"
    :prepend-inner-icon="prependIcon"
    :append-inner-icon="appendIcon"
    :rows="multiline ? rows : undefined"
    :aria-required="required ? 'true' : undefined"
    :aria-invalid="hasError ? 'true' : undefined"
    density="compact"
    v-bind="forwardAttrs"
    @update:model-value="(v: string | number) => $emit('update:modelValue', v)"
    @blur="$emit('blur', $event)"
    @focus="$emit('focus', $event)"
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
  </component>
</template>

<script setup lang="ts">
import { computed, useAttrs, useSlots, type Slots } from 'vue'
import { VTextField, VTextarea } from 'vuetify/components'

interface Props {
  chrome?: 'filter' | 'dense' | 'search' | 'heading'
  modelValue?: string | number
  label?: string
  hint?: string
  error?: string
  optionalLabel?: string
  required?: boolean
  disabled?: boolean
  readonly?: boolean
  type?: 'text' | 'email' | 'password' | 'number' | 'search' | 'url' | 'date' | 'time' | 'datetime-local' | 'color'
  placeholder?: string
  prependIcon?: string
  appendIcon?: string
  multiline?: boolean
  rows?: number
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
  readonly: false,
  type: 'text',
  placeholder: undefined,
  prependIcon: undefined,
  appendIcon: undefined,
  multiline: false,
  rows: 3,
})

defineEmits<{
  'update:modelValue': [value: string | number]
  blur: [event: FocusEvent]
  focus: [event: FocusEvent]
}>()

defineOptions({ inheritAttrs: false })
const slots: Slots = useSlots()

const rootComponent = computed(() => (props.multiline ? VTextarea : VTextField))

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
