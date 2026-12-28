/**
 * Data Sources Pinia Store
 */
import { defineStore } from 'pinia'
import { ref, computed, triggerRef, watch } from 'vue'
import type { DataSource, ReportData } from '@/models/datasource.types'
import { isPluginReportType, type AnyReportType, type ReportType } from '@/models/datasource.types'
import {
  listDataSources,
  getDashboardReport,
  getClinicalDomainReport,
} from '@/services/datasource.service'
import { logger } from '@/utils/logger'
import { useI18n } from '@/composables/useI18n'
import { useLocaleStore } from '@/stores/locale'
import { useSourceAccessFor } from '@/composables/useEntityAccess'

export const useDataSourcesStore = defineStore('datasources', () => {
  const { tv } = useI18n()
  const sourceAccess = useSourceAccessFor()
  // State
  const sources = ref<DataSource[]>([])
  const sourcesLoaded = ref(false)
  const selectedSourceId = ref<number | null>(null)
  const selectedReportType = ref<AnyReportType | null>(null)
  const reportCache = ref<Map<string, ReportData>>(new Map())

  const loading = ref({
    sources: false,
    report: false,
  })

  const error = ref({
    sources: null as string | null,
    report: null as string | null,
  })

  // Getters
  const hasDaimons = (source: DataSource, ...types: string[]) =>
    types.every(type => source.daimons?.some(d => d.daimonType === type))

  /** Readable sources with a Results daimon: enough to report statistics. */
  const resultsSources = computed(() => sources.value.filter(s => hasDaimons(s, 'Results')))

  /** Readable sources an analysis can be generated against: CDM and Results daimons. */
  const generationSources = computed(() =>
    sources.value.filter(s => hasDaimons(s, 'CDM', 'Results'))
  )

  const selectedSource = computed(() => {
    if (selectedSourceId.value === null) return null
    return sources.value.find(s => s.sourceId === selectedSourceId.value) || null
  })

  const currentReport = computed(() => {
    if (!selectedSourceId.value || !selectedReportType.value) return null
    const cacheKey = `${selectedSourceId.value}-${selectedReportType.value}`
    const report = reportCache.value.get(cacheKey) || null
    logger.debug('DataSourcesStore', 'currentReport computed', {
      cacheKey,
      hasReport: !!report,
      reportType: report?.type,
    })
    return report
  })

  const isLoading = computed(() => loading.value.sources || loading.value.report)

  // Actions
  let fetchPromise: Promise<void> | null = null

  async function fetchDataSources() {
    if (fetchPromise) return fetchPromise
    fetchPromise = doFetchDataSources()
    try { await fetchPromise } finally { fetchPromise = null }
  }

  async function ensureDataSources() {
    if (sourcesLoaded.value) return
    await fetchDataSources()
  }

  async function doFetchDataSources() {
    loading.value.sources = true
    error.value.sources = null

    try {
      const listedSources = await listDataSources()
      sources.value = listedSources.filter(source => sourceAccess.canRead(source.sourceId))
      sourcesLoaded.value = true

      // Auto-select first source if none selected
      if (resultsSources.value.length > 0 && selectedSourceId.value === null) {
        selectedSourceId.value = resultsSources.value[0]?.sourceId || null
      }
    } catch (err) {
      error.value.sources =
        err instanceof Error
          ? err.message
          : tv('dataSources.loadFailed')
      logger.error('DataSourcesStore', 'Error fetching sources', err)
    } finally {
      loading.value.sources = false
    }
  }

  async function selectDataSource(sourceId: number) {
    selectedSourceId.value = sourceId

    // If a report type is selected, fetch the report for the new source
    if (selectedReportType.value && !isPluginReportType(selectedReportType.value)) {
      await fetchReport(selectedReportType.value)
    } else if (selectedReportType.value && isPluginReportType(selectedReportType.value)) {
      activeReportKey = null
      loading.value.report = false
      error.value.report = null
    }
  }

  async function selectReportType(reportType: AnyReportType) {
    selectedReportType.value = reportType

    // Plugin surfaces fetch their own data inside the parcel; there is no
    // WebAPI report endpoint behind a plugin report type.
    if (isPluginReportType(reportType)) {
      activeReportKey = null
      loading.value.report = false
      error.value.report = null
      return
    }

    if (selectedSourceId.value) {
      await fetchReport(reportType)
    }
  }

  // Cache all completed reports, but only the visible one owns the spinner and error.
  let activeReportKey: string | null = null
  const reportRequests = new Map<string, Promise<void>>()

  function fetchReport(reportType: ReportType): Promise<void> {
    if (!selectedSourceId.value) return Promise.resolve()

    const source = selectedSource.value
    if (!source) return Promise.resolve()

    const cacheKey = `${selectedSourceId.value}-${reportType}`

    activeReportKey = cacheKey
    error.value.report = null
    // Return cached if available
    if (reportCache.value.has(cacheKey)) {
      loading.value.report = false
      logger.debug('DataSourcesStore', 'Using cached report', cacheKey)
      return Promise.resolve()
    }

    loading.value.report = true
    const pending = reportRequests.get(cacheKey)
    if (pending) {
      logger.debug('DataSourcesStore', 'Report already in flight, joining it', cacheKey)
      return pending
    }

    const request = doFetchReport(reportType, source.sourceKey, cacheKey).finally(() => {
      reportRequests.delete(cacheKey)
      if (activeReportKey === cacheKey) loading.value.report = false
    })
    reportRequests.set(cacheKey, request)
    return request
  }

  async function doFetchReport(reportType: ReportType, sourceKey: string, cacheKey: string) {
    try {
      if (reportType === 'dashboard') {
        const data = await getDashboardReport(sourceKey)
        cacheReport(cacheKey, { type: 'dashboard', data })
      } else if (reportType === 'datadensity') {
        const { getDataDensityReport } = await import('@/services/datasource.service')
        const data = await getDataDensityReport(sourceKey)
        cacheReport(cacheKey, { type: 'datadensity', data })
      } else if (reportType === 'person') {
        const { getPersonReport } = await import('@/services/datasource.service')
        const data = await getPersonReport(sourceKey)
        cacheReport(cacheKey, { type: 'person', data })
      } else if (reportType === 'observationPeriod') {
        const { getObservationPeriodReport } = await import('@/services/datasource.service')
        const data = await getObservationPeriodReport(sourceKey)
        cacheReport(cacheKey, { type: 'observationPeriod', data })
      } else if (reportType === 'death') {
        const { getDeathReport } = await import('@/services/datasource.service')
        const data = await getDeathReport(sourceKey)
        cacheReport(cacheKey, { type: 'death', data })
      } else if (
        reportType === 'visit' ||
        reportType === 'conditionOccurrence' ||
        reportType === 'conditionEra' ||
        reportType === 'procedure' ||
        reportType === 'drugExposure' ||
        reportType === 'drugEra' ||
        reportType === 'measurement' ||
        reportType === 'observation'
      ) {
        const data = await getClinicalDomainReport(sourceKey, reportType)
        cacheReport(cacheKey, { type: 'clinical', data: { prevalenceData: data } })
      } else {
        throw new Error(`Report type ${reportType} not yet implemented`)
      }
    } catch (err) {
      // Ignore abort errors - user switched reports before this one loaded
      if (err instanceof Error && err.name === 'AbortError') {
        logger.debug('DataSourcesStore', 'Report fetch aborted', cacheKey)
        return
      }

      if (activeReportKey !== cacheKey) return
      error.value.report =
        err instanceof Error
          ? err.message
          : tv('dataSources.reportLoadFailed')
      logger.error('DataSourcesStore', 'Error fetching report', {
        reportType,
        sourceKey,
        error: err,
      })
    }
  }

  function cacheReport(key: string, data: ReportData) {
    reportCache.value.set(key, data)
    // Trigger reactivity manually since Map mutations aren't tracked
    triggerRef(reportCache)
  }

  function clearCache() {
    reportCache.value.clear()
    triggerRef(reportCache)
  }

  // Report data carries translated axis/series labels (datasource-formatters),
  // so cached reports go stale when the language changes. Refetch the open one.
  watch(
    () => useLocaleStore().locale,
    () => {
      if (reportCache.value.size === 0) return
      clearCache()
      void retryFetchReport()
    }
  )

  function retryFetchSources() {
    return fetchDataSources()
  }

  function retryFetchReport() {
    if (selectedReportType.value && !isPluginReportType(selectedReportType.value)) {
      return fetchReport(selectedReportType.value)
    }
  }

  return {
    // State
    sources,
    resultsSources,
    generationSources,
    sourcesLoaded,
    selectedSourceId,
    selectedReportType,
    reportCache,
    loading,
    error,

    // Getters
    selectedSource,
    currentReport,
    isLoading,

    // Actions
    fetchDataSources,
    ensureDataSources,
    selectDataSource,
    selectReportType,
    fetchReport,
    cacheReport,
    clearCache,
    retryFetchSources,
    retryFetchReport,
  }
})
