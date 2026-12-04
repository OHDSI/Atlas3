<template>
  <AtlasCard
    padding="none"
    class="prevalence-table"
    :data-testid="`char-results-prevalence-${analysisId}`"
  >
    <div class="prevalence-table__header">
      <button
        class="prevalence-table__eyebrow-row prevalence-table__toggle"
        type="button"
        :aria-expanded="expanded"
        :aria-controls="`char-results-prevalence-content-${analysisId}`"
        :data-testid="`char-results-prevalence-toggle-${analysisId}`"
        @click="emit('update:expanded', !expanded)"
      >
        <AtlasIcon
          icon="mdi-chevron-down"
          size="18"
          class="prevalence-table__chevron"
          :class="{ 'prevalence-table__chevron--collapsed': !expanded }"
        />
        <span class="text-eyebrow">{{ analysisName }}</span>
        <span
          v-for="kind in timeSeriesKinds"
          :key="kind"
          class="prevalence-table__time-series"
          role="img"
          :aria-label="tv(TIME_SERIES[kind].labelKey)"
          :data-testid="`char-results-${kind}-available-${analysisId}`"
        >
          <AtlasIcon
            :icon="TIME_SERIES[kind].icon"
            size="16"
            aria-hidden="true"
          />
          <AtlasTooltip
            activator="parent"
            location="top"
            :text="tv(TIME_SERIES[kind].labelKey)"
          />
        </span>
        <span class="prevalence-table__accent-rule" />
      </button>
      <div
        v-if="expanded"
        class="prevalence-table__title-row"
      >
        <h3 class="prevalence-table__title">
          {{ tv('characterizations.results.table.prevalence') }}
          <span class="prevalence-table__count">({{ countLabel }})</span>
        </h3>
        <AtlasTextField
          v-model="filter"
          class="prevalence-table__filter"
          density="compact"
          variant="outlined"
          hide-details
          clearable
          prepend-inner-icon="mdi-magnify"
          :placeholder="tv('characterizations.results.table.filterPlaceholder')"
          :aria-label="tv('characterizations.results.table.filterPlaceholder')"
          :data-testid="`char-results-prevalence-filter-${analysisId}`"
        />
      </div>
    </div>

    <template v-if="expanded">
      <div
        :id="`char-results-prevalence-content-${analysisId}`"
      >
        <div
          v-for="table in tables"
          :key="table.key"
          class="prevalence-table__wrap"
          :style="table.minWidth ? { '--prevalence-table-min-width': `${table.minWidth}px` } : undefined"
          :data-testid="`char-results-prevalence-table-${analysisId}-${table.key}`"
        >
          <h4
            v-if="table.label"
            class="prevalence-table__partition-title"
          >
            {{ table.label }}
          </h4>
          <ResultsDataTable
            v-model:page="page"
            v-model:page-size="pageSize"
            v-model:sort-by="sortBy"
            :headers="table.headers"
            :items="tableRows"
            item-value="covariateId"
            class="prevalence-table__table"
          >
            <template #item.covariateName="{ item }">
              <span
                class="prevalence-table__covariate"
                :title="item.covariateName"
              >
                {{ item.covariateName }}
              </span>
            </template>
            <template #item.conceptId="{ item }">
              {{ item.conceptId || '—' }}
            </template>
            <template
              v-for="cell in table.cells"
              #[`item.${cell.key}`]="{ item }"
            >
              {{ cell.format(item) }}
            </template>
            <template #[`item.${stdDiffSortKey(table.partitionKey)}`]="{ item }">
              <span :data-testid="`char-results-stddiff-${item.covariateId}-${table.partitionKey}`">
                {{ formatStdDiff(item, table.partitionKey) }}
              </span>
            </template>
            <template #item.actions="{ item }">
              <AtlasIconButton
                icon="mdi-magnify"
                size="sm"
                variant="text"
                v-bind="{ ariaLabel: tv('columns.explore') }"
                class="prevalence-table__explore-button"
                :data-testid="`char-results-explore-${item.covariateId}`"
                @click="emit('explore', sourceRow(item))"
              />
            </template>
          </ResultsDataTable>
        </div>
      </div>
    </template>
  </AtlasCard>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { useI18n } from '@/composables/useI18n'
