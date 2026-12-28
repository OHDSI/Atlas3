<template>
  <div
    class="workbench"
    :class="{ 'workbench--rail-collapsed': !railOpen }"
  >
    <aside
      v-show="railOpen"
      :id="railId"
      class="workbench__design"
      data-testid="workbench-design-rail"
    >
      <PathwayDesignForm />
    </aside>

    <div
      class="workbench__canvas"
      data-testid="workbench-canvas"
    >
      <div class="workbench__canvas-controls">
        <button
          type="button"
          class="rail-toggle"
          :aria-expanded="railOpen"
          :aria-controls="railId"
          :title="
            railOpen
              ? t('components.workbench.hideDesignPanel').value
              : t('components.workbench.showDesignPanel').value
          "
          @click="railOpen = !railOpen"
        >
          <span aria-hidden="true">{{ railOpen ? '◂' : '▸' }}</span>
          {{
            railOpen
              ? t('components.workbench.hideAnalysisDesign').value
              : t('components.workbench.showAnalysisDesign').value
          }}
        </button>
        <AtlasTooltip
          v-if="validationErrors.length"
          :text="t('components.incidenceRate.viewValidationMessages').value"
          location="bottom"
        >
          <template #activator="{ props: tooltipProps }">
            <AtlasIconButton
              v-bind="{ ...tooltipProps, ariaLabel: t('components.incidenceRate.viewValidationMessages').value }"
              icon="mdi-alert"
              variant="text"
              size="sm"
              tone="danger"
              class="workbench__validation-toggle"
              data-testid="pathway-validation-messages-toggle"
              @click="showValidationDialog = true"
            />
          </template>
        </AtlasTooltip>
      </div>
      <AtlasCollapsibleSection
        v-if="pathwayId"
        :title="t('cohortDefinitions.generation.section.title').value"
        :default-expanded="true"
      >
        <template #controls>
          <AtlasSwitch
            v-model="onlyGenerated"
            :label="t('cohortDefinitions.generation.section.onlyGenerated').value"
          />
        </template>
        <DataSourceRunTable
          :sources="visibleRunTableSources"
          :executions="runTableExecutions"
          :selected-execution-id="selectedExecutionId ?? null"
          :loading="executionsLoading"
          :run-disabled="!canGenerate"
          :run-disabled-reason="runDisabledReason"
          @run="onRun"
          @run-many="onRunMany"
          @cancel="onCancel"
          @select-result="onHistorySelect"
          @show-history="onShowHistory"
        />
      </AtlasCollapsibleSection>

      <PathwayCanvasToolbar
        :mode="mode"
        :active-run="activeRunSummary"
        :coverage="coverageProps"
        @update:mode="v => (mode = v)"
      />

      <div
        v-if="!pathwayId"
        class="workbench__canvas-empty"
        data-testid="canvas-empty"
      >
        <div class="workbench__canvas-empty-icon" />
        <h3>
          {{ t('pathway.workbench.emptyChartTitle').value }}
        </h3>
        <p>
          {{
            t('pathway.workbench.emptyChartHint').value
          }}
        </p>
      </div>

      <div
        v-else-if="!selectedExecutionId"
        class="workbench__canvas-empty"
        data-testid="canvas-no-run"
      >
        <div class="workbench__canvas-empty-icon" />
        <h3>{{ t('pathway.workbench.noRunYetTitle').value }}</h3>
        <p>
          {{
            t('pathway.workbench.noRunYetHint').value
          }}
        </p>
      </div>

      <div
        v-else
        class="workbench__results"
      >
        <template v-if="design && results">
          <template v-if="mode === 'visual'">
            <PathwayCohortResults
              v-for="row in resultRows"
              :key="row.targetCohortId"
              :design="design"
              :results="results"
              :target-cohort-id="row.targetCohortId"
              :group="row.group"
              :cohort-name="row.cohortName"
              :colors="colors"
            />
          </template>
          <PathwayTableView
            v-else
            :design="design"
            :results="results"
          />
        </template>
      </div>
    </div>
    <PreviousRunsDialog
      v-model="historyOpen"
      :source-name="historySourceName"
      :source-key="historySourceKey"
      :executions="runTableExecutions"
      :selected-id="selectedExecutionId ?? null"
      @select="onHistorySelect"
    />
    <AtlasDialog
      v-if="validationErrors.length"
      v-model="showValidationDialog"
      :eyebrow="t('components.incidenceRate.analysisDesign').value"
      :title="t('components.incidenceRate.validationMessages').value"
      :close-label="t('common.close').value"
      max-width="560"
    >
      <ul class="workbench__validation-list">
        <li
          v-for="validationError in validationErrors"
          :key="`${validationError.field}-${validationError.message}`"
          :class="`workbench__validation-message--${validationError.severity}`"
        >
          <AtlasIcon>{{ validationError.severity === 'error' ? 'mdi-alert-circle' : 'mdi-alert' }}</AtlasIcon>
          <span>{{ validationError.message }}</span>
        </li>
      </ul>
      <template #actions>
        <AtlasButton
          variant="secondary"
          @click="showValidationDialog = false"
        >
          {{ t('common.close') }}
        </AtlasButton>
      </template>
    </AtlasDialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, useId, watch, onMounted, onBeforeUnmount } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from '@/composables/useI18n'
