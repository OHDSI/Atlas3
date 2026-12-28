/**
 * Concept Search Store
 * State management for concept search functionality
 */
import { defineStore } from 'pinia'
import { useI18n } from '@/composables/useI18n'
import { ref, computed, watch } from 'vue'
import { searchConcepts, getConceptRecordCounts } from '@/services/concept-search.service'
import type { Concept } from '@/models/concept-set.types'
import { conceptVocabularyKey } from '@/utils/concept-vocabulary'
import { useWebAPIStore } from '@/stores/webapi'
import { logger } from '@/utils/logger'
import { debounce } from '@/utils/debounce'
import { useConceptFacets } from '@/composables/useConceptFacets'
import { trackAction } from '@/services/analytics/telemetry'

function createConceptSearchStore(id: string) {
  return defineStore(id, () => {
  const { tv } = useI18n()
  // ============================================================================
  // State
  // ============================================================================

  const searchTerm = ref<string>('')
  const allConcepts = ref<Concept[]>([]) // All search results
  const loading = ref<boolean>(false)
  const loadingRecordCounts = ref<boolean>(false)
  // Which source the record/person counts come from: the session's Results
  // selection, shared with Configuration and every other concept table. It is
  // independent of the vocabulary source: the vocabulary knows the concepts, a
  // Results source knows how often they occur in that data (#228).
  const webapiStore = useWebAPIStore()
  const recordCountSourceKey = computed<string | null>(() => webapiStore.getValidResultsSource())
  // Source the current counts were fetched from, so a change of the shared
  // selection made elsewhere refreshes them exactly once.
  let countsLoadedFrom: string | null = null
  const error = ref<string | null>(null)

  // Pagination state
  const page = ref<number>(1)
  const itemsPerPage = ref<number>(25)

  // Sorting state
  const sortBy = ref<string | null>('descendantRecordCount')
  const sortDesc = ref<boolean>(true)

  // Faceted filtering over the result columns (vocabulary, domain, etc.)
  const facets = useConceptFacets(allConcepts)

  // A new facet selection can push the current page out of range.
  watch(
    facets.selected,
    () => {
      page.value = 1
    },
    { deep: true }
  )

  // Same for the free-text filter over the returned rows.
  watch(facets.textFilter, () => {
    page.value = 1
  })

  // ============================================================================
  // Getters
  // ============================================================================

  const totalCount = computed(() => facets.filteredConcepts.value.length)

  // Sorted (but NOT paginated) results. `ConceptTable` forwards this list to
  // `AtlasDataTable`/`v-data-table` together with `page`/`itemsPerPage`, and
  // `v-data-table` does its own slicing for the current page. Slicing here as
  // well used to double-paginate: page 1 happened to look correct because the
  // first `itemsPerPage` items of an already-`itemsPerPage`-sized array is
  // that same array, but page 2 sliced an out-of-range window from an array
  // that only ever contained one page's worth of items, silently returning
  // nothing (see #201/#203).
  const concepts = computed(() => {
    const sorted = [...facets.filteredConcepts.value]

    // Apply sorting
    if (sortBy.value) {
      sorted.sort((a, b) => {
        const key = sortBy.value as keyof Concept
        const aVal = a[key]
        const bVal = b[key]

        if (aVal === null || aVal === undefined) return 1
        if (bVal === null || bVal === undefined) return -1

        if (typeof aVal === 'string' && typeof bVal === 'string') {
          return sortDesc.value ? bVal.localeCompare(aVal) : aVal.localeCompare(bVal)
        }

        if (typeof aVal === 'number' && typeof bVal === 'number') {
          return sortDesc.value ? bVal - aVal : aVal - bVal
        }

        return 0
      })
    }

    return sorted
  })

  // `isEmpty` reflects whether the search returned ANY results (`allConcepts`),
  // not whether facets currently match anything. When facets filter every row out,
  // `isEmpty` stays `false` (keeping the facet bar visible so the user can clear
  // filters) while `totalCount`/`pageRangeText` report the filtered count of 0.
  const isEmpty = computed(() => allConcepts.value.length === 0)

  const pageRangeText = computed(() => {
    if (totalCount.value === 0) return '0-0 of 0'
    const start = (page.value - 1) * itemsPerPage.value + 1
    const end = Math.min(page.value * itemsPerPage.value, totalCount.value)
    return `${start}-${end} of ${totalCount.value}`
  })

  // ============================================================================
  // Actions
  // ============================================================================

  let activeSearch: AbortController | null = null
  let countsGeneration = 0

  function cancelSearch() {
    debouncedSearch.cancel()
    activeSearch?.abort()
    activeSearch = null
    countsGeneration++
    loading.value = false
    loadingRecordCounts.value = false
  }

  async function search(term: string, options?: { domains?: string[] }) {
    cancelSearch()
    if (term.length < 3) {
      allConcepts.value = []
      error.value = null
      return
    }

    searchTerm.value = term
    loading.value = true
    error.value = null

    const controller = new AbortController()
    activeSearch = controller

    try {
      const sourceKey = conceptVocabularyKey(webapiStore)

      if (!sourceKey) {
        throw new Error('No vocabulary source available.')
      }

      const domains = options?.domains?.filter(Boolean)
      const result = await searchConcepts(sourceKey, term, {
        domain: domains?.length ? domains : undefined,
        signal: controller.signal,
      })
      if (controller.signal.aborted) return
      if (!result.success) {
        throw result.error
      }

      allConcepts.value = result.data
      // The single point every search entry path funnels through, and the only
      // place the result count is known. `term.length` is recorded but never
      // `term` itself — the search string is exactly what the scrubbing in
      // telemetry.ts exists to keep out.
      trackAction('concept.search', {
        'search.result_count': result.data.length,
        'search.term_length': term.length,
        'search.source_key': sourceKey,
      })
      loading.value = false
      page.value = 1
      // A new query changes the available value space — drop stale facets.
      facets.clearFilters()

      const countSourceKey = recordCountSourceKey.value
      if (countSourceKey) await loadRecordCounts(countSourceKey)
    } catch (err) {
      // A superseded query has already been replaced on screen; its failure
      // (usually the abort itself) is not the user's problem.
      if (controller.signal.aborted) return

      const errorMessage = err instanceof Error ? err.message : String(err)
      error.value = errorMessage.includes('403')
        ? 'Access denied. Please check your source selection in Configuration.'
        : errorMessage || 'Failed to search concepts'
      logger.error('ConceptSearchStore', 'Search failed', err)
      allConcepts.value = []
      loading.value = false
      loadingRecordCounts.value = false
    } finally {
      if (activeSearch === controller) activeSearch = null
    }
  }

  /**
   * Refresh the record and person counts on the current results from one
   * source, leaving the concepts themselves alone.
   */
  async function loadRecordCounts(sourceKey: string): Promise<void> {
    const current = allConcepts.value
    if (current.length === 0) return

    countsLoadedFrom = sourceKey
    const generation = ++countsGeneration
    loadingRecordCounts.value = true
    try {
      const recordCounts = await getConceptRecordCounts(
        sourceKey,
        current.map(c => c.conceptId)
      )

      if (generation !== countsGeneration) return

      allConcepts.value = current.map(concept => ({
        ...concept,
        recordCount: recordCounts.get(concept.conceptId)?.recordCount,
        descendantRecordCount: recordCounts.get(concept.conceptId)?.descendantRecordCount,
        personCount: recordCounts.get(concept.conceptId)?.personCount,
        descendantPersonCount: recordCounts.get(concept.conceptId)?.descendantPersonCount,
      }))
    } catch (err) {
      if (generation === countsGeneration) throw err
    } finally {
      if (generation === countsGeneration) loadingRecordCounts.value = false
    }
  }

  /**
   * Point the counts at a different source and refresh them in place. This
   * changes the session's Results selection, exactly like choosing the Results
   * radio in Configuration. Failing to reach one source must not blank the
   * results, which are still valid.
   */
  async function setRecordCountSource(sourceKey: string): Promise<void> {
    webapiStore.setResultsSource(sourceKey)
    await refreshRecordCounts(sourceKey)
  }

  async function refreshRecordCounts(sourceKey: string): Promise<void> {
    try {
      await loadRecordCounts(sourceKey)
    } catch (err) {
      logger.error('ConceptSearchStore', 'Failed to load record counts', err)
      error.value = tv('search.errors.recordCountsFailed')
    }
  }

  // The Results selection can also change in Configuration or in another
  // concept table's picker; keep these counts in step with it.
  watch(recordCountSourceKey, key => {
    if (key && key !== countsLoadedFrom && allConcepts.value.length > 0) {
      void refreshRecordCounts(key)
    }
  })

  /**
   * Debounced search (300ms delay)
   */
  const debouncedSearch = debounce(search, 300)

  /**
   * Update sorting
   */
  function updateSort(newSortBy: string, newSortDesc: boolean) {
    sortBy.value = newSortBy
    sortDesc.value = newSortDesc
  }

  /**
   * Update pagination
   */
  function updatePagination(newPage: number, newItemsPerPage: number) {
    page.value = newPage
    itemsPerPage.value = newItemsPerPage
  }

  /**
   * Clear search results
   */
  function clearSearch() {
    // Nothing in flight may repopulate a box the user just emptied.
    cancelSearch()
    searchTerm.value = ''
    allConcepts.value = []
    error.value = null
    page.value = 1
    facets.clearFilters()
  }

  // ============================================================================
  // Return
  // ============================================================================

  return {
    // State
    searchTerm,
    concepts,
    allConcepts,
    loading,
    loadingRecordCounts,
    recordCountSourceKey,
    error,
    page,
    itemsPerPage,
    sortBy,
    sortDesc,

    // Getters
    totalCount,
    isEmpty,
    pageRangeText,

    // Facets
    facetOptions: facets.facetOptions,
    selectedFacets: facets.selected,
    activeFacetCount: facets.activeFilterCount,
    resultFilter: facets.textFilter,
    setFacet: facets.setFacet,
    setResultFilter: facets.setTextFilter,
    clearFacets: facets.clearFilters,

    // Actions
    search,
    debouncedSearch,
    updateSort,
    updatePagination,
    setRecordCountSource,
    clearSearch,
  }
  })
}

export const useConceptSearchStore = createConceptSearchStore('concept-search')
export const useConceptPickerSearchStore = createConceptSearchStore('concept-picker-search')
export const useConceptSetSearchStore = createConceptSearchStore('concept-set-search')
