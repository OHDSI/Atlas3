<template>
  <section
    class="source-mappings"
    data-testid="source-code-standard-mappings"
  >
    <div class="source-mappings__header">
      <h3 class="source-mappings__title">
        {{ t('cs.manager.importSourceCodesMappingsTitle') }}
      </h3>
      <span
        v-if="!loading && !failed"
        class="source-mappings__summary"
        data-testid="source-code-mappings-summary"
      >
        {{ summary }}
      </span>
    </div>

    <AtlasProgressLinear
      v-if="loading"
      indeterminate
      data-testid="source-code-mappings-loading"
    />
    <AtlasAlert
      v-else-if="failed"
      severity="warning"
      data-testid="source-code-mappings-failed"
    >
      {{ t('cs.manager.importSourceCodesMappingsFailed') }}
    </AtlasAlert>
    <template v-else>
      <v-table
        density="compact"
        fixed-header
        class="source-mappings__table"
      >
        <thead>
          <tr>
            <th>{{ t('cs.manager.importSourceCodesMappingsSourceCode') }}</th>
            <th>{{ t('cs.manager.importSourceCodesMappingsSourceVocabulary') }}</th>
            <th>{{ t('cs.manager.importSourceCodesMappingsStandardId') }}</th>
            <th>{{ t('cs.manager.importSourceCodesMappingsStandardName') }}</th>
            <th>{{ t('cs.manager.importSourceCodesMappingsStandardVocabulary') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in rows"
            :key="row.key"
            :data-testid="row.standard ? 'source-code-mapping-row' : 'source-code-unmapped-row'"
          >
            <td class="source-mappings__code">
              {{ row.source.conceptCode }}
            </td>
            <td>{{ row.source.vocabularyId }}</td>
            <template v-if="row.standard">
              <td>{{ row.standard.conceptId }}</td>
              <td>{{ row.standard.conceptName }}</td>
              <td>{{ row.standard.vocabularyId }}</td>
            </template>
            <td
              v-else
              colspan="3"
            >
              <AtlasChip
                tone="warning"
                size="sm"
                prepend-icon="mdi-link-variant-off"
              >
                {{ t('cs.manager.importSourceCodesNoStandardMapping') }}
              </AtlasChip>
            </td>
          </tr>
        </tbody>
      </v-table>

      <AtlasRadioGroup
        :model-value="target"
        :label="t('cs.manager.importSourceCodesTargetLabel').value"
        inline
        hide-details
        class="source-mappings__target"
        data-testid="source-code-import-target"
        @update:model-value="onTargetChange"
      >
        <AtlasRadio
          value="source"
          :label="t('cs.manager.importSourceCodesTargetSource').value"
          data-testid="source-code-import-target-source"
        />
        <AtlasRadio
          value="standard"
          :label="t('cs.manager.importSourceCodesTargetStandard').value"
          data-testid="source-code-import-target-standard"
        />
        <AtlasRadio
          value="both"
          :label="t('cs.manager.importSourceCodesTargetBoth').value"
          data-testid="source-code-import-target-both"
        />
      </AtlasRadioGroup>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { AtlasAlert, AtlasChip, AtlasProgressLinear, AtlasRadio, AtlasRadioGroup } from '@/components/ui'
import { useI18n } from '@/composables/useI18n'
import type { Concept } from '@/models/concept-set.types'
import { collectStandardConcepts, type SourceCodeImportTarget } from './concept-set-import'

interface Props {
  sources: Concept[]
  standardsBySource: Map<number, Concept[]>
  target: SourceCodeImportTarget
  loading?: boolean
  failed?: boolean
}

interface MappingRow {
  key: string
  source: Concept
  standard: Concept | null
}

const props = withDefaults(defineProps<Props>(), { loading: false, failed: false })

const emit = defineEmits<{
  'update:target': [target: SourceCodeImportTarget]
}>()

const { t, tv } = useI18n()

const rows = computed<MappingRow[]>(() =>
  props.sources.flatMap((source): MappingRow[] => {
    const standards = props.standardsBySource.get(source.conceptId) ?? []
    if (standards.length === 0) {
      return [{ key: `${source.conceptId}:none`, source, standard: null }]
    }
    return standards.map(standard => ({
      key: `${source.conceptId}:${standard.conceptId}`,
      source,
      standard,
    }))
  })
)

const summary = computed(() =>
  tv('cs.manager.importSourceCodesMappingsSummary', {
    mapped: props.sources.filter(
      source => (props.standardsBySource.get(source.conceptId) ?? []).length > 0
    ).length,
    total: props.sources.length,
    standard: collectStandardConcepts(props.sources, props.standardsBySource).length,
  })
)

function onTargetChange(value: string | number | null) {
  if (value === 'source' || value === 'standard' || value === 'both') {
    emit('update:target', value)
  }
}
</script>

<style scoped>
.source-mappings {
  margin-top: 16px;
}

.source-mappings__header {
  display: flex;
  align-items: baseline;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}

.source-mappings__title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}

.source-mappings__summary {
  font-size: 13px;
  color: rgb(var(--v-theme-on-surface-variant));
}

.source-mappings__table {
  max-height: 240px;
  overflow-y: auto;
  border: 1px solid rgb(var(--v-theme-outline-variant));
  border-radius: 6px;
}

.source-mappings__code {
  font-family: var(--v-font-family-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
}

.source-mappings__target {
  margin-top: 12px;
}
</style>