import { AtlasButton, AtlasDialog, AtlasIcon, AtlasIconButton, AtlasTooltip } from '@/components/ui'
import AtlasCollapsibleSection from '@/components/ui/AtlasCollapsibleSection.vue'
import AtlasSwitch from '@/components/ui/AtlasSwitch.vue'
import { usePathwayResults } from '@/composables/usePathwayResults'
import { usePathwayGeneration } from '@/composables/usePathwayGeneration'
import { usePathwayStore } from '@/stores/pathway'
import { useDataSourcesStore } from '@/stores/datasources'
import { generatePathway, listPathwayExecutions } from '@/services/pathway.service'
import { logger } from '@/utils/logger'
import { filterGeneratedSources } from '@/utils/generation-source-filter'
import PathwayDesignForm from './PathwayDesignForm.vue'
import PathwayCohortResults from './results/PathwayCohortResults.vue'
import PathwayTableView from './results/PathwayTableView.vue'
import PathwayCanvasToolbar from './PathwayCanvasToolbar.vue'
import DataSourceRunTable from '@/components/generation/DataSourceRunTable.vue'
import PreviousRunsDialog from '@/components/generation/PreviousRunsDialog.vue'
import type {
  RunTableSource,
  RunTableExecution,
} from '@/components/generation/DataSourceRunTable.vue'
import type { PathwayExecution } from '@/models/pathway.types'
import {
  buildColorMap,
  buildCohortResultRows,
  buildCoverageProps,
  buildRunTableExecutions,
  resolveActiveRunSummary,
  resolveHistorySourceName,
} from './pathway-workbench-state'
import {
  cancelPathwayGeneration,
  maybeFetchPathwaySources,
  refreshPathwayExecutions,
  runPathwayGeneration,
  runPathwayGenerations,
} from './pathway-workbench-actions'

const props = defineProps<{
  pathwayId: number | null
  selectedExecutionId?: number | null
}>()

const emit = defineEmits<{
  'execution:select': [id: number]
}>()

const { t, tv } = useI18n()
const { design, results, load } = usePathwayResults()
const pathwayStore = usePathwayStore()
const dsStore = useDataSourcesStore()
const { canGenerate, validationErrors } = storeToRefs(pathwayStore)
const showValidationDialog = ref(false)

type Generation = ReturnType<typeof usePathwayGeneration>
const generation = shallowRef<Generation | null>(null)

watch(
  () => props.pathwayId,
  id => {
    generation.value?.stopPolling()
    generation.value = id ? usePathwayGeneration(id) : null
  },
  { immediate: true }
)

