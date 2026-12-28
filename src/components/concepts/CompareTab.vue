<template>
  <div class="compare-tab">
    <div class="compare-tab__bar mb-4">
      <div class="compare-tab__bar-left">
        <span class="text-body-2 text-medium-emphasis">
          {{ t('cs.browser.compare.conceptSet1') }}
        </span>
        <AtlasChip
          size="sm"
          tone="primary"
        >
          {{ store.currentSet?.name || t('common.untitled').value }}
        </AtlasChip>

        <span class="text-body-2 text-medium-emphasis ml-4">
          {{ t('cs.browser.compare.conceptSet2') }}
        </span>
        <AtlasChip
          v-if="store.comparisonOtherSet"
          size="sm"
          tone="info"
          variant="tonal"
          closable
          @close="onClearOther"
        >
          {{ store.comparisonOtherSet.name }}
        </AtlasChip>
        <AtlasButton
          v-else
          variant="secondary"
          size="sm"
          icon="mdi-folder-open-outline"
          data-testid="compare-pick-other"
          @click="showChooser = true"
        >
          {{ t('common.choose').value }}
        </AtlasButton>
      </div>

      <div class="compare-tab__bar-right">
        <AtlasButton
          variant="ghost"
          size="sm"
          icon="mdi-download"
          :disabled="visibleRows.length === 0 || store.loadingComparison"
          data-testid="compare-export"
          @click="onExport"
        >
          {{ t('common.export').value }}
        </AtlasButton>
        <AtlasButton
          size="sm"
          icon="mdi-compare"
          :disabled="!canCompare || store.loadingComparison"
          :loading="store.loadingComparison"
          data-testid="compare-run"
          @click="onCompare"
        >
          {{ t('cs.browser.compare.compareConceptSets') }}
        </AtlasButton>
      </div>
    </div>

    <div
      class="compare-tab__modes mb-4"
      role="group"
      :aria-label="t('cs.browser.compare.modeGroupLabel').value"
    >
      <AtlasButton
        v-for="m in modes"
        :key="m.value"
        size="sm"
        :variant="store.comparisonMode === m.value ? 'tonal' : 'secondary'"
        :tone="store.comparisonMode === m.value ? undefined : 'neutral'"
        :data-testid="`mode-${m.value}`"
        @click="onModeChange(m.value)"
      >
        {{ m.label }}
      </AtlasButton>
    </div>

    <AtlasAlert
      v-if="store.comparisonError"
      severity="danger"
      :closable="true"
      class="mb-4"
      @close="store.comparisonError = null"
    >
      {{ store.comparisonError }}
    </AtlasAlert>

    <AtlasAlert
      v-else-if="!hasOwnItems"
      severity="info"
      class="mb-4"
      data-testid="compare-no-current"
    >
      {{
        t('cs.browser.compare.headingMessage')
      }}
    </AtlasAlert>

    <AtlasAlert
      v-if="showNoRows"
      severity="info"
      class="mb-4"
      data-testid="compare-no-rows"
    >
      {{ isSourceMode ? t('cs.browser.compare.noSourceCodes') : t('cs.browser.compare.noRows') }}
    </AtlasAlert>

    <div
      v-if="store.loadingComparison && store.comparison.length === 0"
      class="d-flex align-center justify-center py-12"
      data-testid="compare-loading"
    >
      <AtlasProgressCircular
        indeterminate
        color="primary"
        size="32"
        class="mr-3"
      />
      <span>{{ t('cs.browser.compare.compareConceptSets') }}…</span>
    </div>

    <template v-if="store.comparison.length > 0">
      <v-card
        variant="flat"
        class="compare-tab__venn-wrap mb-4"
      >
        <v-card-title class="text-subtitle-1">
          {{ t('cs.browser.compare.vennDiagram') }}
        </v-card-title>
        <v-card-text class="d-flex justify-center">
          <ComparisonVennDiagram
            :left-only="leftOnly"
            :right-only="rightOnly"
            :both="bothCount"
            :left-label="leftLabel"
            :right-label="rightLabel"
            class="compare-tab__venn"
          />
        </v-card-text>
      </v-card>

      <div class="compare-tab__filters mb-4">
        <AtlasTextField
          v-model="searchText"
          :placeholder="t('common.searchTable').value"
          prepend-inner-icon="mdi-magnify"
          clearable
          hide-details
          variant="outlined"
          data-testid="compare-search"
          class="compare-tab__search"
        />
        <ConceptFacetFilters
          :facets="compareFacets"
          :facet-options="facetOptions"
          :selected="selectedFacets"
          :active-filter-count="activeFilterCount"
          @update:facet="({ key, values }) => setFacet(key, values)"
          @clear="clearFilters()"
        >
          <template
            v-if="recordCountSources.length > 0"
            #append
          >
            <AtlasSelect
              :model-value="effectiveRecordCountSource"
              :items="recordCountSources"
              item-title="sourceName"
              item-value="sourceKey"
              :label="t('search.viewCountMessage').value"
              density="compact"
              variant="outlined"
              hide-details
              :loading="loadingRecordCounts"
              data-testid="compare-record-count-source"
              @update:model-value="(v: unknown) => setRecordCountSource(String(v))"
            />
          </template>
        </ConceptFacetFilters>
      </div>

      <AtlasDataTable
        :headers="headers"
        :items="visibleRows"
        :items-per-page="25"
        class="compare-tab__table"
      >
        <template #item.match="{ item }">
          <AtlasChip
            :tone="matchTone(item.match)"
            size="sm"
            variant="tonal"
          >
            {{ item.match }}
          </AtlasChip>
        </template>

        <template
          v-for="key in COUNT_KEYS"
          :key="key"
          #[`item.${key}`]="{ item }"
        >
          <div
            class="d-flex align-center justify-end"
            :data-testid="`compare-${key}-${item.conceptId}`"
          >
            <AtlasProgressCircular
              v-if="loadingRecordCounts && item[key] === undefined"
              indeterminate
              size="16"
              width="2"
              color="primary"
            />
            <span v-else>{{ formatCount(item[key]) }}</span>
          </div>
        </template>
      </AtlasDataTable>
    </template>

    <ConceptSetChooserDialog
      v-model="showChooser"
      :exclude-id="store.currentSet?.id"
      @select="onOtherSelected"
    />
  </div>
