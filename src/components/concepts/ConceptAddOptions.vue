<template>
  <div class="concept-add-options">
    <div class="concept-add-options__flags">
      <span class="concept-add-options__caption">{{ t('cs.conceptAddBox.addWith') }}</span>
      <AtlasTooltip
        v-for="flag in FLAGS"
        :key="flag.key"
        :text="flag.help"
        location="bottom"
        max-width="320"
      >
        <template #activator="{ props: tooltipProps }">
          <span v-bind="tooltipProps">
            <v-checkbox-btn
              :model-value="modelValue[flag.key]"
              :label="flag.label"
              :aria-description="flag.help"
              density="compact"
              hide-details
              :data-testid="`add-option-${flag.testId}`"
              @update:model-value="(v: boolean | null) => onToggle(flag.key, v)"
            />
          </span>
        </template>
      </AtlasTooltip>
    </div>
    <slot name="action">
      <AtlasButton
        size="sm"
        icon="mdi-plus"
        :disabled="selectedCount === 0 || disabled"
        data-testid="add-selected"
        @click="emit('add')"
      >
        {{ t('cs.conceptAddBox.addToConceptSet') }}
        <span
          v-if="selectedCount > 0"
          class="ml-1"
        >({{ selectedCount }})</span>
      </AtlasButton>
    </slot>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { AtlasButton, AtlasTooltip } from '@/components/ui'
import { useI18n } from '@/composables/useI18n'
import type { ConceptAddFlags } from '@/models/concept-set.types'

interface Props {
  modelValue: Required<ConceptAddFlags>
  selectedCount?: number
  disabled?: boolean
}

const props = withDefaults(defineProps<Props>(), { selectedCount: 0, disabled: false })

const emit = defineEmits<{
  'update:modelValue': [flags: Required<ConceptAddFlags>]
  add: []
}>()

const { t } = useI18n()

const FLAGS = computed(() => [
  {
    key: 'includeDescendants' as const,
    testId: 'descendants',
    label: t('cs.conceptAddBox.descendants').value,
    help: t('cs.conceptAddBox.descendantsHelp').value,
  },
  {
    key: 'includeMapped' as const,
    testId: 'mapped',
    label: t('cs.conceptAddBox.mapped').value,
    help: t('cs.conceptAddBox.mappedHelp').value,
  },
  {
    key: 'isExcluded' as const,
    testId: 'exclude',
    label: t('cs.conceptAddBox.exclude').value,
    help: t('cs.conceptAddBox.excludeHelp').value,
  },
])

function onToggle(key: keyof ConceptAddFlags, value: boolean | null) {
  emit('update:modelValue', { ...props.modelValue, [key]: !!value })
}
</script>

<style scoped>
.concept-add-options {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.concept-add-options__flags {
  display: flex;
  align-items: center;
  gap: 1rem;
  flex-wrap: wrap;
  padding: 0.375rem 0.75rem;
  border: 1px solid var(--atlas-color-outline);
  border-radius: 6px;
  background-color: var(--atlas-color-surface-variant);
}

/* Without this the controls shrink to equal widths and "Descendants" wraps to
   a second line, leaving the three flags on different baselines. */
.concept-add-options__flags :deep(.v-selection-control) {
  flex: 0 0 auto;
}

.concept-add-options__flags :deep(.v-label) {
  white-space: nowrap;
  opacity: 1;
}

.concept-add-options__caption {
  font-size: 0.75rem;
  font-weight: 500;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  color: var(--atlas-color-on-surface-variant);
}
</style>