import { computeBinaryStdDiff, DEFAULT_STRATA_KEY, strataCount } from '@/utils/characterization-result-mapper'
import type { LinkedCohort, PrevalenceStat, StrataCounts } from '@/models/characterization.types'
import { AtlasCard, AtlasIcon, AtlasIconButton, AtlasTextField, AtlasTooltip } from '@/components/ui'
import { matchesTerms } from '@/utils/list-filters'
import { TIME_SERIES_ICONS } from '@/constants/characterization-time-series'
import ResultsDataTable, { type ResultsHeader, type ResultsSortItem } from './ResultsDataTable.vue'
import { compareNatural } from '@/utils/natural-sort'
import { cohortLayout, minTableWidth, showsCohortsAsColumns } from '@/utils/characterization-cohort-layout'

interface Props {
  analysisId: number
  analysisName: string
  rows: PrevalenceStat[]
  cohorts: LinkedCohort[]
  selectedCohortIds?: number[]
  /** Person count per cohort and subgroup, shown as "(N=…)" in the column headers. */
  strataCounts?: StrataCounts
  expanded?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  selectedCohortIds: () => [],
  strataCounts: () => ({}),
  expanded: true,
})
const emit = defineEmits<{
  (e: 'explore', row: PrevalenceStat): void
  (e: 'update:expanded', value: boolean): void
}>()
const { tv } = useI18n()

// Shared by every table in the card so their rows stay aligned.
const page = ref(1)
const pageSize = ref(15)
const sortBy = ref<ResultsSortItem[]>([])
// Shared by every table in the card, like the paging state.
const filter = ref('')
watch(filter, () => { page.value = 1 })

interface Partition { key: string; label: string }
interface Cell { key: string; format: (row: PrevalenceStat) => string }
interface RenderTable {
  key: string
  label?: string
  partitionKey: string
  headers: ResultsHeader[]
  cells: Cell[]
  minWidth?: number
}

const effectiveCohorts = computed(() => {
  if (!props.selectedCohortIds?.length) return props.cohorts
  return props.cohorts.filter(cohort => props.selectedCohortIds?.includes(cohort.id))
})

const layout = computed(() => cohortLayout(effectiveCohorts.value.length))
const comparisonMode = computed(() => layout.value === 'comparison')

function isOverall(key: string): boolean {
  return key === DEFAULT_STRATA_KEY || key === '0'
}

const partitions = computed<Partition[]>(() => {
  const names = new Map<string, string>()
  for (const row of props.rows) {
    for (const key of new Set([...Object.keys(row.count), ...Object.keys(row.pct)])) {
      names.set(key, isOverall(key)
        ? tv('components.characterizationTable1.overall')
        : (row.strataNames?.[key] ?? key))
    }
  }
  return Array.from(names, ([key, label]) => ({ key, label }))
    .sort((a, b) => Number(isOverall(b.key)) - Number(isOverall(a.key)))
})

/**
 * Count and Pct columns for one partition and cohort. The key is the path to
 * the value in the row (`count.<partition>.<cohort>`; strata ids are numeric),
 * so v-data-table sorts by it directly, in every table that shares `sortBy`.
 */
function metricCells(partitionKey: string, cohortId: number) {
  const metrics = [
    { field: 'count', title: tv('columns.count'), format: formatCount },
    { field: 'pct', title: tv('columns.pct'), format: formatPercent },
  ] as const
  return metrics.map(metric => ({
    key: `${metric.field}.${partitionKey}.${cohortId}`,
    title: metric.title,
    align: 'end',
    width: 112,
    headerProps: {
      class: 'prevalence-table__numeric prevalence-table__metric',
      'data-testid': `char-results-sort-${metric.field}-${props.analysisId}-${partitionKey}-${cohortId}`,
    },
    cellProps: { class: 'prevalence-table__metric' },
    format: (row: PrevalenceStat) => metric.format(value(row[metric.field], partitionKey, cohortId)),
  }))
}

const CONCEPT_WIDTH = 112
const ACTION_WIDTH = 44

