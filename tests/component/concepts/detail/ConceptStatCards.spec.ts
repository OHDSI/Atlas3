import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import type { ConceptRecordCount } from '@/models/concept-detail.types'

interface TestSource {
  sourceId: number
  sourceKey: string
  sourceName: string
  daimons: Array<{ daimonType: string }>
}

const dataSourcesStore = {
  sources: [] as TestSource[],
  sourcesLoaded: true,
  get resultsSources() {
    return this.sources.filter(s => s.daimons.some(d => d.daimonType === 'Results'))
  },
  loading: { sources: false },
  error: { sources: null as string | null },
  ensureDataSources: vi.fn().mockResolvedValue(undefined),
}

const conceptDetailStore = {
  loadRecordCountsForSources: vi.fn().mockResolvedValue(undefined),
}

const webapiStore = {
  getValidResultsSource: vi.fn<() => string | null>(() => 'SYNPUF1K'),
}

function resultsSource(sourceId: number, sourceKey: string, sourceName: string): TestSource {
  return { sourceId, sourceKey, sourceName, daimons: [{ daimonType: 'Results' }] }
}

function makeResultsSource(index: number) {
  return resultsSource(index, `SOURCE_${index}`, `Source ${index}`)
}

function count(recordCount: number): ConceptRecordCount {
  return { recordCount, descendantRecordCount: 0, personCount: 0, descendantPersonCount: 0 }
}

vi.mock('@/stores/datasources', () => ({
  useDataSourcesStore: vi.fn(() => dataSourcesStore),
}))

vi.mock('@/stores/concept-detail', () => ({
  useConceptDetailStore: vi.fn(() => conceptDetailStore),
}))

vi.mock('@/stores/webapi', () => ({
  useWebAPIStore: vi.fn(() => webapiStore),
}))

import ConceptStatCards from '@/components/concepts/detail/ConceptStatCards.vue'
import { AtlasSelect } from '@/components/ui'

function mountCards(props: { conceptId: number; primarySourceKey: string; countsBySource: Map<string, ConceptRecordCount> }) {
  const vuetify = createVuetify({ components, directives })
  return mount(ConceptStatCards, { props, global: { plugins: [vuetify] } })
}

function cardIds(wrapper: ReturnType<typeof mountCards>) {
  return wrapper.findAll('[data-testid^="stat-card-"]').map(card => card.attributes('data-testid'))
}

