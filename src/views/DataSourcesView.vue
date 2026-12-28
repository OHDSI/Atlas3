<template>
  <AtlasPageShell
    hero
    compact
    eyebrow="OHDSI · CDM"
    :title="pageTitle"
    :subtitle="pageSubtitle"
  >
    <div class="datasources-view">
      <!-- Two-column layout: report-type sidebar on the left,
           main report content on the right. Once the page header
           scrolls away, the sidebar menu and the source picker bar
           stick below the nav bar while the report scrolls. -->
      <aside class="datasources-view__sidebar">
        <DataSourceSidebar
          class="datasources-view__sidebar-menu"
          :model-value="store.selectedReportType"
          :disabled="!store.selectedSourceId"
          @update:model-value="handleReportTypeChange"
        />
      </aside>

      <div class="datasources-view__main">
        <div class="datasources-view__toolbar">
          <DataSourceSelector
            :model-value="store.selectedSourceId"
            data-testid="datasource-selector"
            :data-sources="store.resultsSources"
            :loading="store.loading.sources"
            class="datasources-view__source-picker"
            @update:model-value="handleSourceChange"
          />
          <AtlasTooltip
            v-if="profileSourceKey"
            :text="t('profiles.findAPerson').value"
            location="bottom"
          >
            <template #activator="{ props: tipProps }">
              <AtlasIconButton
                v-bind="{ ...tipProps, ariaLabel: t('profiles.findAPerson').value }"
                :to="{ name: 'profiles-source', params: { sourceKey: profileSourceKey } }"
                icon="mdi-account-search-outline"
                variant="text"
                tone="primary"
                size="sm"
                data-testid="find-person"
              />
            </template>
          </AtlasTooltip>
        </div>

        <!-- Error State: Sources -->
        <AtlasAlert
          v-if="store.error.sources"
          severity="danger"
          density="compact"
          class="datasources-view__alert"
        >
          <div class="d-flex align-center justify-space-between">
            <span>{{ store.error.sources }}</span>
            <AtlasButton
              variant="ghost"
              size="sm"
              @click="store.retryFetchSources"
            >
              {{ t('common.retry') }}
            </AtlasButton>
          </div>
        </AtlasAlert>

        <AtlasAlert
          v-if="store.error.report"
          severity="danger"
          density="compact"
          class="datasources-view__alert"
        >
          <div class="d-flex align-center justify-space-between">
            <span>{{ store.error.report }}</span>
            <AtlasButton
              variant="ghost"
              size="sm"
              @click="store.retryFetchReport"
            >
              {{ t('common.retry') }}
            </AtlasButton>
          </div>
        </AtlasAlert>

        <!-- Loading State -->
        <AtlasSkeleton
          v-if="store.loading.report"
          type="card"
          class="datasources-view__skeleton"
        />

        <div
          v-else-if="sourceNotFound"
          class="datasources-view__empty"
        >
          <AtlasIcon
            icon="mdi-database-alert-outline"
            size="36"
            class="datasources-view__empty-icon"
          />
          <p class="datasources-view__empty-text">
            {{ t('views.dataSources.sourceNotFound', { sourceKey: props.sourceKey ?? '' }).value }}
          </p>
        </div>

        <!-- Report Content -->
        <AtlasCard
          v-else-if="store.selectedSource && store.selectedReportType && !store.error.report"
          class="datasources-view__report"
          padding="md"
        >
          <DashboardReport
            v-if="store.selectedReportType === 'dashboard' && dashboardData"
            data-testid="dashboard-report"
            :data="dashboardData"
          />

          <DataDensityReport
            v-else-if="store.selectedReportType === 'datadensity' && dataDensityData"
            data-testid="datadensity-report"
            :data="dataDensityData"
          />

          <PersonReport
            v-else-if="store.selectedReportType === 'person' && personData"
            data-testid="person-report"
            :data="personData"
          />

          <ObservationPeriodReport
            v-else-if="store.selectedReportType === 'observationPeriod' && observationPeriodData"
            data-testid="observation-period-report"
            :data="observationPeriodData"
          />

          <DeathReport
            v-else-if="store.selectedReportType === 'death' && deathData"
            data-testid="death-report"
            :data="deathData"
          />

          <PluginParcelOutlet
            v-else-if="pluginReport"
            data-testid="datasource-plugin-outlet"
            :plugin-id="pluginReport.pluginId"
            :item-id="pluginReport.itemId"
            surface="datasource-sidebar"
            :source-key="selectedSource?.sourceKey"
          />

          <ClinicalDomainReport
            v-else-if="isClinicalDomainReport && clinicalData"
            data-testid="clinical-domain-report"
            :data="clinicalData"
            :report-type="(store.selectedReportType as ReportType)"
          />

          <div
            v-else
            class="datasources-view__empty"
          >
            <AtlasIcon
              icon="mdi-information-outline"
              size="36"
              class="datasources-view__empty-icon"
            />
            <p class="datasources-view__empty-text">
              {{ t('views.dataSources.reportNotImplemented', { type: reportTypeLabel }).value }}
            </p>
          </div>
        </AtlasCard>

        <!-- Empty State: no sources -->
        <div
          v-else-if="!store.loading.sources && store.resultsSources.length === 0 && !store.error.sources"
          class="datasources-view__empty"
        >
          <AtlasIcon
            icon="mdi-database-off"
            size="36"
            class="datasources-view__empty-icon"
          />
          <p class="datasources-view__empty-text">
            {{ t('views.dataSources.noSources').value }}
          </p>
        </div>

        <!-- Idle hint when sources are loaded but nothing selected -->
        <div
          v-else-if="!store.loading.sources && store.resultsSources.length > 0 && !store.selectedSource"
          class="datasources-view__empty"
        >
          <AtlasIcon
            icon="mdi-database-arrow-down-outline"
            size="36"
            class="datasources-view__empty-icon"
          />
          <p class="datasources-view__empty-text">
            {{ t('views.dataSources.selectSourceHint').value }}
          </p>
        </div>
      </div>
    </div>
  </AtlasPageShell>