</template>

<script setup lang="ts">
import {
  AtlasAlert,
  AtlasButton,
  AtlasChip,
  AtlasDataTable,
  AtlasProgressCircular,
  AtlasSelect,
  AtlasTextField,
} from '@/components/ui'
import { ref, computed, inject, watch } from 'vue'
import { useI18n } from '@/composables/useI18n'
import {
  CONCEPT_FACETS,
  useConceptFacets,
  type FacetDefinition,
} from '@/composables/useConceptFacets'
import ConceptFacetFilters from './ConceptFacetFilters.vue'
import { useConceptSetsStore } from '@/stores/concept-sets'
import type { ComparisonMode } from '@/stores/concept-sets'
import { useWebAPIStore } from '@/stores/webapi'
import { arrayToCsv, downloadCsv } from '@/utils/csv'
import ComparisonVennDiagram from './ComparisonVennDiagram.vue'
import ConceptSetChooserDialog from './ConceptSetChooserDialog.vue'
import type { ComparisonResultItem } from '@/models/concept-set.types'
import { matchesTerms } from '@/utils/list-filters'
import { useConceptRecordCounts } from '@/composables/useConceptRecordCounts'

const props = defineProps<{ active: boolean }>()

const { t } = useI18n()

const store = useConceptSetsStore()
const webapiStore = useWebAPIStore()

const injectedSourceKey = inject<{ value: string }>('sourceKey', { value: '' })
const sourceKey = computed<string>(() => {
  return webapiStore.getValidVocabularySource() || injectedSourceKey.value
})

watch(
  () => props.active,
  active => {
    if (active && webapiStore.sources.length === 0 && !webapiStore.isLoadingSources) {
      void webapiStore.fetchSources()
    }
  },
  { immediate: true }
)

const showChooser = ref(false)

const hasOwnItems = computed(() => (store.currentSet?.items.length ?? 0) > 0)