const railOpen = ref(props.pathwayId === null)
const railId = useId()
const mode = ref<'visual' | 'tabular'>('visual')
const onlyGenerated = ref(false)
const executions = ref<PathwayExecution[]>([])
const executionsLoading = ref(false)
const historyOpen = ref(false)
const historySourceKey = ref('')

const runDisabledReason = tv('pathway.workbench.runDisabledReason')

const resultRows = computed(() => buildCohortResultRows(design.value, results.value))

const colorMap = computed(() => buildColorMap({
  results: results.value,
  design: design.value,
}))
const colors = (key: string): string => colorMap.value.get(key) ?? '#ccc'

const activeRunSummary = computed(() => resolveActiveRunSummary(props.selectedExecutionId, executions.value))

const coverageProps = computed(() => buildCoverageProps(results.value?.pathwayGroups[0] ?? null))

const runTableSources = computed<RunTableSource[]>(() =>
  dsStore.generationSources.map(s => ({ sourceId: s.sourceId, sourceKey: s.sourceKey, sourceName: s.sourceName }))
)

const runTableExecutions = computed<RunTableExecution[]>(() => buildRunTableExecutions({
  executions: executions.value,
  liveExecution: generation.value?.execution.value ?? null,
}))
const visibleRunTableSources = computed(() =>
  onlyGenerated.value
    ? filterGeneratedSources(runTableSources.value, runTableExecutions.value)
    : runTableSources.value
)

const historySourceName = computed(() => resolveHistorySourceName({
  sourceKey: historySourceKey.value,
  sources: dsStore.sources,
}))

async function refreshExecutions(followNewest = false) {
  await refreshPathwayExecutions({
    pathwayId: props.pathwayId,
    selectedExecutionId: props.selectedExecutionId,
    listExecutions: listPathwayExecutions,
    onExecutions: value => { executions.value = value },
    onLoading: value => { executionsLoading.value = value },
    onSelectExecution: id => emit('execution:select', id),
    logError: (message, error) => logger.error('PathwayWorkbench', message, error),
    followNewest,
  })
}

async function onRun(sourceKey: string) {
  await runPathwayGeneration({
    generation: generation.value,
    sourceKey,
    refreshExecutions,
    logError: (message, error) => logger.error('PathwayWorkbench', message, error),
  })
}

async function onCancel(sourceKey: string) {
  await cancelPathwayGeneration({
    generation: generation.value,
    sourceKey,
    refreshExecutions,
    logError: (message, error) => logger.error('PathwayWorkbench', message, error),
  })
}

function onShowHistory(sourceKey: string) {
  historySourceKey.value = sourceKey
  historyOpen.value = true
}

function onHistorySelect(id: number | string | undefined) {
  if (id == null) return
  const numericId = typeof id === 'number' ? id : Number(id)
  if (Number.isFinite(numericId)) emit('execution:select', numericId)
  historyOpen.value = false
}

watch(
  () => props.selectedExecutionId,
  id => {
    if (Number.isFinite(id) && id && id > 0) load(id)
  },
  { immediate: true }
)

watch(() => props.pathwayId, () => refreshExecutions(), { immediate: true })

watch(
  () => generation.value?.polling.value,
  (now, prev) => {
    if (prev && !now) refreshExecutions(true)
  }
)

const LIST_POLL_MS = 2000
const LIST_POLL_MAX = 150
const TERMINAL_STATUSES = ['COMPLETED', 'FAILED', 'CANCELED']
let listPollTimer: ReturnType<typeof setInterval> | null = null

function stopListPolling() {
  if (listPollTimer) {
    clearInterval(listPollTimer)
    listPollTimer = null
  }
}

function pollExecutionsUntil(isSettled: () => boolean) {
  stopListPolling()
  let ticks = 0
  listPollTimer = setInterval(async () => {
    ticks += 1
    await refreshExecutions()
    const settled = isSettled()
    if (settled || ticks >= LIST_POLL_MAX) stopListPolling()
    if (settled) await refreshExecutions(true)
  }, LIST_POLL_MS)
}

