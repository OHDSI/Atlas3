<template>
  <div class="date-offset-end-strategy">
    <div class="strategy-hint">
      <AtlasIcon
        size="16"
        class="strategy-hint__icon"
      >
        mdi-information-outline
      </AtlasIcon>
      <span>{{ tv('components.endStrategy.dateOffset.hint') }}</span>
    </div>

    <div class="date-offset-end-strategy__fields mt-4">
      <div class="date-offset-end-strategy__date-field">
        <div class="date-offset-end-strategy__field-label">
          {{ tv('components.endStrategy.dateOffset.dateField') }}
        </div>
        <AtlasButtonToggle
          chrome="tonal"
          class="date-offset-end-strategy__toggle"
          :model-value="dateField"
          mandatory
          variant="outlined"
          density="compact"
          divided
          @update:model-value="dateField = $event"
        >
          <AtlasButton
            toggle
            value="StartDate"
            size="sm"
          >
            {{ tv('options.startDate') }}
          </AtlasButton>
          <AtlasButton
            toggle
            value="EndDate"
            size="sm"
          >
            {{ tv('options.endDate') }}
          </AtlasButton>
        </AtlasButtonToggle>
      </div>

      <AtlasTextField
        v-model.number="offset"
        type="number"
        :label="tv('common.offsetDays')"
        variant="outlined"
        density="compact"
        hide-details
        min="0"
        class="date-offset-end-strategy__offset"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { AtlasButtonToggle, AtlasButton, AtlasIcon, AtlasTextField } from '@/components/ui'
import type { DateOffsetStrategy } from '@/models/circe-types'
import { useI18n } from '@/composables/useI18n'

const { tv } = useI18n()

const props = defineProps<{
  strategy: DateOffsetStrategy
}>()

const dateField = computed<'StartDate' | 'EndDate'>({
  get: () => props.strategy.DateField ?? 'StartDate',
  set: value => {
    props.strategy.DateField = value
  },
})

const offset = computed<number>({
  get: () => props.strategy.Offset ?? 0,
  set: value => {
    props.strategy.Offset = Number(value) || 0
  },
})
</script>

<style scoped>
.date-offset-end-strategy {
  padding: 14px 0 6px;
}

.strategy-hint {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 13px;
  color: rgb(var(--v-theme-on-surface-variant));
  line-height: 1.5;
}

.strategy-hint__icon {
  color: rgb(var(--v-theme-primary));
  opacity: 0.7;
  flex-shrink: 0;
  margin-top: 2px;
}

.date-offset-end-strategy__fields {
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
}

.date-offset-end-strategy__date-field {
  display: flex;
  align-items: center;
  gap: 8px;
}

.date-offset-end-strategy__field-label {
  font-size: 12px;
  font-weight: 600;
  color: rgb(var(--v-theme-on-surface-variant));
  white-space: nowrap;
}

.date-offset-end-strategy__offset {
  max-width: 160px;
}
</style>
