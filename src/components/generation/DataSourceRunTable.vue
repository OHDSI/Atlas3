<template>
  <div class="dsrt">
    <div class="dsrt-toolbar">
      <AtlasTextField
        :model-value="sourceFilter"
        class="dsrt-filter"
        :placeholder="t('datatable.language.searchPlaceholder').value"
        prepend-icon="mdi-magnify"
        clearable
        variant="outlined"
        hide-details
        :aria-label="t('datatable.language.search').value"
        data-testid="ds-run-table-filter"
        @update:model-value="onSourceFilterInput"
      />
      <AtlasTooltip
        location="top"
        :disabled="!bulkDisabledReason"
      >
        <template #activator="{ props: tipProps }">
          <span
            v-bind="tipProps"
            class="dsrt-bulk"
          >
            <AtlasButton
              size="sm"
              :disabled="selectedRunnableKeys.length === 0"
              data-testid="ds-run-table-run-selected"
              @click="onRunSelected"
            >
              {{ t('components.analysisExecution.buttons.generateSelected', { count: selectedRunnableKeys.length }).value }}
            </AtlasButton>
            <AtlasButton
              size="sm"
              variant="secondary"
              :disabled="rerunnableKeys.length === 0"
              data-testid="ds-run-table-rerun-all"
              @click="onRerunAll"
            >
              {{ t('components.analysisExecution.buttons.rerunAll', { count: rerunnableKeys.length }).value }}
            </AtlasButton>
          </span>
        </template>
        <span>{{ bulkDisabledReason }}</span>
      </AtlasTooltip>
    </div>
    <AtlasDataTable
      :headers="headers"
      :items="filteredRows"
      :loading="loading"
      :hide-default-footer="true"
      :items-per-page="-1"
      :no-data-text="noSourcesText ?? defaultNoSourcesText"
      data-testid="ds-run-table"
    >
      <template #[`header.select`]>
        <AtlasCheckbox
          :model-value="allFilteredSelected"
          :indeterminate="someFilteredSelected && !allFilteredSelected"
          :disabled="selectableFilteredKeys.length === 0"
          :aria-label="t('components.analysisExecution.selectAllSources').value"
          hide-details
          data-testid="ds-run-table-select-all"
          @update:model-value="onToggleSelectAll"
        />
      </template>

      <template #[`item.select`]="{ item }">
        <AtlasCheckbox
          :model-value="selectedKeys.has((item as Row).sourceKey)"
          :disabled="!isRunnable(item as Row)"
          :aria-label="t('components.analysisExecution.selectSource', { name: (item as Row).sourceName }).value"
          hide-details
          :data-testid="`ds-run-table-select-${(item as Row).sourceKey}`"
          @update:model-value="(value: boolean) => onToggleRow((item as Row).sourceKey, value)"
        />
      </template>

      <template #[`item.source`]="{ item }">
        <div class="dsrt-source">
          <div class="dsrt-source__name">
            {{ (item as Row).sourceName }}
          </div>
          <div
            v-if="(item as Row).showKey"
            class="dsrt-source__key"
          >
            {{ (item as Row).sourceKey }}
          </div>
        </div>
      </template>

      <template #[`item.status`]="{ item }">
        <div class="dsrt-status">
          <AtlasProgressCircular
            v-if="(item as Row).statusKind === 'running'"
            indeterminate
            size="16"
            width="2"
            color="warning"
          />
          <AtlasChip
            v-if="(item as Row).statusKind !== 'none'"
            :tone="(item as Row).statusTone"
            size="sm"
          >
            {{ (item as Row).statusLabel }}
          </AtlasChip>
          <span
            v-else
            class="dsrt-muted"
          >{{ noRunText }}</span>
        </div>
      </template>

      <template #[`item.patients`]="{ item }">
        <span :class="(item as Row).personCount === undefined ? 'dsrt-muted' : 'dsrt-pcount'">
          {{ (item as Row).personCount !== undefined ? (item as Row).personCount!.toLocaleString() : em }}
        </span>
      </template>

      <template #[`item.records`]="{ item }">
        <span :class="(item as Row).recordCount === undefined ? 'dsrt-muted' : 'dsrt-pcount'">
          {{ (item as Row).recordCount !== undefined ? (item as Row).recordCount!.toLocaleString() : em }}
        </span>
      </template>

      <template #[`item.lastRun`]="{ item }">
        <span :class="(item as Row).lastRun ? '' : 'dsrt-muted'">
          {{ (item as Row).lastRun || em }}
        </span>
      </template>

      <template #[`item.duration`]="{ item }">
        <span :class="(item as Row).duration ? '' : 'dsrt-muted'">
          {{ (item as Row).duration || em }}
        </span>
      </template>

      <template #[`item.actions`]="{ item }">
        <div class="dsrt-actions-cell">
          <DataSourceRunRow
            :source-id="(item as Row).sourceId"
            :source-key="(item as Row).sourceKey"
            :latest-status="(item as Row).latestStatus"
            :latest-execution-id="(item as Row).latestExecutionId"
            :selected-execution-id="selectedExecutionId"
            :history-count="(item as Row).count"
            :run-disabled="runDisabled"
            :run-disabled-reason="runDisabledReason"
            :hide-cancel="hideCancel"
            :hide-history-button="hideHistoryButton"
            :hide-latest-result-button="hideLatestResultButton"
            @run="$emit('run', (item as Row).sourceKey)"
            @cancel="$emit('cancel', (item as Row).sourceKey)"
            @select-result="$emit('select-result', (item as Row).latestExecutionId)"
            @show-history="$emit('show-history', (item as Row).sourceKey)"
          />
          <AtlasButton
            v-for="action in extraActions"
            :key="action.key"
            size="sm"
            variant="secondary"
            :icon="action.icon"
            :disabled="action.disabledWhen ? action.disabledWhen(item as Row) : false"
            :data-testid="`row-extra-${action.key}-${(item as Row).sourceKey}`"
            @click="onExtraClick(action.key, (item as Row).sourceKey)"
          >
            {{ action.label }}
          </AtlasButton>
        </div>
      </template>
    </AtlasDataTable>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  AtlasButton,
  AtlasCheckbox,
  AtlasDataTable,
  AtlasChip,
  AtlasProgressCircular,
  AtlasTextField,
  AtlasTooltip,
} from '@/components/ui'
import type { AtlasChipTone } from '@/components/ui'
import DataSourceRunRow from './DataSourceRunRow.vue'
import { useSourceAccessFor } from '@/composables/useEntityAccess'
import { useI18n } from '@/composables/useI18n'
import type { GenerationStatus } from '@/models/characterization.types'