</template>

<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from '@/composables/useI18n'
import { useDataSourcesStore } from '@/stores/datasources'
import { usePluginMounts } from '@/composables/usePluginMounts'
import { logger } from '@/utils/logger'
import { REPORT_TYPE_LABELS, isPluginReportType, parsePluginReportType, type AnyReportType, type ReportType } from '@/models/datasource.types'
import { AtlasAlert, AtlasButton, AtlasCard, AtlasIcon, AtlasIconButton, AtlasPageShell, AtlasSkeleton, AtlasTooltip } from '@/components/ui'
import DataSourceSelector from '@/components/datasources/DataSourceSelector.vue'
import DataSourceSidebar from '@/components/datasources/DataSourceSidebar.vue'
import DashboardReport from '@/components/datasources/DashboardReport.vue'
import DataDensityReport from '@/components/datasources/DataDensityReport.vue'
import PersonReport from '@/components/datasources/PersonReport.vue'
import ObservationPeriodReport from '@/components/datasources/ObservationPeriodReport.vue'
import DeathReport from '@/components/datasources/DeathReport.vue'
import ClinicalDomainReport from '@/components/datasources/ClinicalDomainReport.vue'
import PluginParcelOutlet from '@/plugins/components/PluginParcelOutlet.vue'

const router = useRouter()
const store = useDataSourcesStore()
const { t } = useI18n()

// Get props from route
interface Props {
  sourceKey?: string
  reportType?: string
}

const props = defineProps<Props>()

const selectedSource = computed(() => store.selectedSource)
const profileSourceKey = computed(() => {
  const source = selectedSource.value
  return source?.daimons?.some(d => d.daimonType === 'CDM') ? source.sourceKey : null
})

const sourceNotFound = computed(
  () =>
    !!props.sourceKey &&
    store.resultsSources.length > 0 &&
    !store.resultsSources.some(s => s.sourceKey === props.sourceKey)
)

