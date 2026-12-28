<template>
  <AtlasEmptyState
    :title="title"
    :hint="hint"
    class="ir-empty"
    :data-testid="`ir-empty-${variant}`"
  >
    <p
      v-if="variant === 'run-failed' && errorMessage"
      class="ir-empty__error"
    >
      {{ errorMessage }}
    </p>
    <template #actions>
      <AtlasButton
        v-if="ctaLabel"
        data-testid="ir-empty-cta"
        @click="$emit('run')"
      >
        {{ ctaLabel }}
      </AtlasButton>
    </template>
  </AtlasEmptyState>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { AtlasButton, AtlasEmptyState } from '@/components/ui'
import { useI18n } from '@/composables/useI18n'

type Variant = 'no-id' | 'no-runs' | 'run-pending' | 'run-failed' | 'select-to'

const props = defineProps<{
  variant: Variant
  errorMessage?: string
}>()
defineEmits<{ run: [] }>()

const { t } = useI18n()

const title = computed(() => {
  switch (props.variant) {
    case 'no-id':       return t('ir.workbench.saveFirstTitle').value
    case 'no-runs':     return t('ir.workbench.noRunsTitle').value
    case 'run-pending': return t('ir.workbench.runPendingTitle').value
    case 'run-failed':  return t('ir.workbench.runFailedTitle').value
    case 'select-to':   return t('ir.workbench.selectToTitle').value
    default:            return ''
  }
})

const hint = computed(() => {
  switch (props.variant) {
    case 'no-id':       return t('ir.workbench.saveFirstHint').value
    case 'no-runs':     return t('ir.workbench.noRunsHint').value
    case 'run-pending': return t('ir.workbench.runPendingHint').value
    case 'run-failed':  return t('ir.workbench.runFailedHint').value
    case 'select-to':   return t('ir.workbench.selectToHint').value
    default:            return ''
  }
})

const ctaLabel = computed(() => {
  switch (props.variant) {
    case 'no-runs':    return t('components.generation.generate').value
    case 'run-failed': return t('common.retry').value
    default:           return ''
  }
})
</script>

<style scoped>
.ir-empty__error {
  color: rgb(var(--v-theme-error));
  font-size: 12px;
  background: rgba(var(--v-theme-error), 0.08);
  padding: 6px 10px;
  border-radius: 4px;
}
</style>
