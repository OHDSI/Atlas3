<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { AtlasAlert, AtlasButton, AtlasCard, AtlasProgressLinear, AtlasSelect } from '@/components/ui'
import { useI18n } from '@/composables/useI18n'
import { useDataSourcesStore } from '@/stores/datasources'
import { useConceptDetailStore } from '@/stores/concept-detail'
import { useWebAPIStore } from '@/stores/webapi'
import {
  mergeSelectionOrder,
  readSavedCountSourceKeys,
  resolveChosenSourceKeys,
  saveCountSourceKeys,
} from '@/utils/concept-count-sources'
import { personCountsEnabled } from '@/utils/person-counts'
import type { ConceptRecordCount } from '@/models/concept-detail.types'

const { t, tv } = useI18n()

const props = defineProps<{
  conceptId: number
  primarySourceKey: string
  countsBySource: Map<string, ConceptRecordCount>
}>()

const dataSources = useDataSourcesStore()
const conceptDetail = useConceptDetailStore()
const webapiStore = useWebAPIStore()
const isExpanded = ref(false)
const pendingCountLoads = ref(0)
const isLoadingCounts = computed(() => pendingCountLoads.value > 0)
const showAllSources = ref(false)
const savedKeys = ref<string[] | null>(readSavedCountSourceKeys())
const initialVisibleCount = 6

const eligibleSources = computed(() => dataSources.resultsSources)

const chosenKeys = computed(() =>
  resolveChosenSourceKeys(
    savedKeys.value,
    eligibleSources.value.map((s) => s.sourceKey),
    [webapiStore.getValidResultsSource(), props.primarySourceKey]
  )
)

const chosenSources = computed(() =>
  chosenKeys.value.flatMap((key) => eligibleSources.value.filter((s) => s.sourceKey === key))
)

const remainingSources = computed(() => {
  const chosen = new Set(chosenKeys.value)
  return eligibleSources.value.filter((s) => !chosen.has(s.sourceKey))
})

const rankedRemainingSources = computed(() =>
  [...remainingSources.value].sort((left, right) => {
    const leftCount = props.countsBySource.get(left.sourceKey)?.recordCount
    const rightCount = props.countsBySource.get(right.sourceKey)?.recordCount

    if (leftCount == null && rightCount != null) return 1
    if (leftCount != null && rightCount == null) return -1
    if (leftCount != null && rightCount != null && leftCount !== rightCount) {
      return rightCount - leftCount
    }

    return left.sourceName.localeCompare(right.sourceName) || left.sourceKey.localeCompare(right.sourceKey)
  })
)

const displayedSources = computed(() =>
  showAllSources.value ? [...chosenSources.value, ...rankedRemainingSources.value] : chosenSources.value
)

const visibleSources = computed(() =>
  isExpanded.value ? displayedSources.value : displayedSources.value.slice(0, initialVisibleCount)
)

const hasMoreSources = computed(() => displayedSources.value.length > initialVisibleCount)

const canShowAllSources = computed(() => !showAllSources.value && remainingSources.value.length > 0)

const sourceItems = computed(() =>
  eligibleSources.value.map((s) => ({ title: s.sourceName, value: s.sourceKey }))
)

function formatCount(n: number | undefined): string {
  if (n == null) return '—'
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1_000) return n.toLocaleString('en-US')
  return String(n)
}

function formatPercent(persons: number | undefined): string {
  if (persons == null || persons === 0) return '—'
  return persons.toLocaleString('en-US')
}

function statSummary(counts: ConceptRecordCount | undefined): string {
  const descendants = formatCount(counts?.descendantRecordCount)
  if (!personCountsEnabled()) {
    return t('components.conceptDetail.statSummaryRecordsOnly', { descendants }).value
  }
  return t('components.conceptDetail.statSummary', {
    persons: formatPercent(counts?.personCount),
    descendants,
  }).value
}

async function loadCounts(sourceKeys: string[]) {
  const keys = sourceKeys.filter((k) => k !== props.primarySourceKey)
  if (keys.length === 0) return
  pendingCountLoads.value++
  try {
    await conceptDetail.loadRecordCountsForSources(keys, props.conceptId)
  } finally {
    pendingCountLoads.value--
  }
}