function buildTable(key: string, label: string, partitionKey: string, groups: { title: string; cells: ReturnType<typeof metricCells> }[]): RenderTable {
  return {
    key,
    label,
    partitionKey,
    headers: [
      { key: 'covariateName', title: tv('columns.covariate'), sort: compareNatural },
      {
        key: 'conceptId',
        title: tv('columns.conceptId'),
        width: CONCEPT_WIDTH,
        headerProps: { class: 'prevalence-table__concept' },
        cellProps: { class: 'prevalence-table__concept' },
      },
      ...groups.map((group, index) => ({ key: `group-${index}`, title: group.title, align: 'center', children: group.cells })),
      ...(comparisonMode.value
        ? [{
            key: stdDiffSortKey(partitionKey),
            title: tv('characterizations.results.table.stdDiff'),
            width: 72,
            headerProps: {
              'data-testid': `char-results-sort-stddiff-${props.analysisId}-${partitionKey}`,
            },
          }]
        : []),
      {
        key: 'actions',
        title: '',
        sortable: false,
        width: ACTION_WIDTH,
        headerProps: { class: 'prevalence-table__action' },
        cellProps: { class: 'prevalence-table__action' },
      },
    ],
    cells: groups.flatMap(group => group.cells),
    ...(layout.value === 'columns'
      ? {
          minWidth: minTableWidth([
            CONCEPT_WIDTH,
            ACTION_WIDTH,
            ...groups.flatMap(group => group.cells.map(cell => cell.width)),
          ]),
        }
      : {}),
  }
}

const tables = computed<RenderTable[]>(() => {
  if (showsCohortsAsColumns(layout.value)) {
    return partitions.value.map(partition => buildTable(
      `comparison-${partition.key}`,
      partition.label,
      partition.key,
      effectiveCohorts.value.map(cohort => ({
        title: withN(cohort.name, cohort.id, partition.key),
        cells: metricCells(partition.key, cohort.id),
      }))
    ))
  }
  return effectiveCohorts.value.map(cohort => buildTable(
    `cohort-${cohort.id}`,
    cohort.name,
    DEFAULT_STRATA_KEY,
    partitions.value.map(partition => ({
      title: withN(partition.label, cohort.id, partition.key),
      cells: metricCells(partition.key, cohort.id),
    }))
  ))
})

function withN(label: string, cohortId: number, partitionKey: string): string {
  const n = strataCount(props.strataCounts, cohortId, partitionKey)
  return n === undefined
    ? label
    : tv('components.characterizationResults.columnWithN', { label, n: n.toLocaleString() })
}

function value(
  values: Record<string, Record<string, number>>,
  partitionKey: string,
  cohortId: number
): number | undefined {
  return values[partitionKey]?.[String(cohortId)]
}

function formatCount(value: number | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ? value.toLocaleString() : '—'
}

function formatPercent(value: number | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ? `${value.toFixed(2)}%` : '—'
}

function stdDiffValue(row: PrevalenceStat, partitionKey: string): number | undefined {
  const [first, second] = effectiveCohorts.value
  if (!first || !second) return undefined
  const diff = row.stdDiffByStrata?.[partitionKey]
    ?? (isOverall(partitionKey) ? row.stdDiff : undefined)
    ?? computeBinaryStdDiff(
      value(row.pct, partitionKey, first.id),
      value(row.pct, partitionKey, second.id)
    )
  return typeof diff === 'number' && Number.isFinite(diff) ? diff : undefined
}

function formatStdDiff(row: PrevalenceStat, partitionKey: string): string {
  return stdDiffValue(row, partitionKey)?.toFixed(4) ?? '—'
}

/**
 * Std Diff sorts by magnitude, so large imbalances group together whichever
 * cohort they favour. The magnitude for every partition is stored on the row
 * (like Count/Pct) so each partition's table can sort by any partition's key
 * and the tables sharing `sortBy` stay row-aligned.
 */
type PrevalenceTableRow = PrevalenceStat & { stdDiffMagnitude?: Record<string, number | undefined> }

function stdDiffSortKey(partitionKey: string): string {
  return `stdDiffMagnitude.${partitionKey}`
}

