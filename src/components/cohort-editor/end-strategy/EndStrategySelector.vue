<template>
  <div class="end-strategy-selector">
    <div class="end-strategy-selector__strategy-row">
      <div class="end-strategy-selector__label">
        {{ tv('components.endStrategy.selector.label') }}
      </div>
      <AtlasButtonToggle
        chrome="tonal"
        :model-value="currentStrategyType"
        mandatory
        density="compact"
        variant="outlined"
        divided
        class="end-strategy-selector__toggle"
        @update:model-value="changeStrategy"
      >
        <AtlasButton
          toggle
          value="observation"
          size="sm"
        >
          {{ tv('components.endStrategy.selector.observation') }}
        </AtlasButton>
        <AtlasButton
          toggle
          value="dateOffset"
          size="sm"
        >
          {{ tv('components.endStrategy.selector.dateOffset') }}
        </AtlasButton>
        <AtlasButton
          toggle
          value="customEra"
          size="sm"
        >
          {{ tv('components.endStrategy.selector.customEra') }}
        </AtlasButton>
      </AtlasButtonToggle>
    </div>

    <ObservationEndStrategy v-if="currentStrategyType === 'observation'" />

    <DateOffsetEndStrategy
      v-else-if="dateOffsetStrategy !== undefined"
      :strategy="dateOffsetStrategy"
    />

    <CustomEraEndStrategy
      v-else-if="customEraStrategy !== undefined"
      :strategy="customEraStrategy"
      :concept-sets="conceptSets"
      @select-concept-set="emit('select-concept-set', $event)"
      @edit-concept-set="emit('edit-concept-set', $event)"
      @clear-concept-set="emit('clear-concept-set')"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { AtlasButtonToggle, AtlasButton } from '@/components/ui'
import type { DateOffsetStrategy, CustomEraStrategy, EndStrategy } from '@/models/circe-types'
import type { ConceptSetOption, ConceptSetSelectionTarget } from '@/components/circe/criteria/criteria-editor.types'
import ObservationEndStrategy from './ObservationEndStrategy.vue'
import DateOffsetEndStrategy from './DateOffsetEndStrategy.vue'
import CustomEraEndStrategy from './CustomEraEndStrategy.vue'
import { useI18n } from '@/composables/useI18n'

const { tv } = useI18n()

type EndStrategyType = 'observation' | 'dateOffset' | 'customEra'

const props = defineProps<{
  endStrategy: EndStrategy | null | undefined
  conceptSets: ConceptSetOption[]
}>()

const emit = defineEmits<{
  'update:endStrategy': [value: EndStrategy | undefined]
  'select-concept-set': [target: ConceptSetSelectionTarget | undefined]
  'edit-concept-set': [target: ConceptSetSelectionTarget | undefined]
  'clear-concept-set': []
}>()

const currentStrategyType = computed<EndStrategyType>(() => {
  if (!props.endStrategy) return 'observation'
  if ('DateOffset' in props.endStrategy) return 'dateOffset'
  return 'customEra'
})

const dateOffsetStrategy = computed((): DateOffsetStrategy | undefined => {
  if (props.endStrategy && 'DateOffset' in props.endStrategy) {
    return props.endStrategy.DateOffset
  }
  return undefined
})

const customEraStrategy = computed((): CustomEraStrategy | undefined => {
  if (props.endStrategy && 'CustomEra' in props.endStrategy) {
    return props.endStrategy.CustomEra
  }
  return undefined
})

function changeStrategy(type: EndStrategyType | null) {
  switch (type) {
    case 'observation':
      emit('update:endStrategy', undefined)
      break
    case 'dateOffset':
      emit('update:endStrategy', { DateOffset: { DateField: 'StartDate', Offset: 0 } })
      break
    case 'customEra':
      emit('update:endStrategy', { CustomEra: { GapDays: 0, Offset: 0 } })
      break
  }
}
</script>

<style scoped>
.end-strategy-selector__strategy-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.end-strategy-selector__label {
  font-size: 12px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: rgb(var(--v-theme-on-surface-variant));
  white-space: nowrap;
}
</style>