const reportTypeLabel = computed(() => {
  if (!store.selectedReportType) return ''
  if (isPluginReportType(store.selectedReportType)) {
    return parsePluginReportType(store.selectedReportType).itemId
  }
  return REPORT_TYPE_LABELS[store.selectedReportType]
})

const { items: pluginSidebarItems } = usePluginMounts('datasource-sidebar')

// The sidebar item list is already permission-filtered by usePluginMounts;
// re-checking membership here (rather than trusting the URL-derived type)
// keeps a hand-typed or deep-linked plugin: key from mounting a parcel the
// user isn't allowed to see, and from mounting an unregistered plugin at all.
const pluginReport = computed(() => {
  const type = store.selectedReportType
  if (!type || !isPluginReportType(type)) return null
  if (!pluginSidebarItems.value.some(item => item.key === type)) return null
  return parsePluginReportType(type)
})

const pageTitle = computed(() => t('dataSources.headingTitle').value)

const pageSubtitle = computed(() => {
  if (selectedSource.value && store.selectedReportType) {
    return `${selectedSource.value.sourceName} — ${reportTypeLabel.value}`
  }
  return t('dataSources.pageSubtitle').value
})

const dashboardData = computed(() => {
  const report = store.currentReport
  logger.debug('DataSourcesView', 'dashboardData', { reportType: report?.type, hasData: !!report })
  if (report?.type === 'dashboard') {
    return report.data
  }
  return null
})

const dataDensityData = computed(() => {
  const report = store.currentReport
  logger.debug('DataSourcesView', 'dataDensityData', {
    reportType: report?.type,
    hasData: !!report,
  })
  if (report?.type === 'datadensity') {
    return report.data
  }
  return null
})

const personData = computed(() => {
  const report = store.currentReport
  logger.debug('DataSourcesView', 'personData', { reportType: report?.type, hasData: !!report })
  if (report?.type === 'person') {
    return report.data
  }
  return null
})

const observationPeriodData = computed(() => {
  const report = store.currentReport
  if (report?.type === 'observationPeriod') {
    return report.data
  }
  return null
})

const deathData = computed(() => {
  const report = store.currentReport
  if (report?.type === 'death') {
    return report.data
  }
  return null
})

const clinicalData = computed(() => {
  const report = store.currentReport
  if (report?.type === 'clinical') {
    return report.data
  }
  return null
})

const isClinicalDomainReport = computed(() => {
  if (!store.selectedReportType) return false
  if (isPluginReportType(store.selectedReportType)) return false
  const clinicalReports: ReportType[] = [
    'visit',
    'conditionOccurrence',
    'conditionEra',
    'procedure',
    'drugExposure',
    'drugEra',
    'measurement',
    'observation',
  ]
  return clinicalReports.includes(store.selectedReportType)
})

function handleSourceChange(sourceId: number | null) {
  if (sourceId === null) return

  // Don't call store.selectDataSource here since it will be called by initializeFromRoute
  // Just update the URL and let the watcher handle it
  const source = store.resultsSources.find(s => s.sourceId === sourceId)
  if (source && store.selectedReportType) {
    router.push({
      name: 'datasources',
      params: {
        sourceKey: source.sourceKey,
        reportType: store.selectedReportType,
      },
    })
  }
}

function handleReportTypeChange(reportType: AnyReportType | null) {
  if (reportType === null) return

  // Don't call store.selectReportType here since it will be called by initializeFromRoute
  // Just update the URL and let the watcher handle it
  const source = store.selectedSource
  if (source) {
    router.push({
      name: 'datasources',
      params: {
        sourceKey: source.sourceKey,
        reportType,
      },
    })
  }
}

// Initialize from route params. Tolerates being called before
// store.sources has loaded — if the requested sourceKey isn't
// matched yet, the function exits early and is re-run by the
// watcher below once sources arrive.
async function initializeFromRoute() {
  if (props.sourceKey) {
    if (store.sources.length === 0) {
      // Sources not loaded yet; the watch on store.sources will
      // re-call this function once they arrive.
      return
    }
    const source = store.resultsSources.find(s => s.sourceKey === props.sourceKey)
    if (!source) {
      store.selectedSourceId = null
    } else if (source.sourceId !== store.selectedSourceId) {
      await store.selectDataSource(source.sourceId)
    }
  }

  if (props.reportType && props.reportType !== store.selectedReportType) {
    await store.selectReportType(props.reportType as ReportType)
  } else if (!props.reportType && !store.selectedReportType) {
    // Default to dashboard if no report type specified
    await store.selectReportType('dashboard')
  }
}

