<template>
  <AtlasTextField
    :model-value="formatPickerDate(modelValue, locale)"
    :label="label"
    :disabled="disabled"
    prepend-icon="mdi-calendar-outline"
    readonly
    clearable
    variant="outlined"
    hide-details
    aria-haspopup="dialog"
    :aria-expanded="open"
    @click:clear="select(undefined)"
    @click="open = !disabled"
    @keydown.enter.prevent="open = !disabled"
    @keydown.space.prevent="open = !disabled"
  />
  <AtlasDialog
    v-model="open"
    :aria-label="title"
    chromeless
    width="auto"
  >
    <v-date-picker
      :model-value="modelValue ?? null"
      :title="title"
      @update:model-value="select"
    />
  </AtlasDialog>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import AtlasDialog from './AtlasDialog.vue'
import AtlasTextField from './AtlasTextField.vue'
import { formatPickerDate } from './formatPickerDate'

defineProps<{ modelValue?: Date; locale?: string; label: string; title: string; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [date: Date | undefined] }>()
const open = ref(false)
function select(date: Date | null | undefined) {
  open.value = false
  emit('update:modelValue', date ?? undefined)
}
</script>