function keysToLoad(): string[] {
  const keys = [...chosenKeys.value]
  if (showAllSources.value) keys.push(...remainingSources.value.map((s) => s.sourceKey))
  return keys
}

async function loadSourcesAndCounts() {
  await dataSources.ensureDataSources()
  if (dataSources.error.sources) return
  await loadCounts(keysToLoad())
}

function onSelectionChange(value: unknown) {
  const next = Array.isArray(value) ? value.filter((k): k is string => typeof k === 'string') : []
  const merged = mergeSelectionOrder(chosenKeys.value, next)
  savedKeys.value = merged
  saveCountSourceKeys(merged)
  void loadCounts(merged)
}

function onShowAllSources() {
  showAllSources.value = true
  void loadCounts(remainingSources.value.map((s) => s.sourceKey))
}

onMounted(loadSourcesAndCounts)
watch(
  () => [props.conceptId, props.primarySourceKey],
  () => {
    isExpanded.value = false
    showAllSources.value = false
    void loadSourcesAndCounts()
  }
)
</script>

<template>
  <section
    class="stat-cards"
    data-testid="concept-stat-cards"
  >
    <AtlasProgressLinear
      v-if="dataSources.loading.sources || isLoadingCounts"
      data-testid="concept-stat-cards-loading"
      indeterminate
      color="primary"
    />

    <AtlasAlert
      v-if="dataSources.error.sources"
      data-testid="concept-stat-cards-source-error"
      severity="warning"
    >
      {{ t('components.conceptDetail.sourcesLoadFailed').value }}
      <AtlasButton
        variant="link"
        size="sm"
        @click="loadSourcesAndCounts"
      >
        {{ t('common.retry').value }}
      </AtlasButton>
    </AtlasAlert>

    <AtlasAlert
      v-else-if="dataSources.sourcesLoaded && eligibleSources.length === 0"
      data-testid="concept-stat-cards-empty"
      severity="info"
    >
      {{ t('components.conceptDetail.noResultsSources').value }}
    </AtlasAlert>

    <template v-else-if="dataSources.sourcesLoaded">
      <div class="stat-controls">
        <AtlasSelect
          :model-value="chosenKeys"
          :items="sourceItems"
          :label="tv('components.conceptDetail.countSourcesLabel')"
          variant="outlined"
          multiple
          chips
          closable-chips
          hide-details
          class="stat-source-select"
          data-testid="concept-stat-cards-source-select"
          @update:model-value="onSelectionChange"
        />
        <AtlasButton
          v-if="canShowAllSources"
          variant="secondary"
          size="sm"
          data-testid="concept-stat-cards-show-all"
          @click="onShowAllSources"
        >
          {{ t('components.conceptDetail.loadAllSources').value }}
        </AtlasButton>
      </div>

      <div class="stat-grid">
        <AtlasCard
          v-for="source in visibleSources"
          :key="source.sourceKey"
          :data-testid="`stat-card-${source.sourceKey}`"
          padding="md"
          class="stat-card"
        >
          <div class="stat-source">
            {{ source.sourceName }}
          </div>
          <div class="stat-big">
            {{ formatCount(countsBySource.get(source.sourceKey)?.recordCount) }}
          </div>
          <div class="stat-sub">
            {{ statSummary(countsBySource.get(source.sourceKey)) }}
          </div>
        </AtlasCard>
      </div>

      <AtlasButton
        v-if="hasMoreSources"
        variant="secondary"
        size="sm"
        :aria-expanded="isExpanded"
        data-testid="concept-stat-cards-toggle"
        @click="isExpanded = !isExpanded"
      >
        {{ isExpanded
          ? t('components.conceptDetail.showFewerSources').value
          : t('components.conceptDetail.showAllSources', { count: displayedSources.length }).value }}
      </AtlasButton>
    </template>
  </section>
</template>

<style scoped>
.stat-cards {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.stat-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}
.stat-source-select {
  flex: 1 1 320px;
  max-width: 640px;
}
.stat-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
}
.stat-card { /* AtlasCard handles padding */ }
.stat-source {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: var(--atlas-color-on-surface-variant);
  margin-bottom: 6px;
}
.stat-big {
  font-size: 24px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
}
.stat-sub {
  font-size: 12px;
  color: var(--atlas-color-on-surface-variant);
  font-variant-numeric: tabular-nums;
  margin-top: 4px;
}
</style>
