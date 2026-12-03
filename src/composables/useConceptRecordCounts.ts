/**
 * useConceptRecordCounts
 * Fetches record/person counts for a list of concepts from a chosen Results
 * source and merges them onto the rows, the same way concept search does.
 */
import { ref, computed, watch } from 'vue'
import type { Ref } from 'vue'
import type { Concept } from '@/models/concept-set.types'
import { getConceptRecordCounts } from '@/services/concept-search.service'
import { useWebAPIStore } from '@/stores/webapi'
import { logger } from '@/utils/logger'

type Counts = Awaited<ReturnType<typeof getConceptRecordCounts>>

export function useConceptRecordCounts<T extends Pick<Concept, 'conceptId'> = Concept>(
  concepts: Ref<T[]>
) {
  const webapiStore = useWebAPIStore()

  const counts = ref<Counts>(new Map())
  const loading = ref(false)

  // Counts follow the session's Results selection, shared with Configuration.
  const effectiveSourceKey = computed(() => webapiStore.getValidResultsSource() || '')

  // Only sources that can report counts; a vocabulary-only source would blank the columns.
  const sources = computed(() => webapiStore.resultsSources ?? [])

  const idsSignature = computed(() => concepts.value.map(c => c.conceptId).join(','))

  let latestRequest = 0

  watch(
    [idsSignature, effectiveSourceKey],
    async ([, sourceKey]) => {
      const request = ++latestRequest
      const ids = concepts.value.map(c => c.conceptId)
      if (ids.length === 0 || !sourceKey) {
        counts.value = new Map()
        loading.value = false
        return
      }

      loading.value = true
      try {
        const result = await getConceptRecordCounts(sourceKey, ids)
        if (request === latestRequest) counts.value = result
      } catch (err) {
        logger.error('useConceptRecordCounts', 'Failed to load record counts', err)
      } finally {
        if (request === latestRequest) loading.value = false
      }
    },
    { immediate: true }
  )

  const conceptsWithCounts = computed<T[]>(() => {
    if (counts.value.size === 0) return concepts.value
    return concepts.value.map(c => ({ ...c, ...counts.value.get(c.conceptId) }))
  })

  // Picking a source here is the same as choosing the Results radio in Configuration.
  function setSource(sourceKey: string) {
    webapiStore.setResultsSource(sourceKey)
  }

  return { conceptsWithCounts, loading, sources, effectiveSourceKey, setSource }
}