const filteredRows = computed(() => {
  if (!filter.value?.trim()) return props.rows
  return props.rows.filter(row =>
    matchesTerms([row.covariateName], filter.value, { identifiers: [row.conceptId] })
  )
})

const countLabel = computed(() =>
  filteredRows.value.length === props.rows.length
    ? String(props.rows.length)
    : `${filteredRows.value.length} / ${props.rows.length}`
)

const tableRows = computed<PrevalenceTableRow[]>(() => {
  if (!comparisonMode.value) return filteredRows.value
  return filteredRows.value.map(row => ({
    ...row,
    stdDiffMagnitude: Object.fromEntries(partitions.value.map(partition => {
      const diff = stdDiffValue(row, partition.key)
      return [partition.key, diff === undefined ? undefined : Math.abs(diff)]
    })),
  }))
})

const sourceRows = computed(() => new Map(props.rows.map(row => [row.covariateId, row])))

function sourceRow(row: PrevalenceTableRow): PrevalenceStat {
  return sourceRows.value.get(row.covariateId) ?? row
}

type TimeSeriesKind = 'annual' | 'temporal'

const TIME_SERIES = {
  annual: { icon: TIME_SERIES_ICONS.annual, labelKey: 'components.characterizationResults.annualAvailable' },
  temporal: { icon: TIME_SERIES_ICONS.temporal, labelKey: 'components.characterizationResults.temporalAvailable' },
} as const satisfies Record<TimeSeriesKind, { icon: string; labelKey: string }>

// Annual / temporal output is enabled per analysis, so it is flagged once on
// the analysis heading rather than on every covariate row.
const timeSeriesKinds = computed<TimeSeriesKind[]>(() => {
  let annual = false
  let temporal = false
  for (const row of props.rows) {
    for (const cohort of effectiveCohorts.value) {
      const data = row.temporalByCohort?.[String(cohort.id)]
      if (data?.temporalAnnual.length) annual = true
      if (data?.temporal.length) temporal = true
    }
    if (annual && temporal) break
  }
  return [...(annual ? ['annual' as const] : []), ...(temporal ? ['temporal' as const] : [])]
})
</script>

<style scoped>
.prevalence-table { margin-bottom: 16px; }
.prevalence-table__header { padding: 20px 20px 12px; }
.prevalence-table__eyebrow-row { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; }
.prevalence-table__toggle { background: transparent; border: 0; cursor: pointer; padding: 0; }
.prevalence-table__toggle:focus-visible { outline: 2px solid rgb(var(--v-theme-primary)); outline-offset: 2px; }
.prevalence-table__chevron { color: rgba(var(--v-theme-on-surface), 0.62); transition: transform 0.15s ease; }
.prevalence-table__chevron--collapsed { transform: rotate(-90deg); }
.prevalence-table__accent-rule { width: 28px; height: 2px; background-color: rgb(var(--v-theme-orange)); }
.prevalence-table__title-row { align-items: center; display: flex; gap: 16px; justify-content: space-between; }
.prevalence-table__filter { flex: 0 1 320px; }
.prevalence-table__title { display: flex; align-items: baseline; gap: 8px; font-size: 18px; font-weight: 500; margin: 0; color: rgb(var(--v-theme-primary)); }
.prevalence-table__count { font-size: 0.85rem; color: rgba(var(--v-theme-on-surface), 0.6); font-weight: 400; }
.prevalence-table__wrap { overflow-x: auto; padding: 0 20px 20px; }
.prevalence-table__partition-title { font-size: 13px; margin: 0 0 8px; }
.prevalence-table__table :deep(table) { table-layout: fixed; width: 100%; min-width: var(--prevalence-table-min-width, 0); }
.prevalence-table__table :deep(.prevalence-table__action) { padding-left: 0 !important; padding-right: 0 !important; text-align: center !important; }
.prevalence-table :deep(.prevalence-table__explore-button) { height: 24px; min-width: 24px; padding: 0; width: 24px; }
.prevalence-table :deep(.prevalence-table__explore-button .v-icon) { font-size: 16px; }
.prevalence-table__covariate { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.prevalence-table__time-series { color: rgb(var(--v-theme-primary)); display: inline-flex; }
</style>
