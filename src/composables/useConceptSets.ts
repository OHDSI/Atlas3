/**
 * Composable for concept search
 * Provides reactive state and operations for searching concepts
 */
import { ref, computed } from 'vue'
import { useConceptPickerStore } from '@/stores/concept-picker'
import { useWebAPIStore } from '@/stores/webapi'
import type { Concept } from '@/models/concept-set.types'
import { searchConcepts as searchConceptsApi } from '@/services/concept-search.service'
import { logger } from '@/utils/logger'
import { debounce } from '@/utils/debounce'
import { conceptVocabularyKey } from '@/utils/concept-vocabulary'

export function useConceptSets() {
  const store = useConceptPickerStore()
  const webapiStore = useWebAPIStore()

  // Local state for selected concepts (for creating/editing concept sets)
  const selectedConcepts = ref<Concept[]>([])

  const searchConcepts = debounce(async (query: string, domain?: string) => {
    if (!query || query.trim().length === 0) {
      store.setSearchResults([])
      store.setSearching(false)
      store.setSearchError(null)
      return
    }

    try {
      store.setSearching(true)
      store.setSearchQuery(query)
      store.setSearchError(null)

      const sourceKey = conceptVocabularyKey(webapiStore)
      if (!sourceKey) {
        store.setSearchResults([])
        store.setSearchError('No vocabulary source available.')
        return
      }
      const result = await searchConceptsApi(sourceKey, query, { domain })

      if (result?.success) {
        store.setSearchResults(result.data)
      } else {
        logger.error('ConceptSets', 'Search failed', result?.error)
        store.setSearchResults([])
        store.setSearchError(result?.error?.message ?? null)
      }
    } catch (error) {
      logger.error('ConceptSets', 'Search failed', error)
      store.setSearchResults([])
      store.setSearchError(error instanceof Error ? error.message : String(error))
      throw error
    } finally {
      store.setSearching(false)
    }
  }, 300)

  return {
    searchResults: computed(() => store.searchResults),
    isSearching: computed(() => store.isSearching),
    searchError: computed(() => store.searchError),
    selectedConcepts,
    searchConcepts,
  }
}