export interface RunTableSource {
  sourceId: number
  sourceKey: string
  sourceName: string
}

export interface RunTableExecution {
  id: number | string
  sourceKey: string
  status: GenerationStatus
  startTime?: number
  endTime?: number
  duration?: number
  personCount?: number
  recordCount?: number
}

export interface ExtraAction {
  key: string
  label: string
  icon?: string
  disabledWhen?: (row: Row) => boolean
}

interface Props {
  sources: RunTableSource[]
  executions: RunTableExecution[]
  loading?: boolean
  runDisabled?: boolean
  runDisabledReason?: string
  noSourcesText?: string
  showPatientCount?: boolean
  showRecordCount?: boolean
  extraActions?: ExtraAction[]
  hideCancel?: boolean
  hideHistoryButton?: boolean
  hideLatestResultButton?: boolean
  selectedExecutionId?: number | string | null
  // Declared as a prop so the table can tell whether the parent listens: with a
  // `@run-many` listener a bulk action is handed over as one list, without one
  // it falls back to one `run` per source.
  onRunMany?: (sourceKeys: string[]) => void
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
  runDisabled: false,
  runDisabledReason: '',
  noSourcesText: undefined,
  showPatientCount: false,
  showRecordCount: false,
  extraActions: () => [],
  hideCancel: false,
  hideHistoryButton: false,
  hideLatestResultButton: false,
  selectedExecutionId: null,
  onRunMany: undefined,
})

const emit = defineEmits<{
  run: [sourceKey: string]
  cancel: [sourceKey: string]
  'select-result': [executionId: number | string | undefined]
  'show-history': [sourceKey: string]
  'extra-action': [actionKey: string, sourceKey: string]
}>()

function onExtraClick(actionKey: string, sourceKey: string) {
  emit('extra-action', actionKey, sourceKey)
}

const { t, tv } = useI18n()
const em = '—'
const sourceFilter = ref('')

function onSourceFilterInput(value: string | number | null) {
  sourceFilter.value = value == null ? '' : String(value)
}

interface TableHeader {
  key: string
  title?: string
  sortable?: boolean
  align?: 'start' | 'center' | 'end'
  width?: number | string
  [k: string]: unknown
}