const canCompare = computed(() => {
  return (
    hasOwnItems.value &&
    store.comparisonOtherSet !== null &&
    store.currentSet?.id !== undefined &&
    !!sourceKey.value
  )
})

const leftLabel = computed(() => store.currentSet?.name || 'CS1')
const rightLabel = computed(() => store.comparisonOtherSet?.name || 'CS2')

const leftOnly = computed(() => store.comparison.filter(r => r.conceptIn1Only === 1).length)
const rightOnly = computed(() => store.comparison.filter(r => r.conceptIn2Only === 1).length)
const bothCount = computed(() => store.comparison.filter(r => r.conceptIn1And2 === 1).length)

interface Row extends ComparisonResultItem {
  match: string
  recordCount?: number
  descendantRecordCount?: number
}

const rows = computed<Row[]>(() =>
  store.comparison.map(r => ({
    ...r,
    match:
      r.conceptIn1And2 === 1
        ? t('common.both').value
        : r.conceptIn1Only === 1
          ? leftLabel.value
          : rightLabel.value,
  }))
)

const {
  conceptsWithCounts: rowsWithCounts,
  loading: loadingRecordCounts,
  sources: recordCountSources,
  effectiveSourceKey: effectiveRecordCountSource,
  setSource: setRecordCountSource,
} = useConceptRecordCounts<Row>(rows)

const COUNT_KEYS = ['recordCount', 'descendantRecordCount'] as const

function formatCount(count: number | undefined): string {
  return count === undefined ? '-' : count.toLocaleString()
}

const searchText = ref('')

const SEARCHABLE_FIELDS = [
  'conceptId',
  'conceptName',
  'conceptCode',
  'domainId',
  'vocabularyId',
  'conceptClassId',
  'match',
] as const satisfies readonly (keyof Row)[]

const searchedRows = computed<Row[]>(() => {
  const term = searchText.value?.trim().toLowerCase()
  if (!term) return rowsWithCounts.value
  return rowsWithCounts.value.filter(r =>
    matchesTerms(SEARCHABLE_FIELDS.map(f => String(r[f] ?? '')), term)
  )
})

const compareFacets = computed<FacetDefinition<Row>[]>(() => [
  { key: 'match', label: t('common.match').value, display: r => r.match },
  ...CONCEPT_FACETS,
])

const {
  facetOptions,
  selected: selectedFacets,
  filteredConcepts: visibleRows,
  activeFilterCount,
  setFacet,
  clearFilters,
} = useConceptFacets<Row>(searchedRows, compareFacets)

// A fresh comparison changes the value space entirely, so stale text and
// facet selections would silently hide rows the user just asked for.
watch(
  () => store.comparison,
  () => {
    searchText.value = ''
    clearFilters()
  }
)

const isSourceMode = computed(() => store.comparisonMode === 'source')

const headers = computed(() => [
  { title: t('common.match').value, key: 'match', sortable: true, width: '120px' },
  {
    title: t('columns.conceptId').value,
    key: 'conceptId',
    sortable: true,
    width: '110px',
  },
  {
    title: isSourceMode.value
      ? t('cs.browser.compare.sourceCode').value
      : t('columns.conceptCode').value,
    key: 'conceptCode',
    sortable: true,
    width: '130px',
  },
  { title: t('columns.conceptName').value, key: 'conceptName', sortable: true },
  { title: t('columns.domain').value, key: 'domainId', sortable: true, width: '120px' },
  {
    title: isSourceMode.value
      ? t('cs.browser.compare.sourceVocabulary').value
      : t('columns.vocabulary').value,
    key: 'vocabularyId',
    sortable: true,
    width: '120px',
  },
  {
    title: t('columns.class').value,
    key: 'conceptClassId',
    sortable: true,
    width: '140px',
  },
  {
    title: t('columns.rcTooltip').value,
    key: 'recordCount',
    sortable: true,
    width: '100px',
    align: 'end' as const,
  },
  {
    title: t('columns.drcTooltip').value,
    key: 'descendantRecordCount',
    sortable: true,
    width: '100px',
    align: 'end' as const,
  },
])

