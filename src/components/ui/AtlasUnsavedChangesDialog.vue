<template>
  <AtlasDialog
    :model-value="modelValue"
    :title="title"
    :eyebrow="eyebrow"
    max-width="440"
    @after-enter="focusStay"
    @close="$emit('cancel')"
  >
    <slot />
    <template #actions>
      <span ref="stay">
        <AtlasButton
          @click="$emit('cancel')"
        >
          {{ stayLabel }}
        </AtlasButton>
      </span>
      <AtlasButton
        variant="ghost"
        tone="danger"
        :data-testid="discardTestId"
        @click="$emit('discard')"
      >
        {{ discardLabel }}
      </AtlasButton>
    </template>
  </AtlasDialog>
</template>
<script setup lang="ts">
import { ref } from 'vue'
import AtlasButton from './AtlasButton.vue'
import AtlasDialog from './AtlasDialog.vue'
const stay = ref<HTMLElement>()
function focusStay() { stay.value?.querySelector('button')?.focus() }
defineProps<{ modelValue: boolean; title: string; eyebrow?: string; stayLabel: string; discardLabel: string; discardTestId?: string }>()
defineEmits<{ cancel: []; discard: [] }>()
</script>
