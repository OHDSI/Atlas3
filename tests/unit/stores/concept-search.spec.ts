import { describe, it, expect, beforeEach, vi, beforeAll } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { reactive } from 'vue'
import type { Concept } from '@/models/concept-set.types'
import { ApiError } from '@/services/api-error'

vi.mock('@/utils/logger', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

vi.mock('@/services/concept-search.service', () => ({
  searchConcepts: vi.fn(),
  getConceptRecordCounts: vi.fn(),
}))

vi.mock('@/config/webapi', () => ({
  getSourceKey: vi.fn(() => ''),
}))

vi.mock('@/stores/webapi', () => ({
  useWebAPIStore: vi.fn(() => ({
    getValidVocabularySource: () => 'SYNPUF1K',
    getValidResultsSource: () => 'SYNPUF1K',
  })),
}))

let conceptSearchService: typeof import('@/services/concept-search.service')
let useConceptSearchStore: typeof import('@/stores/concept-search').useConceptSearchStore
let webapiConfig: typeof import('@/config/webapi')
let webapiStoreModule: typeof import('@/stores/webapi')

beforeAll(async () => {
  vi.resetModules()
  conceptSearchService = await import('@/services/concept-search.service')
  webapiConfig = await import('@/config/webapi')
  webapiStoreModule = await import('@/stores/webapi')
  ;({ useConceptSearchStore } = await import('@/stores/concept-search'))
})

const mockConcepts: Concept[] = [
  {
    conceptId: 201826,
    conceptName: 'Type 2 diabetes mellitus',
    conceptCode: '44054006',
    domainId: 'Condition',
    vocabularyId: 'SNOMED',
    conceptClassId: 'Clinical Finding',
    standardConcept: 'S',
    invalidReason: null,
  },
  {
    conceptId: 201820,
    conceptName: 'Diabetes mellitus',
    conceptCode: '73211009',
    domainId: 'Condition',
    vocabularyId: 'SNOMED',
    conceptClassId: 'Clinical Finding',
    standardConcept: 'S',
    invalidReason: null,
  },
  {
    conceptId: 4193704,
    conceptName: 'Metformin',
    conceptCode: '6809',
    domainId: 'Drug',
    vocabularyId: 'RxNorm',
    conceptClassId: 'Ingredient',
    standardConcept: 'S',
    invalidReason: null,
  },
]

describe('Concept Search Store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()

    vi.mocked(conceptSearchService.getConceptRecordCounts).mockResolvedValue(new Map())
    vi.mocked(webapiStoreModule.useWebAPIStore).mockReturnValue({
      getValidVocabularySource: () => 'SYNPUF1K',
      getValidResultsSource: () => 'SYNPUF1K',
    } as unknown as ReturnType<typeof webapiStoreModule.useWebAPIStore>)
    vi.mocked(webapiConfig.getSourceKey).mockReturnValue('')
  })

  describe('Initial State', () => {
    it('should initialize with empty state', () => {
      const store = useConceptSearchStore()

      expect(store.searchTerm).toBe('')
      expect(store.concepts).toEqual([])
      expect(store.allConcepts).toEqual([])
      expect(store.loading).toBe(false)
      expect(store.error).toBeNull()
      expect(store.page).toBe(1)
      expect(store.itemsPerPage).toBe(25)
      expect(store.sortBy).toBe('descendantRecordCount')
      expect(store.sortDesc).toBe(true)
    })

    it('should have correct computed properties', () => {
      const store = useConceptSearchStore()

      expect(store.totalCount).toBe(0)
      expect(store.isEmpty).toBe(true)
      expect(store.pageRangeText).toBe('0-0 of 0')
    })
  })

  describe('Search Action', () => {
    it('should search for concepts successfully', async () => {
      const store = useConceptSearchStore()
      vi.mocked(conceptSearchService.searchConcepts).mockResolvedValue({
        success: true,
        data: mockConcepts,
      })

      await store.search('diabetes')

      expect(store.searchTerm).toBe('diabetes')
      expect(store.allConcepts).toHaveLength(3)
      expect(store.totalCount).toBe(3)
      expect(store.isEmpty).toBe(false)
      expect(store.loading).toBe(false)
      expect(store.error).toBeNull()
      expect(conceptSearchService.searchConcepts).toHaveBeenCalledTimes(1)
    })

    it('should forward selected domains to the vocabulary search', async () => {
      const store = useConceptSearchStore()
      vi.mocked(conceptSearchService.searchConcepts).mockResolvedValue({
        success: true,
        data: mockConcepts,
      })

      await store.search('diabetes', { domains: ['Gender', 'Race'] })

      expect(conceptSearchService.searchConcepts).toHaveBeenCalledWith('SYNPUF1K', 'diabetes', {
        domain: ['Gender', 'Race'],
        signal: expect.any(AbortSignal),
      })
    })

    it('should not call service when term has fewer than 3 characters', async () => {
      const store = useConceptSearchStore()

      await store.search('di')

      expect(store.allConcepts).toEqual([])
      expect(store.error).toBeNull()
      expect(conceptSearchService.searchConcepts).not.toHaveBeenCalled()
    })

    it('should surface generic errors', async () => {
      const store = useConceptSearchStore()
      vi.mocked(conceptSearchService.searchConcepts).mockResolvedValue({
        success: false,
        error: new ApiError('Network error', 0, null),
      })

      await store.search('diabetes')

      expect(store.error).toBe('Network error')
      expect(store.allConcepts).toEqual([])
      expect(store.loading).toBe(false)
      expect(store.loadingRecordCounts).toBe(false)
    })

    it('should map 403 errors to an access-denied message', async () => {
      const store = useConceptSearchStore()
      vi.mocked(conceptSearchService.searchConcepts).mockResolvedValue({
        success: false,
        error: new ApiError('Request failed with status 403', 403, null),
      })

      await store.search('diabetes')

      expect(store.error).toContain('Access denied')
    })

    it('should coerce non-Error throws via String()', async () => {
      const store = useConceptSearchStore()
      vi.mocked(conceptSearchService.searchConcepts).mockResolvedValue({
        success: true,
        data: mockConcepts,
      })
      vi.mocked(conceptSearchService.getConceptRecordCounts).mockRejectedValue('boom')

      await store.search('diabetes')

      expect(store.error).toBe('boom')
    })

    it('should fall back to getSourceKey() when no valid vocabulary source on store', async () => {
      vi.mocked(webapiStoreModule.useWebAPIStore).mockReturnValue({
        getValidVocabularySource: () => null,
        getValidResultsSource: () => null,
      } as unknown as ReturnType<typeof webapiStoreModule.useWebAPIStore>)
      vi.mocked(webapiConfig.getSourceKey).mockReturnValue('FALLBACK_SRC')
      vi.mocked(conceptSearchService.searchConcepts).mockResolvedValue({
        success: true,
        data: mockConcepts,
      })

      const store = useConceptSearchStore()
      await store.search('diabetes')

      expect(conceptSearchService.searchConcepts).toHaveBeenCalledWith(
        'FALLBACK_SRC',
        'diabetes',
        expect.objectContaining({ signal: expect.any(AbortSignal) })
      )
    })

    it('should set error when no source is available', async () => {
      vi.mocked(webapiStoreModule.useWebAPIStore).mockReturnValue({
        getValidVocabularySource: () => null,
        getValidResultsSource: () => null,
      } as unknown as ReturnType<typeof webapiStoreModule.useWebAPIStore>)
      vi.mocked(webapiConfig.getSourceKey).mockReturnValue('')

      const store = useConceptSearchStore()
      await store.search('diabetes')

      expect(store.error).toBe('No vocabulary source available.')
      expect(store.allConcepts).toEqual([])
    })

    it('should reset to first page on new search', async () => {
      vi.mocked(conceptSearchService.searchConcepts).mockResolvedValue({
        success: true,
        data: mockConcepts,
      })

      const store = useConceptSearchStore()
      store.updatePagination(2, 25)
      expect(store.page).toBe(2)

      await store.search('diabetes')
      expect(store.page).toBe(1)
    })

    it('should populate record counts onto returned concepts', async () => {
      vi.mocked(conceptSearchService.searchConcepts).mockResolvedValue({
        success: true,
        data: mockConcepts,
      })
      vi.mocked(conceptSearchService.getConceptRecordCounts).mockResolvedValue(
        new Map([
          [201826, { recordCount: 100, descendantRecordCount: 200, personCount: 50, descendantPersonCount: 75 }],
        ])
      )

      const store = useConceptSearchStore()
      await store.search('diabetes')

      const target = store.allConcepts.find(c => c.conceptId === 201826)
      expect(target?.recordCount).toBe(100)
      expect(target?.descendantRecordCount).toBe(200)
      expect(target?.personCount).toBe(50)
      expect(target?.descendantPersonCount).toBe(75)
    })

    it('should yield undefined record-count fields when source returns no data for the concept', async () => {
      vi.mocked(conceptSearchService.searchConcepts).mockResolvedValue({
        success: true,
        data: mockConcepts,
      })
      vi.mocked(conceptSearchService.getConceptRecordCounts).mockResolvedValue(new Map())

      const store = useConceptSearchStore()
      await store.search('diabetes')

      expect(store.allConcepts[0].recordCount).toBeUndefined()
    })

    describe('out-of-order responses', () => {
      const slowConcept: Concept = { ...mockConcepts[0], conceptId: 1, conceptName: 'Slow result' }
      const fastConcept: Concept = { ...mockConcepts[0], conceptId: 2, conceptName: 'Fast result' }

      it('should not let a slow earlier response overwrite a newer one', async () => {
        vi.mocked(conceptSearchService.getConceptRecordCounts).mockResolvedValue(new Map())

        let releaseSlow: (value: { success: true; data: Concept[] }) => void = () => {}
        vi.mocked(conceptSearchService.searchConcepts)
          .mockReturnValueOnce(
            new Promise(resolve => {
              releaseSlow = resolve
            })
          )
          .mockResolvedValueOnce({ success: true, data: [fastConcept] })

        const store = useConceptSearchStore()

        // The user types, pauses, then types more: the first query is still in
        // flight when the second one is sent and answered.
        const slowSearch = store.search('diab')
        await store.search('diabetes')

        expect(store.allConcepts).toEqual([fastConcept])

        releaseSlow({ success: true, data: [slowConcept] })
        await slowSearch

        expect(store.allConcepts).toEqual([fastConcept])
        expect(store.error).toBeNull()
      })

      it('should abort the superseded request', async () => {
        vi.mocked(conceptSearchService.getConceptRecordCounts).mockResolvedValue(new Map())
        vi.mocked(conceptSearchService.searchConcepts)
          .mockReturnValueOnce(new Promise(() => {}))
          .mockResolvedValueOnce({ success: true, data: [fastConcept] })

        const store = useConceptSearchStore()
        void store.search('diab')

        const firstSignal = vi.mocked(conceptSearchService.searchConcepts).mock.calls[0][2]?.signal
        expect(firstSignal?.aborted).toBe(false)

        await store.search('diabetes')

        expect(firstSignal?.aborted).toBe(true)
      })

      it('should not repopulate results cleared by a shorter term', async () => {
        vi.mocked(conceptSearchService.getConceptRecordCounts).mockResolvedValue(new Map())

        let releaseSlow: (value: { success: true; data: Concept[] }) => void = () => {}
        vi.mocked(conceptSearchService.searchConcepts).mockReturnValueOnce(
          new Promise(resolve => {
            releaseSlow = resolve
          })
        )

        const store = useConceptSearchStore()
        const slowSearch = store.search('diabetes')

        // The user deletes back below the minimum length before it answers.
        await store.search('di')

        releaseSlow({ success: true, data: [slowConcept] })
        await slowSearch

        expect(store.allConcepts).toEqual([])
        expect(store.loading).toBe(false)
      })
    })
  })

  describe('Sorting', () => {
    beforeEach(async () => {
      vi.mocked(conceptSearchService.searchConcepts).mockResolvedValue({
        success: true,
        data: mockConcepts,
      })
      const store = useConceptSearchStore()
      await store.search('diabetes')
    })

    it('defaults to descendant record count descending', async () => {
      const store = useConceptSearchStore()
      vi.mocked(conceptSearchService.searchConcepts).mockResolvedValue({
        success: true,
        data: mockConcepts,
      })
      vi.mocked(conceptSearchService.getConceptRecordCounts).mockResolvedValue(
        new Map([
          [201826, { recordCount: 0, descendantRecordCount: 100, personCount: 0, descendantPersonCount: 0 }],
          [201820, { recordCount: 0, descendantRecordCount: 300, personCount: 0, descendantPersonCount: 0 }],
          [4193704, { recordCount: 0, descendantRecordCount: 200, personCount: 0, descendantPersonCount: 0 }],
        ])
      )

      await store.search('diabetes')

      expect(store.concepts.map(c => c.conceptId)).toEqual([201820, 4193704, 201826])
    })

    it('should sort by concept name ascending', () => {
      const store = useConceptSearchStore()
      store.updateSort('conceptName', false)

      const sortedNames = store.concepts.map(c => c.conceptName)
      expect(sortedNames).toEqual([
        'Diabetes mellitus',
        'Metformin',
        'Type 2 diabetes mellitus',
      ])
    })

    it('should sort by concept name descending', () => {
      const store = useConceptSearchStore()
      store.updateSort('conceptName', true)

      const sortedNames = store.concepts.map(c => c.conceptName)
      expect(sortedNames).toEqual([
        'Type 2 diabetes mellitus',
        'Metformin',
        'Diabetes mellitus',
      ])
    })

    it('should sort by concept ID ascending', () => {
      const store = useConceptSearchStore()
      store.updateSort('conceptId', false)

      expect(store.concepts.map(c => c.conceptId)).toEqual([201820, 201826, 4193704])
    })

    it('should sort by concept ID descending', () => {
      const store = useConceptSearchStore()
      store.updateSort('conceptId', true)

      expect(store.concepts.map(c => c.conceptId)).toEqual([4193704, 201826, 201820])
    })

    it('should skip sorting when sortBy is null', async () => {
      const store = useConceptSearchStore()
      store.sortBy = null
      // Pagination already includes everything; ensure mapping is preserved untouched
      expect(store.concepts.map(c => c.conceptId)).toEqual([201826, 201820, 4193704])
    })

    it('should rank null values last regardless of order', async () => {
      const store = useConceptSearchStore()
      const conceptsWithNull: Concept[] = [
        { ...mockConcepts[0], conceptName: 'A Concept' },
        { ...mockConcepts[1], conceptName: null as unknown as string },
        { ...mockConcepts[2], conceptName: 'Z Concept' },
      ]
      vi.mocked(conceptSearchService.searchConcepts).mockResolvedValue({
        success: true,
        data: conceptsWithNull,
      })
      await store.search('test')
      store.updateSort('conceptName', false)

      const names = store.concepts.map(c => c.conceptName)
      expect(names[0]).toBe('A Concept')
      expect(names[1]).toBe('Z Concept')
      expect(names[2]).toBeNull()
    })

    it('should fall through to 0 when sort field is neither string nor number', async () => {
      const store = useConceptSearchStore()
      const oddConcepts = [
        { ...mockConcepts[0], invalidReason: { foo: 1 } as unknown as null },
        { ...mockConcepts[1], invalidReason: { bar: 2 } as unknown as null },
      ]
      vi.mocked(conceptSearchService.searchConcepts).mockResolvedValue({
        success: true,
        data: oddConcepts as Concept[],
      })
      await store.search('test')
      store.updateSort('invalidReason', false)

      expect(store.concepts).toHaveLength(2)
    })
  })

  describe('Record count source', () => {
    it('resets to the first page when the result filter changes', async () => {
      vi.mocked(conceptSearchService.searchConcepts).mockResolvedValue({
        success: true,
        data: mockConcepts,
      })
      const store = useConceptSearchStore()
      await store.search('diabetes')
      store.updatePagination(2, 1)

      store.setResultFilter('metformin')
      await Promise.resolve()

      expect(store.page).toBe(1)
    })

    it('keeps the results and surfaces an error when the counts cannot be loaded', async () => {
      const shared = reactive({ selected: 'SYNPUF1K' })
      vi.mocked(webapiStoreModule.useWebAPIStore).mockReturnValue({
        getValidVocabularySource: () => 'SYNPUF1K',
        getValidResultsSource: () => shared.selected,
        setResultsSource: (key: string) => {
          shared.selected = key
        },
      } as unknown as ReturnType<typeof webapiStoreModule.useWebAPIStore>)
      vi.mocked(conceptSearchService.searchConcepts).mockResolvedValue({
        success: true,
        data: mockConcepts,
      })
      const store = useConceptSearchStore()
      await store.search('diabetes')
      vi.mocked(conceptSearchService.getConceptRecordCounts).mockRejectedValueOnce(new Error('down'))

      await store.setRecordCountSource('OTHER')

      expect(store.recordCountSourceKey).toBe('OTHER')
      expect(store.error).toBe('Failed to load record counts for the selected source.')
      expect(store.allConcepts).toHaveLength(3)
    })
  })

  describe('Pagination', () => {
    beforeEach(async () => {
      const manyConcepts = Array.from({ length: 100 }, (_, i) => ({
        conceptId: i + 1,
        conceptName: `Concept ${i + 1}`,
        conceptCode: `CODE${i + 1}`,
        domainId: 'Condition',
        vocabularyId: 'SNOMED',
        conceptClassId: 'Clinical Finding',
        standardConcept: 'S' as const,
        invalidReason: null,
      }))

      vi.mocked(conceptSearchService.searchConcepts).mockResolvedValue({
        success: true,
        data: manyConcepts,
      })
      const store = useConceptSearchStore()
      await store.search('test')
    })

    it('should expose the full sorted result set for the table to paginate, not a pre-sliced page', () => {
      // `AtlasDataTable`/`v-data-table` receives `store.concepts` together
      // with `page`/`itemsPerPage` and slices it itself. If the store also
      // sliced, the table would slice an already-page-sized array a second
      // time (see #201/#203).
      const store = useConceptSearchStore()

      expect(store.concepts.length).toBe(100)
      expect(store.concepts[0].conceptId).toBe(1)
      expect(store.concepts[99].conceptId).toBe(100)
      expect(store.totalCount).toBe(100)
    })

    it('should not truncate or reorder the sorted list when navigating to a later page (#201/#203 regression)', () => {
      const store = useConceptSearchStore()

      store.updatePagination(2, 25)
      expect(store.concepts.length).toBe(100)
      expect(store.concepts[25].conceptId).toBe(26)

      store.updatePagination(4, 25)
      expect(store.concepts.length).toBe(100)
      expect(store.concepts[99].conceptId).toBe(100)
    })

    it('should compute page range text', () => {
      const store = useConceptSearchStore()
      expect(store.pageRangeText).toBe('1-25 of 100')
      store.updatePagination(2, 25)
      expect(store.pageRangeText).toBe('26-50 of 100')
      store.updatePagination(4, 25)
      expect(store.pageRangeText).toBe('76-100 of 100')
    })
  })

  describe('Clear Search', () => {
    it('should clear all search state', async () => {
      vi.mocked(conceptSearchService.searchConcepts).mockResolvedValue({
        success: true,
        data: mockConcepts,
      })

      const store = useConceptSearchStore()
      await store.search('diabetes')
      store.updatePagination(2, 50)
      expect(store.allConcepts.length).toBeGreaterThan(0)

      store.clearSearch()

      expect(store.searchTerm).toBe('')
      expect(store.allConcepts).toEqual([])
      expect(store.error).toBeNull()
      expect(store.page).toBe(1)
    })
  })

  describe('Debounced Search', () => {
    it('should debounce search calls', async () => {
      vi.mocked(conceptSearchService.searchConcepts).mockResolvedValue({
        success: true,
        data: mockConcepts,
      })
      const store = useConceptSearchStore()

      store.debouncedSearch('dia')
      store.debouncedSearch('diab')
      store.debouncedSearch('diabetes')

      await new Promise(resolve => setTimeout(resolve, 350))

      expect(conceptSearchService.searchConcepts).toHaveBeenCalledTimes(1)
      expect(store.searchTerm).toBe('diabetes')
    })
  })

  describe('Edge Cases', () => {
    it('should handle empty search results', async () => {
      vi.mocked(conceptSearchService.searchConcepts).mockResolvedValue({
        success: true,
        data: [],
      })

      const store = useConceptSearchStore()
      await store.search('nonexistent')

      expect(store.isEmpty).toBe(true)
      expect(store.totalCount).toBe(0)
      expect(store.pageRangeText).toBe('0-0 of 0')
    })
  })
})
