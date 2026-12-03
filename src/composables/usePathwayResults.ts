import { ref } from 'vue'
import {
  getPathwayExecution,
  getPathwayDesignByGeneration,
  getPathwayResults,
} from '@/services/pathway.service'
import type { Pathway, PathwayExecution, PathwayResults } from '@/models/pathway.types'
import { logger } from '@/utils/logger'
import { suppressSmallPathways } from '@/utils/pathway-min-cell-count'
import { useI18n } from '@/composables/useI18n'

export function usePathwayResults() {
  const { tv } = useI18n()
  const execution = ref<PathwayExecution | null>(null)
  const design = ref<Pathway | null>(null)
  const results = ref<PathwayResults | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function load(generationId: number): Promise<boolean> {
    loading.value = true
    error.value = null
    try {
      const [execRes, designRes, resultsRes] = await Promise.all([
        getPathwayExecution(generationId),
        getPathwayDesignByGeneration(generationId),
        getPathwayResults(generationId),
      ])
      if (!execRes.success || !designRes.success || !resultsRes.success) {
        const errs = [execRes, designRes, resultsRes]
          .map(r => (r.success ? null : r.error.message))
          .filter((e): e is string => Boolean(e))
        error.value =
          errs.length > 0
            ? errs.join('; ')
            : tv('pathway.results.loadFailed')
        return false
      }
      execution.value = execRes.data
      design.value = designRes.data
      results.value = suppressSmallPathways(resultsRes.data, designRes.data.minCellCount)
      return true
    } catch (err) {
      error.value =
        err instanceof Error
          ? err.message
          : tv('pathway.results.loadFailed')
      logger.error('PathwayResults', 'load failed', err)
      return false
    } finally {
      loading.value = false
    }
  }

  return { execution, design, results, loading, error, load }
}