// Watch for route changes OR for the sources list arriving. Hard
// refreshes on /datasources/<key>/<type> hit a race where the route
// params arrive before fetchDataSources resolves; without a watch
// on store.sources the initial init silently no-ops and the page
// shows the empty state. Watching both fixes the reload bug.
watch(
  () => [props.sourceKey, props.reportType, store.sources.length],
  () => {
    initializeFromRoute()
  }
)

onMounted(async () => {
  await store.fetchDataSources()
  initializeFromRoute()
})
</script>

<style scoped>
.datasources-view {
  /* Two-column layout: report-type sidebar on the left, the
   * active report on the right. Falls back to stacked on narrow
   * viewports (sidebar collapses above the content). */
  --datasources-sticky-top: var(--atlas-nav-height, 60px);

  display: grid;
  grid-template-columns: 240px 1fr;
  gap: 24px;
  align-items: start;
}

@media (max-width: 768px) {
  .datasources-view {
    grid-template-columns: 1fr;
  }
}

.datasources-view__sidebar {
  border-right: 1px solid rgb(var(--v-theme-outline-variant));
  /* Pull the rail to the bottom + leading edges of the page-shell
   * card so the separator line spans full card height beneath the
   * hero header. The top stays at zero so the sidebar starts below
   * the header instead of overlapping it. */
  margin-block: 0 -32px;
  margin-inline-start: -32px;
  padding-block: 0 24px;
  padding-inline-start: 16px;
  align-self: stretch;
  background: rgb(var(--v-theme-surface));
}

@media (max-width: 768px) {
  .datasources-view__sidebar {
    border-right: 0;
    border-bottom: 1px solid rgb(var(--v-theme-outline-variant));
    margin-block: 0;
    margin-inline: -32px;
    padding-inline: 16px;
    padding-block: 16px;
  }
}

/* The menu locks below the nav bar once the page header has scrolled
 * away; it only scrolls on its own when it is taller than the viewport. */
.datasources-view__sidebar-menu {
  position: sticky;
  top: var(--datasources-sticky-top);
  max-height: calc(100vh - var(--datasources-sticky-top));
  overflow-y: auto;
  overscroll-behavior: contain;
}

@media (max-width: 768px) {
  .datasources-view__sidebar-menu {
    position: static;
    max-height: none;
  }
}

.datasources-view__main {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

/* Thin bar holding the source picker; stays pinned to the top of the
 * content column while the report scrolls underneath it. */
.datasources-view__toolbar {
  position: sticky;
  top: var(--datasources-sticky-top);
  z-index: 2;
  display: flex;
  justify-content: flex-end;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding-block: 8px;
  margin-block: -8px;
  background: rgb(var(--v-theme-surface));
}

.datasources-view__source-picker {
  /* The DataSourceSelector is a v-select; constrain its width so it
   * doesn't stretch across the bar. */
  min-width: min(200px, 100%);
  max-width: 280px;
}

.datasources-view__alert {
  border-radius: 10px;
}

.datasources-view__skeleton {
  border-radius: 12px;
}

/* .datasources-view__report styling now comes from SurfaceCard. */

.datasources-view__empty {
  /* MD3 "filled" container — surface-variant tint, no border or
   * dashed line. The fill alone signals "this is a placeholder
   * region." */
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 56px 24px;
  border-radius: 12px;
  background: rgb(var(--v-theme-surface-variant));
}

.datasources-view__empty-icon {
  color: rgb(var(--v-theme-on-surface-variant));
  opacity: 0.7;
}

.datasources-view__empty-text {
  margin: 0;
  font-size: 14px;
  color: rgb(var(--v-theme-on-surface-variant));
  text-align: center;
}
</style>
