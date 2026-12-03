/**
 * useConceptRecordCounts
 * Fetches record/person counts for a list of concepts from a chosen Results
 * source and merges them onto the rows, the same way concept search does.
 */
import { ref, computed, watch } from 'vue'
import type { Ref } from 'vue'
import type { Concept } from '@/models/concept-set.types'
import { fetchConceptRecordCounts } from '@/services/concept-search.service'
import { useWebAPIStore } from '@/stores/webapi'
import { logger } from '@/utils/logger'

type Counts = Awaited<ReturnType<typeof fetchConceptRecordCounts>>

export type RecordCountStatus = 'idle' | 'loading' | 'loaded' | 'noSource' | 'error'

export function useConceptRecordCounts<T extends Pick<Concept, 'conceptId'> = Concept>(
  concepts: Ref<T[]>
) {
  const webapiStore = useWebAPIStore()

  const counts = ref<Counts>(new Map())
  const loading = ref(false)
  const fetchStatus = ref<RecordCountStatus>('idle')
  const errorMessage = ref<string | null>(null)
  const retryToken = ref(0)

  // Counts follow the session's Results selection, shared with Configuration.
  const effectiveSourceKey = computed(() => webapiStore.getValidResultsSource() || '')

  // Only sources that can report counts; a vocabulary-only source would blank the columns.
  const sources = computed(() => webapiStore.resultsSources ?? [])

  const effectiveSourceName = computed(
    () =>
      sources.value.find(s => s.sourceKey === effectiveSourceKey.value)?.sourceName ??
      effectiveSourceKey.value
  )

  const idsSignature = computed(() => concepts.value.map(c => c.conceptId).join(','))

  let latestRequest = 0

  watch(
    [idsSignature, effectiveSourceKey, retryToken],
    async ([, sourceKey]) => {
      const request = ++latestRequest
      const ids = concepts.value.map(c => c.conceptId)
      errorMessage.value = null
      if (ids.length === 0 || !sourceKey) {
        counts.value = new Map()
        loading.value = false
        fetchStatus.value = ids.length === 0 ? 'idle' : 'noSource'
        return
      }

      loading.value = true
      fetchStatus.value = 'loading'
      try {
        const result = await fetchConceptRecordCounts(sourceKey, ids)
        if (request === latestRequest) {
          counts.value = result
          fetchStatus.value = 'loaded'
        }
      } catch (err) {
        logger.error('useConceptRecordCounts', 'Failed to load record counts', err)
        if (request === latestRequest) {
          counts.value = new Map()
          fetchStatus.value = 'error'
          errorMessage.value = err instanceof Error ? err.message : String(err)
        }
      } finally {
        if (request === latestRequest) loading.value = false
      }
    },
    { immediate: true }
  )

  // Sources arrive asynchronously at startup; "no source" is only true once they have loaded.
  const status = computed<RecordCountStatus>(() =>
    fetchStatus.value === 'noSource' && webapiStore.isLoadingSources ? 'idle' : fetchStatus.value
  )

  const conceptsWithCounts = computed<T[]>(() => {
    if (counts.value.size === 0) return concepts.value
    return concepts.value.map(c => ({ ...c, ...counts.value.get(c.conceptId) }))
  })

  // Picking a source here is the same as choosing the Results radio in Configuration.
  function setSource(sourceKey: string) {
    webapiStore.setResultsSource(sourceKey)
  }

  function retry() {
    retryToken.value++
  }

  return {
    conceptsWithCounts,
    loading,
    status,
    errorMessage,
    retry,
    sources,
    effectiveSourceKey,
    effectiveSourceName,
    setSource,
  }
}