const headers = computed<TableHeader[]>(() => {
  const h: TableHeader[] = [
    { key: 'select', title: '', sortable: false, width: 48 },
    { key: 'source', title: t('columns.sourceName').value, sortable: false },
    { key: 'status', title: t('columns.status').value, sortable: false },
  ]
  if (props.showRecordCount) {
    h.push({ key: 'records', title: t('columns.records').value, sortable: false, align: 'end' })
  }
  if (props.showPatientCount) {
    h.push({ key: 'patients', title: t('columns.patients').value, sortable: false, align: 'end' })
  }
  h.push(
    { key: 'lastRun', title: t('columns.lastRun').value, sortable: false },
    { key: 'duration', title: t('columns.duration').value, sortable: false },
    { key: 'actions', title: '', sortable: false, align: 'end', width: 280 }
  )
  return h
})

const noRunText = computed(() => t('components.analysisExecution.notRun').value)
const defaultNoSourcesText = tv('components.analysisExecution.noSources')

type StatusKind = 'none' | 'success' | 'error' | 'warning' | 'running'

const STATUS_TONE: Record<GenerationStatus, AtlasChipTone> = {
  COMPLETED: 'success',
  FAILED: 'danger',
  CANCELED: 'danger',
  STOPPING: 'warning',
  PENDING: 'warning',
  STARTING: 'warning',
  STARTED: 'warning',
  RUNNING: 'warning',
}

const STATUS_KIND: Record<GenerationStatus, StatusKind> = {
  COMPLETED: 'success',
  FAILED: 'error',
  CANCELED: 'error',
  STOPPING: 'warning',
  PENDING: 'running',
  STARTING: 'running',
  STARTED: 'running',
  RUNNING: 'running',
}

function formatDateTime(ms: number | undefined): string {
  if (!ms) return ''
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(ms))
  } catch {
    return ''
  }
}

function formatDuration(ms: number | undefined): string {
  if (!ms || ms <= 0) return ''
  if (ms < 1000) return '<1s'
  const totalSec = Math.floor(ms / 1000)
  const m = Math.floor(totalSec / 60)
  const s = totalSec % 60
  if (m === 0) return `${s}s`
  return `${m}m ${s}s`
}

function effectiveDuration(e: RunTableExecution): number | undefined {
  if (typeof e.duration === 'number' && e.duration > 0) return e.duration
  if (typeof e.startTime === 'number' && typeof e.endTime === 'number') {
    return Math.max(0, e.endTime - e.startTime)
  }
  return undefined
}

interface Row {
  sourceId: number
  sourceKey: string
  sourceName: string
  showKey: boolean
  latestExecutionId?: number | string
  latestStatus?: GenerationStatus
  statusLabel: string
  statusTone: AtlasChipTone
  statusKind: StatusKind
  lastRun: string
  duration: string
  count: number
  personCount?: number
  recordCount?: number
}

function executionId(e: RunTableExecution): number {
  const id = typeof e.id === 'number' ? e.id : Number(e.id)
  return Number.isFinite(id) ? id : 0
}

/**
 * Newest run first. A run with no startTime has not started yet, so it is the
 * newest, not the oldest: falling back to 0 sorted a job that died before
 * recording a start time behind every older run, hiding the failure the user
 * needs to see. Ids are assigned in creation order and break the tie.
 */
function compareRecency(a: RunTableExecution, b: RunTableExecution): number {
  const aStarted = a.startTime !== undefined
  const bStarted = b.startTime !== undefined
  if (aStarted !== bStarted) return aStarted ? 1 : -1
  if (aStarted && bStarted && a.startTime !== b.startTime) {
    return b.startTime! - a.startTime!
  }
  return executionId(b) - executionId(a)
}

const latestBySource = computed(() => {
  const sorted = [...props.executions].sort(compareRecency)
  const map = new Map<string, RunTableExecution>()
  for (const e of sorted) {
    if (!map.has(e.sourceKey)) map.set(e.sourceKey, e)
  }
  return map
})

const countBySource = computed(() => {
  const map = new Map<string, number>()
  for (const e of props.executions) {
    map.set(e.sourceKey, (map.get(e.sourceKey) ?? 0) + 1)
  }
  return map
})

