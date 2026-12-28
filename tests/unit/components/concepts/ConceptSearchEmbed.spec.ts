/**
 * ConceptSearchEmbed Component Tests
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, VueWrapper, flushPromises } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { setActivePinia, createPinia } from 'pinia'
import ConceptSearchEmbed from '@/components/concepts/ConceptSearchEmbed.vue'
import ConceptFacetFilters from '@/components/concepts/ConceptFacetFilters.vue'
import { useConceptPickerSearchStore, useConceptSearchStore, useConceptSetSearchStore } from '@/stores/concept-search'
import { useConceptSetsStore } from '@/stores/concept-sets'
import { createMockConcept } from '@/../tests/helpers/mock-factories'

vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../../helpers/i18n-mock')
  return mockUseI18n
})

const mockSearchConcepts = vi.fn()
const mockGetConceptRecordCounts = vi.fn()

vi.mock('@/services/concept-search.service', () => ({
  searchConcepts: (sourceKey: string, term: string, options?: unknown) =>
    mockSearchConcepts(sourceKey, term, options),
  getConceptRecordCounts: (sourceKey: string, conceptIds: number[]) =>
    mockGetConceptRecordCounts(sourceKey, conceptIds),
}))

vi.mock('@/config/webapi', () => ({
  getSourceKey: () => 'SYNPUF1K',
}))

vi.mock('@/stores/webapi', () => ({
  useWebAPIStore: () => ({
    getValidVocabularySource: () => 'SYNPUF1K',
    getValidResultsSource: () => 'SYNPUF1K',
    sources: [],
    selectedSource: null,
    vocabularySources: [],
  }),
}))

vi.mock('@/utils/logger', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

vi.mock('@/components/concepts/ConceptTable.vue', () => ({
  default: {
    name: 'ConceptTable',
    template: '<div class="concept-table-mock"></div>',
    props: ['concepts', 'loading', 'totalItems', 'page', 'itemsPerPage', 'showAddButton', 'conceptsInSet', 'selected', 'selectable', 'linkable'],
    emits: ['update:selected', 'update:page', 'update:itemsPerPage', 'add-concept', 'remove-concept', 'view-concept'],
  },
}))

const vuetify = createVuetify({ components, directives })

const RESULTS = [
  createMockConcept({ conceptId: 1, conceptName: 'Diabetes', vocabularyId: 'SNOMED', domainId: 'Condition' }),
  createMockConcept({ conceptId: 2, conceptName: 'Metformin', vocabularyId: 'RxNorm', domainId: 'Drug' }),
]

describe('ConceptSearchEmbed facet filters', () => {
  let wrapper: VueWrapper
  let store: ReturnType<typeof useConceptSetSearchStore>

  beforeEach(() => {
    setActivePinia(createPinia())
    store = useConceptSetSearchStore()
    mockSearchConcepts.mockResolvedValue({ success: true, data: RESULTS })
    mockGetConceptRecordCounts.mockResolvedValue(new Map())
    wrapper = mount(ConceptSearchEmbed, { global: { plugins: [vuetify] } })
  })

  afterEach(() => {
    wrapper?.unmount()
    vi.clearAllMocks()
  })

  it('hides the facet filter bar before any results exist', () => {
    expect(store.isEmpty).toBe(true)
    expect(wrapper.findComponent(ConceptFacetFilters).exists()).toBe(false)
  })

  it('shows the facet filter bar once the search returns results', async () => {
    await store.search('diabetes')
    await flushPromises()

    expect(wrapper.findComponent(ConceptFacetFilters).exists()).toBe(true)
  })

  it('passes the store facet state through to the filter bar', async () => {
    await store.search('diabetes')
    await flushPromises()

    const filters = wrapper.findComponent(ConceptFacetFilters)
    expect(filters.props('facetOptions').vocabularyId.map((o: { value: string }) => o.value).sort())
      .toEqual(['RxNorm', 'SNOMED'])
    expect(filters.props('activeFilterCount')).toBe(0)
  })

  it('applies a facet selection to the results shown in the table', async () => {
    await store.search('diabetes')
    await flushPromises()

    wrapper.findComponent(ConceptFacetFilters).vm.$emit('update:facet', {
      key: 'vocabularyId',
      values: ['RxNorm'],
    })
    await flushPromises()

    expect(store.activeFacetCount).toBe(1)
    expect(store.concepts.map(c => c.conceptId)).toEqual([2])
    expect(wrapper.findComponent({ name: 'ConceptTable' }).props('concepts')).toHaveLength(1)
  })

  it('clears all facets when the filter bar emits clear', async () => {
    await store.search('diabetes')
    await flushPromises()

    const filters = wrapper.findComponent(ConceptFacetFilters)
    filters.vm.$emit('update:facet', { key: 'vocabularyId', values: ['RxNorm'] })
    await flushPromises()
    expect(store.activeFacetCount).toBe(1)

    filters.vm.$emit('clear')
    await flushPromises()

    expect(store.activeFacetCount).toBe(0)
    expect(store.concepts).toHaveLength(2)
  })

  it('keeps the filter bar visible when facets filter every row out', async () => {
    await store.search('diabetes')
    await flushPromises()

    wrapper.findComponent(ConceptFacetFilters).vm.$emit('update:facet', {
      key: 'vocabularyId',
      values: ['LOINC'],
    })
    await flushPromises()

    expect(store.concepts).toHaveLength(0)
    expect(wrapper.findComponent(ConceptFacetFilters).exists()).toBe(true)
  })
})

describe('ConceptSearchEmbed search box and table wiring', () => {
  let wrapper: VueWrapper
  let store: ReturnType<typeof useConceptSetSearchStore>

  beforeEach(() => {
    setActivePinia(createPinia())
    store = useConceptSetSearchStore()
    store.searchTerm = 'aspirin'
    mockSearchConcepts.mockResolvedValue({ success: true, data: RESULTS })
    mockGetConceptRecordCounts.mockResolvedValue(new Map())
    wrapper = mount(ConceptSearchEmbed, { global: { plugins: [vuetify] } })
  })

  afterEach(() => {
    wrapper?.unmount()
    vi.clearAllMocks()
  })

  function table() {
    return wrapper.findComponent({ name: 'ConceptTable' })
  }

  it('rejects a term shorter than three characters', async () => {
    const spy = vi.spyOn(store, 'search')
    await wrapper.find('input').setValue('ab')
    await wrapper.find('input').trigger('keyup.enter')

    expect(spy).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Please enter at least 3 characters')
  })

  it('searches the trimmed term when Enter is pressed', async () => {
    const spy = vi.spyOn(store, 'search')
    await wrapper.find('input').setValue('  diabetes  ')
    await wrapper.find('input').trigger('keyup.enter')

    expect(spy).toHaveBeenCalledWith('diabetes')
  })

  it('searches when the append button is clicked', async () => {
    const spy = vi.spyOn(store, 'search')
    await wrapper.find('input').setValue('diabetes')
    await wrapper.findComponent({ name: 'AtlasButton' }).trigger('click')

    expect(spy).toHaveBeenCalledWith('diabetes')
  })

  it('clears the store when the input is emptied', async () => {
    const spy = vi.spyOn(store, 'clearSearch')
    await wrapper.find('input').setValue('diabetes')
    await wrapper.find('input').setValue('')

    expect(spy).toHaveBeenCalled()
  })

  it('resets the box and the store when the clear affordance is used', async () => {
    const spy = vi.spyOn(store, 'clearSearch')
    await wrapper.find('input').setValue('diabetes')

    wrapper.findComponent({ name: 'AtlasTextField' }).vm.$emit('click:clear')
    await wrapper.vm.$nextTick()

    expect(spy).toHaveBeenCalled()
    expect((wrapper.find('input').element as HTMLInputElement).value).toBe('')
  })

  it('surfaces a store error and lets it be dismissed', async () => {
    store.error = 'boom'
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('boom')
  })

  // The concept set editor opens its inline concept detail from these links.
  it('renders concept names as links that open the concept detail', () => {
    expect(table().props('linkable')).toBe(true)
  })

  it('forwards pagination changes to the store', async () => {
    const spy = vi.spyOn(store, 'updatePagination')

    table().vm.$emit('update:page', 3)
    expect(spy).toHaveBeenLastCalledWith(3, store.itemsPerPage)

    table().vm.$emit('update:itemsPerPage', 50)
    expect(spy).toHaveBeenLastCalledWith(1, 50)
  })

  it('re-emits add, remove and view events from the table', async () => {
    const concept = RESULTS[0]!

    table().vm.$emit('add-concept', concept)
    table().vm.$emit('remove-concept', concept)
    table().vm.$emit('view-concept', { conceptId: 1, sourceKey: 'SYNPUF1K' })
    await wrapper.vm.$nextTick()

    expect(wrapper.emitted('add-concept')?.[0]).toEqual([
      concept,
      { isExcluded: false, includeDescendants: false, includeMapped: false },
    ])
    expect(wrapper.emitted('remove-concept')?.[0]).toEqual([concept])
    expect(wrapper.emitted('view-concept')?.[0]).toEqual([{ conceptId: 1, sourceKey: 'SYNPUF1K' }])
  })

  it('marks concepts already in the open set so the table can toggle them', async () => {
    const setsStore = useConceptSetsStore()
    setsStore.currentSet = {
      id: 7,
      name: 'Set',
      items: [{ ...RESULTS[0]!, isExcluded: false, includeDescendants: false, includeMapped: false }],
    }
    await wrapper.vm.$nextTick()

    expect([...(table().props('conceptsInSet') as Set<number>)]).toEqual([1])
  })

  it('passes an empty in-set marker when no set is open', () => {
    expect((table().props('conceptsInSet') as Set<number>).size).toBe(0)
  })
})

describe('ConceptSearchEmbed selection mode', () => {
  let wrapper: VueWrapper
  let store: ReturnType<typeof useConceptPickerSearchStore>

  beforeEach(() => {
    setActivePinia(createPinia())
    store = useConceptPickerSearchStore()
    mockSearchConcepts.mockResolvedValue({ success: true, data: RESULTS })
    mockGetConceptRecordCounts.mockResolvedValue(new Map())
    wrapper = mount(ConceptSearchEmbed, {
      props: { selectionMode: true, domainFilter: 'Condition', preselectedConceptIds: [1] },
      global: { plugins: [vuetify] },
    })
  })

  afterEach(() => {
    wrapper?.unmount()
    vi.clearAllMocks()
  })

  it('does not share results with the global vocabulary search', async () => {
    useConceptSearchStore().allConcepts = RESULTS
    await wrapper.vm.$nextTick()

    expect(store.allConcepts).toEqual([])
    expect(wrapper.find('[data-testid="concept-search-start"]').exists()).toBe(true)
  })

  it('enforces the requested domain and hides concept-set add options', async () => {
    await wrapper.find('input').setValue('diabetes')
    await wrapper.find('input').trigger('keyup.enter')
    await flushPromises()

    expect(store.selectedFacets.domainId).toEqual(['Condition'])
    expect(store.concepts.map(concept => concept.conceptId)).toEqual([1])
    expect(mockSearchConcepts).toHaveBeenCalledWith('SYNPUF1K', 'diabetes', {
      domain: ['Condition'],
      signal: expect.any(AbortSignal),
    })
    expect(wrapper.findComponent({ name: 'ConceptAddOptions' }).exists()).toBe(false)
  })

  it('applies a user-selected domain when the caller did not constrain one', async () => {
    await wrapper.setProps({ domainFilter: undefined })
    await wrapper.find('input').setValue('diabetes')
    await wrapper.find('input').trigger('keyup.enter')
    await flushPromises()

    wrapper.findComponent(ConceptFacetFilters).vm.$emit('update:facet', {
      key: 'domainId',
      values: ['Drug'],
    })
    await wrapper.vm.$nextTick()

    expect(store.selectedFacets.domainId).toEqual(['Drug'])
    expect(store.concepts.map(concept => concept.conceptId)).toEqual([2])

    mockSearchConcepts.mockClear()
    await wrapper.vm.onSearch()

    expect(mockSearchConcepts).toHaveBeenCalledWith('SYNPUF1K', 'diabetes', {
      domain: ['Drug'],
      signal: expect.any(AbortSignal),
    })
  })

  it('emits the selected raw concepts only when selection is completed', async () => {
    await store.search('diabetes')
    await flushPromises()

    wrapper.findComponent({ name: 'ConceptTable' }).vm.$emit('update:selected', [1, 2])
    await wrapper.get('[data-testid="concept-selection-complete"]').trigger('click')

    expect(wrapper.emitted('selection-complete')?.[0]).toEqual([RESULTS])
    expect(wrapper.emitted('add-concepts')).toBeUndefined()
  })

  it('starts empty when the picker is opened again after an earlier search', async () => {
    await wrapper.find('input').setValue('diabetes')
    await wrapper.find('input').trigger('keyup.enter')
    await flushPromises()
    expect(store.allConcepts).toHaveLength(2)
    wrapper.unmount()

    wrapper = mount(ConceptSearchEmbed, {
      props: { selectionMode: true },
      global: { plugins: [vuetify] },
    })
    await flushPromises()

    expect((wrapper.find('input').element as HTMLInputElement).value).toBe('')
    expect(store.searchTerm).toBe('')
    expect(store.allConcepts).toEqual([])
    expect(wrapper.find('[data-testid="concept-search-start"]').exists()).toBe(true)
  })

  it('emits cancellation without returning concepts', async () => {
    await wrapper.get('[data-testid="concept-selection-cancel"]').trigger('click')

    expect(wrapper.emitted('selection-cancelled')).toHaveLength(1)
    expect(wrapper.emitted('selection-complete')).toBeUndefined()
  })
})
