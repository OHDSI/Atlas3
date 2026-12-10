import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { setActivePinia, createPinia } from 'pinia'
import ConceptSearch from '@/components/concepts/ConceptSearch.vue'
import { useConceptSearchStore } from '@/stores/concept-search'
import { createMockConcept } from '@/../tests/helpers/mock-factories'
import { tr } from '../../../helpers/i18n-mock'

const vuetify = createVuetify({ components, directives })

vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../../helpers/i18n-mock')
  return mockUseI18n
})

const mockSearchConcepts = vi.fn()

vi.mock('@/services/concept-search.service', () => ({
  searchConcepts: (sourceKey: string, term: string) => mockSearchConcepts(sourceKey, term),
  getConceptRecordCounts: () => Promise.resolve(new Map()),
}))

vi.mock('@/config/webapi', () => ({ getSourceKey: () => 'SYNPUF1K' }))

const mockWebapiStore = vi.hoisted(() => ({
  getValidVocabularySource: () => 'SYNPUF1K',
  getValidResultsSource: () => 'SYNPUF1K',
  sources: [],
  selectedSource: null,
  vocabularySources: [],
  resultsSources: [],
}))
vi.mock('@/stores/webapi', () => ({ useWebAPIStore: () => mockWebapiStore }))

vi.mock('@/utils/logger', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

let wrapper: VueWrapper

function mountSearch(searchVariant: 'page' | 'embedded' = 'page') {
  wrapper = mount(ConceptSearch, {
    props: { store: useConceptSearchStore(), searchVariant },
    global: { plugins: [vuetify] },
  })
  return wrapper
}

async function searchFor(term: string) {
  await wrapper.find('input').setValue(term)
  await wrapper.find('input').trigger('keyup.enter')
  await flushPromises()
}

const startState = () => wrapper.find('[data-testid="concept-search-start"]')
const noResults = () => wrapper.find('[data-testid="concept-search-no-results"]')

describe('ConceptSearch empty states', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  afterEach(() => wrapper?.unmount())

  it('guides the user before the first search instead of showing an empty table', () => {
    mountSearch()

    expect(startState().text()).toContain(tr('search.startTitle'))
    expect(startState().text()).toContain(tr('search.startHint'))
    expect(wrapper.findComponent({ name: 'ConceptTable' }).exists()).toBe(false)
  })

  it('mentions the Search button in the embedded search', () => {
    mountSearch('embedded')

    expect(startState().text()).toContain(tr('search.startHintEmbedded'))
  })

  it('names the searched term when nothing matches', async () => {
    mockSearchConcepts.mockResolvedValue({ success: true, data: [] })
    mountSearch()

    await searchFor('zzzqqq')

    expect(startState().exists()).toBe(false)
    expect(noResults().text()).toContain(tr('search.noResultsFoundFor', { query: 'zzzqqq' }))
    expect(noResults().text()).toContain(tr('search.tryDifferentTerm'))
  })

  it('keeps naming the searched term after the box is edited without searching again', async () => {
    mockSearchConcepts.mockResolvedValue({ success: true, data: [] })
    mountSearch()
    await searchFor('zzzqqq')

    await wrapper.find('input').setValue('something else')

    expect(noResults().text()).toContain(tr('search.noResultsFoundFor', { query: 'zzzqqq' }))
  })

  it('offers to clear the filters when they hide every result', async () => {
    mockSearchConcepts.mockResolvedValue({
      success: true,
      data: [createMockConcept({ conceptId: 1, conceptName: 'Aspirin' })],
    })
    mountSearch()
    await searchFor('aspirin')

    useConceptSearchStore().setResultFilter('no such concept')
    await flushPromises()

    expect(noResults().text()).toContain(tr('search.noFilterMatches'))
    await wrapper.get('[data-testid="concept-search-clear-filters"]').trigger('click')
    await flushPromises()

    expect(useConceptSearchStore().resultFilter).toBe('')
    expect(noResults().exists()).toBe(false)
  })

  it('shows only the error alert when the search fails', async () => {
    mockSearchConcepts.mockResolvedValue({ success: false, error: new Error('WebAPI down') })
    mountSearch()

    await searchFor('aspirin')

    expect(useConceptSearchStore().error).toBeTruthy()
    expect(noResults().exists()).toBe(false)
    expect(startState().exists()).toBe(false)
  })

  it('returns to the start state when the search box is cleared', async () => {
    mockSearchConcepts.mockResolvedValue({ success: true, data: [] })
    mountSearch()
    await searchFor('zzzqqq')

    await wrapper.find('input').setValue('')

    expect(startState().exists()).toBe(true)
  })
})