const rows = computed<Row[]>(() =>
  props.sources.map((s) => {
    const latest = latestBySource.value.get(s.sourceKey)
    const status = latest?.status
    const kind: StatusKind = status ? STATUS_KIND[status] : 'none'
    return {
      sourceId: s.sourceId,
      sourceKey: s.sourceKey,
      sourceName: s.sourceName || s.sourceKey,
      showKey: !!(s.sourceName && s.sourceName !== s.sourceKey),
      latestExecutionId: latest?.id,
      latestStatus: status,
      statusLabel: status ?? '',
      statusTone: status ? STATUS_TONE[status] : 'neutral',
      statusKind: kind,
      lastRun: formatDateTime(latest?.startTime),
      duration: latest ? formatDuration(effectiveDuration(latest)) : '',
      count: countBySource.value.get(s.sourceKey) ?? 0,
      personCount: latest?.personCount,
      recordCount: latest?.recordCount,
    }
  })
)

const filteredRows = computed(() => {
  const filter = sourceFilter.value.trim().toLocaleLowerCase()
  if (!filter) return rows.value
  return rows.value.filter(row =>
    row.sourceName.toLocaleLowerCase().includes(filter)
    || row.sourceKey.toLocaleLowerCase().includes(filter)
  )
})

const { canWrite } = useSourceAccessFor()

function isRunnable(row: Row): boolean {
  if (props.runDisabled) return false
  if (row.statusKind === 'running' || row.latestStatus === 'STOPPING') return false
  return canWrite(row.sourceId)
}

const selectedKeys = ref<Set<string>>(new Set())

const runnableKeys = computed(() => rows.value.filter(isRunnable).map(row => row.sourceKey))
const selectedRunnableKeys = computed(() =>
  runnableKeys.value.filter(key => selectedKeys.value.has(key))
)
const rerunnableKeys = computed(() =>
  rows.value.filter(row => row.count > 0 && isRunnable(row)).map(row => row.sourceKey)
)
const selectableFilteredKeys = computed(() =>
  filteredRows.value.filter(isRunnable).map(row => row.sourceKey)
)
const someFilteredSelected = computed(() =>
  selectableFilteredKeys.value.some(key => selectedKeys.value.has(key))
)
const allFilteredSelected = computed(() =>
  selectableFilteredKeys.value.length > 0
  && selectableFilteredKeys.value.every(key => selectedKeys.value.has(key))
)
const bulkDisabledReason = computed(() => (props.runDisabled ? props.runDisabledReason : ''))

watch(runnableKeys, keys => {
  const runnable = new Set(keys)
  const kept = [...selectedKeys.value].filter(key => runnable.has(key))
  if (kept.length !== selectedKeys.value.size) selectedKeys.value = new Set(kept)
})

function onToggleRow(sourceKey: string, value: boolean) {
  const next = new Set(selectedKeys.value)
  if (value) next.add(sourceKey)
  else next.delete(sourceKey)
  selectedKeys.value = next
}

function onToggleSelectAll() {
  const next = new Set(selectedKeys.value)
  const select = !allFilteredSelected.value
  for (const key of selectableFilteredKeys.value) {
    if (select) next.add(key)
    else next.delete(key)
  }
  selectedKeys.value = next
}

function startRuns(sourceKeys: string[]) {
  if (sourceKeys.length === 0) return
  const started = new Set(sourceKeys)
  selectedKeys.value = new Set([...selectedKeys.value].filter(key => !started.has(key)))
  if (props.onRunMany) {
    props.onRunMany(sourceKeys)
    return
  }
  for (const key of sourceKeys) emit('run', key)
}

function onRunSelected() {
  startRuns(selectedRunnableKeys.value)
}

function onRerunAll() {
  startRuns(rerunnableKeys.value)
}
</script>

<style scoped>
.dsrt-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 12px;
}
.dsrt-filter {
  flex: 1 1 240px;
  max-width: 360px;
}
.dsrt-bulk {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.dsrt-source__name {
  font-size: 13px;
  font-weight: 500;
  color: rgb(var(--v-theme-primary));
}
.dsrt-source__key {
  font-size: 11px;
  color: rgba(var(--v-theme-on-surface), 0.62);
}
.dsrt-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.dsrt-muted {
  color: rgba(var(--v-theme-on-surface), 0.5);
}
.dsrt-actions-cell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  justify-content: flex-end;
  width: 100%;
  flex-wrap: nowrap;
}
.dsrt-pcount {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  color: rgb(var(--v-theme-primary));
}
</style>
