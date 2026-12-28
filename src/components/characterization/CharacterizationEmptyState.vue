<template>
  <AtlasEmptyState
    :title="title"
    :hint="hint"
    class="char-empty"
    data-testid="char-empty-state"
  >
    <template #actions>
      <AtlasButton
        v-if="variant === 'no-runs'"
        data-testid="char-empty-run"
        @click="$emit('run')"
      >
        {{ runLabel }}
      </AtlasButton>
    </template>
  </AtlasEmptyState>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { AtlasButton, AtlasEmptyState } from '@/components/ui'
import { useI18n } from '@/composables/useI18n'

type Variant = 'no-id' | 'no-runs' | 'run-pending' | 'run-failed' | 'results-error' | 'no-data'

const props = defineProps<{ variant: Variant; errorMessage?: string }>()
defineEmits<{ run: [] }>()

const { tv } = useI18n()

const title = computed(() => ({
  'no-id': tv('cc.viewEdit.workbench.empty.noIdTitle'),
  'no-runs': tv('cc.viewEdit.workbench.empty.noRunsTitle'),
  'run-pending': tv('cc.viewEdit.workbench.empty.runPendingTitle'),
  'run-failed': tv('cc.viewEdit.workbench.empty.runFailedTitle'),
  'results-error': tv('cc.viewEdit.workbench.empty.resultsErrorTitle'),
  'no-data': tv('cc.viewEdit.workbench.empty.noDataTitle'),
})[props.variant])

const hint = computed(() => {
  if (props.variant === 'run-failed' || props.variant === 'results-error') return props.errorMessage ?? ''
  if (props.variant === 'run-pending') {
    return tv('cc.viewEdit.workbench.empty.runPendingHint')
  }
  if (props.variant === 'no-runs') {
    return tv('cc.viewEdit.workbench.empty.noRunsHint')
  }
  return ''
})

const runLabel = computed(() =>
  tv('cohortDefinitions.cohort.modals.configureReportsToRun.run')
)
</script>

<style scoped>
.char-empty { min-height: 320px; }
</style>