function matchTone(label: string): 'neutral' | 'primary' | 'info' | 'success' | 'warning' | 'danger' {
  if (label === t('common.both').value) return 'success'
  if (label === leftLabel.value) return 'primary'
  return 'info'
}

function onOtherSelected(id: number) {
  store.comparison = []
  store.comparisonError = null
  completedMode.value = null
  void preloadOther(id)
}

async function preloadOther(id: number) {
  store.loadingComparison = true
  store.comparisonError = null
  try {
    const { getConceptSetById } = await import('@/services/concept-set.service')
    const set = await getConceptSetById(id, { rethrow: true })
    if (set) store.comparisonOtherSet = set
  } catch (err) {
    // A saved set often can't be resolved against the active vocabulary source
    // (its concepts may not exist there). Surface the reason instead of leaving
    // the chip silently empty with the Compare button stuck disabled.
    store.comparisonOtherSet = null
    store.comparisonError = err instanceof Error ? err.message : String(err)
  } finally {
    store.loadingComparison = false
  }
}

const modes = computed(() => [
  { value: 'expression', label: t('cs.browser.compare.modeExpression').value },
  { value: 'included', label: t('cs.browser.compare.modeIncluded').value },
  { value: 'source', label: t('cs.browser.compare.modeSource').value },
] as const)

const completedMode = ref<ComparisonMode | null>(null)

const showNoRows = computed(
  () =>
    completedMode.value === store.comparisonMode &&
    !store.loadingComparison &&
    !store.comparisonError &&
    store.comparison.length === 0
)

async function runComparison(otherSetId: number | string, mode: ComparisonMode) {
  completedMode.value = null
  await store.loadComparisonForMode(sourceKey.value, otherSetId, mode)
  if (store.comparisonMode === mode && !store.loadingComparison && !store.comparisonError) {
    completedMode.value = mode
  }
}

function onModeChange(mode: ComparisonMode) {
  store.comparisonMode = mode
  // Lazy: compute (or serve from cache) only when a comparison can run.
  if (canCompare.value && store.comparisonOtherSet?.id != null) {
    void runComparison(store.comparisonOtherSet.id, mode)
  }
}

function onCompare() {
  if (!canCompare.value || store.comparisonOtherSet?.id == null) return
  // A fresh Compare recomputes from scratch, dropping any cached modes.
  store.clearComparisonCache()
  void runComparison(store.comparisonOtherSet.id, store.comparisonMode)
}

function onClearOther() {
  store.comparisonOtherSet = null
  store.comparison = []
  store.comparisonError = null
  completedMode.value = null
}

function onExport() {
  if (visibleRows.value.length === 0) return
  const csv = arrayToCsv(visibleRows.value, [
    { key: 'match', label: 'Match' },
    { key: 'conceptId', label: 'Concept Id' },
    { key: 'conceptCode', label: isSourceMode.value ? 'Source Code' : 'Concept Code' },
    { key: 'conceptName', label: 'Concept Name' },
    { key: 'domainId', label: 'Domain' },
    { key: 'vocabularyId', label: isSourceMode.value ? 'Source Vocabulary' : 'Vocabulary' },
    { key: 'conceptClassId', label: 'Class' },
    { key: 'standardConcept', label: 'Standard' },
    { key: 'invalidReason', label: 'Invalid Reason' },
    { key: 'recordCount', label: 'RC' },
    { key: 'descendantRecordCount', label: 'DRC' },
  ])
  const left = (store.currentSet?.name ?? 'cs1').replace(/\s+/g, '_')
  const right = (store.comparisonOtherSet?.name ?? 'cs2').replace(/\s+/g, '_')
  downloadCsv(`compare_${store.comparisonMode}_${left}_vs_${right}.csv`, csv)
}
</script>

<style scoped>
.compare-tab__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
}

.compare-tab__bar-left,
.compare-tab__bar-right {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.compare-tab__modes {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.compare-tab__venn {
  max-width: 480px;
  width: 100%;
}

.compare-tab__filters {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.compare-tab__search {
  max-width: 320px;
  flex: 1 1 220px;
}
</style>