// The generation composable follows a single execution, so a batch started
// through it would leave every run but the last without live status. Start the
// batch directly and poll the execution list until all of it has finished.
async function onRunMany(sourceKeys: string[]) {
  await runPathwayGenerations({
    pathwayId: props.pathwayId,
    sourceKeys,
    start: generatePathway,
    refreshExecutions,
    logError: (message, error) => logger.error('PathwayWorkbench', message, error),
  })
  pollExecutionsUntil(() =>
    executions.value.every(execution => TERMINAL_STATUSES.includes(execution.status))
  )
}

// A run started by the agent doesn't go through this component's generation
// composable, so nothing was polling it: the page showed "No runs yet" until a
// manual reload, making a perfectly good run look like it never happened. Poll
// here until the newest execution reaches a terminal state.
watch(
  () => pathwayStore.agentGenerationSignal,
  () => {
    void refreshExecutions()
    pollExecutionsUntil(() => {
      const latest = executions.value?.[0]
      return !!latest && TERMINAL_STATUSES.includes(latest.status)
    })
  }
)

onBeforeUnmount(stopListPolling)

onMounted(async () => {
  await maybeFetchPathwaySources({
    sourceCount: dsStore.sources.length,
    isLoading: dsStore.isLoading,
    fetchDataSources: () => dsStore.fetchDataSources(),
  })
})

onBeforeUnmount(() => {
  generation.value?.stopPolling()
})
</script>

<style scoped>
.workbench {
  display: grid;
  grid-template-columns: 50% minmax(0, 1fr);
  background: rgb(var(--v-theme-surface));
  border: 1px solid rgba(var(--v-theme-on-surface), 0.08);
  border-radius: 12px;
  overflow: hidden;
  min-height: 540px;
}

.workbench__design {
  padding: 14px;
  overflow-y: auto;
}
.workbench__design {
  border-right: 1px solid rgba(var(--v-theme-on-surface), 0.08);
}
.workbench__canvas {
  padding: 18px;
  background: rgba(var(--v-theme-on-surface), 0.02);
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 540px;
  position: relative;
}
.workbench__canvas-empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  background: rgb(var(--v-theme-surface));
  border: 1px dashed rgba(var(--v-theme-on-surface), 0.16);
  border-radius: 8px;
  padding: 32px;
  color: rgba(var(--v-theme-on-surface), 0.62);
  gap: 8px;
}
.workbench__canvas-empty h3 {
  margin: 0;
  color: rgb(var(--v-theme-on-surface));
  font-weight: 500;
  font-size: 16px;
}
.workbench__canvas-empty p {
  margin: 0 0 8px;
  max-width: 360px;
  font-size: 13px;
}
.workbench__canvas-empty-icon {
  font-size: 42px;
  opacity: 0.7;
  line-height: 1;
}

.workbench__results {
  flex: 1;
  min-width: 0;
}

.workbench--rail-collapsed {
  grid-template-columns: minmax(0, 1fr);
}
.rail-toggle {
  background: rgb(var(--v-theme-primary));
  border: none;
  border-radius: 6px;
  padding: 6px 14px;
  font-size: 12px;
  font-weight: 600;
  color: var(--atlas-color-on-primary);
  cursor: pointer;
}
.rail-toggle:hover {
  opacity: 0.9;
}
.workbench__canvas-controls {
  display: flex;
  align-items: center;
  gap: 4px;
}
.workbench__validation-toggle { color: rgb(var(--v-theme-warning)); }
.workbench__validation-list {
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.workbench__validation-list li {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}
.workbench__validation-message--error { color: rgb(var(--v-theme-error)); }
.workbench__validation-message--warning { color: rgb(var(--v-theme-warning)); }
@media (max-width: 1280px) {
  .workbench {
    grid-template-columns: 50% minmax(0, 1fr);
  }
  .workbench--rail-collapsed {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 1024px) {
  .workbench {
    grid-template-columns: 1fr;
  }
  .workbench__design {
    display: none;
  }
}
</style>
