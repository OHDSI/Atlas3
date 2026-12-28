import { ref, watch, type Ref } from 'vue'
import { getIncidenceRateReport } from '@/services/incidence-rate.service'
import type { IncidenceRateReport } from '@/models/incidence-rate.types'
import { logger } from '@/utils/logger'
import { useI18n } from '@/composables/useI18n'

/**
 * Reactive report fetch keyed on (sourceKey, targetId, outcomeId).
 * Pass refs/computeds for any combination; the report refetches whenever
 * all four are non-null.
 */
export function useIncidenceRateReport(
  irId: Ref<number | null>,
  sourceKey: Ref<string | null>,
  targetId: Ref<number | null>,
  outcomeId: Ref<number | null>
) {
  const report = ref<IncidenceRateReport | null>(null)
  const { tv } = useI18n()
  const loading = ref(false)
  const error = ref<string | null>(null)

  // A changed or cleared selection supersedes every earlier response.
  let latestRequest = 0

  async function fetch() {
    const request = ++latestRequest
    report.value = null
    error.value = null
    if (
      irId.value == null ||
      sourceKey.value == null ||
      targetId.value == null ||
      outcomeId.value == null
    ) {
      loading.value = false
      return
    }
    loading.value = true
    try {
      const result = await getIncidenceRateReport(
        irId.value,
        sourceKey.value,
        targetId.value,
        outcomeId.value
      )
      if (request !== latestRequest) return
      if (result.success) report.value = result.data
      else error.value = result.error.message
    } catch (err) {
      if (request !== latestRequest) return
      logger.error('IRReport', 'fetch failed', err)
      error.value =
        err instanceof Error
          ? err.message
          : tv('ir.results.reportLoadFailed')
    } finally {
      if (request === latestRequest) loading.value = false
    }
  }

  watch([irId, sourceKey, targetId, outcomeId], fetch, { immediate: true })

  return { report, loading, error, refetch: fetch }
}