describe('ConceptStatCards', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    dataSourcesStore.sources = [
      resultsSource(1, 'SYNPUF1K', 'Synpuf 1k'),
      resultsSource(2, 'CCAE', 'Truven CCAE'),
      { sourceId: 3, sourceKey: 'OPTUM', sourceName: 'Optum EHR', daimons: [{ daimonType: 'CDM' }] },
    ]
    dataSourcesStore.sourcesLoaded = true
    dataSourcesStore.loading.sources = false
    dataSourcesStore.error.sources = null
    dataSourcesStore.ensureDataSources.mockClear()
    conceptDetailStore.loadRecordCountsForSources.mockClear()
    webapiStore.getValidResultsSource.mockReset()
    webapiStore.getValidResultsSource.mockReturnValue('SYNPUF1K')
  })

  it('by default shows only the current results source and reuses its loaded count', async () => {
    const counts = new Map([
      ['SYNPUF1K', { recordCount: 12345, descendantRecordCount: 45678, personCount: 8200, descendantPersonCount: 28300 }],
    ])

    const wrapper = mountCards({ conceptId: 201826, primarySourceKey: 'SYNPUF1K', countsBySource: counts })
    await flushPromises()

    expect(cardIds(wrapper)).toEqual(['stat-card-SYNPUF1K'])
    expect(wrapper.text()).toContain('12,345')
    expect(wrapper.text()).not.toContain('Optum EHR')
    expect(conceptDetailStore.loadRecordCountsForSources).not.toHaveBeenCalled()
  })

  it('loads the current results source when it differs from the page source', async () => {
    webapiStore.getValidResultsSource.mockReturnValue('CCAE')
    const wrapper = mountCards({ conceptId: 7, primarySourceKey: 'SYNPUF1K', countsBySource: new Map() })
    await flushPromises()

    expect(cardIds(wrapper)).toEqual(['stat-card-CCAE'])
    expect(wrapper.text()).toContain('—')
    expect(conceptDetailStore.loadRecordCountsForSources).toHaveBeenCalledWith(['CCAE'], 7)
  })

  it('loads only the saved selection, in the order it was picked, ignoring stale keys', async () => {
    dataSourcesStore.sources = [
      resultsSource(1, 'JMDC', 'JMDC'),
      resultsSource(2, 'CCAE', 'CCAE'),
      resultsSource(3, 'HV', 'HealthVerity'),
      resultsSource(4, 'MDCD', 'MDCD'),
    ]
    localStorage.setItem('conceptCountSources', JSON.stringify(['HV', 'REMOVED', 'CCAE']))
    const counts = new Map([['JMDC', count(1_000_000)], ['CCAE', count(10)], ['HV', count(5)]])

    const wrapper = mountCards({ conceptId: 3, primarySourceKey: 'JMDC', countsBySource: counts })
    await flushPromises()

    expect(cardIds(wrapper)).toEqual(['stat-card-HV', 'stat-card-CCAE'])
    expect(conceptDetailStore.loadRecordCountsForSources).toHaveBeenCalledTimes(1)
    expect(conceptDetailStore.loadRecordCountsForSources).toHaveBeenCalledWith(['HV', 'CCAE'], 3)
  })

  it('saves a new selection and loads counts for it', async () => {
    const wrapper = mountCards({ conceptId: 4, primarySourceKey: 'SYNPUF1K', countsBySource: new Map() })
    await flushPromises()

    wrapper.findComponent(AtlasSelect).vm.$emit('update:modelValue', ['SYNPUF1K', 'CCAE'])
    await flushPromises()

    expect(JSON.parse(localStorage.getItem('conceptCountSources') ?? 'null')).toEqual(['SYNPUF1K', 'CCAE'])
    expect(cardIds(wrapper)).toEqual(['stat-card-SYNPUF1K', 'stat-card-CCAE'])
    expect(conceptDetailStore.loadRecordCountsForSources).toHaveBeenLastCalledWith(['CCAE'], 4)
  })

  it('shows all data sources on demand after the chosen ones, sorted by record count', async () => {
    dataSourcesStore.sources = [
      resultsSource(1, 'HIGH', 'High count'),
      resultsSource(2, 'TIE_B', 'Same name'),
      resultsSource(3, 'TIE_A', 'Same name'),
      resultsSource(4, 'MISSING', 'No count'),
      resultsSource(5, 'CHOSEN', 'Chosen'),
    ]
    localStorage.setItem('conceptCountSources', JSON.stringify(['CHOSEN']))
    const counts = new Map([
      ['HIGH', count(10)],
      ['TIE_A', count(5)],
      ['TIE_B', count(5)],
      ['CHOSEN', count(1)],
    ])

    const wrapper = mountCards({ conceptId: 1, primarySourceKey: 'HIGH', countsBySource: counts })
    await flushPromises()
    expect(cardIds(wrapper)).toEqual(['stat-card-CHOSEN'])

    await wrapper.get('[data-testid="concept-stat-cards-show-all"]').trigger('click')
    await flushPromises()

    expect(conceptDetailStore.loadRecordCountsForSources).toHaveBeenLastCalledWith(
      ['TIE_B', 'TIE_A', 'MISSING'],
      1
    )
    expect(cardIds(wrapper)).toEqual([
      'stat-card-CHOSEN',
      'stat-card-HIGH',
      'stat-card-TIE_A',
      'stat-card-TIE_B',
      'stat-card-MISSING',
    ])
    expect(wrapper.find('[data-testid="concept-stat-cards-show-all"]').exists()).toBe(false)
    expect(JSON.parse(localStorage.getItem('conceptCountSources') ?? 'null')).toEqual(['CHOSEN'])
  })

  it('expands beyond six cards and reloads only the chosen sources on concept change', async () => {
    dataSourcesStore.sources = Array.from({ length: 7 }, (_, index) => makeResultsSource(index + 1))
    webapiStore.getValidResultsSource.mockReturnValue('SOURCE_1')
    const counts = new Map(dataSourcesStore.sources.map((source, index) => [source.sourceKey, count(index * 10)]))

    const wrapper = mountCards({ conceptId: 1, primarySourceKey: 'SOURCE_1', countsBySource: counts })
    await flushPromises()
    expect(conceptDetailStore.loadRecordCountsForSources).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="concept-stat-cards-show-all"]').trigger('click')
    await flushPromises()

    expect(cardIds(wrapper)).toEqual([
      'stat-card-SOURCE_1',
      'stat-card-SOURCE_7',
      'stat-card-SOURCE_6',
      'stat-card-SOURCE_5',
      'stat-card-SOURCE_4',
      'stat-card-SOURCE_3',
    ])
    await wrapper.get('[data-testid="concept-stat-cards-toggle"]').trigger('click')
    expect(cardIds(wrapper).length).toBe(7)
    expect(wrapper.get('[data-testid="concept-stat-cards-toggle"]').attributes('aria-expanded')).toBe('true')

    conceptDetailStore.loadRecordCountsForSources.mockClear()
    await wrapper.setProps({ conceptId: 2, primarySourceKey: 'SOURCE_2' })
    await flushPromises()

    expect(cardIds(wrapper)).toEqual(['stat-card-SOURCE_1'])
    expect(wrapper.find('[data-testid="concept-stat-cards-toggle"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="concept-stat-cards-show-all"]').exists()).toBe(true)
    expect(conceptDetailStore.loadRecordCountsForSources).toHaveBeenCalledTimes(1)
    expect(conceptDetailStore.loadRecordCountsForSources).toHaveBeenCalledWith(['SOURCE_1'], 2)
  })

  it('shows an empty state when no source has a Results daimon', async () => {
    dataSourcesStore.sources = [
      { sourceId: 1, sourceKey: 'CDM_ONLY', sourceName: 'CDM only', daimons: [{ daimonType: 'CDM' }] },
    ]
    const wrapper = mountCards({ conceptId: 1, primarySourceKey: 'CDM_ONLY', countsBySource: new Map() })
    await flushPromises()

    expect(wrapper.get('[data-testid="concept-stat-cards-empty"]').text()).toContain('No data sources')
    expect(conceptDetailStore.loadRecordCountsForSources).not.toHaveBeenCalled()
  })

  it('shows a retryable error when the source catalogue fails to load', async () => {
    dataSourcesStore.sourcesLoaded = false
    dataSourcesStore.error.sources = 'Network error'
    const wrapper = mountCards({ conceptId: 1, primarySourceKey: 'SYNPUF1K', countsBySource: new Map() })
    await flushPromises()

    expect(wrapper.get('[data-testid="concept-stat-cards-source-error"]').text()).toContain('Unable to load data sources')
    await wrapper.get('[data-testid="concept-stat-cards-source-error"] button').trigger('click')
    expect(dataSourcesStore.ensureDataSources).toHaveBeenCalledTimes(2)
  })
})
